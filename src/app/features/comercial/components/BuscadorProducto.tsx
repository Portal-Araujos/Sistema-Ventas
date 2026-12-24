"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { ProductoCatalogo } from "@/lib/promociones";

const MAXIMO = 20;

export function EtiquetaBodega({ linea }: { linea: "TEXTIL" | "ELECTRO" }) {
  return (
    <span
      className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${linea === "ELECTRO" ? "bg-purple-50 text-purple-700 border-purple-200" : "bg-blue-50 text-blue-700 border-blue-200"}`}
    >
      {linea}
    </span>
  );
}

export default function BuscadorProducto<P extends ProductoCatalogo>({
  id,
  productos,
  onElegir,
  nota,
}: {
  id: string;
  productos: P[] | null;
  onElegir: (producto: P) => void;
  nota?: (producto: P) => string; // Texto a la derecha, por ejemplo el precio
}) {
  const [texto, setTexto] = useState("");
  const terminos = texto.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const encontrados = terminos.length
    ? (productos ?? []).filter((p) => {
        const contenido =
          `${p.codigo} ${p.tipo} ${p.nombre} ${p.detalle}`.toLowerCase();
        return terminos.every((t) => contenido.includes(t));
      })
    : [];

  return (
    <div>
      <div className="relative">
        <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
        <Input
          id={id}
          autoComplete="off"
          className="pl-9 h-9 text-sm bg-white"
          placeholder={
            productos
              ? "Buscar por código, producto, color o talla..."
              : "Cargando productos..."
          }
          disabled={!productos}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
      </div>
      {!!terminos.length && (
        <ul className="mt-1 max-h-48 overflow-y-auto border border-gray-200 rounded-lg bg-white divide-y divide-gray-100">
          {!encontrados.length && (
            <li className="p-3 text-xs text-gray-500">
              No hay productos activos con ese texto.
            </li>
          )}
          {encontrados.slice(0, MAXIMO).map((p) => (
            <li key={`${p.linea}-${p.id}`}>
              <button
                type="button"
                className="w-full flex items-center gap-2 p-2 text-left text-xs hover:bg-gray-50"
                onClick={() => {
                  onElegir(p);
                  setTexto("");
                }}
              >
                <EtiquetaBodega linea={p.linea} />
                <span className="font-mono font-bold text-gray-700">
                  {p.codigo}
                </span>
                <span className="font-bold text-gray-900">{p.nombre}</span>
                <span className="text-gray-500 truncate">{p.detalle}</span>
                {nota && (
                  <span className="ml-auto shrink-0 font-bold text-gray-700">
                    {nota(p)}
                  </span>
                )}
              </button>
            </li>
          ))}
          {encontrados.length > MAXIMO && (
            <li className="p-2 text-[11px] text-gray-500 bg-gray-50">
              Hay {encontrados.length} resultados. Escribe más para afinar.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
