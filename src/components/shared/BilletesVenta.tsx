"use client";
import { useEffect, useMemo, useRef, useState } from "react";

type Stock = { codigo: string; denominacion: number; lote: { campanaId: string; campana: { nombre: string; compraBase: string; beneficioPorTramo: number; montoMaximo: string; porcentajeMaximo: string } } };
type Solicitud = { monto: number; montoBase: number; codigos: string[] };
type Props = { valorContrato: number; valor?: Solicitud; onChange: (valor: Solicitud | null) => void };
const DENOMINACIONES = [50, 20, 10, 5, 1];
export default function BilletesVenta({ valorContrato, valor, onChange }: Props) {
  const [stock, setStock] = useState<Stock[]>([]);
  const [campana, setCampana] = useState("");
  const [baseEditada, setBaseEditada] = useState<string | null>(null);
  const [cantidadesManual, setCantidadesManual] = useState<Record<number, number> | null>(null);
  const [numeros, setNumeros] = useState<Record<string, string>>({});
  const [mostrarAjustes, setMostrarAjustes] = useState(false);
  const [error, setError] = useState("");
  const [activo, setActivo] = useState(Boolean(valor));
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { const control = new AbortController(); void fetch("/api/billetes/stock-vendedor", { signal: control.signal }).then(async (r) => { if (!r.ok) throw new Error(); setStock((await r.json()).billetes); }).catch(() => { if (!control.signal.aborted) setError("No se pudo consultar el stock de billetes."); }); return () => control.abort(); }, []);
  const opciones = useMemo(() => [...new Set(stock.map((b) => b.lote.campanaId))], [stock]);
  const disponible = useMemo(() => stock.filter((b) => b.lote.campanaId === campana), [stock, campana]);
  const regla = disponible[0]?.lote.campana;
  const base = baseEditada === null ? valorContrato : Number(baseEditada);
  const baseValida = Number.isFinite(base) && base > 0 && base <= valorContrato && /^\d{1,10}(\.\d{1,2})?$/.test(String(base));
  const objetivo = regla && baseValida ? Math.floor((Math.round(base * 100) / Math.round(Number(regla.compraBase) * 100))) * regla.beneficioPorTramo : 0;
  const superaLimite = Boolean(regla && (objetivo > Number(regla.montoMaximo) || objetivo * 100 > valorContrato * Number(regla.porcentajeMaximo) || objetivo > valorContrato));
  const recomendacion = useMemo(() => {
    if (!Number.isSafeInteger(objetivo) || objetivo < 1 || objetivo > 5000 || superaLimite) return null;
    const dp: ({ cantidad: number; lista: number[] } | null)[] = Array(objetivo + 1).fill(null); dp[0] = { cantidad: 0, lista: [] };
    const stockLimitado = DENOMINACIONES.flatMap((denominacion) => disponible.filter((b) => b.denominacion === denominacion).slice(0, 500));
    for (const billete of stockLimitado) for (let n = objetivo; n >= billete.denominacion; n--) { const anterior = dp[n - billete.denominacion]; if (anterior && (!dp[n] || anterior.cantidad + 1 < dp[n]!.cantidad)) dp[n] = { cantidad: anterior.cantidad + 1, lista: [...anterior.lista, billete.denominacion] }; }
    const resultado = dp[objetivo]; if (!resultado || resultado.cantidad > 500) return null;
    const mapa: Record<number, number> = {}; for (const d of resultado.lista) mapa[d] = (mapa[d] || 0) + 1; return mapa;
  }, [objetivo, disponible, superaLimite]);
  const cantidades = cantidadesManual ?? recomendacion ?? {};
  const codigos = DENOMINACIONES.flatMap((d) => Array.from({ length: cantidades[d] || 0 }, (_, i) => { const n = numeros[`${d}-${i}`]; return n ? `AD${d}-${n.padStart(6, "0")}` : ""; }));
  const clave = JSON.stringify(activo ? { monto: objetivo, montoBase: baseValida ? base : 0, codigos } : null);
  useEffect(() => { onChangeRef.current(JSON.parse(clave)); }, [clave]);
  const total = DENOMINACIONES.reduce((sum, d) => sum + d * (cantidades[d] || 0), 0);
  return <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Entregar billetes promocionales</label>{activo && <><p className="text-xs">Ingrese el numero de cada billete fisico. Los ceros se completan automaticamente.</p><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Campana<select className="block w-full rounded border p-2" value={campana} onChange={(e) => { setCampana(e.target.value); setCantidadesManual(null); setNumeros({}); }}><option value="">Seleccione</option>{opciones.map((id) => <option key={id} value={id}>{stock.find((b) => b.lote.campanaId === id)?.lote.campana.nombre}</option>)}</select></label><label className="block text-sm">Monto de compra para promocion<input type="number" min="0" max={valorContrato} step="0.01" className="block w-full rounded border p-2" value={baseEditada ?? (valorContrato || "")} onChange={(e) => { setBaseEditada(e.target.value); setCantidadesManual(null); setNumeros({}); }} /></label></div>{!baseValida && <p role="alert" className="text-sm text-red-700">El monto debe ser mayor que cero y no superar el valor del contrato.</p>}{regla && <p className="text-xs">Por cada ${regla.compraBase}: ${regla.beneficioPorTramo} en billetes. Recomendado: ${objetivo} · Seleccionado: ${total}</p>}{superaLimite && <p role="alert" className="text-sm text-red-700">El monto recomendado supera los limites configurados de la campana.</p>}{regla && objetivo > 0 && !superaLimite && !recomendacion && !cantidadesManual && <p className="text-sm text-red-700">No hay una combinacion exacta disponible para el monto recomendado.</p>}<button type="button" onClick={() => setMostrarAjustes(!mostrarAjustes)} className="rounded border bg-white px-3 py-2 text-sm">{mostrarAjustes ? "Ocultar ajustes" : "Ajustar cantidades"}</button>{DENOMINACIONES.filter((d) => mostrarAjustes || (cantidades[d] || 0) > 0).map((d) => <div key={d}><label className="text-sm">AD{d} · disponibles {disponible.filter((b) => b.denominacion === d).length} <input type="number" min="0" max={Math.min(disponible.filter((b) => b.denominacion === d).length, 500)} value={cantidades[d] || 0} onChange={(e) => { const cantidad = Math.max(0, Math.min(disponible.filter((b) => b.denominacion === d).length, 500, Number(e.target.value) || 0)); setCantidadesManual({ ...cantidades, [d]: cantidad }); }} className="ml-2 w-20 rounded border p-1" /></label><div className="flex flex-wrap gap-2">{Array.from({ length: cantidades[d] || 0 }, (_, i) => <label key={i} className="flex items-center gap-1 text-xs">AD{d} - <input aria-label={`Numero AD${d} ${i + 1}`} className="w-24 rounded border p-1" value={numeros[`${d}-${i}`] || ""} inputMode="numeric" onChange={(e) => setNumeros((actual) => ({ ...actual, [`${d}-${i}`]: e.target.value.replace(/\D/g, "").slice(0, 6) }))} /></label>)}</div></div>)}{total !== objetivo && objetivo > 0 && <p className="text-sm text-red-700">Las cantidades deben sumar el monto recomendado.</p>}{error && <p role="alert" className="text-sm text-red-700">{error}</p>}</>}</section>;
}
