"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/components/shared/PermissionsProvider";

type Vendedor = { id: string; nombre: string };
type Movimiento = {
  tipoMovimiento: string;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  novedad: string | null;
  createdAt: string;
  ejecutadoPor: { nombre: string };
  usuarioOrigen: { nombre: string } | null;
  usuarioDestino: { nombre: string } | null;
};
type Historial = {
  codigo: string;
  estado: string;
  motivoBloqueo: string | null;
  movimientos: Movimiento[];
};
type Billete = {
  id: string;
  codigo: string;
  estado: string;
  denominacion: number;
};
export default function ArqueoAsignacion() {
  const { can } = usePermissions();
  const [vendedores, setVendedores] = useState<Vendedor[]>([]);
  const [vendedorId, setVendedorId] = useState("");
  const [billetes, setBilletes] = useState<Billete[]>([]);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<{
    campo: "codigo" | "estado" | "denominacion";
    asc: boolean;
  }>({ campo: "codigo", asc: true });
  const [numeros, setNumeros] = useState("");
  const [denominacion, setDenominacion] = useState("1");
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState("");
  useEffect(() => {
    if (!mensaje) return;
    const temporizador = setTimeout(() => setMensaje(""), 5000);
    return () => clearTimeout(temporizador);
  }, [mensaje]);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const control = new AbortController();
    void fetch("/api/usuarios/vendedores", { signal: control.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setVendedores(await r.json());
      })
      .catch(() => {
        if (!control.signal.aborted)
          setMensaje("No se pudieron consultar los vendedores.");
      });
    return () => control.abort();
  }, []);
  useEffect(() => {
    if (!vendedorId) return;
    const control = new AbortController();
    void fetch(
      `/api/billetes/arqueo?vendedorId=${encodeURIComponent(vendedorId)}`,
      { signal: control.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setBilletes((await r.json()).billetes);
      })
      .catch(() => {
        if (!control.signal.aborted)
          setMensaje("No se pudo consultar el arqueo.");
      });
    return () => control.abort();
  }, [vendedorId]);
  const ejecutar = async (url: string, datos: unknown) => {
    setOcupado(true);
    setMensaje("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
      const cuerpo = await r.json();
      if (!r.ok) throw new Error(cuerpo.error);
      setMensaje("Operacion registrada correctamente.");
      setSeleccion([]);
      const consulta = await fetch(
        `/api/billetes/arqueo?vendedorId=${encodeURIComponent(vendedorId)}`,
      );
      if (consulta.ok) setBilletes((await consulta.json()).billetes);
    } catch (error) {
      setMensaje(
        error instanceof Error
          ? error.message
          : "No se pudo completar la operacion.",
      );
    } finally {
      setOcupado(false);
    }
  };
  const verHistorial = async (codigo: string) => {
    setMensaje("");
    try {
      const respuesta = await fetch(
        `/api/billetes/historial?codigo=${encodeURIComponent(codigo)}`,
        { cache: "no-store" },
      );
      const datos = await respuesta.json();
      if (!respuesta.ok)
        throw new Error(datos.error || "No se pudo consultar el historial.");
      setHistorial(datos);
    } catch (error) {
      setMensaje(
        error instanceof Error
          ? error.message
          : "No se pudo consultar el historial.",
      );
    }
  };
  const asignar = () => {
    const partes = numeros.split(/[\s,;]+/).filter(Boolean);
    const valores: number[] = [];
    for (const parte of partes) {
      const rango = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(parte);
      if (!rango) {
        setMensaje("Ingrese numeros o rangos como 1-25, separados por comas.");
        return;
      }
      const inicio = Number(rango[1]),
        fin = Number(rango[2] ?? rango[1]);
      if (
        inicio < 1 ||
        fin > 999999 ||
        fin < inicio ||
        fin - inicio >= 500 ||
        valores.length + fin - inicio + 1 > 500
      ) {
        setMensaje(
          "Rango invalido; puede asignar hasta 500 billetes por operacion.",
        );
        return;
      }
      for (let n = inicio; n <= fin; n++) valores.push(n);
    }
    if (!valores.length || new Set(valores).size !== valores.length) {
      setMensaje("Ingrese numeros sin repetir.");
      return;
    }
    void ejecutar("/api/billetes/asignaciones", {
      vendedorId,
      codigos: valores.map(
        (n) => `AD${denominacion}-${String(n).padStart(6, "0")}`,
      ),
    });
  };
  const visibles = billetes
    .filter((b) =>
      `${b.codigo} ${b.estado} ${b.denominacion}`
        .toLowerCase()
        .includes(busqueda.trim().toLowerCase()),
    )
    .sort((a, b) => {
      const resultado =
        orden.campo === "denominacion"
          ? a.denominacion - b.denominacion
          : a[orden.campo].localeCompare(b[orden.campo], "es", {
              numeric: true,
            });
      return orden.asc ? resultado : -resultado;
    });
  const ordenar = (campo: "codigo" | "estado" | "denominacion") =>
    setOrden((actual) => ({
      campo,
      asc: actual.campo === campo ? !actual.asc : true,
    }));
  return (
    <section className="space-y-4 rounded-xl border border-border shadow-sm bg-white p-4">
      <h2 className="font-semibold">Asignacion y arqueo por vendedor</h2>
      {mensaje && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[9999] max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl"
        >
          {mensaje}
        </div>
      )}
      <label className="block text-sm">
        Vendedor
        <select
          className="mt-1 block w-full rounded border border-gray-300 p-2"
          value={vendedorId}
          onChange={(e) => {
            setVendedorId(e.target.value);
            setSeleccion([]);
            setBilletes([]);
          }}
        >
          <option value="">Seleccione un vendedor</option>
          {vendedores.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nombre}
            </option>
          ))}
        </select>
      </label>
      {can("billetes:asignar") && (
        <div className="flex flex-wrap gap-2">
          <select
            className="rounded border border-gray-300 p-2"
            value={denominacion}
            onChange={(e) => setDenominacion(e.target.value)}
          >
            {[1, 5, 10, 20, 50].map((n) => (
              <option key={n} value={n}>
                AD{n}
              </option>
            ))}
          </select>
          <input
            className="min-w-48 flex-1 rounded border border-gray-300 p-2"
            placeholder="Ej.: 1-25, 30, 35"
            value={numeros}
            onChange={(e) => setNumeros(e.target.value)}
          />
          <Button
            type="button"
            disabled={!vendedorId || ocupado}
            onClick={asignar}
          >
            Asignar
          </Button>
        </div>
      )}
      <p className="text-sm">
        Asignados: {billetes.filter((b) => b.estado === "ASIGNADO").length} |
        Pendientes:{" "}
        {billetes.filter((b) => b.estado === "PENDIENTE_FACTURACION").length} |
        Activos: {billetes.filter((b) => b.estado === "ACTIVADO").length}
      </p>
      <label className="block text-sm">
        Buscar billete
        <input
          className="mt-1 block w-full rounded border border-gray-300 p-2"
          placeholder="Codigo, estado o valor"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </label>
      <div className="max-h-80 shadow-sm border border-gray-200 overflow-auto">
        <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="w-full min-w-96 text-left text-sm">
          <TableHeader className="sticky top-0 z-10 bg-gray-50">
            <TableRow>
              <TableHead className="font-semibold text-gray-700">
                Selección
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                <button type="button" onClick={() => ordenar("codigo")}>
                  Código{" "}
                </button>
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                <button type="button" onClick={() => ordenar("estado")}>
                  Estado{" "}
                </button>
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                <button type="button" onClick={() => ordenar("denominacion")}>
                  Valor{" "}
                </button>
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Historial
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((b) => (
              <TableRow
                key={b.id}
                className={`border-t ${b.estado === "ACTIVADO" ? "bg-green-50" : b.estado === "BLOQUEADO" ? "bg-amber-50" : ""}`}
              >
                <TableCell>
                  <input
                    type="checkbox"
                    checked={seleccion.includes(b.codigo)}
                    onChange={(e) =>
                      setSeleccion((actual) =>
                        e.target.checked
                          ? [...actual, b.codigo]
                          : actual.filter((c) => c !== b.codigo),
                      )
                    }
                  />
                </TableCell>
                <TableCell className="py-2">{b.codigo}</TableCell>
                <TableCell>{b.estado}</TableCell>
                <TableCell>${b.denominacion}</TableCell>
                <TableCell>
                  {(can("billetes:ver") || can("billetes:revisar")) && (
                    <button
                      type="button"
                      className="text-blue-700 underline"
                      onClick={() => void verHistorial(b.codigo)}
                    >
                      Ver historial
                    </button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {historial && (
        <section
          className="rounded-lg shadow-sm border border-gray-200 p-3"
          aria-label={`Historial ${historial.codigo}`}
        >
          <div className="flex justify-between gap-2">
            <h3 className="font-semibold">
              Historial del: {historial.codigo} - ESTADO:{historial.estado}
            </h3>
            <button
              type="button"
              className="text-sm underline"
              onClick={() => setHistorial(null)}
            >
              Cerrar
            </button>
          </div>
          {historial.motivoBloqueo && (
            <p className="text-sm">
              Motivo del bloqueo: {historial.motivoBloqueo}
            </p>
          )}
          <div className="overflow-x-auto">
            <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="mt-2 w-full min-w-[650px] text-left text-sm">
              <TableHeader className="sticky top-0 z-10 bg-gray-50">
                <TableRow>
                  <TableHead className="font-semibold text-gray-700">
                    Fecha
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Movimiento
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Estado (Antes / Nuevo)
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Responsable
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Origen / destino
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Motivo
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historial.movimientos.map((m, i) => (
                  <TableRow key={`${m.createdAt}-${i}`} className="border-t">
                    <TableCell className="py-2">
                      {new Date(m.createdAt).toLocaleString("es-EC", {
                        timeZone: "America/Guayaquil",
                      })}
                    </TableCell>
                    <TableCell>{m.tipoMovimiento}</TableCell>
                    <TableCell>
                      {m.estadoAnterior || "-"} / {m.estadoNuevo || "-"}
                    </TableCell>
                    <TableCell>{m.ejecutadoPor.nombre}</TableCell>
                    <TableCell>
                      {m.usuarioOrigen?.nombre || "-"} /{" "}
                      {m.usuarioDestino?.nombre || "-"}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {m.novedad || "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!historial.movimientos.length && (
              <p className="py-3 text-sm text-gray-500">
                No hay movimientos registrados.
              </p>
            )}
          </div>
        </section>
      )}
      <input
        className="w-full rounded border border-gray-300 p-2"
        placeholder="Motivo o novedad"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["DEVOLUCION", "billetes:arqueo", "Recibir devolucion"],
            ["BLOQUEO", "billetes:bloquear", "Bloquear"],
            ["ANULACION", "billetes:anular", "Anular"],
            ["EXTRAVIO", "billetes:anular", "Reportar extravio"],
          ] as const
        )
          .filter(([, permiso]) => can(permiso))
          .map(([accion, , texto]) => (
            <Button
              key={accion}
              variant="outline"
              disabled={ocupado || !seleccion.length}
              onClick={() =>
                void ejecutar("/api/billetes/arqueo", {
                  accion,
                  codigos: seleccion,
                  motivo,
                })
              }
            >
              {texto}
            </Button>
          ))}
        {can("billetes:reactivar") && (
          <Button
            variant="outline"
            disabled={ocupado || seleccion.length !== 1 || !motivo.trim()}
            onClick={() =>
              void ejecutar("/api/billetes/reactivar", {
                codigo: seleccion[0],
                motivo,
              })
            }
          >
            Reactivar seleccionado
          </Button>
        )}
      </div>
    </section>
  );
}
