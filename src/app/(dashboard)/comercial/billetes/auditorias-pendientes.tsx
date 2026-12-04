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

type Pendiente = {
  ventaId: string;
  contrato: string;
  vendedor: string;
  campana: string;
  desde: string;
  horasAlerta: number;
  billetes: number;
  vencida: boolean;
};
export default function AuditoriasPendientes() {
  const [filas, setFilas] = useState<Pendiente[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    const control = new AbortController();
    void fetch("/api/billetes/pendientes", {
      signal: control.signal,
      cache: "no-store",
    })
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error();
        setFilas((await respuesta.json()).pendientes);
      })
      .catch(() => {
        if (!control.signal.aborted)
          setError("No se pudieron consultar las auditorias pendientes.");
      });
    return () => control.abort();
  }, []);
  return (
    <section className="rounded-xl border border-border shadow-sm bg-white p-4">
      <h2 className="font-semibold">Auditorias pendientes</h2>
      <p className="text-xs text-gray-500">
        La alerta se calcula con el plazo configurado en cada campana.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="overflow-x-auto">
        <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="mt-3 w-full min-w-[680px] text-left text-sm">
          <TableHeader className="sticky top-0 z-10 bg-gray-50">
            <TableRow>
              <TableHead className="font-semibold text-gray-700">
                Contrato
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Vendedor
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Campaña
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Desde
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Billetes
              </TableHead>
              <TableHead className="font-semibold text-gray-700">
                Estado
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map((fila) => (
              <TableRow
                key={`${fila.ventaId}-${fila.campana}`}
                className="border-t"
              >
                <TableCell className="py-2">{fila.contrato}</TableCell>
                <TableCell>{fila.vendedor}</TableCell>
                <TableCell>{fila.campana}</TableCell>
                <TableCell>
                  {new Date(fila.desde).toLocaleString("es-EC", {
                    timeZone: "America/Guayaquil",
                  })}
                </TableCell>
                <TableCell>{fila.billetes}</TableCell>
                <TableCell
                  className={
                    fila.vencida
                      ? "font-semibold text-red-700"
                      : "text-gray-600"
                  }
                >
                  {fila.vencida ? "Plazo superado" : "Pendiente"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!filas.length && !error && (
          <p className="py-4 text-sm text-gray-500">
            No hay billetes pendientes de auditoria.
          </p>
        )}
      </div>
    </section>
  );
}
