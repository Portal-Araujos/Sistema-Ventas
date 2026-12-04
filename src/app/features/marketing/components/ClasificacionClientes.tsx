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

type Clase = "BAJO" | "MEDIO" | "PREMIUM" | "REVISION";
type Cliente = {
  identificacion: string;
  nombre: string;
  documentos: number;
  vencidas: number;
  clasificacion: Clase;
};
const NOMBRES: Record<Clase, string> = {
  BAJO: "Bajo",
  MEDIO: "Medio",
  PREMIUM: "Premium",
  REVISION: "Por revisar",
};
const MOTIVOS: Record<Clase, string> = {
  BAJO: "Tiene al menos una cuota vencida.",
  MEDIO: "Actualmente al dia; se observo un atraso anterior.",
  PREMIUM: "Al dia, sin atrasos observados en las carteras disponibles.",
  REVISION: "Faltan datos de cuotas vencidas.",
};
const COLORES: Record<Clase, string> = {
  BAJO: "bg-red-100 text-red-800",
  MEDIO: "bg-yellow-100 text-yellow-800",
  PREMIUM: "bg-green-100 text-green-800",
  REVISION: "bg-gray-100 text-gray-700",
};

export default function ClasificacionClientes({
  cargaId,
}: {
  cargaId: string;
}) {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [filtro, setFiltro] = useState("");
  const [busqueda, setBusqueda] = useState("");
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
        const datos: { clientes: Cliente[] } = await respuesta.json();
        setClientes(datos.clientes);
        setEstado("listo");
      })
      .catch(() => {
        if (!control.signal.aborted) setEstado("error");
      });
    return () => control.abort();
  }, [cargaId]);
  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase();
    return clientes.filter(
      (cliente) =>
        (!filtro || cliente.clasificacion === filtro) &&
        `${cliente.nombre} ${cliente.identificacion}`
          .toLocaleLowerCase()
          .includes(texto),
    );
  }, [clientes, filtro, busqueda]);
  const paginas = Math.max(1, Math.ceil(filtrados.length / 15));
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
              setBusqueda(e.target.value);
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
              setFiltro(e.target.value);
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
                .slice((pagina - 1) * 15, pagina * 15)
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
          <div className="flex gap-2">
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
