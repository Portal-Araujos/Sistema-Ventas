import { claveIdentificacion, type AnalisisCartera } from "./semaforo";
import type { ClienteCartera } from "./types";

export type MotivoEnvio = "REVENTA" | "SIN CONTRATO";

export const COLUMNAS_ENVIOS = [
  "Identificación",
  "Nombre Cliente",
  "Motivo",
  "Categoría",
  "Ubicación",
  "Vendedor",
  "Móvil",
  "Fecha Vence",
  "Estado",
  "Ticket",
  "Fecha envío",
  "Vendedor asignado",
  "Contrato nuevo",
] as const;

export type EstadoFiltroEnvio = "todos" | "pendientes" | "enviados";
export type OrdenUbicacion = "asc" | "desc";
export type VendedorEnvio = { id: string; nombre: string; email: string };

export function ubicacionDe(cliente: {
  provincia: string;
  ciudad: string;
}): string {
  return [cliente.provincia, cliente.ciudad].filter(Boolean).join(" / ") || "—";
}

export function ordenarPorUbicacion<
  T extends { provincia: string; ciudad: string },
>(clientes: T[], direccion: OrdenUbicacion): T[] {
  const factor = direccion === "desc" ? -1 : 1;
  return [...clientes].sort(
    (a, b) => factor * ubicacionDe(a).localeCompare(ubicacionDe(b), "es"),
  );
}

export type CandidatoEnvio = {
  clave: string;
  identificacion: string;
  nombreCliente: string;
  categoria: string;
  provincia: string;
  ciudad: string;
  vendedorAnterior: string;
  movil: string;
  fechaVence: string;
  motivos: MotivoEnvio[];
  enviado: boolean;
  vendedorId: string | null;
  vendedorNombre: string | null;
  ticketCodigo: string | null;
  ticketId: number | null;
  fechaEnvio: string | null;
  contratoNuevo: string | null;
};

export type ClienteEnRegistro = {
  clave: string;
  identificacion: string;
  nombreCliente: string;
  motivo: string;
};

export type RegistroEnvio = {
  id: string;
  ticketId: number | null;
  ticketCodigo: string | null;
  vendedorId: string | null;
  vendedorNombre: string | null;
  fecha: string;
  clientes: ClienteEnRegistro[];
  contratosNuevos?: number;
};

export type EstadoEnvio = {
  vendedorId: string | null;
  vendedorNombre: string | null;
  ticketId: number | null;
  ticketCodigo: string | null;
  fechaEnvio: string;
  contratoNuevo?: string | null;
};

export type ConteoVendedor = {
  vendedorId: string;
  vendedorNombre: string;
  total: number;
};

type AuditoriaEnvio = {
  id: string;
  detalles: string | null;
  createdAt: Date | string;
};

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor : "";
}

function entero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isInteger(valor) ? valor : null;
}

function fechaISO(valor: Date | string): string {
  return valor instanceof Date ? valor.toISOString() : String(valor);
}

export function parsearRegistrosEnvio(
  auditorias: AuditoriaEnvio[],
): RegistroEnvio[] {
  const registros: RegistroEnvio[] = [];

  for (const auditoria of auditorias) {
    if (!auditoria.detalles) continue;
    let datos: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(auditoria.detalles);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        continue;
      }
      datos = parsed as Record<string, unknown>;
    } catch {
      continue;
    }

    const clientesBrutos = Array.isArray(datos.clientes) ? datos.clientes : [];
    const clientes: ClienteEnRegistro[] = [];
    for (const cliente of clientesBrutos) {
      if (!cliente || typeof cliente !== "object") continue;
      const item = cliente as Record<string, unknown>;
      const clave = claveIdentificacion(texto(item.clave));
      if (!clave) continue;
      clientes.push({
        clave,
        identificacion: texto(item.identificacion),
        nombreCliente: texto(item.nombreCliente),
        motivo: texto(item.motivo),
      });
    }
    if (clientes.length === 0) continue;

    registros.push({
      id: auditoria.id,
      ticketId: entero(datos.ticketId),
      ticketCodigo: texto(datos.ticketCodigo) || null,
      vendedorId: texto(datos.vendedorId) || null,
      vendedorNombre: texto(datos.vendedorNombre) || null,
      fecha: fechaISO(auditoria.createdAt),
      clientes,
    });
  }

  return registros;
}

export function estadosPorCliente(
  registros: RegistroEnvio[],
): Map<string, EstadoEnvio> {
  const estados = new Map<string, EstadoEnvio>();
  for (const registro of registros) {
    const estado: EstadoEnvio = {
      vendedorId: registro.vendedorId,
      vendedorNombre: registro.vendedorNombre,
      ticketId: registro.ticketId,
      ticketCodigo: registro.ticketCodigo,
      fechaEnvio: registro.fecha,
    };
    for (const cliente of registro.clientes) {
      if (!estados.has(cliente.clave)) estados.set(cliente.clave, estado);
    }
  }
  return estados;
}

