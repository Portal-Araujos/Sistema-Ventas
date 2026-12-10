"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "radix-ui";
import {
  COLUMNAS_SEMAFORO,
  COLUMNAS_ENVIOS,
  FILTROS_SEMAFORO_VACIOS,
  GRUPOS_SEMAFORO,
  type EstadoFiltroEnvio,
  type FiltrosSemaforo,
  type GrupoSemaforoId,
  type OrdenSemaforo,
  type OrdenUbicacion,
  type TabSemaforo,
} from "@/lib/marketing";
import type {
  DocumentoPagado,
  DocumentosPagadosResponse,
  SemaforoResponse,
} from "../types";
import CargaExcel from "./CargaExcel";
import ClasificacionClientes from "./ClasificacionClientes";
import DocumentosTabla from "./DocumentosTabla";
import EnviosVendedores from "./EnviosVendedores";
import FiltrosDocumentos from "./FiltrosDocumentos";
import HistorialPagadosDialog from "./HistorialPagadosDialog";
import ModalColumnas from "./ModalColumnas";
import type { FilasPorPagina } from "./TamanoPagina";
import ResumenGeneral from "./ResumenGeneral";

type Snapshot = {
  empresaId: string;
  cargaId: string;
  tab: TabSemaforo;
  filtros: FiltrosSemaforo;
  pagina: number;
  tamano: FilasPorPagina;
  orden: OrdenSemaforo | null;
};

const PESTANAS: { id: TabSemaforo; etiqueta: string }[] = [
  { id: "resumen", etiqueta: "Resumen General" },
  { id: "clasificacion", etiqueta: "Clasificación de clientes" },
  ...GRUPOS_SEMAFORO.map((grupo) => ({
    id: grupo.id as TabSemaforo,
    etiqueta: grupo.etiqueta,
  })),
  { id: "general", etiqueta: "General" },
  { id: "sin-contrato", etiqueta: "Sin Contrato" },
  { id: "envios", etiqueta: "Envío a vendedores" },
];

function claveDe(snapshot: Snapshot): string {
  if (esVistaAuxiliar(snapshot.tab)) return JSON.stringify([snapshot.empresaId, snapshot.cargaId, "auxiliar"]);
  return JSON.stringify(snapshot);
}

function esVistaAuxiliar(tab: TabSemaforo) {
  return tab === "envios" || tab === "clasificacion";
}

