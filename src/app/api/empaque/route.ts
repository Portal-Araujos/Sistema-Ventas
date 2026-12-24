import { getJwtSecret } from "@/lib/jwt";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarPushNotificaciones } from "@/lib/push";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import {
  BODEGAS,
  bodegaDe,
  bodegaDelUsuario,
  entregadoEnVenta,
  filtroBodega,
  idGrupo,
  mismoGrupo,
} from "@/lib/bodegas";
import { pedidosVisibles, tocaPedidosAjenos } from "@/lib/solo-propios";

const ESTADOS_EN_DESPACHO = [
  "en empaque",
  "En empaque",
  "Listos para el despacho",
  "Despacho",
];

class DespachoError extends Error {}

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("session_token")?.value;
    if (!token)
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { payload } = await jwtVerify(token, getJwtSecret());
    const currentUser = {
      id: payload.id,
      nombre: payload.nombre,
      rol: payload.rol,
    };
    const { searchParams } = new URL(request.url);
    const fechaInicio = searchParams.get("fechaInicio");
    const fechaFin = searchParams.get("fechaFin");
    const bodegaPropia = await bodegaDelUsuario(String(payload.id));
    const soloMiBodega = bodegaPropia ? filtroBodega(bodegaPropia) : {};
    const whereCondition: any = {
      ...pedidosVisibles(currentUser),
      estado: { not: "Borrador" },
      detalles: {
        some: {
          ...soloMiBodega,
          estadoOperacion: { in: ESTADOS_EN_DESPACHO },
        },
      },
    };
    if (fechaInicio && fechaFin) {
      whereCondition.updatedAt = {
        gte: new Date(`${fechaInicio}T00:00:00-05:00`),
        lte: new Date(`${fechaFin}T23:59:59.999-05:00`),
      };
    }
    const [pedidos, pedidosMaestros] = await Promise.all([
      prisma.pedido.findMany({
        where: whereCondition,
        include: {
          institucion: { select: { id: true, nombre: true } },
          usuario: { select: { id: true, nombre: true } },
          detalles: { where: soloMiBodega },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.pedido.findMany({
        where: { estado: { not: "Borrador" } },
        select: {
          id: true,
          institucionId: true,
          usuarioId: true,
          fechaRequerida: true,
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const mapaGrupos = new Map();
    // Cada bodega despacha por separado y lo entregado en la venta ya no se despacha.
    const pedidosPorBodega = pedidos.flatMap((ped) =>
      BODEGAS.map((bodega) => ({
        ...ped,
        bodega,
        detalles: ped.detalles.filter(
          (d) => bodegaDe(d) === bodega && !entregadoEnVenta(d),
        ),
      })).filter((p) =>
        p.detalles.some((d) => ESTADOS_EN_DESPACHO.includes(d.estadoOperacion)),
      ),
    );
    for (const ped of pedidosPorBodega) {
      const instId = ped.institucionId;
      const grupoKey = idGrupo(ped, ped.bodega);
      let contratoExtraido = ped.numContrato
        ? String(ped.numContrato).trim()
        : "S/N";

      if (!mapaGrupos.has(grupoKey)) {
        // 🔥 MAGIA: Buscamos el ID del contrato más viejo del mismo vendedor
        const pedidoBase = pedidosMaestros.find((pm) => mismoGrupo(pm, ped));
        const idMaestro = pedidoBase ? pedidoBase.id : ped.id;

        mapaGrupos.set(grupoKey, {
          id: grupoKey,
          bodega: ped.bodega,
          institucionId: instId,
          codigoOP: `PED-${idMaestro.slice(0, 6).toUpperCase()}`, // 🔥 CÓDIGO ÚNICO E INMUTABLE
          institucionNombre: ped.institucion?.nombre || "Sin Escuela",
          vendedorNombre: ped.usuario?.nombre || "Vendedor",
          paquetesCantidad: 0,
          totalPrendasEscuela: 0,
          despachadasHistoricasEscuela: 0,
          saldoPendienteEscuela: 0,
          preparadasSinDespacharEscuela: 0,
          fechaRequeridaDate: null,
          pedidosAsociados: [],
        });
      }
      const grupo = mapaGrupos.get(grupoKey);
      if (ped.fechaRequerida) {
        const pedReqDate = new Date(ped.fechaRequerida);
        if (
          !grupo.fechaRequeridaDate ||
          pedReqDate < grupo.fechaRequeridaDate
        ) {
          grupo.fechaRequeridaDate = pedReqDate;
        }
      }
      const totalContratoReal = ped.detalles.reduce(
        (acc: number, item: any) => acc + (item.cantidad || 1),
        0,
      );
      const despachadasHistoricas = ped.detalles
        .filter((d: any) => d.guiaDespachoId !== null)
        .reduce((acc: number, item: any) => acc + (item.cantidad || 1), 0);
      const preparadasSinDespachar = ped.detalles
        .filter(
          (d: any) =>
            d.estadoEmpaque === "Preparado" && d.guiaDespachoId === null,
        )
        .reduce((acc: number, item: any) => acc + (item.cantidad || 1), 0);
      grupo.totalPrendasEscuela += totalContratoReal;
      grupo.despachadasHistoricasEscuela += despachadasHistoricas;
      grupo.saldoPendienteEscuela += totalContratoReal - despachadasHistoricas;
      grupo.preparadasSinDespacharEscuela += preparadasSinDespachar;
      grupo.pedidosAsociados.push({
        id: ped.id,
        numContrato: contratoExtraido,
        nombreCliente: ped.nombreCliente || "Sin Cliente",
        estado: ped.estado,
        responsableEmpaque: ped.responsableEmpaque || "Sin Asignar",
        fechaInicioEmpaque: ped.fechaInicioEmpaque,
        fechaFinEmpaque: ped.fechaFinEmpaque,
        totalPrendasContrato: totalContratoReal,
        despachadasHistoricasContrato: despachadasHistoricas,
        saldoPendienteContrato: totalContratoReal - despachadasHistoricas,
        preparadasSinDespacharContrato: preparadasSinDespachar,
        detalles: ped.detalles,
        detallesCompletos: ped.detalles,
      });
      grupo.paquetesCantidad += 1;
    }
    const kpis = { pendientes: 0, enPreparacion: 0, completados: 0 };
    const tabla = Array.from(mapaGrupos.values()).map((g) => {
      const procesadasTotal =
        g.preparadasSinDespacharEscuela + g.despachadasHistoricasEscuela;
      const avanceGlobal =
        g.totalPrendasEscuela > 0
          ? Math.round((procesadasTotal / g.totalPrendasEscuela) * 100)
          : 0;
      let estadoGlobal = "Pendiente";
      if (avanceGlobal === 0) {
        estadoGlobal = "Pendiente";
        kpis.pendientes++;
      } else if (avanceGlobal > 0 && avanceGlobal < 100) {
        estadoGlobal = "En Preparación";
        kpis.enPreparacion++;
      } else if (avanceGlobal === 100) {
        estadoGlobal = "Completado";
        kpis.completados++;
      }
      let fechaRequeridaTexto = "No asignada";
      let esAtrasado = false;
      if (g.fechaRequeridaDate) {
        const isoString = g.fechaRequeridaDate.toISOString();
        const [yyyy, mm, dd] = isoString.split("T")[0].split("-");
        fechaRequeridaTexto = `${dd}/${mm}/${yyyy}`;
        const reqDateLocal = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
        const hoyLocal = new Date();
        hoyLocal.setHours(0, 0, 0, 0);
        esAtrasado = reqDateLocal < hoyLocal;
      }
      const { fechaRequeridaDate, ...restoGrupo } = g;
      return {
        ...restoGrupo,
        avanceGlobal,
        estadoGlobal,
        fechaRequeridaTexto,
        esAtrasado,
      };
    });

    return NextResponse.json({ currentUser, kpis, tabla });
  } catch (error) {
    return NextResponse.json({ error: "Error" }, { status: 500 });
  }
}
export async function PUT(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("session_token")?.value;
    let responsableDefecto = "Bodega";
    let usuarioId = "";
    let usuarioRol = "";
    let bodegaPropia: Awaited<ReturnType<typeof bodegaDelUsuario>> = null;
    if (token) {
      try {
        const { payload } = await jwtVerify(token, getJwtSecret());
        responsableDefecto = (payload.nombre as string) || "Bodega";
        usuarioId = String(payload.id);
        usuarioRol = String(payload.rol);
      } catch (e) {}
    }
    if (usuarioId) bodegaPropia = await bodegaDelUsuario(usuarioId);
    const body = await request.json();
    const {
      modo,
      pedidoId,
      responsableEmpaque,
      detallesUpdates,
      institucionId,
      codigoGuia,
      prendasIds,
    } = body;
    if (
      await tocaPedidosAjenos(
        { id: usuarioId, rol: usuarioRol },
        {
          pedidos: [pedidoId],
          prendas: [
            prendasIds,
            Array.isArray(detallesUpdates)
              ? detallesUpdates.map((d: any) => d?.id)
              : [],
          ],
        },
      )
    )
      return NextResponse.json(
        { error: "Este pedido es de otro vendedor." },
        { status: 403 },
      );
    if (modo === "generar_guia") {
      if (
        !Array.isArray(prendasIds) ||
        !prendasIds.length ||
        !String(codigoGuia ?? "").trim()
      )
        throw new DespachoError("Indica la guía y las prendas a despachar.");
      const ids: string[] = [...new Set<string>(prendasIds)];
      const nuevaGuia = await prisma.$transaction(
        async (tx) => {
          const prendas = await tx.detallePedido.findMany({
            where: { id: { in: ids } },
            select: {
              bordado: true,
              pedidoId: true,
              estadoOperacion: true,
              guiaDespachoId: true,
              pedido: { select: { institucionId: true, usuarioId: true } },
            },
          });
          if (
            prendas.length !== ids.length ||
            prendas.some(
              (p) =>
                p.guiaDespachoId ||
                entregadoEnVenta(p) ||
                p.pedido.institucionId !== institucionId,
            )
          )
            throw new DespachoError(
              "Algunas prendas ya fueron despachadas o entregadas. Actualiza la página.",
            );
          const bodegas = new Set(prendas.map(bodegaDe));
          if (bodegas.size > 1)
            throw new DespachoError(
              "Una guía no puede mezclar productos de Textil y Electro.",
            );
          if (new Set(prendas.map((p) => p.pedido.usuarioId)).size > 1)
            throw new DespachoError(
              "Una guía no puede mezclar pedidos de distintos vendedores.",
            );
          if (bodegaPropia && !bodegas.has(bodegaPropia))
            throw new DespachoError("Estos productos son de la otra bodega.");
          const guia = await tx.guiaDespacho.create({
            data: { codigoGuia, institucionId, responsable: responsableDefecto },
          });
          const despachadas = await tx.detallePedido.updateMany({
            where: { id: { in: ids }, guiaDespachoId: null },
            data: {
              estadoOperacion: "Despacho",
              estadoEmpaque: "Despachado",
              estadoProduccion: "Terminado",
              guiaDespachoId: guia.id,
            },
          });
          if (despachadas.count !== ids.length)
            throw new DespachoError(
              "Otra persona acaba de despachar estas prendas. Actualiza la página.",
            );
          for (const id of new Set(prendas.map((p) => p.pedidoId))) {
            const pendientes = await tx.detallePedido.count({
              where: {
                pedidoId: id,
                guiaDespachoId: null,
                estadoOperacion: { not: "Entregado" },
              },
            });
            if (!pendientes)
              await tx.pedido.update({
                where: { id },
                data: { estado: "Despachado", fechaFinEmpaque: new Date() },
              });
          }
          return guia;
        },
        { timeout: 30000 },
      );
      if (prendasIds.length > 0) {
        // Buscamos a quién le pertenece este pedido
        const detalleReferencia = await prisma.detallePedido.findFirst({
          where: { id: prendasIds[0] },
          include: { pedido: true },
        });

        if (detalleReferencia?.pedido) {
          const codigoOP = `PED-${detalleReferencia.pedido.id.slice(0, 6).toUpperCase()}`;
          const aviso = await prisma.notificacion.create({
            data: {
              titulo: "🚚 Guía de Despacho Generada",
              mensaje: `Bodega ha despachado prendas de tu pedido ${codigoOP}. Guía: ${codigoGuia}`,
              tipoModulo: "PEDIDOS",
              urlDestino: `/pedidos?pedidoId=${codigoOP}`,
              usuarioDestinoId: detalleReferencia.pedido.usuarioId, // Solo le avisa al dueño
            },
          });
          await enviarPushNotificaciones([aviso.id]);
        }
      }
      return NextResponse.json({ success: true, guia: nuevaGuia });
    }
    const promesasDetalles = detallesUpdates.map((d: any) =>
      prisma.detallePedido.update({
        where: { id: d.id },
        data: {
          estadoEmpaque: d.estadoEmpaque,
          estadoOperacion:
            d.estadoEmpaque === "Preparado"
              ? "Listos para el despacho"
              : "en empaque",
        },
      }),
    );
    await Promise.all(promesasDetalles);
    const pedidoActualizado = await prisma.pedido.findUnique({
      where: { id: pedidoId },
      include: { detalles: true },
    });
    const porDespachar = (pedidoActualizado?.detalles || []).filter(
      (d) => !entregadoEnVenta(d),
    );
    const totalDetalles = porDespachar.length;
    const completados = porDespachar.filter(
      (d) => d.estadoEmpaque === "Preparado" || d.guiaDespachoId !== null,
    ).length;
    let nuevoEstado = pedidoActualizado?.estado;
    let fechaFin = pedidoActualizado?.fechaFinEmpaque;

    if (completados === totalDetalles && totalDetalles > 0) {
      nuevoEstado = "Listos para el despacho";
    } else {
      nuevoEstado = "En empaque";
      fechaFin = null;
    }

    const resultadoFinal = await prisma.pedido.update({
      where: { id: pedidoId },
      data: {
        estado: nuevoEstado,
        responsableEmpaque: responsableEmpaque || responsableDefecto,
        fechaFinEmpaque: fechaFin,
      },
    });
    return NextResponse.json({ success: true, data: resultadoFinal });
  } catch (error) {
    if (error instanceof DespachoError)
      return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Error en Despacho:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
