// Reglas de las prendas y equipos de un pedido, para el servidor y las pantallas.

// Los equipos electro se guardan en detalles_pedido con bordado = "ELECTRO".
export const MARCA_ELECTRO = "ELECTRO";

// El bordado que escribió el usuario, sin la marca interna de los equipos.
export function textoBordado(bordado: string | null | undefined) {
  return bordado && bordado !== MARCA_ELECTRO ? bordado : "";
}

// Un equipo electro se compra, no se fabrica: nunca entra al taller.
export function esEstadoDeTaller(estado: string) {
  return /producci|confecci|bordado|terminad/i.test(estado);
}