export default function SemaforoAdmin() {
  const [empresaId, setEmpresaId] = useState("principal");
  const [empresas, setEmpresas] = useState<{ id: string; nombre: string }[]>(
    [],
  );
  useEffect(() => {
    void fetch("/api/marketing/empresas")
      .then((r) => (r.ok ? r.json() : []))
      .then(setEmpresas);
  }, []);
  const [datos, setDatos] = useState<SemaforoResponse | null>(null);
  const [error, setError] = useState("");
  const [cargaIdSeleccionada, setCargaIdSeleccionada] = useState("");
  const [tab, setTab] = useState<TabSemaforo>("resumen");
  const [filtros, setFiltros] = useState<FiltrosSemaforo>({
    ...FILTROS_SEMAFORO_VACIOS,
  });
  const [tamano, setTamano] = useState<FilasPorPagina>(25);
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState<OrdenSemaforo | null>(null);
  const [columnasVisibles, setColumnasVisibles] = useState<string[]>([
    ...COLUMNAS_SEMAFORO,
  ]);
  const [modalColumnas, setModalColumnas] = useState(false);
  const [columnasEnvios, setColumnasEnvios] = useState<string[]>([
    ...COLUMNAS_ENVIOS,
  ]);
  const [identificacionPagados, setIdentificacionPagados] = useState("");
  const [pagados, setPagados] = useState<DocumentoPagado[]>([]);
  const [cargandoPagados, setCargandoPagados] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [filtroClasificacion, setFiltroClasificacion] = useState("");
  const [busquedaClasificacion, setBusquedaClasificacion] = useState("");
  const [vendedorEnvios, setVendedorEnvios] = useState("");
  const [cargaPendiente, setCargaPendiente] = useState(false);
  const [busquedaEnvios, setBusquedaEnvios] = useState("");
  const [estadoEnvios, setEstadoEnvios] = useState<EstadoFiltroEnvio>("todos");
  const [ubicacionEnvios, setUbicacionEnvios] = useState("");
  const [ordenUbicacionEnvios, setOrdenUbicacionEnvios] =
    useState<OrdenUbicacion | null>(null);
  const crearEmpresa = async (nombreEmpresa: string) => {
    if (!nombreEmpresa.trim()) return;
    const respuesta = await fetch("/api/marketing/empresas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre: nombreEmpresa }),
    });
    const empresa = await respuesta.json();
    if (!respuesta.ok)
      throw new Error(empresa.error || "No se pudo crear la empresa");
    setEmpresas((actuales) => [...actuales, empresa]);
    setDatos(null);
    setEmpresaId(empresa.id);
    setCargaIdSeleccionada("");
  };
  const claveCargadaRef = useRef<string | null>(null);
  const solicitudRef = useRef<AbortController | null>(null);

  const cargar = useCallback(async (snapshot: Snapshot) => {
    setError("");
    setCargaPendiente(true);
    solicitudRef.current?.abort();
    const solicitud = new AbortController();
    solicitudRef.current = solicitud;
    try {
      const parametros = new URLSearchParams();
      parametros.set("empresaId", snapshot.empresaId);
      if (snapshot.cargaId) parametros.set("cargaId", snapshot.cargaId);
      parametros.set("tab", snapshot.tab);
      parametros.set("pagina", String(snapshot.pagina));
      parametros.set("porPagina", String(snapshot.tamano));
      for (const [clave, valor] of Object.entries(snapshot.filtros)) {
        if (valor) parametros.set(clave, valor);
      }
      if (snapshot.orden) {
        parametros.set("ordenColumna", snapshot.orden.columna);
        parametros.set("ordenDireccion", snapshot.orden.direccion);
      }
      const respuesta = await fetch(
        `/api/marketing/cartera?${parametros.toString()}`,
        { cache: "no-store", signal: solicitud.signal },
      );
      if (!respuesta.ok) throw new Error("No se pudo cargar la cartera");
      const recibidos = (await respuesta.json()) as SemaforoResponse;
      if (solicitud === solicitudRef.current) setDatos(recibidos);
    } catch {
      if (solicitud === solicitudRef.current) {
        claveCargadaRef.current = null;
        setDatos(null);
        setError("No se pudo cargar la cartera de Marketing.");
      }
    } finally {
      if (solicitud === solicitudRef.current) setCargaPendiente(false);
    }
  }, []);

  const recargar = useCallback(
    (snapshot: Snapshot) => {
      const clave = claveDe(snapshot);
      if (claveCargadaRef.current === clave) return;
      claveCargadaRef.current = clave;
      void cargar(snapshot);
    },
    [cargar],
  );

  const snapshotActual: Snapshot = {
    empresaId,
    cargaId: cargaIdSeleccionada,
    tab,
    filtros,
    pagina,
    tamano,
    orden,
  };

  useEffect(() => {
    const claveActual = claveDe(snapshotActual);
    if (claveCargadaRef.current === claveActual) return;
    recargar(snapshotActual);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, cargaIdSeleccionada, tab, filtros, pagina, tamano, orden, recargar]);

  const cambiarSemana = (id: string) => {
    setVendedorEnvios("");
    setUbicacionEnvios("");
    setCargaIdSeleccionada(id);
    setPagina(1);
    recargar({ ...snapshotActual, cargaId: id, pagina: 1 });
  };

  const cambiarTab = (siguiente: TabSemaforo) => {
    const filtrosSiguientes = {
      ...snapshotActual.filtros,
      color: "",
      categoria: "",
      provincia: "",
      cuotas: "",
    };
    setTab(siguiente);
    setFiltros(filtrosSiguientes);
    setPagina(1);
    recargar({
      ...snapshotActual,
      tab: siguiente,
      filtros: filtrosSiguientes,
      pagina: 1,
    });
  };

  const cambiarFiltros = (siguientes: FiltrosSemaforo) => {
    setFiltros(siguientes);
    setPagina(1);
    recargar({ ...snapshotActual, filtros: siguientes, pagina: 1 });
  };

  const cambiarPagina = (siguiente: number) => {
    setPagina(siguiente);
    recargar({ ...snapshotActual, pagina: siguiente });
  };

  const cambiarOrden = (siguiente: OrdenSemaforo) => {
    setOrden(siguiente);
    setPagina(1);
    recargar({ ...snapshotActual, orden: siguiente, pagina: 1 });
  };

  const despuesDeCargar = () => {
    claveCargadaRef.current = null;
    setVendedorEnvios("");
    setUbicacionEnvios("");
    setCargaIdSeleccionada("");
    setPagina(1);
    recargar({ ...snapshotActual, cargaId: "", pagina: 1 });
  };

  const verPagados = async (identificacion: string) => {
    const texto = identificacion.trim();
    if (!texto) {
      setError("Escribe una identificación para consultar sus pagos.");
      return;
    }
    setIdentificacionPagados(texto);
    setPagados([]);
    setCargandoPagados(true);
    try {
      const respuesta = await fetch(
        `/api/marketing/documentos-pagados?identificacion=${encodeURIComponent(texto)}&cargaId=${encodeURIComponent(datos?.carga?.id || "")}`,
        { cache: "no-store" },
      );
      if (!respuesta.ok) throw new Error("No se pudo consultar");
      const cuerpo = (await respuesta.json()) as DocumentosPagadosResponse;
      setPagados(cuerpo.documentos);
    } catch {
      setError("No se pudo consultar el historial de documentos pagados.");
    } finally {
      setCargandoPagados(false);
    }
  };

  const exportarExcel = async (alcance: "actual" | "consolidado") => {
    setExportando(true);
    setError("");
    try {
      const parametros = new URLSearchParams();
      if (datos?.carga?.id) parametros.set("cargaId", datos.carga.id);
      parametros.set("tab", tab);
      parametros.set("alcance", alcance);
      if (tab === "clasificacion" || alcance === "consolidado") {
        parametros.set("clasificacion", filtroClasificacion);
        parametros.set("busquedaClasificacion", busquedaClasificacion);
      }

      if (alcance === "consolidado" || (tab !== "resumen" && !esVistaAuxiliar(tab))) {
        for (const [clave, valor] of Object.entries(filtros)) {
          if (valor) parametros.set(clave, valor);
        }
        if (orden) {
          parametros.set("ordenColumna", orden.columna);
          parametros.set("ordenDireccion", orden.direccion);
        }
        parametros.set("columnas", columnasVisibles.join(","));
      }

      if (tab === "envios" || alcance === "consolidado") {
        parametros.set("columnasEnvios", columnasEnvios.join(","));
        if (vendedorEnvios) parametros.set("vendedorEnvios", vendedorEnvios);
        if (busquedaEnvios) parametros.set("busquedaEnvios", busquedaEnvios);
        if (estadoEnvios !== "todos") parametros.set("estado", estadoEnvios);
        if (ubicacionEnvios) parametros.set("ubicacion", ubicacionEnvios);
        if (ordenUbicacionEnvios) {
          parametros.set("ordenUbicacion", ordenUbicacionEnvios);
        }
      }

      const respuesta = await fetch(
        `/api/marketing/exportar?${parametros.toString()}`,
        { cache: "no-store" },
      );
      if (!respuesta.ok) {
        const cuerpo = (await respuesta.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(cuerpo.error || "No se pudo exportar");
      }

      const blob = await respuesta.blob();
      const disposicion = respuesta.headers.get("content-disposition") ?? "";
      const coincidencia = disposicion.match(/filename="?([^";]+)"?/);
      const nombre = coincidencia?.[1] ?? `Marketing_${tab}.xlsx`;
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (errorExportar) {
      setError(
        errorExportar instanceof Error
          ? errorExportar.message
          : "No se pudo exportar a Excel.",
      );
    } finally {
      setExportando(false);
    }
  };

  const esVistaGeneral =
    tab === "general" || tab === "clasificacion" || tab === "sin-contrato";
  const categoriasVisibles = esVistaGeneral
    ? (datos?.categorias ?? [])
    : (datos?.categoriasPorGrupo[tab as GrupoSemaforoId] ?? []);

  return (
    <div className="flex flex-col gap-5">
      <CargaExcel
        empresaId={empresaId}
        empresas={empresas}
        onCambiarEmpresa={(id) => {
          setDatos(null);
          setVendedorEnvios("");
          setUbicacionEnvios("");
          setEmpresaId(id);
          setCargaIdSeleccionada("");
          setPagina(1);
        }}
        onCrearEmpresa={crearEmpresa}
        onCargado={despuesDeCargar}
      />
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex flex-col gap-2 text-sm text-gray-700 sm:flex-row sm:items-center">
            <span className="flex items-center gap-2 font-semibold">
              <CalendarDays size={18} /> Semana consultada
            </span>
            <select
              value={cargaIdSeleccionada || datos?.carga?.id || ""}
              onChange={(evento) => cambiarSemana(evento.target.value)}
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 sm:max-w-md"
            >
              {!datos?.cargasDisponibles?.length && (
                <option value="">Sin carteras cargadas</option>
              )}
              {(datos?.cargasDisponibles ?? []).map((carga) => (
                <option key={carga.id} value={carga.id}>
                  {carga.semana} — {carga.nombreArchivo}
                  {carga.activo ? " (vigente)" : ""}
                </option>
              ))}
            </select>
          </label>
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={exportando || cargaPendiente || !datos?.carga}
              >
                <Download size={16} aria-hidden="true" />
                {exportando ? "Exportando…" : "Descargar Excel"}
                <ChevronDown size={16} aria-hidden="true" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-52 rounded-md border border-gray-200 bg-white p-1 text-sm text-gray-900 shadow-md"
              >
                <DropdownMenu.Item
                  className="cursor-pointer rounded px-3 py-2 outline-none data-[highlighted]:bg-gray-100"
                  onSelect={() => void exportarExcel("actual")}
                >
                  Hoja actual
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="cursor-pointer rounded px-3 py-2 outline-none data-[highlighted]:bg-gray-100"
                  onSelect={() => void exportarExcel("consolidado")}
                >
                  Consolidado (todas las pestañas)
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {datos?.carga && (
        <div className="text-xs text-gray-500">
          <p>
            Carga consultada: <strong>{datos.carga.semana}</strong> ·{" "}
            <strong>{datos.carga.nombreArchivo}</strong> · Evaluación{" "}
            {datos.carga.fechaCorteISO} ·{" "}
            {datos.carga.totalRegistros.toLocaleString("es-EC")} registros
          </p>
        </div>
      )}

      {datos?.carga && (
        <div className="grid gap-3 rounded-lg border border-gray-200 bg-white p-3 text-xs leading-5 text-gray-700 md:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold">
              Significado de los colores · evaluación al{" "}
              {datos.carga.fechaCorteISO}
            </p>
            <p>🔴 Rojo: contrato pendiente vencido en un año anterior.</p>
            <p>
              🟠 Naranja: más de 30 días vencido en el año actual o menos del 50
              % pagado.
            </p>
            <p>
              🟡 Amarillo: entre 50 % y 75 % pagado, sin superar 30 días de
              vencimiento.
            </p>
            <p>
              🟢 Verde: más del 75 % pagado, sin superar 30 días de vencimiento.
            </p>
            <p>⚪ Revisión: datos incompletos, duplicados o inconsistentes.</p>
            <p className="mt-1">
              El porcentaje se calcula con el monto abonado y el total. Una
              reventa se bloquea si el cliente tiene algún contrato no verde,
              incluso en otra categoría.
            </p>
          </div>
          <div>
            <p className="mb-1 font-semibold">Clasificacion de clientes</p>
            <p>
              Premium: al dia, sin atrasos observados en las carteras
              disponibles.
            </p>
            <p>Medio: al dia, con atrasos observados anteriormente.</p>
            <p>Bajo: tiene al menos una cuota vencida.</p>
            <p>Por revisar: faltan datos de cuotas vencidas.</p>
          </div>
        </div>
      )}

      {datos?.carga && !datos.carga.esActiva && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold">Carga inactiva · solo lectura</p>
            <p className="text-xs">Estás consultando una semana anterior.</p>
          </div>
          <button
            type="button"
            onClick={() => cambiarSemana("")}
            className="self-start font-bold underline"
          >
            Volver a la semana vigente
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-1">
        {PESTANAS.map((pestana) => (
          <button
            key={pestana.id}
            type="button"
            onClick={() => cambiarTab(pestana.id)}
            className={`rounded-t-lg px-3 py-2 text-sm font-semibold ${
              tab === pestana.id
                ? pestana.id === "sin-contrato"
                  ? "border border-b-0 border-green-200 bg-green-50 text-green-700"
                  : "border border-b-0 border-gray-200 bg-white text-primary"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            {pestana.etiqueta}
          </button>
        ))}
      </div>

      {cargaPendiente && (esVistaAuxiliar(tab) || tab === "resumen") ? (
        <p role="status" className="text-sm text-gray-500">Cargando cartera…</p>
      ) : tab === "envios" ? (
        datos?.carga ? (
          <EnviosVendedores
            key={datos.carga.id}
            cargaId={datos.carga.id}
            vendedor={vendedorEnvios}
            onVendedor={setVendedorEnvios}
            busqueda={busquedaEnvios}
            onBusqueda={setBusquedaEnvios}
            estado={estadoEnvios}
            onEstado={setEstadoEnvios}
            ubicacion={ubicacionEnvios}
            onUbicacion={setUbicacionEnvios}
            ordenUbicacion={ordenUbicacionEnvios}
            onOrdenUbicacion={setOrdenUbicacionEnvios}
            onConfigurarColumnas={() => setModalColumnas(true)}
          />
        ) : (
          <p className="text-sm text-gray-500">No hay cartera seleccionada.</p>
        )
      ) : tab === "clasificacion" ? (
        datos?.carga ? (
          <ClasificacionClientes
            key={datos.carga.id}
            cargaId={datos.carga.id}
            filtro={filtroClasificacion}
            busqueda={busquedaClasificacion}
            onFiltro={setFiltroClasificacion}
            onBusqueda={setBusquedaClasificacion}
          />
        ) : (
          <p className="text-sm text-gray-500">
            No hay una cartera seleccionada.
          </p>
        )
      ) : tab === "resumen" ? (
        datos ? (
          <ResumenGeneral datos={datos} />
        ) : (
          <p className="text-sm text-gray-500">Cargando resumen…</p>
        )
      ) : (
        <>
          <FiltrosDocumentos
            tab={tab}
            filtros={filtros}
            onChange={cambiarFiltros}
            categorias={categoriasVisibles}
            provincias={datos?.provincias ?? []}
            cuotas={datos?.cuotas ?? []}
          />
          <DocumentosTabla
            documentos={datos?.documentos ?? []}
            columnasVisibles={columnasVisibles}
            onConfigurar={() => setModalColumnas(true)}
            pagina={datos?.pagina ?? pagina}
            porPagina={datos?.porPagina ?? 25}
            tamano={tamano}
            onTamano={(valor) => {
              setTamano(valor);
              setPagina(1);
            }}
            cargando={cargaPendiente}
            total={datos?.totalDocumentos ?? 0}
            onPagina={cambiarPagina}
            onVerPagados={(identificacion) => void verPagados(identificacion)}
            esSinContrato={tab === "sin-contrato"}
            orden={orden}
            onOrden={cambiarOrden}
          />
        </>
      )}

      {modalColumnas && (
        <ModalColumnas
          columnas={tab === "envios" ? COLUMNAS_ENVIOS : COLUMNAS_SEMAFORO}
          columnasVisibles={
            tab === "envios" ? columnasEnvios : columnasVisibles
          }
          onAplicar={(columnas) => {
            if (tab === "envios") setColumnasEnvios(columnas);
            else setColumnasVisibles(columnas);
            setModalColumnas(false);
          }}
          onCerrar={() => setModalColumnas(false)}
        />
      )}

      {identificacionPagados && (
        <HistorialPagadosDialog
          identificacion={identificacionPagados}
          documentos={pagados}
          cargando={cargandoPagados}
          onCerrar={() => setIdentificacionPagados("")}
        />
      )}
    </div>
  );
}
