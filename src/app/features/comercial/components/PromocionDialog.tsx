"use client";

import { useMemo, useState } from "react";
import { BadgePercent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import BuscadorProducto, { EtiquetaBodega } from "./BuscadorProducto";
import { dinero, leerDecimal, type LineaProducto } from "@/lib/precios";
import {
  hoyEcuador,
  precioConDescuento,
  type Alcance,
  type ProductoCatalogo,
  type Promocion,
} from "@/lib/promociones";

const clave = (a: Alcance) => `${a.linea}|${a.tipo}|${a.productoId}`;
const SELECT =
  "w-full h-9 mt-1 border rounded-md px-3 text-sm font-medium bg-white";

export default function PromocionDialog({
  promocion,
  productos,
  onClose,
  onGuardar,
}: {
  promocion: Promocion | null;
  productos: ProductoCatalogo[] | null;
  onClose: () => void;
  onGuardar: (datos: object) => Promise<boolean>;
}) {
  const [form, setForm] = useState({
    nombre: promocion?.nombre ?? "",
    tipoDescuento: promocion?.tipoDescuento ?? "PORCENTAJE",
    valor: String(promocion?.valor ?? ""),
    modalidad: promocion?.modalidad ?? "AMBAS",
    fechaInicio: promocion?.fechaInicio ?? hoyEcuador(),
    fechaFin: promocion?.fechaFin ?? "",
  });
  const [alcance, setAlcance] = useState<Alcance[]>(promocion?.alcance ?? []);
  const [guardando, setGuardando] = useState(false);

  const tipos = useMemo(() => {
    const porLinea = (linea: LineaProducto) =>
      [
        ...new Set(
          (productos ?? []).filter((p) => p.linea === linea).map((p) => p.tipo),
        ),
      ].sort();
    return { TEXTIL: porLinea("TEXTIL"), ELECTRO: porLinea("ELECTRO") };
  }, [productos]);

  const incluye = (a: Alcance) => alcance.some((x) => clave(x) === clave(a));
  const todaLaLinea = (linea: LineaProducto) =>
    alcance.some((a) => a.linea === linea && !a.tipo && !a.productoId);
  const quitar = (a: Alcance) =>
    setAlcance(alcance.filter((x) => clave(x) !== clave(a)));
  const alternar = (a: Alcance) => {
    if (incluye(a)) return quitar(a);
    // Al elegir toda la bodega, el detalle de esa bodega ya no hace falta.
    const base =
      !a.tipo && !a.productoId
        ? alcance.filter((x) => x.linea !== a.linea)
        : alcance;
    setAlcance([...base, a]);
  };

  const valor = leerDecimal(form.valor);
  const valorValido =
    !!valor && (form.tipoDescuento === "MONTO" || valor < 100);
  const ejemplo = valorValido
    ? precioConDescuento(100, {
        tipoDescuento: form.tipoDescuento,
        valor: valor!,
      })
    : null;
  const listo =
    form.nombre.trim() &&
    valorValido &&
    form.fechaInicio &&
    form.fechaFin >= form.fechaInicio &&
    alcance.length > 0;

  const chip = (a: Alcance) => (
    <button
      key={clave(a)}
      type="button"
      aria-pressed={incluye(a)}
      disabled={todaLaLinea(a.linea) && (!!a.tipo || !!a.productoId)}
      onClick={() => alternar(a)}
      className={`px-2.5 py-1 rounded-md border text-xs font-bold transition-colors disabled:opacity-40 ${incluye(a) ? "bg-primary text-white border-primary" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
    >
      {a.etiqueta}
    </button>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !guardando && onClose()}>
      <DialogContent className="sm:max-w-2xl bg-white p-6 rounded-2xl overflow-y-auto max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-gray-900 border-b pb-3 flex items-center gap-2">
            <BadgePercent className="text-primary" />
            {promocion ? "Editar promoción" : "Nueva promoción"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="form-promocion"
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setGuardando(true);
            const ok = await onGuardar({
              ...form,
              id: promocion?.id,
              activo: promocion?.activo ?? true,
              alcance,
            });
            setGuardando(false);
            if (ok) onClose();
          }}
        >
          <div>
            <Label htmlFor="promo-nombre" className="text-xs font-bold">
              Nombre *
            </Label>
            <Input
              id="promo-nombre"
              maxLength={120}
              className="h-9 mt-1 bg-white font-bold"
              placeholder="Ej: Navidad 2026"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="promo-tipo" className="text-xs font-bold">
                Tipo de descuento
              </Label>
              <select
                id="promo-tipo"
                className={SELECT}
                value={form.tipoDescuento}
                onChange={(e) =>
                  setForm({
                    ...form,
                    tipoDescuento: e.target.value as Promocion["tipoDescuento"],
                  })
                }
              >
                <option value="PORCENTAJE">Porcentaje (%)</option>
                <option value="MONTO">Valor fijo ($)</option>
              </select>
            </div>
            <div>
              <Label htmlFor="promo-valor" className="text-xs font-bold">
                Descuento {form.tipoDescuento === "MONTO" ? "por unidad ($)" : "(%)"}{" "}
                *
              </Label>
              <Input
                id="promo-valor"
                inputMode="decimal"
                className="h-9 mt-1 bg-white font-bold"
                placeholder={form.tipoDescuento === "MONTO" ? "5,00" : "15"}
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="promo-modalidad" className="text-xs font-bold">
                Aplica en ventas
              </Label>
              <select
                id="promo-modalidad"
                className={SELECT}
                value={form.modalidad}
                onChange={(e) =>
                  setForm({
                    ...form,
                    modalidad: e.target.value as Promocion["modalidad"],
                  })
                }
              >
                <option value="AMBAS">A crédito y al contado</option>
                <option value="CREDITO">Solo a crédito</option>
                <option value="CONTADO">Solo al contado</option>
              </select>
            </div>
            <div>
              <Label htmlFor="promo-inicio" className="text-xs font-bold">
                Desde *
              </Label>
              <Input
                id="promo-inicio"
                type="date"
                className="h-9 mt-1 bg-white font-bold"
                value={form.fechaInicio}
                onChange={(e) =>
                  setForm({ ...form, fechaInicio: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="promo-fin" className="text-xs font-bold">
                Hasta (incluido) *
              </Label>
              <Input
                id="promo-fin"
                type="date"
                min={form.fechaInicio}
                className="h-9 mt-1 bg-white font-bold"
                value={form.fechaFin}
                onChange={(e) => setForm({ ...form, fechaFin: e.target.value })}
              />
            </div>
            {ejemplo !== null && (
              <p className="self-end text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-md p-2 font-medium">
                Un precio base de {dinero(100)} queda en{" "}
                <strong>{dinero(ejemplo)}</strong>. El recargo por plazo se
                calcula después.
              </p>
            )}
          </div>

          <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-3">
            <p className="text-xs font-black uppercase text-gray-600">
              ¿A qué productos aplica? *
            </p>
            {(["TEXTIL", "ELECTRO"] as const).map((linea) => (
              <div key={linea} className="flex flex-wrap items-center gap-2">
                {chip({
                  linea,
                  tipo: null,
                  productoId: null,
                  etiqueta: linea === "TEXTIL" ? "Todo Textil" : "Todo Electro",
                })}
                {tipos[linea].map((tipo) =>
                  chip({ linea, tipo, productoId: null, etiqueta: tipo }),
                )}
              </div>
            ))}
            <div>
              <Label htmlFor="promo-producto" className="text-xs font-bold mb-1">
                Agregar un producto puntual
              </Label>
              <BuscadorProducto
                id="promo-producto"
                productos={productos}
                onElegir={(p) => {
                  const nuevo: Alcance = {
                    linea: p.linea,
                    tipo: null,
                    productoId: p.id,
                    etiqueta: `${p.codigo} · ${p.nombre} ${p.detalle}`,
                  };
                  if (!incluye(nuevo) && !todaLaLinea(p.linea))
                    setAlcance([...alcance, nuevo]);
                }}
              />
            </div>
            {!!alcance.length && (
              <ul
                aria-label="Seleccionados"
                className="flex flex-wrap gap-2 max-h-32 overflow-y-auto"
              >
                {alcance.map((a) => (
                  <li
                    key={clave(a)}
                    className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-md px-2 py-1 text-xs font-medium"
                  >
                    <EtiquetaBodega linea={a.linea} /> {a.etiqueta}
                    <button
                      type="button"
                      aria-label={`Quitar ${a.etiqueta}`}
                      className="text-red-500 hover:text-red-700"
                      onClick={() => quitar(a)}
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={guardando} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-promocion"
            className="bg-primary text-white font-bold"
            disabled={guardando || !listo}
          >
            {guardando ? "Guardando..." : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
