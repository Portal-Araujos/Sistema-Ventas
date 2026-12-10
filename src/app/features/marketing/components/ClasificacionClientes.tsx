"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  filtrarClasificacion,
  NOMBRES_CLASIFICACION as NOMBRES,
  MOTIVOS_CLASIFICACION as MOTIVOS,
  type Clase,
  type ClienteClasificado,
} from "@/lib/marketing/clasificacion";
import TamanoPagina, { type FilasPorPagina } from "./TamanoPagina";

const COLORES: Record<Clase, string> = {
  BAJO: "bg-red-100 text-red-800",
  MEDIO: "bg-yellow-100 text-yellow-800",
  PREMIUM: "bg-green-100 text-green-800",
  REVISION: "bg-gray-100 text-gray-700",
};

export default function ClasificacionClientes({
  cargaId,
  filtro,
  busqueda,
  onFiltro,
  onBusqueda,
}: {
  cargaId: string;
  filtro: string;
  busqueda: string;
  onFiltro: (valor: string) => void;
  onBusqueda: (valor: string) => void;
}) {
  const [clientes, setClientes] = useState<ClienteClasificado[]>([]);
  const [tamano, setTamano] = useState<FilasPorPagina>(25);
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">(
    "cargando",
  );
  useEffect(() => {
    const control = new AbortController();
    void fetch(
      `/api/marketing/clasificacion?cargaId=${encodeURIComponent(cargaId)}`,
      { signal: control.signal, cache: "no-store" },
    )
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error();
        const datos: { clientes: ClienteClasificado[] } = await respuesta.json();
        setClientes(datos.clientes);
        setEstado("listo");
      })
      .catch(() => {
        if (!control.signal.aborted) setEstado("error");
      });
    return () => control.abort();
  }, [cargaId]);
  const filtrados = useMemo(
    () => filtrarClasificacion(clientes, filtro, busqueda),
    [clientes, filtro, busqueda],
  );
  const porPagina = tamano === "todos" ? Math.max(1, filtrados.length) : tamano;
  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 rounded-xl border border-gray-200 bg-white p-4 text-sm">
        <label className="flex min-w-48 flex-1 flex-col gap-1 font-semibold text-gray-700">
          Buscar cliente
          <input
            className="rounded-md border border-gray-300 px-3 py-2 font-normal"
            placeholder="Nombre o identificacion"
            value={busqueda}
            onChange={(e) => {
              onBusqueda(e.target.value);
              setPagina(1);
            }}
          />
        </label>
        <label className="flex flex-col gap-1 font-semibold text-gray-700">
          Clasificacion
          <select
            className="rounded-md border border-gray-300 bg-white px-3 py-2 font-normal"
            value={filtro}
            onChange={(e) => {
              onFiltro(e.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todas</option>
            {Object.entries(NOMBRES).map(([valor, nombre]) => (
              <option key={valor} value={valor}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-200 p-4 text-sm font-semibold text-gray-700">
          {filtrados.length.toLocaleString("es-EC")} clientes
        </div>
        {estado === "cargando" ? (
          <p className="p-8 text-center text-sm text-gray-500">
            Cargando clasificacion...
          </p>
        ) : estado === "error" ? (
          <p role="alert" className="p-8 text-center text-sm text-red-600">
            No se pudo cargar la clasificacion de clientes.
          </p>
        ) : filtrados.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">
            No hay clientes para mostrar con los filtros seleccionados.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Clasificacion</TableHead>
                <TableHead>Contratos</TableHead>
                <TableHead>Cuotas vencidas</TableHead>
                <TableHead>Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados
                .slice((pagina - 1) * porPagina, pagina * porPagina)
                .map((cliente) => (
                  <TableRow key={cliente.identificacion}>
                    <TableCell>
                      <span className="font-semibold">
                        {cliente.nombre || "Sin nombre"}
                      </span>
                      <br />
                      <span className="text-xs text-gray-500">
                        {cliente.identificacion}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${COLORES[cliente.clasificacion]}`}
                      >
                        {NOMBRES[cliente.clasificacion]}
                      </span>
                    </TableCell>
                    <TableCell>{cliente.documentos}</TableCell>
                    <TableCell>{cliente.vencidas}</TableCell>
                    <TableCell className="whitespace-normal">
                      {MOTIVOS[cliente.clasificacion]}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t border-gray-200 p-3 text-xs text-gray-600">
          <span>
            Pagina {pagina} de {paginas}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <TamanoPagina valor={tamano} onChange={(valor) => { setTamano(valor); setPagina(1); }} />
            <button
              type="button"
              disabled={pagina <= 1}
              onClick={() => setPagina(pagina - 1)}
              className="rounded border border-gray-300 px-3 py-1 disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={pagina >= paginas}
              onClick={() => setPagina(pagina + 1)}
              className="rounded border border-gray-300 px-3 py-1 disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
