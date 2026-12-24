"use client";

import { useState } from "react";
import { Gift } from "lucide-react";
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
import { leerDecimal } from "@/lib/precios";
import type { Obsequio, ProductoCatalogo } from "@/lib/promociones";

export default function ObsequioDialog({
  obsequio,
  productos,
  onClose,
  onGuardar,
}: {
  obsequio: Obsequio | null;
  productos: ProductoCatalogo[] | null;
  onClose: () => void;
  onGuardar: (datos: object) => Promise<boolean>;
}) {
  const [desde, setDesde] = useState(String(obsequio?.desde ?? ""));
  const [hasta, setHasta] = useState(String(obsequio?.hasta ?? ""));
  const [cantidad, setCantidad] = useState(String(obsequio?.cantidad ?? 1));
  const [producto, setProducto] = useState<ProductoCatalogo | null>(
    obsequio?.producto ?? null,
  );
  const [guardando, setGuardando] = useState(false);

  const minimo = leerDecimal(desde);
  const maximo = leerDecimal(hasta);
  const rangoValido =
    !!minimo && (!hasta.trim() || (maximo !== null && maximo >= minimo));
  const listo = rangoValido && Number(cantidad) >= 1 && producto;

  return (
    <Dialog open onOpenChange={(open) => !open && !guardando && onClose()}>
      <DialogContent className="sm:max-w-lg bg-white p-6 rounded-2xl overflow-y-auto max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-gray-900 border-b pb-3 flex items-center gap-2">
            <Gift className="text-primary" />
            {obsequio ? "Editar obsequio" : "Nuevo obsequio"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="form-obsequio"
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!producto) return;
            setGuardando(true);
            const ok = await onGuardar({
              id: obsequio?.id,
              desde,
              hasta: hasta.trim() || null,
              cantidad: Number(cantidad),
              linea: producto.linea,
              productoId: producto.id,
              activo: obsequio?.activo ?? true,
            });
            setGuardando(false);
            if (ok) onClose();
          }}
        >
          <p className="text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-xl p-3 font-medium">
            Se compara con el precio base de la compra, ya con promociones y sin
            el recargo por plazo. Los dos valores están incluidos.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="obs-desde" className="text-xs font-bold">
                Compra desde ($) *
              </Label>
              <Input
                id="obs-desde"
                inputMode="decimal"
                className="h-9 mt-1 bg-white font-bold"
                placeholder="300"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="obs-hasta" className="text-xs font-bold">
                Hasta ($)
              </Label>
              <Input
                id="obs-hasta"
                inputMode="decimal"
                className="h-9 mt-1 bg-white font-bold"
                placeholder="Sin límite"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="obs-cantidad" className="text-xs font-bold">
                Cantidad *
              </Label>
              <Input
                id="obs-cantidad"
                type="number"
                min="1"
                max="100"
                className="h-9 mt-1 bg-white font-bold"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="obs-producto" className="text-xs font-bold mb-1">
              Producto que se regala *
            </Label>
            {producto && (
              <div className="mb-2 flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs">
                <EtiquetaBodega linea={producto.linea} />
                <span className="font-mono font-bold text-gray-700">
                  {producto.codigo}
                </span>
                <span className="font-bold text-gray-900">
                  {producto.nombre}
                </span>
                <span className="text-gray-600">{producto.detalle}</span>
              </div>
            )}
            <BuscadorProducto
              id="obs-producto"
              productos={productos}
              onElegir={setProducto}
            />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={guardando} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-obsequio"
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
