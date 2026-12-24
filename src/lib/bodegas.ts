import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { MARCA_ELECTRO } from "@/lib/prendas";

export type Bodega = "TEXTIL" | "ELECTRO";
export const BODEGAS: Bodega[] = ["TEXTIL", "ELECTRO"];

export function bodegaDe(detalle: { bordado: string | null }): Bodega {
  return detalle.bordado === MARCA_ELECTRO ? "ELECTRO" : "TEXTIL";
}

export function filtroBodega(bodega: Bodega): Prisma.DetallePedidoWhereInput {
  return bodega === "ELECTRO"
    ? { bordado: MARCA_ELECTRO }
    : { OR: [{ bordado: null }, { bordado: { not: MARCA_ELECTRO } }] };
}

// Bodega a la que se limita el usuario; null si puede ver ambas.
export async function bodegaDelUsuario(
  usuarioId: string,
): Promise<Bodega | null> {
  const config = await prisma.configuracionSeguridad.findFirst();
  const electro = config?.encargadoBodegaElectroId === usuarioId;
  const textil = config?.encargadoBodegaTextilId === usuarioId;
  if (electro === textil) return null;
  return electro ? "ELECTRO" : "TEXTIL";
}

// Dos vendedores pueden vender en la misma institución: sus pedidos no se mezclan.
type PedidoAgrupable = {
  institucionId: string;
  usuarioId: string;
  fechaRequerida: Date | null;
};

export function fechaGrupo(pedido: Pick<PedidoAgrupable, "fechaRequerida">) {
  return pedido.fechaRequerida?.toISOString().split("T")[0] ?? "sin-fecha";
}

export function mismoGrupo(a: PedidoAgrupable, b: PedidoAgrupable) {
  return (
    a.institucionId === b.institucionId &&
    a.usuarioId === b.usuarioId &&
    fechaGrupo(a) === fechaGrupo(b)
  );
}

// Operaciones y Despacho agrupan por institución, fecha, bodega y vendedor.
export function idGrupo(pedido: PedidoAgrupable, bodega: Bodega) {
  return `${pedido.institucionId}_${fechaGrupo(pedido)}_${bodega}_${pedido.usuarioId}`;
}

export function leerIdGrupo(id: unknown) {
  const [institucionId, fecha, bodega, usuarioId] = String(id ?? "").split("_");
  if (
    !institucionId ||
    !fecha ||
    !usuarioId ||
    !BODEGAS.includes(bodega as Bodega)
  )
    return null;
  return { institucionId, fecha, bodega: bodega as Bodega, usuarioId };
}

// Entregado por el vendedor en el momento de la venta: no pasa por bodega.
export function entregadoEnVenta(detalle: {
  estadoOperacion: string;
  guiaDespachoId: string | null;
}) {
  return detalle.estadoOperacion === "Entregado" && !detalle.guiaDespachoId;
}
