"use client";

import { useEffect, useState } from "react";
import { CreditCard, Gift } from "lucide-react";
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
import BilletesVenta from "@/components/shared/BilletesVenta";
import BuscadorInstitucion, { type Institucion } from "./BuscadorInstitucion";
import { EtiquetaBodega } from "./BuscadorProducto";
import {
  MESES_DEL_ANIO,
  type cotizar,
  type CondicionPago,
} from "@/lib/cotizacion";
import { dinero } from "@/lib/precios";
import { hoyEcuador, type ProductoCatalogo } from "@/lib/promociones";

type Opcion = { id: number; nombre: string; activo?: boolean };
type Extra = { entregados: number; bordado: string; observacion: string };
type Billetes = { monto: number; montoBase: number; codigos: string[] };
const SIN_EXTRA: Extra = { entregados: 0, bordado: "", observacion: "" };
const SELECT =
  "w-full h-9 mt-1 border rounded-md px-3 text-sm font-medium bg-white";
const OBSEQUIO = "obsequio";

export default function RegistrarVentaDialog({
  cotizacion,
  condicion,
  onClose,
  onError,
  onCambioPrecios,
  onRegistrada,
}: {
  cotizacion: ReturnType<typeof cotizar>;
  condicion: CondicionPago;
  onClose: () => void;
  onError: (mensaje: string) => void;
  onCambioPrecios: () => Promise<void>;
  onRegistrada: (numContrato: string, pedidos: number) => void;
}) {
  const esCredito = condicion.modalidad === "CREDITO";
  const hoy = hoyEcuador();
  const mesActual = Number(hoy.slice(5, 7)) - 1;
  const [institucion, setInstitucion] = useState<Institucion | null>(null);
  const [form, setForm] = useState({
    numContrato: "",
    nombreCliente: "",
    numeroCedula: "",
    tipoClienteId: "",
    tipoCobroId: "",
    mesCobro: MESES_DEL_ANIO[esCredito ? (mesActual + 1) % 12 : mesActual],
    fechaRequerida: "",
    observacion: "",
  });
  const [extras, setExtras] = useState<Record<string, Extra>>({});
  const [billetes, setBilletes] = useState<Billetes | null>(null);
  const [catalogos, setCatalogos] = useState<{
    tiposCobro: Opcion[];
    tiposCliente: Opcion[];
  }>({ tiposCobro: [], tiposCliente: [] });
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    fetch("/api/catalogos")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((json) => vigente && setCatalogos(json))
      .catch(() => vigente && onError("Error al cargar los catálogos"));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { obsequio } = cotizacion;
  const extraDe = (k: string) => extras[k] ?? SIN_EXTRA;
  const cambiarExtra = (k: string, cambio: Partial<Extra>) =>
    setExtras((previos) => ({
      ...previos,
      [k]: { ...(previos[k] ?? SIN_EXTRA), ...cambio },
    }));
  const listo =
    cotizacion.completa &&
    institucion &&
    form.numContrato &&
    form.nombreCliente.trim() &&
    /^(\d{10}(\d{3})?)?$/.test(form.numeroCedula) &&
    form.tipoCobroId &&
    form.fechaRequerida >= hoy;

  const registrar = async () => {
    if (!listo || guardando) return;
    setGuardando(true);
    try {
      const res = await fetch("/api/comercial/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...condicion,
          total: cotizacion.total,
          obsequioId: obsequio?.id ?? null,
          obsequioCantidad: obsequio?.cantidad,
          obsequioEntregados: Math.min(
            extraDe(OBSEQUIO).entregados,
            obsequio?.cantidad ?? 0,
          ),
          lineas: cotizacion.lineas.map(({ producto: p, cantidad }) => ({
            linea: p.linea,
            id: p.id,
            cantidad,
            ...extraDe(`${p.linea}-${p.id}`),
          })),
          contrato: { ...form, institucionId: institucion.id },
          ...(billetes ? { billetes } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onError(json.error);
        // Trae los precios nuevos por si cambiaron mientras se cotizaba.
        if (res.status === 409) await onCambioPrecios();
        return;
      }
      onRegistrada(json.numContrato, json.bodegas.length);
    } catch {
      onError("No hubo conexión. Revisa en Pedidos antes de volver a guardar.");
    } finally {
      setGuardando(false);
    }
  };

  const filaProducto = (
    k: string,
    producto: ProductoCatalogo,
    cantidad: number,
  ) => {
    const extra = extraDe(k);
    const esObsequio = k === OBSEQUIO;
    return (
      <li key={k} className="p-3 space-y-2">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <EtiquetaBodega linea={producto.linea} />
              <span className="text-sm font-bold text-gray-900">
                {cantidad} × {producto.nombre}
              </span>
              {esObsequio && (
                <span className="flex items-center gap-1 text-[10px] font-black text-emerald-700">
                  <Gift size={12} /> OBSEQUIO
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              {producto.codigo} · {producto.detalle}
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-xs font-bold text-gray-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-600"
              aria-label={`${producto.codigo} entregado`}
              checked={extra.entregados > 0}
              onChange={(e) =>
                cambiarExtra(k, { entregados: e.target.checked ? cantidad : 0 })
              }
            />
            Entregado
            {extra.entregados > 0 && cantidad > 1 && (
              <>
                <Input
                  type="number"
                  min="1"
                  max={cantidad}
                  aria-label={`Cantidad entregada de ${producto.codigo}`}
                  className="h-8 w-16 text-center bg-white"
                  value={extra.entregados}
                  onChange={(e) =>
                    cambiarExtra(k, {
                      entregados: Math.min(
                        cantidad,
                        Math.max(1, Math.trunc(Number(e.target.value)) || 1),
                      ),
                    })
                  }
                />
                de {cantidad}
              </>
            )}
          </label>
        </div>
        {!esObsequio && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {producto.linea === "TEXTIL" && (
              <Input
                aria-label={`Bordado de ${producto.codigo}`}
                className="h-8 text-xs bg-white"
                maxLength={300}
                placeholder="Bordado (opcional)"
                value={extra.bordado}
                onChange={(e) => cambiarExtra(k, { bordado: e.target.value })}
              />
            )}
            <Input
              aria-label={`Observación de ${producto.codigo}`}
              className="h-8 text-xs bg-white"
              maxLength={500}
              placeholder={
                producto.linea === "TEXTIL"
                  ? "Observación (la envía a Producción)"
                  : "Observación (opcional)"
              }
              value={extra.observacion}
              onChange={(e) => cambiarExtra(k, { observacion: e.target.value })}
            />
          </div>
        )}
      </li>
    );
  };

  const opciones = (lista: Opcion[]) =>
    lista
      .filter((o) => o.activo !== false)
      .map((o) => (
        <option key={o.id} value={o.id}>
          {o.nombre}
        </option>
      ));

  return (
    <Dialog open onOpenChange={(open) => !open && !guardando && onClose()}>
      <DialogContent className="sm:max-w-3xl bg-white p-6 rounded-2xl overflow-y-auto max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-gray-900 border-b pb-3 flex items-center gap-2">
            <CreditCard className="text-primary" /> Registrar venta
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-xl p-3">
          {esCredito ? (
            <>
              Crédito a {condicion.meses}{" "}
              {condicion.meses === 1 ? "mes" : "meses"} · Total{" "}
              <strong>{dinero(cotizacion.total)}</strong> · Entrada{" "}
              <strong>{dinero(cotizacion.entrada)}</strong> · Cuota{" "}
              <strong>{dinero(cotizacion.cuota)}</strong>
            </>
          ) : (
            <>
              Contado · Total <strong>{dinero(cotizacion.total)}</strong>
            </>
          )}
        </p>
        <form
          id="form-venta"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            registrar();
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <Label htmlFor="venta-institucion" className="text-xs font-bold">
                Institución *
              </Label>
              <BuscadorInstitucion
                id="venta-institucion"
                elegida={institucion}
                onElegir={setInstitucion}
              />
            </div>
            <div>
              <Label htmlFor="venta-contrato" className="text-xs font-bold">
                N° de contrato *
              </Label>
              <Input
                id="venta-contrato"
                inputMode="numeric"
                maxLength={20}
                className="h-9 mt-1 bg-white font-bold"
                value={form.numContrato}
                onChange={(e) =>
                  setForm({
                    ...form,
                    numContrato: e.target.value.replace(/\D/g, ""),
                  })
                }
              />
            </div>
            <div>
              <Label htmlFor="venta-cliente" className="text-xs font-bold">
                Nombre del cliente *
              </Label>
              <Input
                id="venta-cliente"
                maxLength={150}
                className="h-9 mt-1 bg-white font-bold"
                value={form.nombreCliente}
                onChange={(e) =>
                  setForm({ ...form, nombreCliente: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="venta-cedula" className="text-xs font-bold">
                Cédula o RUC
              </Label>
              <Input
                id="venta-cedula"
                inputMode="numeric"
                maxLength={13}
                className="h-9 mt-1 bg-white font-bold"
                placeholder="10 o 13 números"
                value={form.numeroCedula}
                onChange={(e) =>
                  setForm({
                    ...form,
                    numeroCedula: e.target.value.replace(/\D/g, ""),
                  })
                }
              />
            </div>
            <div>
              <Label htmlFor="venta-tipo-cliente" className="text-xs font-bold">
                Tipo de cliente
              </Label>
              <select
                id="venta-tipo-cliente"
                className={SELECT}
                value={form.tipoClienteId}
                onChange={(e) =>
                  setForm({ ...form, tipoClienteId: e.target.value })
                }
              >
                <option value="">Seleccione...</option>
                {opciones(catalogos.tiposCliente)}
              </select>
            </div>
            <div>
              <Label htmlFor="venta-cobro" className="text-xs font-bold">
                Tipo de cobro *
              </Label>
              <select
                id="venta-cobro"
                className={SELECT}
                value={form.tipoCobroId}
                onChange={(e) =>
                  setForm({ ...form, tipoCobroId: e.target.value })
                }
              >
                <option value="">Seleccione...</option>
                {opciones(catalogos.tiposCobro)}
              </select>
            </div>
            {esCredito && (
              <div>
                <Label htmlFor="venta-mes" className="text-xs font-bold">
                  Mes de inicio de cobro *
                </Label>
                <select
                  id="venta-mes"
                  className={SELECT}
                  value={form.mesCobro}
                  onChange={(e) =>
                    setForm({ ...form, mesCobro: e.target.value })
                  }
                >
                  {MESES_DEL_ANIO.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <Label htmlFor="venta-fecha" className="text-xs font-bold">
                Fecha de entrega *
              </Label>
              <Input
                id="venta-fecha"
                type="date"
                min={hoy}
                className="h-9 mt-1 bg-white font-bold"
                value={form.fechaRequerida}
                onChange={(e) =>
                  setForm({ ...form, fechaRequerida: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="venta-obs" className="text-xs font-bold">
                Observación del contrato
              </Label>
              <Input
                id="venta-obs"
                maxLength={1000}
                className="h-9 mt-1 bg-white"
                placeholder="Opcional"
                value={form.observacion}
                onChange={(e) =>
                  setForm({ ...form, observacion: e.target.value })
                }
              />
            </div>
          </div>

          <div className="border border-gray-200 rounded-xl bg-gray-50">
            <p className="p-3 text-xs text-gray-600 border-b border-gray-200">
              Marca <strong>Entregado</strong> en lo que ya le diste al cliente:
              eso no se despacha.
            </p>
            <ul className="divide-y divide-gray-200">
              {cotizacion.lineas.map(({ producto: p, cantidad }) =>
                filaProducto(`${p.linea}-${p.id}`, p, cantidad),
              )}
              {obsequio &&
                filaProducto(OBSEQUIO, obsequio.producto, obsequio.cantidad)}
            </ul>
          </div>

          <BilletesVenta
            valorContrato={cotizacion.total}
            onChange={setBilletes}
          />
        </form>
        <DialogFooter>
          <Button variant="outline" disabled={guardando} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-venta"
            className="bg-primary text-white font-bold"
            disabled={guardando || !listo}
          >
            {guardando ? "Registrando..." : "Registrar venta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
