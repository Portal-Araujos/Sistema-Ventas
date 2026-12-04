"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useState } from "react";
import { Button } from "@/components/ui/button";
export default function DisponiblesLote({ loteId }: { loteId: string }) {
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const abrir = async () => {
    try {
      const r = await fetch(
        `/api/billetes/lotes/disponibles?loteId=${encodeURIComponent(loteId)}`,
        { cache: "no-store" },
      );
      if (!r.ok) throw new Error();
      const data = await r.json();
      setCodigos(data.billetes.map((b: { codigo: string }) => b.codigo));
    } catch {
      setError("No se pudo consultar la disponibilidad.");
    }
  };
  return (
    <div>
      <Button type="button" variant="outline" onClick={() => void abrir()}>
        Ver disponibles
      </Button>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {codigos && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Billetes disponibles"
        >
          <div className="w-full max-w-lg rounded-xl bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">
                Billetes disponibles ({codigos.length})
              </h3>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCodigos(null)}
              >
                Cerrar
              </Button>
            </div>
            <div className="mt-3 max-h-[60vh] overflow-auto">
              <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="w-full text-sm">
                <TableHeader className="sticky top-0 z-10 bg-gray-50">
                  <TableRow className="border-b">
                    <TableHead className="p-2 text-left">Codigo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {codigos.map((c) => (
                    <TableRow key={c} className="border-b">
                      <TableCell className="p-2">{c}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {!codigos.length && (
                <p className="p-3 text-sm text-gray-500">
                  No quedan billetes disponibles en este lote.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
