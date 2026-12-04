import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarPushNotificaciones } from "@/lib/push";
import { generarSiguienteCodigoTicket } from "@/lib/tickets/codigo";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import {
  claveIdentificacion,
  construirCandidatos,
  cuerpoMensajeTicket,
  etiquetaCarga,
  etiquetaMotivos,
  registrarAuditoriaMarketing,
} from "@/lib/marketing";
import {
  aClienteCartera,
  analizarCarga,
  datosDeEnvios,
  obtenerCarga,
} from "@/lib/marketing/consulta";

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();

  try {
    const cargaId = new URL(request.url).searchParams.get("cargaId") || "";
    const [carga, envios] = await Promise.all([
      obtenerCarga(cargaId),
      datosDeEnvios(),
    ]);
    const filas = carga ? carga.clientes.map(aClienteCartera) : [];
    const candidatos = carga
      ? construirCandidatos(analizarCarga(carga), filas, envios.estados)
      : [];

    return NextResponse.json({
      carga: carga ? { id: carga.id, semana: etiquetaCarga(carga) } : null,
      vendedores: envios.vendedores,
      candidatos,
      conteos: envios.conteos,
      registros: envios.registros.map((registro) => ({
        id: registro.id,
        ticketId: registro.ticketId,
        ticketCodigo: registro.ticketCodigo,
        vendedorNombre: registro.vendedorNombre,
        fecha: registro.fecha,
        cantidad: registro.clientes.length,
        contratosNuevos: registro.contratosNuevos ?? 0,
      })),
    });
  } catch (error) {
    console.error("Error consultando envíos de Marketing:", error);
    return NextResponse.json(
      { error: "No se pudo cargar la información de envíos" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();

  try {
    const cuerpo: unknown = await request.json();
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
      return NextResponse.json(
        { error: "Solicitud inválida" },
        { status: 400 },
      );
    }
    const datos = cuerpo as Record<string, unknown>;
    const cargaId = typeof datos.cargaId === "string" ? datos.cargaId : "";
    const vendedorId =
      typeof datos.vendedorId === "string" ? datos.vendedorId : "";
    const clavesSolicitadas = Array.isArray(datos.claves) ? datos.claves : [];
    if (!vendedorId || clavesSolicitadas.length === 0) {
      return NextResponse.json(
        { error: "Selecciona un vendedor y al menos un cliente" },
        { status: 400 },
      );
    }

    const [carga, envios, vendedor] = await Promise.all([
      obtenerCarga(cargaId),
      datosDeEnvios(),
      prisma.usuario.findFirst({
        where: { id: vendedorId, activo: true, rol: { nombre: "vendedor" } },
        select: { id: true, nombre: true },
      }),
    ]);

    if (!carga) {
      return NextResponse.json(
        { error: "No hay una carga de Marketing disponible" },
        { status: 400 },
      );
    }
    if (!vendedor) {
      return NextResponse.json(
        { error: "Vendedor no encontrado o inactivo" },
        { status: 400 },
      );
    }
    const candidatos = construirCandidatos(
      analizarCarga(carga),
      carga.clientes.map(aClienteCartera),
      envios.estados,
    );
    const porClave = new Map(
      candidatos.map((cliente) => [cliente.clave, cliente]),
    );
    const seleccionados: (typeof candidatos)[number][] = [];
    const vistas = new Set<string>();

    for (const valor of clavesSolicitadas) {
      if (typeof valor !== "string") continue;
      const clave = claveIdentificacion(valor);
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      const cliente = porClave.get(clave);
      if (!cliente || cliente.enviado) {
        return NextResponse.json(
          {
            error: `El cliente ${valor} no está disponible para envío`,
          },
          { status: 400 },
        );
      }
      seleccionados.push(cliente);
    }

    if (seleccionados.length === 0) {
      return NextResponse.json(
        { error: "No se seleccionaron clientes válidos" },
        { status: 400 },
      );
    }

    const semana = etiquetaCarga(carga);
    const contenido = cuerpoMensajeTicket({
      semana,
      vendedorNombre: vendedor.nombre,
      clientes: seleccionados,
    });
    const detalleClientes = seleccionados.map((cliente) => ({
      clave: cliente.clave,
      identificacion: cliente.identificacion,
      nombreCliente: cliente.nombreCliente,
      motivo: etiquetaMotivos(cliente.motivos),
    }));

    let resultado: {
      ticket: { id: number; codigo: string };
      avisoId: number | null;
    } | null = null;
    for (let intento = 0; intento < 10 && !resultado; intento++) {
      try {
        resultado = await prisma.$transaction(
          async (tx) => {
            const codigo = await generarSiguienteCodigoTicket(tx);
            const ticket = await tx.ticketGestion.create({
              data: {
                codigo,
                tipo: "Marketing",
                asunto: `Clientes Marketing — ${semana} — ${vendedor.nombre}`,
                estado: "Abierto",
                prioridad: "Media",
                creadorId: session.id,
                asignados: { connect: { id: vendedor.id } },
              },
            });
            await tx.mensajeTicket.create({
              data: {
                ticketId: ticket.id,
                remitenteId: session.id,
                contenido,
                esSistema: true,
              },
            });
            await registrarAuditoriaMarketing({
              accion: "ENVIO_TICKET",
              cargaId: carga.id,
              nombreArchivo: carga.nombreArchivo,
              detalles: {
                ticketId: ticket.id,
                ticketCodigo: ticket.codigo,
                vendedorId: vendedor.id,
                vendedorNombre: vendedor.nombre,
                clientes: detalleClientes,
              },
              usuarioId: session.id,
              cliente: tx,
            });
            const aviso =
              vendedor.id !== session.id
                ? await tx.notificacion.create({
                    data: {
                      titulo: "Ticket asignado",
                      mensaje: `${ticket.codigo}: ${ticket.asunto}`,
                      tipoModulo: "TICKETS",
                      usuarioDestinoId: vendedor.id,
                      urlDestino: `/tickets?ticketId=${ticket.id}`,
                    },
                    select: { id: true },
                  })
                : null;
            return { ticket, avisoId: aviso?.id ?? null };
          },
          { isolationLevel: "Serializable" },
        );
      } catch (error) {
        const code =
          typeof error === "object" && error && "code" in error
            ? error.code
            : null;
        const target =
          typeof error === "object" && error && "meta" in error
            ? String(
                (error.meta as { target?: unknown } | undefined)?.target ?? "",
              )
            : "";
        if (
          (code === "P2034" ||
            (code === "P2002" && target.includes("codigo"))) &&
          intento < 9
        )
          continue;
        throw error;
      }
    }
    if (!resultado)
      throw new Error("No se pudo generar un código de ticket disponible");
    if (resultado.avisoId !== null)
      await enviarPushNotificaciones([resultado.avisoId]);

    return NextResponse.json({
      success: true,
      ticketId: resultado.ticket.id,
      ticketCodigo: resultado.ticket.codigo,
      enviados: seleccionados.length,
    });
  } catch (error) {
    console.error("Error enviando clientes de Marketing por ticket:", error);
    return NextResponse.json(
      { error: "No se pudo enviar el ticket" },
      { status: 500 },
    );
  }
}
