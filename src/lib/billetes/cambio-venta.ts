import { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;
export async function bloquearPorCambioDeVenta(
  tx: Tx,
  ventaId: string,
  valor: number,
  usuarioId: string,
) {
  const billetes = await tx.billetePromocional.findMany({
    where: {
      ventaId,
      estado: { in: ["ACTIVADO", "PENDIENTE_FACTURACION", "BLOQUEADO"] },
    },
    orderBy: { codigo: "asc" },
  });
  if (!billetes.length) return;
  if (!Number.isFinite(valor) || valor <= 0)
    throw new Error(
      "El valor de venta debe ser mayor que cero cuando tiene billetes",
    );
  const venta = await tx.venta.findUniqueOrThrow({
    where: { id: ventaId },
    select: { vendedorId: true, numContrato: true },
  });
  const nuevoValor = new Prisma.Decimal(valor);
  for (const billete of billetes) {
    const porcentaje = billete.montoOtorgado
      ? billete.montoOtorgado.mul(100).div(nuevoValor)
      : null;
    const activo = billete.estado === "ACTIVADO";
    const cambiado = await tx.billetePromocional.updateMany({
      where: { id: billete.id, estado: billete.estado },
      data: {
        montoVentaSnapshot: nuevoValor,
        porcentajeOtorgado: porcentaje,
        ...(activo
          ? {
              estado: "BLOQUEADO",
              estadoAnteriorBloqueo: "ACTIVADO",
              motivoBloqueo: "Cambio de valor de la venta; requiere revision",
            }
          : {}),
      },
    });
    if (cambiado.count !== 1)
      throw new Error("Un billete cambio durante la actualizacion de la venta");
    await tx.movimientoBillete.create({
      data: {
        billeteId: billete.id,
        tipoMovimiento: "CAMBIO_VALOR_VENTA",
        estadoAnterior: billete.estado,
        estadoNuevo: activo ? "BLOQUEADO" : billete.estado,
        ejecutadoPorId: usuarioId,
        novedad: `Nuevo valor: ${nuevoValor.toFixed(2)}`,
      },
    });
  }
  const usuarios = await tx.usuario.findMany({
    where: { activo: true, bloqueado: false },
    select: { id: true, rol: { select: { nombre: true, permisos: true } } },
  });
  const ids = new Set<string>([venta.vendedorId]);
  for (const usuario of usuarios) {
    let permisos: unknown = [];
    try {
      permisos = JSON.parse(usuario.rol.permisos || "[]");
    } catch {
      /* configuracion invalida: no concede permisos */
    }
    if (
      usuario.rol.nombre === "super_admin" ||
      (Array.isArray(permisos) &&
        permisos.some((p) =>
          [
            "ventas:validar",
            "ventas:validar_masivo",
            "billetes:ver",
            "billetes:reactivar",
          ].includes(p),
        ))
    )
      ids.add(usuario.id);
  }
  await tx.notificacion.createMany({
    data: [...ids].map((id) => ({
      titulo: "Revision de billetes",
      mensaje: `Cambio de valor del contrato ${venta.numContrato}; revise sus billetes promocionales.`,
      tipoModulo: "BILLETES",
      urlDestino: "/comercial/billetes",
      usuarioDestinoId: id,
    })),
  });
}
