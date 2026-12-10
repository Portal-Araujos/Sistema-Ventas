import { clasificarCarga } from "@/lib/marketing/clasificacion-consulta";
import { filtrarClasificacion } from "@/lib/marketing/clasificacion";
import { NextResponse } from "next/server";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import {
  construirCandidatos,
  filtrarDocumentos,
  GRUPOS_SEMAFORO,
  ordenarDocumentos,
  ordenarPorUbicacion,
  type EstadoFiltroEnvio,
  type OrdenUbicacion,
  type TabSemaforo,
} from "@/lib/marketing";
import {
  aClienteCartera,
  analizarCarga,
  baseDocumentosDe,
  datosDeEnvios,
  filtrosDeParams,
  obtenerCarga,
  ordenDeParams,
  tabValida,
} from "@/lib/marketing/consulta";
import {
  columnasValidas,
  crearLibro,
  libroClasificacion,
  filtrarCandidatos,
  libroABuffer,
  libroDocumentos,
  libroEnvios,
  libroResumen,
} from "@/lib/marketing/exportar-excel";

const NOMBRES_ARCHIVO: Record<TabSemaforo, string> = {
  resumen: "Resumen",
  clasificacion: "Clasificacion",
  general: "General",
  "sin-contrato": "Sin_Contrato",
  envios: "Envios",
  mediaciones: "Mediaciones",
  "cobro-particular": "Cobro_Particular",
  "debito-bancario": "Debito_Bancario",
  refinanciamiento: "Refinanciamiento",
};

function etiquetaTab(tab: TabSemaforo): string {
  if (tab === "resumen") return "Resumen General";
  if (tab === "general") return "General";
  if (tab === "sin-contrato") return "Sin Contrato";
  if (tab === "envios") return "Envío a vendedores";
  return GRUPOS_SEMAFORO.find((grupo) => grupo.id === tab)?.etiqueta ?? tab;
}

function estadoDeParams(valor: string): EstadoFiltroEnvio {
  return valor === "pendientes" || valor === "enviados" ? valor : "todos";
}

function ordenUbicacionDeParams(valor: string): OrdenUbicacion | null {
  return valor === "asc" || valor === "desc" ? valor : null;
}

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();

  try {
    const params = new URL(request.url).searchParams;
    const tab = tabValida(params.get("tab") || "resumen");
    const cargaId = params.get("cargaId") || "";

    const consolidado = params.get("alcance") === "consolidado";
    const incluyeEnvios = consolidado || tab === "envios";
    const incluyeClasificacion = consolidado || tab === "clasificacion";
    const carga = await obtenerCarga(cargaId);
    if (!carga) {
      return NextResponse.json(
        { error: "No hay una carga de Marketing disponible" },
        { status: 404 },
      );
    }

    const [envios, clasificacion] = await Promise.all([
      incluyeEnvios ? datosDeEnvios() : null,
      incluyeClasificacion ? clasificarCarga(carga) : null,
    ]);
    const libro = crearLibro();
    const analisis = tab === "clasificacion" && !consolidado ? null : analizarCarga(carga);
    if (analisis && (consolidado || tab === "resumen")) {
      libroResumen({ analisis, libro, unaHoja: !consolidado });
    }
    if (clasificacion) {
      libroClasificacion(
        filtrarClasificacion(
          clasificacion,
          params.get("clasificacion") ?? "",
          params.get("busquedaClasificacion") ?? "",
        ),
        libro,
      );
    }

    const tabsDocumentos: TabSemaforo[] = consolidado
      ? [...GRUPOS_SEMAFORO.map((grupo) => grupo.id), "general", "sin-contrato"]
      : tab === "resumen" || tab === "clasificacion" || tab === "envios" ? [] : [tab];
    if (analisis && tabsDocumentos.length) {
      const columnas = columnasValidas((params.get("columnas") ?? "").split(",").map((columna) => columna.trim()));
      const filtros = filtrosDeParams(params);
      const orden = ordenDeParams(params);
      for (const hoja of tabsDocumentos) {
        const documentos = ordenarDocumentos(
          filtrarDocumentos(
            baseDocumentosDe(analisis, hoja),
            filtros,
            hoja,
          ),
          orden,
        );
        libroDocumentos({ documentos, columnas, nombreHoja: etiquetaTab(hoja), libro });
      }
    }

    if (analisis && envios) {
      const candidatos = construirCandidatos(
        analisis,
        carga.clientes.map(aClienteCartera),
        envios.estados,
      );
      const candidatosFiltrados = filtrarCandidatos(
        candidatos,
        params.get("busquedaEnvios") ?? (tab === "envios" ? params.get("busqueda") : "") ?? "",
        estadoDeParams(params.get("estado") ?? ""),
        params.get("ubicacion") ?? "",
        params.get("vendedorEnvios") ?? "",
      );
      const ordenUbicacion = ordenUbicacionDeParams(params.get("ordenUbicacion") ?? "");
      libroEnvios({
        libro,
        incluirResumen: consolidado,
        columnas: (params.get("columnasEnvios") ?? (tab === "envios" ? params.get("columnas") : "") ?? "").split(",").filter(Boolean),
        candidatos: ordenUbicacion
          ? ordenarPorUbicacion(candidatosFiltrados, ordenUbicacion)
          : candidatosFiltrados,
        conteos: envios.conteos,
        registros: envios.registros,
      });
    }

    const bytes = await libroABuffer(libro);
    const nombre = `Marketing_${consolidado ? "Consolidado" : NOMBRES_ARCHIVO[tab]}_${new Date()
      .toISOString()
      .slice(0, 10)}.xlsx`;

    return new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error exportando Marketing a Excel:", error);
    return NextResponse.json(
      { error: "No se pudo exportar a Excel" },
      { status: 500 },
    );
  }
}
