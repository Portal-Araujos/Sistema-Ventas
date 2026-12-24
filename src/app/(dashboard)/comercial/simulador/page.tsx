"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  CreditCard,
  Gift,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Allowed,
  usePermissions,
} from "@/components/shared/PermissionsProvider";
import BuscadorProducto, {
  EtiquetaBodega,
} from "@/app/features/comercial/components/BuscadorProducto";
import RegistrarVentaDialog from "@/app/features/comercial/components/RegistrarVentaDialog";
import { useAviso } from "@/app/features/comercial/hooks/useAviso";
import {
  cotizar,
  MAX_CANTIDAD,
  precioDe,
  type CondicionPago,
  type ProductoVenta,
} from "@/lib/cotizacion";
import { dinero, leerDecimal } from "@/lib/precios";
import type { Modalidad, Obsequio } from "@/lib/promociones";

type Datos = {
  productos: ProductoVenta[];
  plazos: number[];
  obsequios: Obsequio[];
};
const clave = (p: { linea: string; id: number }) => `${p.linea}-${p.id}`;
const textoMeses = (n: number) => `${n} ${n === 1 ? "mes" : "meses"}`;

function Paso({
  numero,
  titulo,
  children,
}: {
  numero: number;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 md:p-5 space-y-4">
      <h2 className="flex items-center gap-2 text-sm font-black text-gray-900">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs text-white">
          {numero}
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

export default function SimuladorPage() {
  const router = useRouter();
  const { can } = usePermissions();
  const { avisar, vista } = useAviso();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [modalidad, setModalidad] = useState<Modalidad>("CREDITO");
  const [mesesElegidos, setMesesElegidos] = useState<number | null>(null);
  const [entradaTexto, setEntradaTexto] = useState("");
  const [registrando, setRegistrando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch("/api/comercial/simulador");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setDatos(json);
    } catch (e) {
      avisar(false, e instanceof Error ? e.message : "Error al cargar");
    }
  }, [avisar]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const porClave = useMemo(
    () => new Map((datos?.productos ?? []).map((p) => [clave(p), p])),
    [datos],
  );
  const lineas = Object.entries(cantidades).flatMap(([k, cantidad]) => {
    const producto = porClave.get(k);
    return producto ? [{ producto, cantidad }] : [];
  });

  const plazos = datos?.plazos ?? [];
  const meses = plazos.includes(mesesElegidos ?? -1)
    ? mesesElegidos!
    : (plazos.at(-1) ?? 0);
  const plazoDisponible = (n: number) =>
    lineas.every((l) => l.producto.credito[n]);
  const esCredito = modalidad === "CREDITO";
  const entradaLeida = entradaTexto.trim() ? leerDecimal(entradaTexto) : 0;
  const condicion: CondicionPago = esCredito
    ? { modalidad, meses, entrada: entradaLeida ?? 0 }
    : { modalidad };
  const cotizacion = cotizar(lineas, condicion, datos?.obsequios ?? []);
  const { total, ahorro, entrada, saldo, cuota, obsequio } = cotizacion;

  const errorEntrada =
    esCredito && entradaLeida === null
      ? "Escribe un valor válido, con máximo 2 decimales."
      : esCredito && total > 0 && entrada >= total
        ? "La entrada debe ser menor que el precio total."
        : "";
  const listo = cotizacion.completa && !errorEntrada;

  const cambiarCantidad = (k: string, cantidad: number) =>
    setCantidades((previas) => ({
      ...previas,
      [k]: Math.min(MAX_CANTIDAD, Math.max(1, Math.trunc(cantidad) || 1)),
    }));

  const cambiarModalidad = (nueva: Modalidad) => {
    setModalidad(nueva);
    if (nueva === "CONTADO") setEntradaTexto("");
  };

  const fila = (titulo: string, valor: string, clases = "text-gray-900") => (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-gray-600">{titulo}</span>
      <span className={`font-bold ${clases}`}>{valor}</span>
    </div>
  );

  return (
    <div className="p-4 md:p-8 flex flex-col gap-6 min-h-screen bg-gray-50/50">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
          <Calculator className="text-primary" /> Simulador de Ventas
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Cotiza productos de las dos bodegas y registra la venta.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6 min-w-0">
          <Paso numero={1} titulo="Selecciona los productos">
            <BuscadorProducto
              id="simulador-producto"
              productos={datos?.productos ?? null}
              nota={(p) => {
                const precio = precioDe(p, condicion);
                return precio ? dinero(precio.final) : "Sin precio";
              }}
              onElegir={(p) =>
                cambiarCantidad(clave(p), (cantidades[clave(p)] ?? 0) + 1)
              }
            />
            {!lineas.length ? (
              <div className="py-10 text-center text-sm text-gray-500 border border-dashed border-gray-300 rounded-xl">
                <ShoppingCart className="mx-auto mb-2 text-gray-300" />
                Busca un producto para empezar la cotización.
              </div>
            ) : (
              <ul className="divide-y divide-gray-100 border border-gray-200 rounded-xl">
                {cotizacion.lineas.map(
                  ({ producto: p, cantidad, precio, subtotal }) => (
                    <li
                      key={clave(p)}
                      className="p-3 flex flex-wrap items-center gap-3"
                    >
                      <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                        <div className="flex items-center gap-2">
                          <EtiquetaBodega linea={p.linea} />
                          <span className="text-sm font-bold text-gray-900">
                            {p.nombre}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          {p.codigo} · {p.detalle}
                        </p>
                        {precio?.promocion && (
                          <p className="text-xs font-bold text-emerald-600">
                            Promoción: {precio.promocion}
                          </p>
                        )}
                        {!precio && (
                          <p className="text-xs font-bold text-red-600">
                            {esCredito
                              ? `Sin precio a ${textoMeses(meses)}`
                              : "Sin precio de contado"}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-8 w-8"
                          disabled={cantidad <= 1}
                          aria-label={`Quitar uno de ${p.codigo}`}
                          onClick={() => cambiarCantidad(clave(p), cantidad - 1)}
                        >
                          <Minus size={14} />
                        </Button>
                        <Input
                          inputMode="numeric"
                          aria-label={`Cantidad de ${p.codigo}`}
                          className="h-8 w-14 text-center font-bold bg-white"
                          value={cantidad}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            cambiarCantidad(
                              clave(p),
                              Number(e.target.value.replace(/\D/g, "")),
                            )
                          }
                        />
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-8 w-8"
                          disabled={cantidad >= MAX_CANTIDAD}
                          aria-label={`Agregar uno de ${p.codigo}`}
                          onClick={() => cambiarCantidad(clave(p), cantidad + 1)}
                        >
                          <Plus size={14} />
                        </Button>
                      </div>
                      <div className="ml-auto w-28 text-right">
                        <p className="text-sm font-black text-gray-900">
                          {precio ? dinero(subtotal) : "—"}
                        </p>
                        {precio && (
                          <p className="text-xs text-gray-500">
                            {precio.lista > precio.final && (
                              <s className="mr-1">{dinero(precio.lista)}</s>
                            )}
                            {dinero(precio.final)} c/u
                          </p>
                        )}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-500 hover:bg-red-50"
                        title="Quitar producto"
                        aria-label={`Eliminar ${p.codigo}`}
                        onClick={() =>
                          setCantidades((previas) => {
                            const nuevas = { ...previas };
                            delete nuevas[clave(p)];
                            return nuevas;
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </li>
                  ),
                )}
              </ul>
            )}
          </Paso>

          <Paso numero={2} titulo="Condición de pago">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-bold mb-1">Forma de pago</p>
                <div className="flex rounded-md border border-gray-300 overflow-hidden">
                  {(["CONTADO", "CREDITO"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={modalidad === m}
                      onClick={() => cambiarModalidad(m)}
                      className={`flex-1 h-9 text-sm font-bold transition-colors ${modalidad === m ? "bg-primary text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}
                    >
                      {m === "CONTADO" ? "Contado" : "Crédito"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label htmlFor="sim-plazo" className="text-xs font-bold">
                  Plazo
                </Label>
                <select
                  id="sim-plazo"
                  className="w-full h-9 mt-1 border rounded-md px-3 text-sm font-medium bg-white disabled:bg-gray-100 disabled:text-gray-400"
                  disabled={!esCredito || !plazos.length}
                  value={esCredito ? meses : ""}
                  onChange={(e) => setMesesElegidos(Number(e.target.value))}
                >
                  {!esCredito && <option value="">No aplica</option>}
                  {esCredito && !plazos.length && (
                    <option value={0}>Sin plazos configurados</option>
                  )}
                  {esCredito &&
                    plazos.map((n) => (
                      <option key={n} value={n}>
                        {textoMeses(n)}
                        {plazoDisponible(n) ? "" : " (no disponible)"}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label htmlFor="sim-entrada" className="text-xs font-bold">
                  Entrada ($)
                </Label>
                <Input
                  id="sim-entrada"
                  inputMode="decimal"
                  className="h-9 mt-1 bg-white font-bold disabled:bg-gray-100"
                  placeholder={esCredito ? "Opcional" : "No aplica"}
                  disabled={!esCredito}
                  value={entradaTexto}
                  onChange={(e) => setEntradaTexto(e.target.value)}
                />
                {errorEntrada && (
                  <p role="alert" className="mt-1 text-xs text-red-600">
                    {errorEntrada}
                  </p>
                )}
              </div>
            </div>
          </Paso>
        </div>

        <div className="space-y-6 xl:sticky xl:top-6">
          <Paso numero={3} titulo="Resultado de la cotización">
            {!cotizacion.completa ? (
              <p className="py-6 text-center text-sm text-gray-500">
                {lineas.length
                  ? "Hay productos sin precio en esta condición de pago. Quítalos o cambia la condición."
                  : "Agrega productos para ver el resultado."}
              </p>
            ) : (
              <>
                <div className="rounded-xl bg-primary/5 border border-primary/20 p-4 text-center">
                  <p className="text-xs font-bold uppercase text-gray-600">
                    {esCredito ? "Cuota mensual" : "Total a pagar"}
                  </p>
                  <p
                    data-testid="principal"
                    className="text-3xl font-black text-primary"
                  >
                    {errorEntrada ? "—" : dinero(esCredito ? cuota : total)}
                  </p>
                  {esCredito && (
                    <p className="text-xs font-medium text-gray-600">
                      durante {textoMeses(meses)}
                    </p>
                  )}
                </div>
                <div className="divide-y divide-gray-100">
                  {ahorro > 0 &&
                    fila(
                      "Ahorro por promoción",
                      dinero(ahorro),
                      "text-emerald-600",
                    )}
                  {esCredito && (
                    <>
                      {fila("Precio total", dinero(total))}
                      {fila("Entrada", dinero(entrada))}
                      {fila(
                        "Saldo a financiar",
                        errorEntrada ? "—" : dinero(saldo),
                      )}
                    </>
                  )}
                </div>
              </>
            )}

            {obsequio && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase text-emerald-800">
                  <Gift size={14} /> Obsequio autorizado
                </p>
                <p className="mt-1 text-sm font-bold text-gray-900">
                  {obsequio.cantidad} × {obsequio.producto.nombre}
                </p>
                <p className="text-xs text-gray-600">
                  {obsequio.producto.codigo} · {obsequio.producto.detalle}
                </p>
              </div>
            )}

            <Allowed permission="simulador:registrar">
              <Button
                className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-bold shadow-md"
                disabled={!listo}
                onClick={() => setRegistrando(true)}
              >
                <CreditCard size={16} className="mr-1" /> Registrar venta
              </Button>
            </Allowed>
          </Paso>
        </div>
      </div>

      {registrando && (
        <RegistrarVentaDialog
          cotizacion={cotizacion}
          condicion={condicion}
          onClose={() => setRegistrando(false)}
          onError={(texto) => avisar(false, texto)}
          onCambioPrecios={cargar}
          onRegistrada={(numContrato, pedidos) => {
            setRegistrando(false);
            setCantidades({});
            setEntradaTexto("");
            avisar(
              true,
              `Contrato N° ${numContrato} registrado en ${pedidos === 1 ? "1 pedido" : `${pedidos} pedidos`} en borrador.`,
            );
            if (can("pedidos:ver")) router.push("/pedidos");
          }}
        />
      )}
      {vista}
    </div>
  );
}
