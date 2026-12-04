import { Prisma } from "@prisma/client";

type SolicitudBilletes = { codigos: string[]; monto: number; montoBase: number };
export async function vincularBilletesEnVenta(
  tx: Prisma.TransactionClient,
  ventaId: string,
  vendedorId: string,
  solicitud: SolicitudBilletes,
  pedidoId?: string,
) {
  const { codigos, monto, montoBase } = solicitud;
  if (
    !Array.isArray(codigos) ||
    !codigos.length ||
    codigos.length > 500 ||
    !codigos.every(
      (c) => typeof c === "string" && /^AD(1|5|10|20|50)-\d{6}$/.test(c),
    ) ||
    new Set(codigos).size !== codigos.length ||
    !Number.isSafeInteger(monto) ||
    monto < 1 ||
    typeof montoBase !== "number" || !Number.isFinite(montoBase) || montoBase <= 0 || !/^\d{1,10}(\.\d{1,2})?$/.test(String(montoBase))
  )
    throw new Error("Datos de billetes invalidos");
  const venta = await tx.venta.findUnique({ where: { id: ventaId } });
  if (
    !venta ||
    venta.vendedorId !== vendedorId ||
    venta.estadoTicket === "Borrador" ||
    venta.valorContrato <= 0 ||
    venta.verificacionFact?.trim() === venta.numContrato.trim()
  )
    throw new Error("Venta no disponible para billetes");
  if (await tx.billetePromocional.count({ where: { ventaId } }))
    throw new Error("La venta ya tiene billetes");
  const billetes = await tx.billetePromocional.findMany({
    where: { codigo: { in: codigos } },
    orderBy: { codigo: "asc" },
    include: { lote: { include: { campana: true } } },
  });
  if (
    billetes.length !== codigos.length ||
    billetes.some(
      (b) =>
        b.estado !== "ASIGNADO" ||
        b.vendedorActualId !== vendedorId ||
        !b.lote.campana.activa,
    ) ||
    new Set(billetes.map((b) => b.lote.campanaId)).size !== 1
  )
    throw new Error("Billetes no disponibles o de diferentes campanas");
  const valor = new Prisma.Decimal(venta.valorContrato);
  const total = new Prisma.Decimal(monto);
  const campana = billetes[0].lote.campana;
  const base = new Prisma.Decimal(montoBase);
  const montoCalculado = base.div(campana.compraBase).floor().mul(campana.beneficioPorTramo);
  if (
    billetes.reduce((n, b) => n + b.denominacion, 0) !== monto ||
    base.gt(valor) ||
    !total.eq(montoCalculado) ||
    total.gt(valor) ||
    total.gt(campana.montoMaximo) ||
    total.mul(100).gt(valor.mul(campana.porcentajeMaximo))
  )
    throw new Error("El monto supera el limite o no coincide con los billetes");
  for (const billete of billetes) {
    const actualizado = await tx.billetePromocional.updateMany({
      where: {
        id: billete.id,
        estado: "ASIGNADO",
        vendedorActualId: vendedorId,
        ventaId: null,
      },
      data: {
        estado: "PENDIENTE_FACTURACION",
        ventaId,
        pedidoId: pedidoId || null,
        institucionId: venta.institucionId,
        clienteNombre: venta.nombreCliente,
        clienteCedula: venta.numeroCedula,
        montoVentaSnapshot: valor,
        montoOtorgado: total,
        porcentajeOtorgado: total.mul(100).div(valor),
      },
    });
    if (actualizado.count !== 1)
      throw new Error("Un billete ya no esta disponible");
    await tx.movimientoBillete.create({
      data: {
        billeteId: billete.id,
        tipoMovimiento: "PENDIENTE_FACTURACION",
        estadoAnterior: "ASIGNADO",
        estadoNuevo: "PENDIENTE_FACTURACION",
        ejecutadoPorId: vendedorId,
      },
    });
  }
}
