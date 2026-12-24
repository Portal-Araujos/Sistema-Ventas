"use client";

import { useState } from "react";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePermissions } from "@/components/shared/PermissionsProvider";
import type { BasesPlazo, Plazo } from "@/lib/precios";

const VACIO = { meses: "", porcentajeTextil: "", porcentajeElectro: "" };

export default function PlazosDialog({
  plazos,
  bases,
  onClose,
  onGuardado,
  onError,
}: {
  plazos: Plazo[];
  bases: BasesPlazo;
  onClose: () => void;
  onGuardado: (mensaje: string) => Promise<void>;
  onError: (mensaje: string) => void;
}) {
  const { can } = usePermissions();
  const [form, setForm] = useState(VACIO);
  const [editando, setEditando] = useState<Plazo | null>(null);
  const [guardando, setGuardando] = useState(false);

  const enviar = async (method: string, body: object, mensaje: string) => {
    setGuardando(true);
    try {
      const res = await fetch("/api/comercial/plazos", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setForm(VACIO);
      setEditando(null);
      await onGuardado(mensaje);
    } catch (e) {
      onError(e instanceof Error ? e.message : "No se pudo guardar el plazo");
    } finally {
      setGuardando(false);
    }
  };

  const porcentaje = (valor?: number | null) =>
    valor == null ? (
      <span className="text-gray-400 font-medium">No aplica</span>
    ) : (
      `+${valor.toLocaleString("es-EC")} %`
    );

  return (
    <Dialog open onOpenChange={(open) => !open && !guardando && onClose()}>
      <DialogContent className="sm:max-w-2xl bg-white p-6 rounded-2xl overflow-y-auto max-h-[88vh]">
        <DialogHeader>
          <DialogTitle className="text-lg font-black text-gray-900 border-b pb-3 flex items-center gap-2">
            <CalendarClock className="text-primary" /> Plazos y porcentajes
          </DialogTitle>
        </DialogHeader>
        <p className="text-xs text-gray-600">
          Agrega cada plazo (1, 2, 3... 12 meses) con su porcentaje. Si dejas uno
          vacío, ese plazo no se ofrece en esa bodega.
        </p>

        {can("precios:ver_costos") && (
          <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-gray-200 rounded-xl p-4">
            <legend className="px-1 text-xs font-black text-gray-700">
              ¿Sobre qué precio se suma el porcentaje?
            </legend>
            {(["TEXTIL", "ELECTRO"] as const).map((linea) => (
              <div key={linea}>
                <Label
                  htmlFor={`base-${linea}`}
                  className={`text-xs font-bold ${linea === "TEXTIL" ? "text-blue-700" : "text-purple-700"}`}
                >
                  {linea === "TEXTIL" ? "Textil" : "Electro"}
                </Label>
                <select
                  id={`base-${linea}`}
                  className="w-full h-9 mt-1 border rounded-md px-3 text-sm font-medium bg-white"
                  disabled={guardando}
                  value={bases[linea]}
                  onChange={(e) =>
                    enviar(
                      "PATCH",
                      { linea, base: e.target.value },
                      "Precios a plazos recalculados.",
                    )
                  }
                >
                  <option value="CREDITO">Precio a crédito</option>
                  <option value="COSTO">Costo</option>
                </select>
              </div>
            ))}
          </fieldset>
        )}

        <form
          className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end bg-gray-50 border border-gray-200 rounded-xl p-4"
          onSubmit={(e) => {
            e.preventDefault();
            enviar(
              editando ? "PUT" : "POST",
              { ...form, activo: editando?.activo ?? true },
              editando ? "Plazo actualizado." : "Plazo creado.",
            );
          }}
        >
          <div>
            <Label htmlFor="plazo-meses" className="text-xs font-bold">
              Meses *
            </Label>
            <Input
              id="plazo-meses"
              type="number"
              min="1"
              max="120"
              required
              disabled={!!editando}
              className="h-9 mt-1 bg-white font-bold"
              placeholder="Ej: 12"
              value={form.meses}
              onChange={(e) => setForm({ ...form, meses: e.target.value })}
            />
          </div>
          <div>
            <Label
              htmlFor="plazo-textil"
              className="text-xs font-bold text-blue-700"
            >
              % Textil
            </Label>
            <Input
              id="plazo-textil"
              inputMode="decimal"
              className="h-9 mt-1 bg-white font-bold"
              placeholder="Ej: 30"
              value={form.porcentajeTextil}
              onChange={(e) =>
                setForm({ ...form, porcentajeTextil: e.target.value })
              }
            />
          </div>
          <div>
            <Label
              htmlFor="plazo-electro"
              className="text-xs font-bold text-purple-700"
            >
              % Electro
            </Label>
            <Input
              id="plazo-electro"
              inputMode="decimal"
              className="h-9 mt-1 bg-white font-bold"
              placeholder="Ej: 40"
              value={form.porcentajeElectro}
              onChange={(e) =>
                setForm({ ...form, porcentajeElectro: e.target.value })
              }
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={guardando}
              className="h-9 flex-1 bg-primary text-white font-bold"
            >
              {editando ? (
                "Guardar"
              ) : (
                <>
                  <Plus size={14} className="mr-1" /> Agregar
                </>
              )}
            </Button>
            {editando && (
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={() => {
                  setEditando(null);
                  setForm(VACIO);
                }}
              >
                Cancelar
              </Button>
            )}
          </div>
        </form>

        <div className="border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-100 text-gray-600 uppercase">
              <tr>
                <th className="p-3 font-bold">Plazo</th>
                <th className="p-3 font-bold text-center">Textil</th>
                <th className="p-3 font-bold text-center">Electro</th>
                <th className="p-3 font-bold text-center">Estado</th>
                <th className="p-3 font-bold text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!plazos.length && (
                <tr>
                  <td
                    colSpan={5}
                    className="p-6 text-center text-gray-500 font-medium"
                  >
                    Todavía no hay plazos. Agrega el primero arriba.
                  </td>
                </tr>
              )}
              {plazos.map((p) => (
                <tr key={p.meses} className={p.activo ? "" : "opacity-60"}>
                  <td className="p-3 font-black text-gray-900">
                    {p.meses} {p.meses === 1 ? "mes" : "meses"}
                  </td>
                  <td className="p-3 text-center font-bold text-blue-700">
                    {porcentaje(p.porcentajeTextil)}
                  </td>
                  <td className="p-3 text-center font-bold text-purple-700">
                    {porcentaje(p.porcentajeElectro)}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      disabled={guardando}
                      title={p.activo ? "Desactivar plazo" : "Activar plazo"}
                      onClick={() =>
                        enviar(
                          "PUT",
                          { ...p, activo: !p.activo },
                          p.activo ? "Plazo desactivado." : "Plazo activado.",
                        )
                      }
                      className={`px-2 py-1 rounded-md border font-bold text-[10px] ${p.activo ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-red-50 text-red-600 border-red-200"}`}
                    >
                      {p.activo ? "Activo" : "Inactivo"}
                    </button>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Editar plazo"
                      aria-label={`Editar plazo de ${p.meses} meses`}
                      disabled={guardando}
                      onClick={() => {
                        setEditando(p);
                        setForm({
                          meses: String(p.meses),
                          porcentajeTextil: String(p.porcentajeTextil ?? ""),
                          porcentajeElectro: String(p.porcentajeElectro ?? ""),
                        });
                      }}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Eliminar plazo"
                      aria-label={`Eliminar plazo de ${p.meses} meses`}
                      className="text-red-500 hover:bg-red-50"
                      disabled={guardando}
                      onClick={() => {
                        if (confirm(`¿Eliminar el plazo de ${p.meses} meses?`))
                          enviar(
                            "DELETE",
                            { meses: p.meses },
                            "Plazo eliminado.",
                          );
                      }}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
