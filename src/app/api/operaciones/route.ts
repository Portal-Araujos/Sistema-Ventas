import { getJwtSecret } from "@/lib/jwt";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarPushNotificaciones } from "@/lib/push";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import {
  getApiSession,
  hasPermission,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("session_token")?.value;
    if (!token)
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const { payload } = await jwtVerify(token, getJwtSecret());
    const userIdLogueado = String(payload.id);
    const configBodegas = await prisma.configuracionSeguridad.findFirst();
    const encargadoTextil = configBodegas?.encargadoBodegaTextilId;
    const encargadoElectro = configBodegas?.encargadoBodegaElectroId;
    const { searchParams } = new URL(request.url);
    const estadoFiltro = searchParams.get("estado") || "TODOS";
    const fechaInicio = searchParams.get("fechaInicio");
    const fechaFin = searchParams.get("fechaFin");

    const hoy = new Date(
      new Date().toLocaleString("en-US", { timeZone: "America/Guayaquil" }),
    );
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy);
    finHoy.setHours(23, 59, 59, 999);

    const whereBase: any = {
      pedido: { estado: { not: "Borrador" } },
      estadoOperacion: { not: "Entregado" },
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
    if (userIdLogueado === encargadoElectro) {
      whereBase.bordado = "ELECTRO";
    } else if (userIdLogueado === encargadoTextil) {
      whereBase.OR = [
        { bordado: { not: "ELECTRO" } },
        { bordado: null },
        { bordado: "" },
      ];
    }

    if (fechaInicio || fechaFin) {
      const startStr = fechaInicio
        ? `${fechaInicio}T00:00:00-05:00`
        : "1970-01-01T00:00:00-05:00";
      const endStr = fechaFin
        ? `${fechaFin}T23:59:59.999-05:00`
        : "2099-12-31T23:59:59.999-05:00";
      whereBase.createdAt = { gte: new Date(startStr), lte: new Date(endStr) };
    }

    const [estadosCatalogo, todosLosDetalles, pedidosMaestros] =
      await Promise.all([
        prisma.estadoOperacion.findMany({ where: { activo: true } }),
        prisma.detallePedido.findMany({
          where: whereBase,
          include: {
            pedido: {
              include: {
                institucion: { select: { id: true, nombre: true } },
                usuario: { select: { id: true, nombre: true } },
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.pedido.findMany({
          where: { estado: { not: "Borrador" } },
          select: { id: true, institucionId: true, fechaRequerida: true },
          orderBy: { createdAt: "asc" },
        }),
      ]);

    let kpis = {
      enRevision: 0,
      enProduccion: 0,
      enEmpaque: 0,
      listosDespacho: 0,
      despachosHoy: 0,
      totalPendientes: 0,
      atrasados: 0,
    };

    const mapaEscuelas = new Map();

    todosLosDetalles.forEach((det: any) => {
      const ped = det.pedido;
      const instId = ped.institucionId;
      const fr = ped.fechaRequerida
        ? new Date(ped.fechaRequerida).toISOString().split("T")[0]
        : "sin-fecha";
      const grupoKey = `${instId}_${fr}`;
      const estPrenda = det.estadoOperacion || "Pendiente en revision";
      const fConfeccion = det.fechaEstimadaConfeccion
        ? new Date(det.fechaEstimadaConfeccion)
        : null;
      const fUpdatedAt = new Date(det.updatedAt);
      const esAtrasado =
        fConfeccion !== null && fConfeccion < hoy && estPrenda !== "Despacho";
      if (estPrenda === "Pendiente en revision")
        kpis.enRevision += det.cantidad;
      if (estPrenda === "En produccion") kpis.enProduccion += det.cantidad;
      if (estPrenda === "en empaque") kpis.enEmpaque += det.cantidad;
      if (estPrenda === "Listos para el despacho")
        kpis.listosDespacho += det.cantidad;
      if (estPrenda !== "Despacho") {
        kpis.totalPendientes += det.cantidad;
        if (esAtrasado) kpis.atrasados += det.cantidad;
      }
      if (
        estPrenda === "Despacho" &&
        fUpdatedAt >= hoy &&
        fUpdatedAt <= finHoy
      ) {
        kpis.despachosHoy += det.cantidad;
      }
      let cumpleFiltro = true;
      if (estadoFiltro !== "TODOS") {
        if (estadoFiltro === "PENDIENTES")
          cumpleFiltro = estPrenda !== "Despacho";
        else if (estadoFiltro === "ATRASADOS") cumpleFiltro = esAtrasado;
        else if (estadoFiltro === "HOY")
          cumpleFiltro =
            estPrenda === "Despacho" &&
            fUpdatedAt >= hoy &&
            fUpdatedAt <= finHoy;
        else cumpleFiltro = estPrenda === estadoFiltro;
      }
      if (!cumpleFiltro) return;
      if (!mapaEscuelas.has(grupoKey)) {
        // 🔥 MAGIA: Buscamos el ID del contrato más viejo de esta escuela y fecha
        const pedidoBase = pedidosMaestros.find((pm: any) => {
          const frPm = pm.fechaRequerida
            ? new Date(pm.fechaRequerida).toISOString().split("T")[0]
            : "sin-fecha";
          return pm.institucionId === instId && frPm === fr;
        });
        const idMaestro = pedidoBase ? pedidoBase.id : ped.id;

        mapaEscuelas.set(grupoKey, {
          id: grupoKey,
          institucionId: instId,
          institucionNombre: ped.institucion?.nombre || "Sin Escuela",
          codigoPedido: `PED-${idMaestro.slice(0, 6).toUpperCase()}`, // 🔥 CÓDIGO ÚNICO E INMUTABLE
          vendedorNombre: ped.usuario?.nombre || "Sistema",
          fechaIngresoTexto: new Date(ped.createdAt).toLocaleDateString(
            "es-EC",
            { timeZone: "America/Guayaquil" },
          ),
          fechaRequeridaTexto: ped.fechaRequerida
            ? new Date(ped.fechaRequerida).toLocaleDateString("es-EC", {
                timeZone: "UTC",
              })
            : "No asignada",
          esAtrasado: false,
          paquetesCantidad: 0,
          totalPrendas: 0,
          estadosUnicosEscuela: new Set(),
          fechaEstimadaConfeccionGlobal: fConfeccion,
          pedidosAsociados: new Map(),
        });
      }
      const escuela = mapaEscuelas.get(grupoKey);
      if (esAtrasado) escuela.esAtrasado = true;
      if (fConfeccion) {
        if (
          !escuela.fechaEstimadaConfeccionGlobal ||
          fConfeccion < escuela.fechaEstimadaConfeccionGlobal
        ) {
          escuela.fechaEstimadaConfeccionGlobal = fConfeccion;
        }
      }
      escuela.estadosUnicosEscuela.add(estPrenda);
      if (!escuela.pedidosAsociados.has(ped.id)) {
        escuela.pedidosAsociados.set(ped.id, {
          id: ped.id,
          numContrato: ped.numContrato || "S/N",
          nombreCliente: ped.nombreCliente || "Sin Cliente",
          estado: ped.estado,
          fechaRequerida: ped.fechaRequerida,
          motivoCambioFecha: ped.motivoCambioFecha,
          estadosUnicosContrato: new Set(),
          detalles: [],
        });
        escuela.paquetesCantidad += 1;
      }
      const contrato = escuela.pedidosAsociados.get(ped.id);
      contrato.estadosUnicosContrato.add(estPrenda);
      contrato.detalles.push({
        ...det,
        estadoOperacion: estPrenda,
        fechaEstimadaConfeccionTexto: fConfeccion
          ? fConfeccion.toLocaleDateString("es-EC", { timeZone: "UTC" })
          : "Sin Asignar",
      });
    });

    const tablaRes = Array.from(mapaEscuelas.values()).map((e) => ({
      ...e,
      estadoActual:
        e.estadosUnicosEscuela.size > 1
          ? "Varios Estados"
          : Array.from(e.estadosUnicosEscuela)[0],
      fechaEstimadaConfeccionTexto: e.fechaEstimadaConfeccionGlobal
        ? e.fechaEstimadaConfeccionGlobal.toLocaleDateString("es-EC", {
            timeZone: "UTC",
          })
        : "Sin Asignar",
      pedidosAsociados: Array.from(e.pedidosAsociados.values()).map(
        (c: any) => ({
          ...c,
          estadoGlobalContrato:
            c.estadosUnicosContrato.size > 1
              ? "Varios Estados"
              : Array.from(c.estadosUnicosContrato)[0],
        }),
      ),
    }));
    return NextResponse.json({
      kpis,
      catalogos: { estados: estadosCatalogo },
      tabla: tablaRes,
    });
  } catch (error) {
    console.error("Error Operaciones GET:", error);
    return NextResponse.json(
      { error: "Error al consultar operaciones" },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "operaciones:ver")) return forbiddenResponse();
    const body = await request.json();
    const { modo } = body;
    if (modo === "cambiar_fecha_requerida") {
      const { pedidoIds, nuevaFecha, motivo } = body;

      if (!motivo || motivo.trim().length < 10) {
        return NextResponse.json(
          { error: "La justificación es obligatoria (Mínimo 10 letras)." },
          { status: 400 },
        );
      }

      if (!Array.isArray(pedidoIds) || pedidoIds.length === 0) {
        return NextResponse.json(
          { error: "No hay pedidos para actualizar." },
          { status: 400 },
        );
      }

      const fechaLimpia = nuevaFecha.split("T")[0];
      await prisma.pedido.updateMany({
        where: { id: { in: pedidoIds } },
        data: {
          fechaRequerida: new Date(`${fechaLimpia}T12:00:00Z`),
          motivoCambioFecha: motivo.trim(),
        },
      });

      return NextResponse.json({
        success: true,
        message: "Fechas de entrega reprogramadas masivamente.",
      });
    }
    if (modo === "asignacion_stock") {
      const { institucionId, stockAsignado, fechaEstimadaConfeccion } = body;
      const realInstId = institucionId.split("_")[0];
      const frStr = institucionId.includes("_")
        ? institucionId.split("_")[1]
        : null;
      let fechaParseada = null;
      if (fechaEstimadaConfeccion) {
        const fechaLimpia = fechaEstimadaConfeccion.split("T")[0];
        fechaParseada = new Date(`${fechaLimpia}T12:00:00Z`);
      }
      const whereClause: any = {
        pedido: { institucionId: realInstId },
        estadoOperacion: "Pendiente en revision",
        guiaDespachoId: null,
      };
      if (frStr && frStr !== "sin-fecha") {
        const startOfDay = new Date(`${frStr}T00:00:00.000Z`);
        const endOfDay = new Date(`${frStr}T23:59:59.999Z`);
        whereClause.pedido.fechaRequerida = { gte: startOfDay, lte: endOfDay };
      } else if (frStr === "sin-fecha") {
        whereClause.pedido.fechaRequerida = null;
      }
      const prendasPendientes = await prisma.detallePedido.findMany({
        where: whereClause,
        orderBy: { pedidoId: "asc" },
      });
      const personalizadas: any[] = [];
      const genericasPorContrato = new Map();
      const distribucion = new Map<
        string,
        { produccion: number; despacho: number }
      >();
      const registrarDistribucion = (
        pedidoId: string,
        produccion: number,
        despacho: number,
      ) => {
        const resumen = distribucion.get(pedidoId) || {
          produccion: 0,
          despacho: 0,
        };
        resumen.produccion += produccion;
        resumen.despacho += despacho;
        distribucion.set(pedidoId, resumen);
      };
      for (const p of prendasPendientes) {
        const esPersonalizado = p.observacion && p.observacion.trim() !== "";
        if (esPersonalizado) {
          personalizadas.push(p);
        } else {
          if (!genericasPorContrato.has(p.pedidoId)) {
            genericasPorContrato.set(p.pedidoId, {
              pedidoId: p.pedidoId,
              totalPrendas: 0,
              items: [],
            });
          }
          const grupo = genericasPorContrato.get(p.pedidoId);
          grupo.totalPrendas += p.cantidad;
          grupo.items.push(p);
        }
      }
      const dataProduccion: any = {
        estadoOperacion: "En produccion",
        estadoProduccion: "Planificacion",
      };
      if (fechaParseada) dataProduccion.fechaEstimadaConfeccion = fechaParseada;
      for (const p of personalizadas) {
        await prisma.detallePedido.update({
          where: { id: p.id },
          data: dataProduccion,
        });
        registrarDistribucion(p.pedidoId, p.cantidad, 0);
      }
      const contratosOrdenados = Array.from(genericasPorContrato.values()).sort(
        (a, b) => a.totalPrendas - b.totalPrendas,
      );
      for (const contrato of contratosOrdenados) {
        for (const prenda of contrato.items) {
          // 🔥 CORRECCIÓN: IGUALAMOS LA LLAVE EXACTA DE 7 DATOS DEL FRONTEND 🔥
          const sku = prenda.skuCodigo || "S/N";
          const ropa = prenda.tipoRopa || "Prenda";
          const color = prenda.color || "-";
          const talla = prenda.talla || "-";
          const genero = prenda.genero || "-";
          const observacion = prenda.observacion || "-";
          const bordado = prenda.bordado || "-";
          const key = `${sku}|${ropa}|${color}|${talla}|${genero}|${observacion}|${bordado}`;

          // Ahora sí encontrará el número que escribiste en pantalla
          let stockDisponible = stockAsignado[key]
            ? parseInt(stockAsignado[key])
            : 0;

          if (stockDisponible >= prenda.cantidad) {
            await prisma.detallePedido.update({
              where: { id: prenda.id },
              data: {
                estadoOperacion: "Despacho",
                estadoProduccion: "Terminado",
              },
            });
            stockAsignado[key] -= prenda.cantidad;
            registrarDistribucion(prenda.pedidoId, 0, prenda.cantidad);
          } else if (stockDisponible > 0 && stockDisponible < prenda.cantidad) {
            const faltante = prenda.cantidad - stockDisponible;

            await prisma.detallePedido.update({
              where: { id: prenda.id },
              data: {
                cantidad: stockDisponible,
                estadoOperacion: "Despacho",
                estadoProduccion: "Terminado",
              },
            });
            const dataCreate: any = {
              pedidoId: prenda.pedidoId,
              skuCodigo: prenda.skuCodigo,
              tipoRopa: prenda.tipoRopa,
              color: prenda.color,
              genero: prenda.genero,
              talla: prenda.talla,
              cantidad: faltante,
              bordado: prenda.bordado,
              observacion: prenda.observacion,
              operarioAsignadoId: prenda.operarioAsignadoId,
              estadoOperacion: "En produccion",
              estadoProduccion: "Planificacion",
            };
            if (fechaParseada)
              dataCreate.fechaEstimadaConfeccion = fechaParseada;
            await prisma.detallePedido.create({ data: dataCreate });
            registrarDistribucion(prenda.pedidoId, faltante, stockDisponible);
            stockAsignado[key] = 0;
          } else {
            await prisma.detallePedido.update({
              where: { id: prenda.id },
              data: dataProduccion,
            });
            registrarDistribucion(prenda.pedidoId, prenda.cantidad, 0);
          }
        }
      }
      // 🔥 GATILLO AUTOMÁTICO: AVISAR A TALLER Y VENDEDOR 🔥
      if (prendasPendientes.length > 0) {
        const idPedidoReal = prendasPendientes[0].pedidoId;
        const pedidoBase = await prisma.pedido.findUnique({
          where: { id: idPedidoReal },
        });

        if (pedidoBase) {
          const codigoOP = `PED-${idPedidoReal.slice(0, 6).toUpperCase()}`;
          // 1. Avisar a Producción (Taller)
          const avisoProduccion = [...distribucion.values()].some(
            (d) => d.produccion > 0,
          )
            ? await prisma.notificacion.create({
                data: {
                  titulo: "✂️ Nuevos Cortes Asignados",
                  mensaje: `Operaciones ha enviado prendas a confección para el pedido ${codigoOP}.`,
                  tipoModulo: "PRODUCCION",
                  urlDestino: `/produccion?pedidoId=${codigoOP}`,
                  rolDestino: "produccion", // Asegúrate de que este sea el nombre del rol o permiso de tu taller
                },
              })
            : null;
          const pedidos = await prisma.pedido.findMany({
            where: { id: { in: [...distribucion.keys()] } },
            select: { id: true, usuarioId: true, numContrato: true },
          });
          const avisos = await prisma.notificacion.createManyAndReturn({
            data: pedidos.map((pedido) => {
              const resumen = distribucion.get(pedido.id)!;
              return {
                titulo: "Stock distribuido",
                mensaje: `Contrato ${pedido.numContrato || "sin número"}: ${resumen.produccion} prenda(s) a producción y ${resumen.despacho} disponible(s) para despacho.`,
                tipoModulo: "PEDIDOS",
                urlDestino: "/pedidos",
                usuarioDestinoId: pedido.usuarioId,
              };
            }),
            select: { id: true },
          });
          await enviarPushNotificaciones([
            ...(avisoProduccion ? [avisoProduccion.id] : []),
            ...avisos.map((aviso) => aviso.id),
          ]);
        }
      }

      return NextResponse.json({
        success: true,
        message: "Balance procesado exitosamente.",
      });
    }
    const {
      prendaIds,
      nuevoEstado,
      fechaEstimadaConfeccion,
      observacionOperaciones,
    } = body;

    if (!Array.isArray(prendaIds) || prendaIds.length === 0) {
      return NextResponse.json(
        { error: "Debe seleccionar al menos una prenda." },
        { status: 400 },
      );
    }
    const updateData: any = {};
    if (nuevoEstado) updateData.estadoOperacion = nuevoEstado;

    if (fechaEstimadaConfeccion) {
      const fechaLimpia = fechaEstimadaConfeccion.split("T")[0];
      updateData.fechaEstimadaConfeccion = new Date(`${fechaLimpia}T12:00:00Z`);
    }
    if (observacionOperaciones !== undefined)
      updateData.observacionOperaciones = observacionOperaciones;

    const actualizado = await prisma.$transaction(
      async (tx) => {
        if (nuevoEstado && !["Despacho", "Entregado"].includes(nuevoEstado)) {
          const conGuia = await tx.detallePedido.count({
            where: { id: { in: prendaIds }, guiaDespachoId: { not: null } },
          });
          if (conGuia) return false;
        }
        await tx.detallePedido.updateMany({
          where: { id: { in: prendaIds } },
          data: updateData,
        });
        return true;
      },
      { isolationLevel: "Serializable" },
    );
    if (!actualizado)
      return NextResponse.json(
        {
          error:
            "Hay prendas con guía de despacho activa. Anula primero el despacho desde Historial de Despachos.",
        },
        { status: 409 },
      );

    return NextResponse.json({
      success: true,
      message: "Estado actualizado correctamente.",
    });
  } catch (error) {
    console.error("Error Operaciones PUT:", error);
    return NextResponse.json(
      { error: "Error al actualizar operaciones" },
      { status: 500 },
    );
  }
}
