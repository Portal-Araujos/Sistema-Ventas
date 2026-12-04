"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
export default function AsignarLote({
  loteId,
  onAsignado,
}: {
  loteId: string;
  onAsignado: () => void;
}) {
  const [vendedores, setVendedores] = useState<
    { id: string; nombre: string }[]
  >([]);
  const [vendedorId, setVendedorId] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    void fetch("/api/usuarios/vendedores", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        setVendedores(await r.json());
      })
      .catch(() => {
        if (!c.signal.aborted)
          setMensaje("No se pudieron cargar los vendedores.");
      });
    return () => c.abort();
  }, []);
  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(() => setMensaje(""), 5000);
    return () => clearTimeout(t);
  }, [mensaje]);
  const asignar = async () => {
    setOcupado(true);
    try {
      const r = await fetch("/api/billetes/asignaciones/lote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loteId, vendedorId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setMensaje(`Se asignaron ${d.asignados} billetes.`);
      onAsignado();
    } catch (e) {
      setMensaje(
        e instanceof Error ? e.message : "No se pudo asignar el lote.",
      );
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      {mensaje && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[9999] rounded-xl bg-slate-900 px-5 py-3 text-sm text-white shadow-xl"
        >
          {mensaje}
        </div>
      )}
      <select
        aria-label="Vendedor para asignar lote"
        className="rounded border border-gray-300 p-2 text-sm"
        value={vendedorId}
        onChange={(e) => setVendedorId(e.target.value)}
      >
        <option value="">Seleccione vendedor</option>
        {vendedores.map((v) => (
          <option key={v.id} value={v.id}>
            {v.nombre}
          </option>
        ))}
      </select>
      <Button
        type="button"
        variant="outline"
        disabled={!vendedorId || ocupado}
        onClick={() => void asignar()}
      >
        Asignar lote completo
      </Button>
    </div>
  );
}
