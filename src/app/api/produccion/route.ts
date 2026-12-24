import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarPushNotificaciones } from "@/lib/push";
import {
  getApiSession,
  hasPermission,
  isAdministrator,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";
import { idGrupo, leerIdGrupo } from "@/lib/bodegas";
import { pedidosVisibles, tocaPedidosAjenos } from "@/lib/solo-propios";

async function avisarIngresoEmpaque(ids: string[]) {
  if (!ids.length) return;
  try {
    const detalles = await prisma.detallePedido.findMany({
      where: { id: { in: ids }, estadoOperacion: "en empaque" },
      select: {
        cantidad: true,
        pedido: { select: { usuarioId: true, numContrato: true } },
      },
    });
    const porVendedor = new Map<
      string,
      { cantidad: number; contratos: Set<string> }
    >();
    for (const detalle of detalles) {
      const grupo = porVendedor.get(detalle.pedido.usuarioId) || {
        cantidad: 0,
        contratos: new Set<string>(),
      };
      grupo.cantidad += detalle.cantidad;
      if (detalle.pedido.numContrato)
        grupo.contratos.add(detalle.pedido.numContrato);
      porVendedor.set(detalle.pedido.usuarioId, grupo);
    }
    const avisos = await prisma.notificacion.createManyAndReturn({
      data: [...porVendedor].map(([usuarioDestinoId, grupo]) => ({
        titulo: "Prendas enviadas a empaque",
        mensaje: `${grupo.cantidad} prenda(s) llegaron a empaque. Contratos: ${[...grupo.contratos].join(", ") || "sin número"}.`,
        tipoModulo: "PEDIDOS",
        usuarioDestinoId,
        urlDestino: "/pedidos",
      })),
      select: { id: true },
    });
    await enviarPushNotificaciones(avisos.map((aviso) => aviso.id));
  } catch (error) {
    console.error("No se pudo generar el aviso de empaque", error);
  }
}

export async function GET(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "produccion:ver")) return forbiddenResponse();
    const usuario = await prisma.usuario.findUniqueOrThrow({
      where: { id: session.id },
      select: { nombre: true },
    });
    const currentUser = {
      id: session.id,
      nombre: usuario.nombre,
      rol: session.rol,
    };
    const { searchParams } = new URL(request.url);
    const fechaInicio = searchParams.get("fechaInicio");
    const fechaFin = searchParams.get("fechaFin");
    const hoy = new Date(
      new Date().toLocaleString("en-US", { timeZone: "America/Guayaquil" }),
    );
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy);
    finHoy.setHours(23, 59, 59, 999);
    const whereBase: any = {
      guiaDespachoId: null,
      estadoOperacion: { contains: "producci", mode: "insensitive" },
      pedido: { estado: { not: "Borrador" }, ...pedidosVisibles(session) },
    };
    if (fechaInicio || fechaFin) {
      const startStr = fechaInicio
        ? `${fechaInicio}T00:00:00-05:00`
        : "1970-01-01T00:00:00-05:00";
      const endStr = fechaFin
        ? `${fechaFin}T23:59:59.999-05:00`
        : "2099-12-31T23:59:59.999-05:00";
      whereBase.createdAt = { gte: new Date(startStr), lte: new Date(endStr) };
    }
    let estadosCat: any[] = [];
    try {
      estadosCat = await prisma.estadoProduccion.findMany({
        where: { activo: true },
      });
    } catch (e) {
      console.error("Error cargando estados:", e);
    }

    let usuariosBrutos: any[] = [];
    try {
      usuariosBrutos = await prisma.usuario.findMany({
        where: { activo: true, bloqueado: false },
        include: { rol: true },
      });
    } catch (e) {
      console.error("Error cargando usuarios:", e);
    }

    let prendasEnTaller: any[] = [];
    try {
      prendasEnTaller = await prisma.detallePedido.findMany({
        where: whereBase,
        include: {
          pedido: {
            include: {
              institucion: { select: { id: true, nombre: true } },
              usuario: { select: { id: true, nombre: true } },
              operarioAsignado: { select: { id: true, nombre: true } },
            },
          },
          operarioAsignado: { select: { id: true, nombre: true } },
          cambiosProduccion: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      });
    } catch (e) {
      console.error("Error cargando prendas:", e);
    }

    const usuariosOperarios = usuariosBrutos
      .map((u: any) => {
        const nombreDelRol =
          u.rol?.nombre || u.rol?.name || String(u.rolId || "Desconocido");
        return {
          id: u.id,
          nombre: u.nombre || "Sin Nombre",
          rol: nombreDelRol,
        };
      })
      .filter((u: any) => !u.rol.toLowerCase().includes("vendedor"));

    let kpis = {
      ordenesProceso: 0,
      prendasProduccion: 0,
      prendasDia: 0,
      vencidos: 0,
    };
    const mapaPedidosTaller = new Map();

    prendasEnTaller.forEach((det: any) => {
      const ped = det.pedido;
      const instId = ped.institucionId;
      const grupoKey = idGrupo(ped, "TEXTIL");
      const estTaller = det.estadoProduccion || "Planificacion";
      const fUpdatedAt = new Date(det.updatedAt);
      const fConfeccion = det.fechaEstimadaConfeccion
        ? new Date(det.fechaEstimadaConfeccion)
        : null;
      const esVencido =
        fConfeccion !== null &&
        fConfeccion < hoy &&
        !estTaller.toLowerCase().includes("terminad");

      kpis.prendasProduccion += det.cantidad;
      if (esVencido) kpis.vencidos += det.cantidad;
      if (
        (estTaller.includes("Preparacion") ||
          estTaller.includes("Terminad") ||
          estTaller.includes("empaque")) &&
        fUpdatedAt >= hoy &&
        fUpdatedAt <= finHoy
      ) {
        kpis.prendasDia += det.cantidad;
      }
      if (!mapaPedidosTaller.has(grupoKey)) {
        mapaPedidosTaller.set(grupoKey, {
          id: grupoKey,
          institucionId: instId,
          institucionNombre: ped.institucion?.nombre || "Sin Escuela",
          codigoOP: `PED-${ped.id.slice(0, 6).toUpperCase()}`,
          vendedorNombre: ped.usuario?.nombre || "Sistema",
          fechaInicioTexto: new Date(ped.createdAt).toLocaleDateString(
            "es-EC",
            { timeZone: "America/Guayaquil" },
          ),
          fechaCompromisoTexto: fConfeccion
            ? fConfeccion.toLocaleDateString("es-EC", { timeZone: "UTC" })
            : "Sin Asignar",
          fechaRequeridaTexto: ped.fechaRequerida
            ? new Date(ped.fechaRequerida).toLocaleDateString("es-EC", {
                timeZone: "UTC",
              })
            : null,
          esAtrasado: esVencido,
          paquetesCantidad: 0,
          totalPrendas: 0,
          estadoActual: estTaller,
          estadosArray: new Set(),
          pedidosAsociados: new Map(),
        });
        kpis.ordenesProceso += 1;
      }

      const escuela = mapaPedidosTaller.get(grupoKey);
      escuela.totalPrendas += det.cantidad;
      escuela.estadosArray.add(estTaller);
      if (esVencido) escuela.esAtrasado = true;

      if (!escuela.pedidosAsociados.has(ped.id)) {
        escuela.pedidosAsociados.set(ped.id, {
          id: ped.id,
          numContrato: ped.numContrato || "S/N",
          nombreCliente: ped.nombreCliente || "Sin Cliente",
          fechaRequerida: ped.fechaRequerida,
          operarioAsignado: ped.operarioAsignado,
          operarioAsignadoId: ped.operarioAsignadoId,
          detalles: [],
        });
        escuela.paquetesCantidad += 1;
      }

      const contrato = escuela.pedidosAsociados.get(ped.id);
      contrato.detalles.push(det);
    });

    const tablaRes = Array.from(mapaPedidosTaller.values()).map((e) => ({
      ...e,
      estadosArray: Array.from(e.estadosArray),
      pedidosAsociados: Array.from(e.pedidosAsociados.values()),
    }));

    return NextResponse.json({
      currentUser,
      kpis,
      catalogos: { estados: estadosCat, operarios: usuariosOperarios },
      tabla: tablaRes,
    });
  } catch (error) {
    console.error("Error Produccion GET:", error);
    return NextResponse.json(
      { error: "Error al consultar producción" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "produccion:ver")) return forbiddenResponse();
    const body = await request.json();
    const { modo, id, institucionId, prendaIds, estado, operarioAsignadoId } =
      body;
    if (
      await tocaPedidosAjenos(session, {
        prendas: [id, prendaIds],
        grupo: leerIdGrupo(institucionId),
      })
    )
      return NextResponse.json(
        { error: "Este pedido es de otro vendedor." },
        { status: 403 },
      );
    if (modo === "masivo_empaque") {
      const grupo = leerIdGrupo(institucionId);
      if (!grupo)
        return NextResponse.json(
          { error: "Actualiza la página y vuelve a intentar." },
          { status: 400 },
        );
      const frStr = grupo.fecha;
      const whereClause: any = {
        guiaDespachoId: null,
        pedido: {
          institucionId: grupo.institucionId,
          usuarioId: grupo.usuarioId,
        },
        estadoOperacion: { contains: "producci", mode: "insensitive" },
      };

      if (frStr !== "sin-fecha") {
        const startOfDay = new Date(`${frStr}T00:00:00.000Z`);
        const endOfDay = new Date(`${frStr}T23:59:59.999Z`);
        whereClause.pedido.fechaRequerida = { gte: startOfDay, lte: endOfDay };
      } else {
        whereClause.pedido.fechaRequerida = null;
      }
      const prendasEscuela = await prisma.detallePedido.findMany({
        where: whereClause,
      });
      await prisma.detallePedido.updateMany({
        where: { id: { in: prendasEscuela.map((p: any) => p.id) } },
        data: { estadoOperacion: "en empaque", estadoProduccion: "Terminado" },
      });
      await avisarIngresoEmpaque(prendasEscuela.map((p) => p.id));
      return NextResponse.json({ success: true });
    }
    if (modo === "individual_empaque") {
      const resultado = await prisma.detallePedido.updateMany({
        where: { id, guiaDespachoId: null, recibidoPorVendedor: false },
        data: { estadoOperacion: "en empaque", estadoProduccion: "Terminado" },
      });
      if (!resultado.count)
        return NextResponse.json(
          {
            error: "La prenda tiene un despacho activo. Anula primero su guía.",
          },
          { status: 409 },
        );
      await avisarIngresoEmpaque([id]);
      return NextResponse.json({ success: true });
    }
    if (prendaIds && prendaIds.length > 0) {
      if (
        await prisma.detallePedido.count({
          where: { id: { in: prendaIds }, guiaDespachoId: { not: null } },
        })
      )
        return NextResponse.json(
          { error: "Hay prendas con guía activa. Anula primero su despacho." },
          { status: 409 },
        );
      const updateData: any = {};
      if (estado) updateData.estadoProduccion = estado;

      const esAdmin = hasPermission(session, "produccion:asignar");

      if (esAdmin) {
        if (operarioAsignadoId) {
          const operario = await prisma.usuario.findFirst({
            where: { id: operarioAsignadoId, activo: true, bloqueado: false },
            select: { id: true },
          });
          if (!operario)
            return NextResponse.json(
              { error: "Selecciona un operario activo" },
              { status: 400 },
            );
          updateData.operarioAsignadoId = operarioAsignadoId;
        }
      } else if (operarioAsignadoId) {
        return NextResponse.json(
          {
            error: "Solo Administración puede cambiar el operario responsable",
          },
          { status: 403 },
        );
      }

      await prisma.detallePedido.updateMany({
        where: {
          id: { in: prendaIds },
          estadoOperacion: { contains: "producci", mode: "insensitive" },
          guiaDespachoId: null,
          recibidoPorVendedor: false,
        },
        data: updateData,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { error: "Comando no reconocido." },
      { status: 400 },
    );
  } catch (error) {
    console.error("Error Produccion PUT:", error);
    return NextResponse.json(
      { error: "Error al actualizar producción" },
      { status: 500 },
    );
  }
}
