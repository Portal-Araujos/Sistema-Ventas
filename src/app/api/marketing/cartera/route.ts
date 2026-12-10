import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import {
  cuotasDe,
  etiquetaCarga,
  filtrarDocumentos,
  GRUPOS_SEMAFORO,
  ordenarDocumentos,
  provinciasDe,
  resumenVacio,
  type GrupoSemaforoId,
} from "@/lib/marketing";
import {
  analizarCarga,
  baseDocumentosDe,
  filtrosDeParams,
  obtenerCarga,
  ordenDeParams,
  tabValida,
} from "@/lib/marketing/consulta";

// The imported rows and their analysis are immutable. The fresh load list
// controls existence and active status; keep only the two most recent analyses.
const analisisRecientes = new Map<string, Promise<ReturnType<typeof analizarCarga> | null>>();

const fechaLocal = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Guayaquil",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function analizarUnaVez(id: string, activo: boolean) {
  const ahora = new Date();
  const clave = `${id}:${activo}:${fechaLocal.format(ahora)}`;
  const anterior = analisisRecientes.get(clave);
  if (anterior) {
    analisisRecientes.delete(clave);
    analisisRecientes.set(clave, anterior);
    return anterior;
  }
  const analisis = obtenerCarga(id).then((carga) =>
    carga?.activo === activo ? analizarCarga(carga, ahora) : null,
  );
  analisisRecientes.set(clave, analisis);
  const masAntiguo = analisisRecientes.keys().next().value;
  if (analisisRecientes.size > 2 && masAntiguo) analisisRecientes.delete(masAntiguo);
  const quitar = () => {
    if (analisisRecientes.get(clave) === analisis) analisisRecientes.delete(clave);
  };
  void analisis.then((resultado) => { if (!resultado) quitar(); }, quitar);
  return analisis;
}

function categoriasPorGrupoVacio(): Record<GrupoSemaforoId, string[]> {
  const vacio = {} as Record<GrupoSemaforoId, string[]>;
  for (const grupo of GRUPOS_SEMAFORO) vacio[grupo.id] = [];
  return vacio;
}

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();

  try {
    const params = new URL(request.url).searchParams;
    const empresaId = params.get("empresaId") || "principal";
    const tab = tabValida(params.get("tab") || "resumen");
    const paginaSolicitada = Number(params.get("pagina"));
    const pagina =
      Number.isInteger(paginaSolicitada) && paginaSolicitada > 0
        ? paginaSolicitada
        : 1;
    const tamano = params.get("porPagina");
    const cantidad = Number(tamano);
    const porPagina = [25, 50, 100].includes(cantidad) ? cantidad : 15;
    const filtros = filtrosDeParams(params);
    const orden = ordenDeParams(params);

    const cargasDisponibles = await prisma.marketingCarga.findMany({
      where: { empresaId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        nombreArchivo: true,
        createdAt: true,
        activo: true,
        semanaNumero: true,
        mes: true,
        anio: true,
      },
    });
    const listaCargas = cargasDisponibles.map((carga) => ({
      id: carga.id,
      nombreArchivo: carga.nombreArchivo,
      createdAt: carga.createdAt.toISOString(),
      semana: etiquetaCarga(carga),
      activo: carga.activo,
    }));

    const cargaId = params.get("cargaId");
    const seleccionada = cargasDisponibles.find((carga) =>
      cargaId ? carga.id === cargaId : carga.activo,
    );
    const analisis = seleccionada
      ? await analizarUnaVez(seleccionada.id, seleccionada.activo)
      : null;
    if (!analisis) {
      return NextResponse.json({
        carga: null,
        cargasDisponibles: listaCargas,
        resumen: resumenVacio(),
        indicadores: { clientesUnicos: 0, oportunidadesReventa: 0 },
        documentos: [],
        totalDocumentos: 0,
        pagina: 1,
        porPagina,
        categorias: [],
        categoriasPorGrupo: categoriasPorGrupoVacio(),
        provincias: [],
        cuotas: [],
      });
    }

    const esVistaDocumentos = tab !== "resumen" && tab !== "envios" && tab !== "clasificacion";
    const baseDocumentos = esVistaDocumentos ? baseDocumentosDe(analisis, tab) : [];
    const provincias = provinciasDe(baseDocumentos);
    const cuotas = cuotasDe(baseDocumentos);
    const filtradas = ordenarDocumentos(
      filtrarDocumentos(baseDocumentos, filtros, tab),
      orden,
    );

    const limite = tamano === "todos" ? Math.max(1, filtradas.length) : porPagina;
    const paginaActual = Math.min(pagina, Math.max(1, Math.ceil(filtradas.length / limite)));
    return NextResponse.json({
      carga: analisis.carga,
      cargasDisponibles: listaCargas,
      resumen: analisis.resumen,
      indicadores: analisis.indicadores,
      documentos: filtradas.slice(
        (paginaActual - 1) * limite,
        paginaActual * limite,
      ),
      totalDocumentos: filtradas.length,
      pagina: paginaActual,
      porPagina: limite,
      categorias: analisis.categorias,
      categoriasPorGrupo: analisis.categoriasPorGrupo,
      provincias,
      cuotas,
    });
  } catch (error) {
    console.error("Error consultando semaforización de Marketing:", error);
    return NextResponse.json(
      { error: "No se pudo cargar la cartera" },
      { status: 500 },
    );
  }
}
