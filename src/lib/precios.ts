// Cálculo de precios compartido por el servidor y las pantallas.
// Se trabaja en centavos enteros para no arrastrar errores de decimales.

export type LineaProducto = "TEXTIL" | "ELECTRO";

// Precio sobre el que se aplica el porcentaje de los plazos.
export type BasePlazo = "CREDITO" | "COSTO";
export type BasesPlazo = Record<LineaProducto, BasePlazo>;

// Porcentaje null = el plazo no se ofrece en esa bodega. Ausente = va sobre el
// costo y el usuario no tiene permiso de verlo.
export type Plazo = {
  meses: number;
  porcentajeTextil?: number | null;
  porcentajeElectro?: number | null;
  activo: boolean;
};

export type ProductoPrecio = {
  linea: LineaProducto;
  id: number;
  codigo: string;
  tipo: string;
  nombre: string;
  detalle: string;
  activo: boolean;
  precioCredito: number | null;
  precioContado: number | null;
  costo?: number | null; // Solo llega con el permiso precios:ver_costos
  precioPorPlazo: Record<number, number>; // Por meses, solo plazos activos
};

export function porcentajeDe(plazo: Plazo, linea: LineaProducto) {
  return linea === "ELECTRO" ? plazo.porcentajeElectro : plazo.porcentajeTextil;
}

// Ej: 50 a 12 meses con 40 % = 70
export function precioAPlazo(precioBase: number, porcentaje: number) {
  const centavos = Math.round(precioBase * 100);
  const factor = 10000 + Math.round(porcentaje * 100);
  return Math.round((centavos * factor) / 10000) / 100;
}

// Acepta "25", "25.5" o "25,50". Devuelve null si no es un número válido.
export function leerDecimal(valor: unknown, enteros = 9): number | null {
  const texto = String(valor ?? "").trim();
  if (!new RegExp(`^\\d{1,${enteros}}([.,]\\d{1,2})?$`).test(texto))
    return null;
  return Number(texto.replace(",", "."));
}

export function dinero(valor: number) {
  return valor.toLocaleString("es-EC", { style: "currency", currency: "USD" });
}
