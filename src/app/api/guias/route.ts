import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarPushNotificaciones } from "@/lib/push";
import {
  getApiSession,
  hasPermission,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";
import { entregadoEnVenta } from "@/lib/bodegas";
import {
  esVendedor,
  pedidosVisibles,
  tocaPedidosAjenos,
} from "@/lib/solo-propios";
export async function GET(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();

    const soloMias = { pedido: pedidosVisibles(session) };
    const guias = await prisma.guiaDespacho.findMany({
      where: esVendedor(session)
        ? { prendasDespachadas: { some: soloMias } }
        : {},
      include: {
        institucion: {
          select: {
            id: true,
            nombre: true,
          },
        },
        prendasDespachadas: {
          where: soloMias,
          include: {
            pedido: {
              include: {
                detalles: true,
                usuario: { select: { id: true, nombre: true } },
              },
            },
          },
        },
      },
      orderBy: { fechaDespacho: "desc" },
    });

    const resultado = guias.map((guia: any) => {
      const pedidosInvolucrados = new Map();
      const vendedores = new Map<string, string>();
      guia.prendasDespachadas.forEach((prenda: any) => {
        const ped = prenda.pedido;
        if (ped.usuario) vendedores.set(ped.usuario.id, ped.usuario.nombre);
        if (!pedidosInvolucrados.has(ped.id)) {
          const totalContrato = ped.detalles
            .filter((d: any) => !entregadoEnVenta(d))
            .reduce((acc: number, d: any) => acc + (d.cantidad || 1), 0);
          const totalDespachadoHistorico = ped.detalles
            .filter((d: any) => d.guiaDespachoId !== null)
            .reduce((acc: number, d: any) => acc + (d.cantidad || 1), 0);
          pedidosInvolucrados.set(ped.id, {
            id: ped.id,
            numContrato: ped.numContrato || "S/N",
            nombreCliente: ped.nombreCliente || "Sin Cliente",
            vendedorNombre: ped.usuario?.nombre || "Vendedor No Asignado",
            totalPrendasContrato: totalContrato,
            totalDespachadoHistorico: totalDespachadoHistorico,
            saldoPendiente: totalContrato - totalDespachadoHistorico,
            prendasEnEstaGuia: [],
          });
        }
        pedidosInvolucrados.get(ped.id).prendasEnEstaGuia.push(prenda);
      });

      return {
        id: guia.id,
        puedeAnular: hasPermission(session, "empaque:anular"),
        codigoGuia: guia.codigoGuia,
        institucionNombre: guia.institucion?.nombre || "Sin Escuela",
        vendedorNombre:
          Array.from(vendedores.values()).join(", ") || "Vendedor No Asignado",
        responsable: guia.responsable,
        fechaDespacho: new Date(guia.fechaDespacho).toLocaleString("es-EC", {
          timeZone: "America/Guayaquil",
        }),
        totalPrendasEnGuia: guia.prendasDespachadas.reduce(
          (acc: number, p: any) => acc + p.cantidad,
          0,
        ),
        contratosInvolucrados: Array.from(pedidosInvolucrados.values()),
      };
    });

    return NextResponse.json(resultado);
  } catch (error) {
    return NextResponse.json({ error: "Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "empaque:anular")) return forbiddenResponse();
  try {
    const { id, motivo } = await request.json();
    if (
      typeof id !== "string" ||
      typeof motivo !== "string" ||
      motivo.trim().length < 10
    )
      return NextResponse.json(
        { error: "Indica la guía y un motivo de al menos 10 caracteres" },
        { status: 400 },
      );
    if (esVendedor(session)) {
      const prendas = await prisma.detallePedido.findMany({
        where: { guiaDespachoId: id },
        select: { id: true },
      });
      if (
        !prendas.length ||
        (await tocaPedidosAjenos(session, { prendas: prendas.map((p) => p.id) }))
      )
        return forbiddenResponse();
    }
    const avisoId = await prisma.$transaction(
      async (tx) => {
        const guia = await tx.guiaDespacho.findUnique({
          where: { id },
          include: {
            prendasDespachadas: { select: { pedidoId: true, cantidad: true } },
          },
        });
        if (!guia) throw new Error("GUIA_NO_ENCONTRADA");
        const pedidoIds = [
          ...new Set(guia.prendasDespachadas.map((d) => d.pedidoId)),
        ];
        await tx.detallePedido.updateMany({
          where: { guiaDespachoId: id },
          data: {
            guiaDespachoId: null,
            estadoOperacion: "Pendiente en revision",
            estadoProduccion: "Planificacion",
            estadoEmpaque: "Pendiente",
            recibidoPorVendedor: false,
            fechaRecepcion: null,
            usuarioReceptorId: null,
          },
        });
        await tx.pedido.updateMany({
          where: { id: { in: pedidoIds } },
          data: {
            estado: "En Operaciones",
            fechaInicioEmpaque: null,
            fechaFinEmpaque: null,
          },
        });
        await tx.bitacoraSeguridad.create({
          data: {
            usuarioId: session.id,
            ip:
              request.headers.get("x-forwarded-for")?.split(",")[0] || "local",
            evento: JSON.stringify({
              accion: "ANULAR_GUIA_DESPACHO",
              codigoGuia: guia.codigoGuia,
              guiaId: id,
              pedidoIds,
              motivo: motivo.trim(),
            }),
          },
        });
        const aviso = guia.vendedorId
          ? await tx.notificacion.create({
              data: {
                titulo: "Despacho anulado",
                mensaje: `Guía ${guia.codigoGuia} anulada. Motivo: ${motivo.trim()}. Sus prendas regresaron a revisión en Operaciones.`,
                tipoModulo: "PEDIDOS",
                usuarioDestinoId: guia.vendedorId,
                urlDestino: "/pedidos",
              },
            })
          : null;
        await tx.guiaDespacho.delete({ where: { id } });
        return aviso?.id;
      },
      { isolationLevel: "Serializable" },
    );
    if (avisoId) await enviarPushNotificaciones([avisoId]);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && error.message === "GUIA_NO_ENCONTRADA")
      return NextResponse.json(
        { error: "Guía no encontrada" },
        { status: 404 },
      );
    return NextResponse.json(
      {
        error: "No se pudo anular el despacho. Actualiza y vuelve a intentar.",
      },
      { status: 409 },
    );
  }
}
