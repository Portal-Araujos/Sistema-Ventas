import prisma from "@/lib/prisma";
import {
  conteosPorVendedor,
  estadosPorCliente,
  parsearRegistrosEnvio,
} from "./envios";
import { etiquetaCarga } from "./semana";
import {
  analizarCartera,
  FILTROS_SEMAFORO_VACIOS,
  GRUPOS_SEMAFORO,
  esColumnaOrdenableSemaforo,
  type DocumentoAnalisis,
  type FiltrosSemaforo,
  type OrdenSemaforo,
  type TabSemaforo,
} from "./semaforo";
import type { ClienteCartera } from "./types";
import { claveIdentificacion } from "./semaforo";

type ClienteCarteraRow = {
  fila: number;
  identificacion: string;
  nombreCliente: string;
  numDocumento: string;
  fechaEmision: string;
  fechaVence: string;
  total: string;
  ctas: string;
  abonado: string;
  cob: string;
  saldo: string;
  ven: string;
  dias: string;
  movil: string;
  vendedor: string;
  cuota: string;
  saldoFecha: string;
  categoriaOrigen: string;
  provincia: string;
  ciudad: string;
  direccion: string;
};

export function aClienteCartera(cliente: ClienteCarteraRow): ClienteCartera {
  return {
    fila: cliente.fila,
    identificacion: cliente.identificacion,
    nombreCliente: cliente.nombreCliente,
    numDocumento: cliente.numDocumento,
    fechaEmision: cliente.fechaEmision,
    fechaVence: cliente.fechaVence,
    total: cliente.total,
    ctas: cliente.ctas,
    abonado: cliente.abonado,
    cob: cliente.cob,
    saldo: cliente.saldo,
    ven: cliente.ven,
    dias: cliente.dias,
    movil: cliente.movil,
    vendedor: cliente.vendedor,
    cuota: cliente.cuota,
    saldoFecha: cliente.saldoFecha,
    categoriaOrigen: cliente.categoriaOrigen,
    provincia: cliente.provincia,
    ciudad: cliente.ciudad,
    direccion: cliente.direccion,
  };
}

export function anioMinimoDeAuditoria(detalles: string | null): number | null {
  if (!detalles) return null;
  try {
    const parsed: unknown = JSON.parse(detalles);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const valor = (parsed as Record<string, unknown>).anioMinimoSinContrato;
    return typeof valor === "number" &&
      Number.isInteger(valor) &&
      valor >= 1900 &&
      valor <= 2100
      ? valor
      : null;
  } catch {
    return null;
  }
}

export const includeCarga = {
  clientes: { orderBy: { fila: "asc" as const } },
  auditorias: {
    where: { accion: "CARGA_SUBIDA" },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { detalles: true },
  },
};

export async function obtenerCarga(cargaId: string, empresaId = "principal") {
  if (cargaId) {
    return prisma.marketingCarga.findUnique({
      where: { id: cargaId },
      include: includeCarga,
    });
  }
  return prisma.marketingCarga.findFirst({
    where: { activo: true, empresaId },
    orderBy: { createdAt: "desc" },
    include: includeCarga,
  });
}

export type CargaMarketing = NonNullable<
  Awaited<ReturnType<typeof obtenerCarga>>
>;

export function analizarCarga(carga: CargaMarketing, ahora?: Date) {
  return analizarCartera(
    {
      ...carga,
      semana: etiquetaCarga(carga),
      anioMinimoSinContrato: anioMinimoDeAuditoria(
        carga.auditorias[0]?.detalles ?? null,
      ),
    },
    carga.clientes.map(aClienteCartera),
    ahora,
  );
}

export async function datosDeEnvios() {
  const [auditorias, vendedores] = await Promise.all([
    prisma.marketingAuditoria.findMany({
      where: { accion: "ENVIO_TICKET" },
      orderBy: { createdAt: "desc" },
      select: { id: true, detalles: true, createdAt: true },
    }),
    prisma.usuario.findMany({
      where: { activo: true, rol: { nombre: "vendedor" } },
      select: { id: true, nombre: true, email: true },
      orderBy: { nombre: "asc" },
    }),
  ]);

  const registros = parsearRegistrosEnvio(auditorias);
  const estados = estadosPorCliente(registros);
  if (registros.length) {
    const ventas = await prisma.venta.findMany({
      where: {
        numeroCedula: { not: null },
        createdAt: { gte: new Date(registros[registros.length - 1].fecha) },
      },
      select: { numeroCedula: true, numContrato: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    const enviosPorCliente = new Map<string, { registro: (typeof registros)[number]; fecha: number }[]>();
    for (const registro of registros) {
      const fecha = Date.parse(registro.fecha);
      for (const cliente of registro.clientes) {
        const historial = enviosPorCliente.get(cliente.clave) ?? [];
        historial.push({ registro, fecha });
        enviosPorCliente.set(cliente.clave, historial);
      }
    }
    const vendidos = new Map<string, Set<string>>();
    for (const venta of ventas) {
      if (!venta.numeroCedula?.trim() || !venta.numContrato.trim()) continue;
      const clave = claveIdentificacion(venta.numeroCedula);
      const fechaVenta = venta.createdAt.getTime();
      const envio = enviosPorCliente.get(clave)?.find(({ fecha }) => fecha <= fechaVenta)?.registro;
      if (!envio) continue;
      const clientes = vendidos.get(envio.id) ?? new Set<string>();
      clientes.add(clave);
      vendidos.set(envio.id, clientes);
      const estado = estados.get(clave);
      if (estado?.ticketId === envio.ticketId)
        estado.contratoNuevo = venta.numContrato;
    }
    for (const registro of registros)
      registro.contratosNuevos = vendidos.get(registro.id)?.size ?? 0;
  }
  return {
    registros,
    vendedores,
    estados,
    conteos: conteosPorVendedor(registros),
  };
}

export function tabValida(valor: string): TabSemaforo {
  if (
    valor === "resumen" ||
    valor === "envios" ||
    valor === "clasificacion" ||
    valor === "general" ||
    valor === "sin-contrato"
  ) {
    return valor;
  }
  if (GRUPOS_SEMAFORO.some((grupo) => grupo.id === valor)) {
    return valor as TabSemaforo;
  }
  return "resumen";
}

export function ordenDeParams(params: URLSearchParams): OrdenSemaforo | null {
  const columna = params.get("ordenColumna") ?? "";
  const direccion = params.get("ordenDireccion") ?? "asc";
  if (!esColumnaOrdenableSemaforo(columna)) return null;
  if (direccion !== "asc" && direccion !== "desc") return null;
  return { columna, direccion };
}

export function filtrosDeParams(params: URLSearchParams): FiltrosSemaforo {
  const filtros: FiltrosSemaforo = { ...FILTROS_SEMAFORO_VACIOS };
  for (const clave of Object.keys(filtros) as (keyof FiltrosSemaforo)[]) {
    filtros[clave] = params.get(clave) ?? "";
  }
  return filtros;
}

export function baseDocumentosDe(
  analisis: ReturnType<typeof analizarCarga>,
  tab: TabSemaforo,
): DocumentoAnalisis[] {
  if (tab === "sin-contrato") return analisis.sinContrato;
  if (tab === "general" || tab === "clasificacion")
    return [...analisis.documentos, ...analisis.sinContrato];
  return [
    ...analisis.documentos,
    ...analisis.sinContrato.filter((documento) => documento.grupo === tab),
  ];
}
