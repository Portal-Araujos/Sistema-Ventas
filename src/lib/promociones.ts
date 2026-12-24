// Reglas de promociones y obsequios, compartidas por el servidor y las pantallas.
import { dinero, type LineaProducto } from "@/lib/precios";

export type Modalidad = "CREDITO" | "CONTADO";

// Solo linea = toda la bodega; con tipo = una categoría; con productoId = un producto.
export type Alcance = {
  linea: LineaProducto;
  tipo: string | null;
  productoId: number | null;
  etiqueta: string;
};

export type Promocion = {
  id: number;
  nombre: string;
  tipoDescuento: "PORCENTAJE" | "MONTO";
  valor: number;
  modalidad: "AMBAS" | Modalidad;
  fechaInicio: string; // AAAA-MM-DD
  fechaFin: string;
  activo: boolean;
  alcance: Alcance[];
};

export type ProductoCatalogo = {
  linea: LineaProducto;
  id: number;
  codigo: string;
  tipo: string;
  nombre: string;
  detalle: string;
  activo: boolean;
};

export type Obsequio = {
  id: number;
  desde: number;
  hasta: number | null;
  cantidad: number;
  activo: boolean;
  producto: ProductoCatalogo;
};

export type EstadoPromocion =
  | "Vigente"
  | "Programada"
  | "Finalizada"
  | "Inactiva";

export function hoyEcuador(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

export function estadoPromocion(
  promocion: Pick<Promocion, "activo" | "fechaInicio" | "fechaFin">,
  hoy = hoyEcuador(),
): EstadoPromocion {
  if (promocion.fechaFin < hoy) return "Finalizada";
  if (!promocion.activo) return "Inactiva";
  return promocion.fechaInicio > hoy ? "Programada" : "Vigente";
}

export function textoDescuento(p: Pick<Promocion, "tipoDescuento" | "valor">) {
  return p.tipoDescuento === "PORCENTAJE"
    ? `${p.valor.toLocaleString("es-EC")} %`
    : dinero(p.valor);
}

// El descuento va sobre el precio base (crédito o contado), antes del recargo por plazo.
// Devuelve null si el descuento dejaría el producto gratis o en negativo.
export function precioConDescuento(
  precio: number,
  promocion: Pick<Promocion, "tipoDescuento" | "valor">,
): number | null {
  const centavos = Math.round(precio * 100);
  const valor = Math.round(promocion.valor * 100);
  const final =
    promocion.tipoDescuento === "PORCENTAJE"
      ? Math.round((centavos * (10000 - valor)) / 10000)
      : centavos - valor;
  return final > 0 ? final / 100 : null;
}

export function promocionIncluye(
  promocion: Pick<Promocion, "alcance">,
  producto: Pick<ProductoCatalogo, "linea" | "id" | "tipo">,
) {
  return promocion.alcance.some(
    (a) =>
      a.linea === producto.linea &&
      (a.tipo === null || a.tipo === producto.tipo) &&
      (a.productoId === null || a.productoId === producto.id),
  );
}

// Si coinciden varias promociones no se suman: gana la que deja el precio más bajo.
export function mejorPromocion(
  producto: Pick<ProductoCatalogo, "linea" | "id" | "tipo">,
  precio: number,
  modalidad: Modalidad,
  promociones: Promocion[],
  hoy = hoyEcuador(),
): { promocion: Promocion; precio: number } | null {
  let mejor: { promocion: Promocion; precio: number } | null = null;
  for (const promocion of promociones) {
    if (
      estadoPromocion(promocion, hoy) !== "Vigente" ||
      (promocion.modalidad !== "AMBAS" && promocion.modalidad !== modalidad) ||
      !promocionIncluye(promocion, producto)
    )
      continue;
    const final = precioConDescuento(precio, promocion);
    if (final !== null && final < (mejor?.precio ?? precio))
      mejor = { promocion, precio: final };
  }
  return mejor;
}

// Los dos extremos del rango están incluidos.
export function obsequioPara(monto: number, obsequios: Obsequio[]) {
  return (
    obsequios.find(
      (o) =>
        o.activo && monto >= o.desde && (o.hasta === null || monto <= o.hasta),
    ) ?? null
  );
}

export function rangosSeCruzan(
  a: { desde: number; hasta: number | null },
  b: { desde: number; hasta: number | null },
) {
  return (
    a.desde <= (b.hasta ?? Infinity) && b.desde <= (a.hasta ?? Infinity)
  );
}

export function textoRango(o: { desde: number; hasta: number | null }) {
  return o.hasta === null
    ? `Desde ${dinero(o.desde)}`
    : `De ${dinero(o.desde)} a ${dinero(o.hasta)}`;
}
