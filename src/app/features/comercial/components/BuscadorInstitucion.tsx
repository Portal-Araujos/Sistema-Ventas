"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export type Institucion = {
  id: string;
  nombre: string;
  provincia: string;
  canton: string;
};

export default function BuscadorInstitucion({
  id,
  elegida,
  onElegir,
}: {
  id: string;
  elegida: Institucion | null;
  onElegir: (institucion: Institucion | null) => void;
}) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<Institucion[] | null>(null);
  const [error, setError] = useState(false);
  const termino = texto.trim();
  const buscando = !elegida && termino.length >= 2;

  useEffect(() => {
    if (!buscando) return;
    const control = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/instituciones?selector=simulador&limit=20&search=${encodeURIComponent(termino)}`,
          { signal: control.signal },
        );
        if (!res.ok) throw new Error();
        const json = await res.json();
        setResultados(Array.isArray(json) ? json : json.data);
        setError(false);
      } catch {
        if (!control.signal.aborted) setError(true);
      }
    }, 300);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [buscando, termino]);

  return (
    <div className="relative">
      <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
      <Input
        id={id}
        autoComplete="off"
        className="pl-9 h-9 text-sm bg-white font-bold"
        placeholder="Escribe el nombre de la institución..."
        value={elegida ? `${elegida.nombre} (${elegida.canton})` : texto}
        onChange={(e) => {
          setTexto(elegida ? "" : e.target.value);
          setResultados(null);
          onElegir(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      />
      {buscando && (
        <ul className="absolute z-50 mt-1 w-full max-h-48 overflow-y-auto border border-gray-200 rounded-lg bg-white shadow-xl divide-y divide-gray-100">
          {!resultados?.length && (
            <li className="p-3 text-xs text-gray-500">
              {error
                ? "No se pudo buscar. Intenta de nuevo."
                : resultados
                  ? "No hay instituciones con ese nombre."
                  : "Buscando..."}
            </li>
          )}
          {resultados?.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="w-full p-2 text-left hover:bg-gray-50"
                onClick={() => onElegir(i)}
              >
                <span className="block text-sm font-bold text-gray-900">
                  {i.nombre}
                </span>
                <span className="text-xs text-gray-500">
                  {i.provincia} / {i.canton}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
