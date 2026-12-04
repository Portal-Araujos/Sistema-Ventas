import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
export class ErrorCanje extends Error {}
type Entrada = {
  codigos: string[];
  persona: string;
  telefono: string;
  descripcion: string;
  novedad: string;
  skuId?: number | null;
  usuarioId: string;
};
export async function canjearBilletes({
  codigos,
  persona,
  telefono,
  descripcion,
  novedad,
  skuId,
  usuarioId,
}: Entrada) {
  const hoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const finHoy = new Date(`${hoy}T00:00:00.000Z`);
  return prisma.$transaction(async (tx) => {
    const billetes = await tx.billetePromocional.findMany({
      where: { codigo: { in: codigos } },
      orderBy: { codigo: "asc" },
      select: {
        id: true,
        codigo: true,
        estado: true,
        denominacion: true,
        fechaCaducidad: true,
      },
    });
    if (billetes.length !== codigos.length)
      throw new ErrorCanje("Uno o mas billetes no existen.");
    for (const billete of billetes) {
      if (billete.estado !== "ACTIVADO")
        throw new ErrorCanje(`${billete.codigo}: estado ${billete.estado}.`);
      if (billete.fechaCaducidad && billete.fechaCaducidad < finHoy)
        throw new ErrorCanje(`${billete.codigo}: billete caducado.`);
    }
    if (
      skuId != null &&
      !(await tx.catalogoSKU.findUnique({
        where: { id: skuId },
        select: { id: true },
      }))
    )
      throw new ErrorCanje("El producto seleccionado no existe.");
    const total = billetes.reduce((suma, b) => suma + b.denominacion, 0);
    const canje = await tx.canjeBillete.create({
      data: {
        personaReclama: persona,
        telefono,
        descripcionEntrega: descripcion || null,
        novedad: novedad || null,
        skuReferenciaId: skuId ?? null,
        totalCanjeado: new Prisma.Decimal(total),
        usuarioCajeroId: usuarioId,
      },
    });
    for (const billete of billetes) {
      const cambiado = await tx.billetePromocional.updateMany({
        where: {
          id: billete.id,
          estado: "ACTIVADO",
          OR: [{ fechaCaducidad: null }, { fechaCaducidad: { gte: finHoy } }],
        },
        data: { estado: "CANJEADO", canjeId: canje.id },
      });
      if (cambiado.count !== 1)
        throw new ErrorCanje(
          `${billete.codigo} ya no esta disponible para canje.`,
        );
      await tx.movimientoBillete.create({
        data: {
          billeteId: billete.id,
          tipoMovimiento: "CANJE",
          estadoAnterior: "ACTIVADO",
          estadoNuevo: "CANJEADO",
          ejecutadoPorId: usuarioId,
          novedad: novedad || null,
        },
      });
    }
    return { id: canje.id, total, cantidad: billetes.length };
  });
}
