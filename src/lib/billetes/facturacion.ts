import { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function activarBilletesDeVenta(
  tx: Tx,
  ventaId: string,
  usuarioId: string,
) {
  const venta = await tx.venta.findUnique({
    where: { id: ventaId },
    select: { numContrato: true, verificacionFact: true },
  });
  if (
    !venta ||
    !venta.verificacionFact?.trim() ||
    venta.verificacionFact.trim() !== venta.numContrato.trim()
  )
    return;
  const billetes = await tx.billetePromocional.findMany({
    where: { ventaId, estado: "PENDIENTE_FACTURACION" },
    orderBy: { codigo: "asc" },
    include: {
      lote: {
        select: {
          tipoCaducidad: true,
          fechaCaducidad: true,
          diasCaducidad: true,
        },
      },
    },
  });
  const ahora = new Date();
  const hoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
  for (const billete of billetes) {
    await tx.$queryRaw`SELECT id FROM billetes_lotes WHERE id = ${billete.loteId} FOR UPDATE`;
    const lote = await tx.loteBillete.findUniqueOrThrow({ where: { id: billete.loteId }, select: { tipoCaducidad: true, fechaCaducidad: true, diasCaducidad: true } });
    let fechaCaducidad: Date | null = null;
    if (lote.tipoCaducidad === "FECHA_FIJA")
      fechaCaducidad = lote.fechaCaducidad;
    if (lote.tipoCaducidad === "DIAS_DESDE_ACTIVACION") {
      if (!lote.diasCaducidad)
        throw new Error("Lote sin plazo de caducidad");
      fechaCaducidad = new Date(`${hoy}T00:00:00.000Z`);
      fechaCaducidad.setUTCDate(
        fechaCaducidad.getUTCDate() + lote.diasCaducidad,
      );
    }
    const actualizado = await tx.billetePromocional.updateMany({
      where: { id: billete.id, estado: "PENDIENTE_FACTURACION" },
      data: { estado: "ACTIVADO", fechaActivacion: ahora, fechaCaducidad },
    });
    if (actualizado.count !== 1)
      throw new Error("El estado de un billete cambio durante la auditoria");
    await tx.movimientoBillete.create({
      data: {
        billeteId: billete.id,
        tipoMovimiento: "ACTIVACION",
        estadoAnterior: "PENDIENTE_FACTURACION",
        estadoNuevo: "ACTIVADO",
        ejecutadoPorId: usuarioId,
      },
    });
  }
}
