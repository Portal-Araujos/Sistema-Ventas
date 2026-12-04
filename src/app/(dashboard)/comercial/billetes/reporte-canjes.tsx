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
import { Button } from "@/components/ui/button";
const fechaLocal = (fecha: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(fecha));
type Canje = {
  id: string;
  fechaReclamo: string;
  personaReclama: string;
  telefono: string;
  totalCanjeado: string;
  descripcionEntrega: string | null;
  novedad: string | null;
  skuReferencia: { codigo: string; tipoRopa: string } | null;
  usuarioCajero: { nombre: string };
  billetes: { codigo: string; denominacion: number }[];
};
export default function ReporteCanjes({
  actualizacion,
}: {
  actualizacion: number;
}) {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [canjes, setCanjes] = useState<Canje[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [detalle, setDetalle] = useState<Canje | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    void fetch("/api/billetes/canjes", { signal: c.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setCanjes((await r.json()).canjes);
      })
      .catch(() => {
        if (!c.signal.aborted)
          setError("No se pudo consultar el reporte de canjes.");
      });
    return () => c.abort();
  }, [actualizacion]);
  const visibles = useMemo(
    () =>
      canjes.filter(
        (c) =>
          (!desde || fechaLocal(c.fechaReclamo) >= desde) &&
          (!hasta || fechaLocal(c.fechaReclamo) <= hasta) &&
          `${c.personaReclama} ${c.telefono} ${c.usuarioCajero.nombre} ${c.billetes.map((b) => b.codigo).join(" ")}`
            .toLowerCase()
            .includes(busqueda.trim().toLowerCase()),
      ),
    [canjes, busqueda, desde, hasta],
  );
  const exportarExcel = async () => {
    try {
      const ExcelJS = await import("exceljs");
      const libro = new ExcelJS.Workbook();
      const hoja = libro.addWorksheet("Canjes");
      hoja.addRow([
        "Fecha",
        "Reclamante",
        "Telefono",
        "Valor",
        "Registrado por",
        "Entrega",
        "SKU",
        "Novedad",
        "Billetes",
      ]);
      for (const c of visibles)
        hoja.addRow([
          new Date(c.fechaReclamo).toLocaleString("es-EC", {
            timeZone: "America/Guayaquil",
          }),
          c.personaReclama,
          c.telefono,
          Number(c.totalCanjeado),
          c.usuarioCajero.nombre,
          c.descripcionEntrega || "",
          c.skuReferencia?.codigo || "",
          c.novedad || "",
          c.billetes.map((b) => b.codigo).join(", "),
        ]);
      hoja.columns.forEach((columna) => {
        columna.width = 24;
      });
      hoja.getRow(1).font = { bold: true };
      const buffer = await libro.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = "reporte-canjes.xlsx";
      enlace.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("No se pudo descargar el reporte.");
    }
  };
  const imprimir = () => {
    const ventana = window.open("", "_blank");
    if (!ventana) {
      setError("Permite ventanas emergentes para imprimir el reporte.");
      return;
    }
    const doc = ventana.document;
    doc.title = "Reporte de canjes";
    const titulo = doc.createElement("h1");
    titulo.textContent = "Reporte de canjes";
    doc.body.appendChild(titulo);
    const tabla = doc.createElement("table");
    tabla.style.borderCollapse = "collapse";
    tabla.style.width = "100%";
    const filas = [
      [
        "Fecha",
        "Reclamante",
        "Telefono",
        "Valor",
        "Registrado por",
        "Entrega",
        "SKU",
        "Novedad",
        "Billetes",
      ],
      ...visibles.map((c) => [
        new Date(c.fechaReclamo).toLocaleString("es-EC", {
          timeZone: "America/Guayaquil",
        }),
        c.personaReclama,
        c.telefono,
        String(c.totalCanjeado),
        c.usuarioCajero.nombre,
        c.descripcionEntrega || "",
        c.skuReferencia?.codigo || "",
        c.novedad || "",
        c.billetes.map((b) => b.codigo).join(", "),
      ]),
    ];
    for (const fila of filas) {
      const tr = doc.createElement("tr");
      for (const valor of fila) {
        const celda = doc.createElement("td");
        celda.textContent = valor;
        celda.style.border = "1px solid #999";
        celda.style.padding = "4px";
        tr.appendChild(celda);
      }
      tabla.appendChild(tr);
    }
    doc.body.appendChild(tabla);
    ventana.focus();
    ventana.print();
  };
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Desde
          <input
            type="date"
            className="block rounded border border-gray-300 p-2"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Hasta
          <input
            type="date"
            className="block rounded border border-gray-300 p-2"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={() => void exportarExcel()}
          disabled={!visibles.length}
        >
          Descargar Excel
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={imprimir}
          disabled={!visibles.length}
        >
          Imprimir / Guardar PDF
        </Button>
      </div>
      <label className="block text-sm">
        Buscar canje
        <input
          className="mt-1 block w-full rounded border border-gray-300 p-2"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Cliente, telefono, usuario o codigo"
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-col overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="w-full min-w-[700px] table-fixed">
          <TableHeader className="sticky top-0 z-10 bg-gray-50">
            <TableRow>
              {[
                "Fecha",
                "Reclamante",
                "Telefono",
                "Valor",
                "Registrado por",
                "Accion",
              ].map((nombre) => (
                <TableHead className="font-semibold text-gray-700" key={nombre}>
                  {nombre}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  {new Date(c.fechaReclamo).toLocaleString("es-EC", {
                    timeZone: "America/Guayaquil",
                  })}
                </TableCell>
                <TableCell>{c.personaReclama}</TableCell>
                <TableCell>{c.telefono}</TableCell>
                <TableCell>${c.totalCanjeado}</TableCell>
                <TableCell>{c.usuarioCajero.nombre}</TableCell>
                <TableCell>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDetalle(c)}
                  >
                    Ver detalle
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!visibles.length && (
          <p className="p-4 text-sm text-gray-500">
            No hay canjes para mostrar.
          </p>
        )}
      </div>
      {detalle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle del canje"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="flex justify-between">
              <h3 className="font-bold">Detalle del canje</h3>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDetalle(null)}
              >
                Cerrar
              </Button>
            </div>
            <p className="mt-3">
              Reclama: {detalle.personaReclama} · {detalle.telefono}
            </p>
            <p>Registrado por: {detalle.usuarioCajero.nombre}</p>
            <p>Entrega: {detalle.descripcionEntrega || "-"}</p>
            <p>
              SKU:{" "}
              {detalle.skuReferencia
                ? `${detalle.skuReferencia.codigo} - ${detalle.skuReferencia.tipoRopa}`
                : "-"}
            </p>
            <p>Novedad: {detalle.novedad || "-"}</p>
            <p>Billetes: {detalle.billetes.map((b) => b.codigo).join(", ")}</p>
          </div>
        </div>
      )}
    </section>
  );
}
