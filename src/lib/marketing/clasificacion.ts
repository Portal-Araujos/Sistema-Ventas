export type Clase = "BAJO" | "MEDIO" | "PREMIUM" | "REVISION";
export type ClienteClasificado = {
  identificacion: string;
  nombre: string;
  documentos: number;
  vencidas: number;
  clasificacion: Clase;
};
export const NOMBRES_CLASIFICACION: Record<Clase, string> = {
  BAJO: "Bajo",
  MEDIO: "Medio",
  PREMIUM: "Premium",
  REVISION: "Por revisar",
};
export const MOTIVOS_CLASIFICACION: Record<Clase, string> = {
  BAJO: "Tiene al menos una cuota vencida.",
  MEDIO: "Actualmente al dia; se observo un atraso anterior.",
  PREMIUM: "Al dia, sin atrasos observados en las carteras disponibles.",
  REVISION: "Faltan datos de cuotas vencidas.",
};

export function filtrarClasificacion(clientes: ClienteClasificado[], filtro: string, busqueda: string) {
  const texto = busqueda.trim().toLocaleLowerCase();
  return clientes.filter(
    (cliente) =>
      (!filtro || cliente.clasificacion === filtro) &&
      `${cliente.nombre} ${cliente.identificacion}`.toLocaleLowerCase().includes(texto),
  );
}
