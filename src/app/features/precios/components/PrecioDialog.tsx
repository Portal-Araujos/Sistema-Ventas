"use client";

import { useState } from "react";
import { DollarSign } from "lucide-react";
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
import { usePermissions } from "@/components/shared/PermissionsProvider";
import {
  dinero,
  leerDecimal,
  porcentajeDe,
  precioAPlazo,
  type BasePlazo,
  type Plazo,
  type ProductoPrecio,
} from "@/lib/precios";

type Campo = "precioCredito" | "precioContado" | "costo";

// Con un producto edita sus valores; con varios aplica el mismo valor a todos.
export default function PrecioDialog({
  productos,
  plazos,
  base,
  onClose,
  onGuardar,
}: {
  productos: ProductoPrecio[];
  plazos: Plazo[];
  base: BasePlazo;
  onClose: () => void;
  onGuardar: (
    productos: ProductoPrecio[],
    cambios: Partial<Record<Campo, string | null>>,
  ) => Promise<boolean>;
}) {
  const { can } = usePermissions();
  const unico = productos.length === 1 ? productos[0] : null;
  const inicial = (campo: Campo) => String(unico?.[campo] ?? "");
  const [form, setForm] = useState<Record<Campo, string>>({
    precioCredito: inicial("precioCredito"),
    precioContado: inicial("precioContado"),
    costo: inicial("costo"),
  });
  const [guardando, setGuardando] = useState(false);

  const linea = productos[0].linea;
  const precioBase = leerDecimal(
    base === "COSTO" ? form.costo : form.precioCredito,
  );
  const plazosLinea = plazos.flatMap((plazo) => {
    const porcentaje = porcentajeDe(plazo, linea);
    return porcentaje == null ? [] : [{ meses: plazo.meses, porcentaje }];
  });
  const campos: [Campo, string][] = [
    ["precioCredito", "Precio a crédito"],
    ["precioContado", "Precio de contado"],
  ];
  if (can("precios:ver_costos")) campos.push(["costo", "Costo"]);

  // En bloque, un campo vacío no cambia nada. En uno solo, vaciarlo quita el valor.
  const cambios: Partial<Record<Campo, string | null>> = {};
  for (const [campo] of campos) {
    const valor = form[campo].trim();
    if (unico ? valor !== inicial(campo) : valor !== "")
      cambios[campo] = valor || null;
  }
  const invalido = Object.values(cambios).some(
    (v) => v !== null && v !== undefined && leerDecimal(v) === null,
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !guardando && onClose()}>
      <DialogContent className="sm:max-w-md bg-white p-6 rounded-2xl overflow-y-auto max-h-[88vh]">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-gray-900 border-b pb-3 flex items-center gap-2">
            <DollarSign className="text-primary" />
            {unico ? "Editar precio" : "Aplicar precio en bloque"}
          </DialogTitle>
        </DialogHeader>
        {unico ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
            <p className="text-sm font-black text-gray-900">{unico.nombre}</p>
            <p className="text-xs text-gray-600">{unico.detalle}</p>
            <p className="text-xs font-mono text-gray-500">{unico.codigo}</p>
          </div>
        ) : (
          <p className="text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-xl p-3 font-medium">
            Se aplicará a <strong>{productos.length} productos</strong>:{" "}
            {[...new Set(productos.map((p) => p.tipo))].join(", ")}. Los campos
            vacíos no cambian.
          </p>
        )}

        <form
          id="form-precio"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setGuardando(true);
            const ok = await onGuardar(productos, cambios);
            setGuardando(false);
            if (ok) onClose();
          }}
        >
          {campos.map(([campo, etiqueta]) => (
            <div key={campo}>
              <Label
                htmlFor={`precio-${campo}`}
                className="text-xs font-bold text-gray-700"
              >
                {etiqueta} ($)
              </Label>
              <Input
                id={`precio-${campo}`}
                inputMode="decimal"
                className="h-10 mt-1 font-bold bg-white"
                placeholder="0,00"
                value={form[campo]}
                onChange={(e) => setForm({ ...form, [campo]: e.target.value })}
              />
            </div>
          ))}
        </form>

        {!!precioBase && !!plazosLinea.length && (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <p className="bg-gray-100 px-3 py-2 text-[10px] font-black uppercase text-gray-600">
              Precio según el plazo, sobre el{" "}
              {base === "COSTO" ? "costo" : "precio a crédito"}
            </p>
            <ul className="divide-y divide-gray-100 text-xs max-h-48 overflow-y-auto">
              {plazosLinea.map(({ meses, porcentaje }) => (
                <li key={meses} className="flex justify-between px-3 py-2">
                  <span className="text-gray-600 font-medium">
                    {meses} {meses === 1 ? "mes" : "meses"} (+
                    {porcentaje.toLocaleString("es-EC")} %)
                  </span>
                  <span className="font-black text-gray-900">
                    {dinero(precioAPlazo(precioBase, porcentaje))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" disabled={guardando} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-precio"
            className="bg-primary text-white font-bold"
            disabled={guardando || invalido || !Object.keys(cambios).length}
          >
            {guardando ? "Guardando..." : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