export function conteosPorVendedor(
  registros: RegistroEnvio[],
): ConteoVendedor[] {
  const conteos = new Map<string, { nombre: string; clientes: Set<string> }>();
  for (const registro of registros) {
    if (!registro.vendedorId) continue;
    const actual = conteos.get(registro.vendedorId) ?? {
      nombre: registro.vendedorNombre ?? "Vendedor",
      clientes: new Set<string>(),
    };
    for (const cliente of registro.clientes) actual.clientes.add(cliente.clave);
    conteos.set(registro.vendedorId, actual);
  }
  return [...conteos]
    .map(([vendedorId, dato]) => ({
      vendedorId,
      vendedorNombre: dato.nombre,
      total: dato.clientes.size,
    }))
    .sort((a, b) => a.vendedorNombre.localeCompare(b.vendedorNombre, "es"));
}

export function etiquetaMotivos(motivos: MotivoEnvio[]): string {
  if (motivos.includes("REVENTA") && motivos.includes("SIN CONTRATO")) {
    return "Reventa y sin contrato";
  }
  if (motivos.includes("REVENTA")) return "Reventa";
  if (motivos.includes("SIN CONTRATO")) return "Sin contrato";
  return "—";
}

export function construirCandidatos(
  analisis: AnalisisCartera,
  filas: ClienteCartera[],
  estados: Map<string, EstadoEnvio>,
): CandidatoEnvio[] {
  const representantes = new Map<string, ClienteCartera>();
  for (const documento of analisis.sinContrato) {
    representantes.set(
      claveIdentificacion(documento.identificacion),
      documento,
    );
  }
  for (const documento of analisis.documentos) {
    const clave = claveIdentificacion(documento.identificacion);
    if (!representantes.has(clave)) representantes.set(clave, documento);
  }
  for (const fila of filas) {
    const clave = claveIdentificacion(fila.identificacion);
    if (!representantes.has(clave)) representantes.set(clave, fila);
  }

  const reventa = new Set(analisis.idsReventa);
  const sinContrato = new Set(
    analisis.sinContrato
      .filter((documento) => !documento.motivoBloqueoReventa)
      .map((documento) => claveIdentificacion(documento.identificacion)),
  );
  const claves = new Set<string>([...reventa, ...sinContrato]);
  for (const clave of estados.keys()) {
    if (representantes.has(clave)) claves.add(clave);
  }
  const candidatos: CandidatoEnvio[] = [];

  for (const clave of claves) {
    const fila = representantes.get(clave);
    if (!fila) continue;

    const motivos: MotivoEnvio[] = [];
    if (reventa.has(clave)) motivos.push("REVENTA");
    if (sinContrato.has(clave)) motivos.push("SIN CONTRATO");
    const estado = estados.get(clave);

    candidatos.push({
      clave,
      identificacion: fila.identificacion,
      nombreCliente: fila.nombreCliente,
      categoria: fila.categoriaOrigen,
      provincia: fila.provincia,
      ciudad: fila.ciudad,
      vendedorAnterior: fila.vendedor,
      movil: fila.movil,
      fechaVence: fila.fechaVence,
      motivos,
      enviado: Boolean(estado),
      vendedorId: estado?.vendedorId ?? null,
      vendedorNombre: estado?.vendedorNombre ?? null,
      ticketCodigo: estado?.ticketCodigo ?? null,
      ticketId: estado?.ticketId ?? null,
      fechaEnvio: estado?.fechaEnvio ?? null,
      contratoNuevo: estado?.contratoNuevo ?? null,
    });
  }

  return candidatos.sort(
    (a, b) =>
      a.nombreCliente.localeCompare(b.nombreCliente, "es") ||
      a.identificacion.localeCompare(b.identificacion, "es"),
  );
}

export function cuerpoMensajeTicket({
  semana,
  vendedorNombre,
  clientes,
}: {
  semana: string;
  vendedorNombre: string;
  clientes: CandidatoEnvio[];
}): string {
  const lineas = [
    `Se asignaron ${clientes.length} cliente(s) a ${vendedorNombre}.`,
    `Carga: ${semana}.`,
    "",
    "Clientes asignados:",
  ];

  for (const cliente of clientes) {
    lineas.push(
      `Identificación: ${cliente.identificacion} · Nombre Cliente: ${cliente.nombreCliente} · Móvil: ${cliente.movil || "—"}`,
    );
  }

  return lineas.join("\n");
}

export function vendedorDe(cliente: CandidatoEnvio): string {
  return cliente.vendedorAnterior.trim() || "—";
}

export function filtrarCandidatos(
  candidatos: CandidatoEnvio[],
  busqueda: string,
  estado: EstadoFiltroEnvio,
  ubicacion: string,
  vendedor = "",
): CandidatoEnvio[] {
  const texto = busqueda.trim().toUpperCase();
  const ubicacionBuscada = ubicacion.trim();
  return candidatos.filter((cliente) => {
    if (vendedor && vendedorDe(cliente) !== vendedor) return false;
    if (estado === "pendientes" && cliente.enviado) return false;
    if (estado === "enviados" && !cliente.enviado) return false;
    if (ubicacionBuscada && ubicacionDe(cliente) !== ubicacionBuscada) {
      return false;
    }
    if (!texto) return true;
    return [cliente.identificacion, cliente.nombreCliente, cliente.provincia]
      .join(" ")
      .toUpperCase()
      .includes(texto);
  });
}
