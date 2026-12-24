import prisma from "@/lib/prisma";
import { hasPermission, type ApiSession } from "@/lib/api-auth";

/** Se evalua al consultar notificaciones; no requiere abrir la pantalla de billetes. */
export async function generarAvisosAuditoria(session: ApiSession) {
  const todos =
    session.rol !== "vendedor" &&
    [
      "ventas:validar",
      "ventas:validar_masivo",
      "billetes:ver",
      "billetes:revisar",
    ].some((p) => hasPermission(session, p));
  if (
    !todos &&
    session.rol !== "vendedor" &&
    !hasPermission(session, "ventas:crear")
  )
    return;
  const billetes = await prisma.billetePromocional.findMany({
    where: {
      estado: "PENDIENTE_FACTURACION",
      ventaId: { not: null },
      ...(!todos ? { vendedorActualId: session.id } : {}),
    },
    select: {
      ventaId: true,
      lote: { select: { campana: { select: { alertaAuditoriaHoras: true } } } },
      venta: { select: { numContrato: true } },
      movimientos: {
        where: { tipoMovimiento: "PENDIENTE_FACTURACION" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });
  const vencidos = new Map<string, string>();
  for (const billete of billetes) {
    const inicio = billete.movimientos[0]?.createdAt;
    if (
      billete.ventaId &&
      billete.venta &&
      inicio &&
      Date.now() - inicio.getTime() >=
        billete.lote.campana.alertaAuditoriaHoras * 3600000
    )
      vencidos.set(billete.ventaId, billete.venta.numContrato);
  }
  for (const [ventaId, contrato] of vencidos) {
    const url = `/ventas?billetesPendientes=${encodeURIComponent(ventaId)}`;
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`billetes:${session.id}:${ventaId}`}))`;
      const existe = await tx.notificacion.findFirst({
        where: {
          usuarioDestinoId: session.id,
          tipoModulo: "BILLETES",
          titulo: "Auditoria de billetes pendiente",
          urlDestino: url,
        },
        select: { id: true },
      });
      if (!existe)
        await tx.notificacion.create({
          data: {
            usuarioDestinoId: session.id,
            tipoModulo: "BILLETES",
            titulo: "Auditoria de billetes pendiente",
            mensaje: `El contrato ${contrato} tiene billetes pendientes de auditoria.`,
            urlDestino: url,
          },
        });
    });
  }
}
