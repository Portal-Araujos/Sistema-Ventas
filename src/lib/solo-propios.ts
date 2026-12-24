import prisma from "@/lib/prisma";
import type { leerIdGrupo } from "@/lib/bodegas";

// Regla del negocio: quien tiene el rol "vendedor" solo ve y modifica lo suyo,
// sin importar los permisos que le hayan dado en cada módulo.
type Usuario = { id: unknown; rol: unknown };

export const esVendedor = (usuario: Usuario) => usuario.rol === "vendedor";

/** Filtro de Pedido: solo los que vendió el propio vendedor. */
export const pedidosVisibles = (usuario: Usuario) =>
  esVendedor(usuario) ? { usuarioId: String(usuario.id) } : {};

/** Filtro de BilletePromocional: solo los que tiene el propio vendedor. */
export const billetesVisibles = (usuario: Usuario) =>
  esVendedor(usuario) ? { vendedorActualId: String(usuario.id) } : {};

const textos = (valores: unknown[]) =>
  valores.flat().filter((v): v is string => typeof v === "string");

/** Indica si un vendedor intenta tocar pedidos o prendas de otra persona. */
export async function tocaPedidosAjenos(
  usuario: Usuario,
  datos: {
    pedidos?: unknown[];
    prendas?: unknown[];
    grupo?: ReturnType<typeof leerIdGrupo>;
  },
) {
  if (!esVendedor(usuario)) return false;
  const id = String(usuario.id);
  if (datos.grupo && datos.grupo.usuarioId !== id) return true;
  const [pedidos, prendas] = await Promise.all([
    prisma.pedido.count({
      where: { id: { in: textos(datos.pedidos ?? []) }, usuarioId: { not: id } },
    }),
    prisma.detallePedido.count({
      where: {
        id: { in: textos(datos.prendas ?? []) },
        pedido: { usuarioId: { not: id } },
      },
    }),
  ]);
  return pedidos + prendas > 0;
}
