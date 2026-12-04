"use client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { useEffect, useMemo, useState } from "react";
type Billete = {
  vendedorActual: { id: string; nombre: string } | null;
  codigo: string;
  denominacion: number;
  estado: string;
  fechaCaducidad: string | null;
  venta: { numContrato: string } | null;
  lote: { campana: { nombre: string } };
};
export default function MisBilletes() {
  const [billetes, setBilletes] = useState<Billete[]>([]);
  const [todos, setTodos] = useState(false);
  const [estadoFiltro, setEstado] = useState("");
  const [vendedor, setVendedor] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const control = new AbortController();
    void fetch("/api/billetes/mis-billetes", {
      signal: control.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const datos = await r.json();
        setBilletes(datos.billetes);
        setTodos(datos.todos);
      })
      .catch(() => {
        if (!control.signal.aborted)
          setError("No se pudieron consultar tus billetes.");
      });
    return () => control.abort();
  }, []);
  const visibles = useMemo(
    () =>
      billetes.filter(
        (b) =>
          (!estadoFiltro || b.estado === estadoFiltro) &&
          (!vendedor || b.vendedorActual?.id === vendedor) &&
          `${b.codigo} ${b.estado} ${b.lote.campana.nombre} ${b.venta?.numContrato || ""}`
            .toLowerCase()
            .includes(busqueda.trim().toLowerCase()),
      ),
    [billetes, busqueda, estadoFiltro, vendedor],
  );
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Mis billetes promocionales</h1>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["ASIGNADO", "Disponibles"],
            ["PENDIENTE_FACTURACION", "Pendientes"],
            ["ACTIVADO", "Activos"],
            ["CANJEADO", "Canjeados"],
          ] as const
        ).map(([estado, nombre]) => (
          <button
            type="button"
            key={estado}
            onClick={() =>
              setEstado((actual) => (actual === estado ? "" : estado))
            }
            className={`rounded-lg border bg-white p-3 text-left ${estado === estadoFiltro ? "ring-2 ring-red-500" : ""}`}
          >
            <p className="text-xs">{nombre}</p>
            <p className="text-xl font-semibold">
              {billetes.filter((b) => b.estado === estado).length}
            </p>
          </button>
        ))}
      </div>
      {todos && (
        <label className="block text-sm">
          Vendedor
          <select
            className="mt-1 block w-full rounded border p-2"
            value={vendedor}
            onChange={(e) => setVendedor(e.target.value)}
          >
            <option value="">Todos</option>
            {Array.from(
              new Map(
                billetes
                  .filter((b) => b.vendedorActual)
                  .map((b) => [b.vendedorActual!.id, b.vendedorActual!.nombre]),
              ),
            ).map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        
      )}
      <label className="block text-sm">
        Buscar
        <input
          className="mt-1 block w-full rounded border p-2"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Codigo, estado, campana o contrato"
        />
      </label>
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto flex flex-col">
        <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="w-full min-w-[650px] text-left text-sm">
          <TableHeader className="sticky top-0 z-10 bg-gray-50">
            <TableRow>
              <TableHead className="p-2">Código</TableHead>
              {todos && <TableHead className="font-semibold text-gray-700">Vendedor</TableHead>}
              <TableHead className="font-semibold text-gray-700">Estado</TableHead>
              <TableHead className="font-semibold text-gray-700">Campaña</TableHead>
              <TableHead className="font-semibold text-gray-700">Contrato</TableHead>
              <TableHead className="font-semibold text-gray-700">Caducidad</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((b) => (
              <TableRow
                key={b.codigo}
                className={`border-t ${b.estado === "ACTIVADO" ? "bg-green-50" : ""}`}
              >
                <TableCell className="p-2">{b.codigo}</TableCell>
                {todos && <TableCell>{b.vendedorActual?.nombre || "-"}</TableCell>}
                <TableCell>{b.estado}</TableCell>
                <TableCell>{b.lote.campana.nombre}</TableCell>
                <TableCell>{b.venta?.numContrato || "-"}</TableCell>
                <TableCell>{b.fechaCaducidad?.slice(0, 10) || "Sin fecha"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!visibles.length && (
          <p className="p-4 text-sm text-gray-500">
            No hay billetes para mostrar.
          </p>
        )}
      </div>
    </section>
  );
}
