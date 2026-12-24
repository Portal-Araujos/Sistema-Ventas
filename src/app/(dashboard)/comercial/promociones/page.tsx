"use client";

import { useCallback, useState } from "react";
import { BadgePercent, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Allowed } from "@/components/shared/PermissionsProvider";
import PromocionDialog from "@/app/features/comercial/components/PromocionDialog";
import { EtiquetaBodega } from "@/app/features/comercial/components/BuscadorProducto";
import { useAviso } from "@/app/features/comercial/hooks/useAviso";
import { useCatalogo } from "@/app/features/comercial/hooks/useCatalogo";
import { useCrud } from "@/app/features/comercial/hooks/useCrud";
import {
  estadoPromocion,
  textoDescuento,
  type EstadoPromocion,
  type Promocion,
} from "@/lib/promociones";

const COLORES: Record<EstadoPromocion, string> = {
  Vigente: "bg-emerald-50 text-emerald-600 border-emerald-200",
  Programada: "bg-blue-50 text-blue-600 border-blue-200",
  Finalizada: "bg-gray-100 text-gray-600 border-gray-200",
  Inactiva: "bg-red-50 text-red-600 border-red-200",
};
const MODALIDADES = {
  AMBAS: "Crédito y contado",
  CREDITO: "Solo crédito",
  CONTADO: "Solo contado",
};
const fecha = (iso: string) => iso.split("-").reverse().join("/");
const VISIBLES = 4;

export default function PromocionesPage() {
  const { avisar, vista } = useAviso();
  const productos = useCatalogo(
    useCallback((mensaje: string) => avisar(false, mensaje), [avisar]),
  );
  const { items, enviar } = useCrud<Promocion>(
    "/api/comercial/promociones",
    "promociones",
    avisar,
  );
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  // null = cerrado; "nueva" o la promoción en edición
  const [abierta, setAbierta] = useState<Promocion | "nueva" | null>(null);

  const filtradas = (items ?? []).filter(
    (p) =>
      p.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()) &&
      (!estado || estadoPromocion(p) === estado),
  );

  return (
    <div className="p-4 md:p-8 flex flex-col gap-6 min-h-screen bg-gray-50/50">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <BadgePercent className="text-primary" /> Promociones
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Descuentos por temporada. Si coinciden varias en un producto, se usa
            la mejor; no se suman.
          </p>
        </div>
        <Allowed permission="promociones:crear">
          <Button
            className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md"
            onClick={() => setAbierta("nueva")}
          >
            <Plus size={16} className="mr-1" /> Nueva promoción
          </Button>
        </Allowed>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search
              size={16}
              className="absolute left-3 top-2.5 text-gray-400"
            />
            <Input
              placeholder="Buscar por nombre..."
              className="pl-9 h-9 text-sm bg-white"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select
            aria-label="Filtrar por estado"
            className="h-9 border rounded-md px-3 text-xs font-bold bg-white w-full sm:w-48"
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
          >
            <option value="">Todos los estados</option>
            {Object.keys(COLORES).map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-gray-50">
              <TableRow>
                {[
                  "Promoción",
                  "Descuento",
                  "Vigencia",
                  "Aplica a",
                  "Estado",
                  "Acciones",
                ].map((t) => (
                  <TableHead key={t} className="font-bold text-gray-700">
                    {t}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!filtradas.length && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center py-12 text-gray-500"
                  >
                    {items === null
                      ? "Cargando promociones..."
                      : items.length
                        ? "No hay promociones con estos filtros."
                        : "Todavía no hay promociones."}
                  </TableCell>
                </TableRow>
              )}
              {filtradas.map((p) => {
                const situacion = estadoPromocion(p);
                return (
                  <TableRow key={p.id} className="hover:bg-gray-50">
                    <TableCell>
                      <div className="font-bold text-gray-900">{p.nombre}</div>
                      <div className="text-xs text-gray-500">
                        {MODALIDADES[p.modalidad]}
                      </div>
                    </TableCell>
                    <TableCell className="font-black text-primary">
                      -{textoDescuento(p)}
                      {p.tipoDescuento === "MONTO" && (
                        <span className="block text-[10px] font-medium text-gray-500">
                          por unidad
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-gray-700 whitespace-nowrap">
                      {fecha(p.fechaInicio)} – {fecha(p.fechaFin)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1 text-xs">
                        {p.alcance.slice(0, VISIBLES).map((a) => (
                          <span
                            key={`${a.linea}-${a.tipo}-${a.productoId}`}
                            className="flex items-center gap-1.5"
                          >
                            <EtiquetaBodega linea={a.linea} />
                            {a.etiqueta}
                          </span>
                        ))}
                        {p.alcance.length > VISIBLES && (
                          <span className="text-gray-500">
                            y {p.alcance.length - VISIBLES} más
                          </span>
                        )}
                        {!p.alcance.length && (
                          <span className="text-red-600 font-medium">
                            Sin productos
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={COLORES[situacion]}>
                        {situacion}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Allowed permission="promociones:editar">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Editar promoción"
                          aria-label={`Editar ${p.nombre}`}
                          onClick={() => setAbierta(p)}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={p.activo ? "Desactivar" : "Activar"}
                          aria-label={`${p.activo ? "Desactivar" : "Activar"} ${p.nombre}`}
                          className={
                            p.activo ? "text-red-500" : "text-emerald-500"
                          }
                          onClick={() =>
                            enviar(
                              "PUT",
                              { id: p.id, activo: !p.activo },
                              p.activo
                                ? "Promoción desactivada."
                                : "Promoción activada.",
                            )
                          }
                        >
                          <Power size={15} />
                        </Button>
                      </Allowed>
                      <Allowed permission="promociones:eliminar">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Eliminar promoción"
                          aria-label={`Eliminar ${p.nombre}`}
                          className="text-red-500 hover:bg-red-50"
                          onClick={() => {
                            if (confirm(`¿Eliminar la promoción "${p.nombre}"?`))
                              enviar(
                                "DELETE",
                                { id: p.id },
                                "Promoción eliminada.",
                              );
                          }}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </Allowed>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {abierta && (
        <PromocionDialog
          promocion={abierta === "nueva" ? null : abierta}
          productos={productos}
          onClose={() => setAbierta(null)}
          onGuardar={(datos) =>
            abierta === "nueva"
              ? enviar("POST", datos, "Promoción creada.")
              : enviar("PUT", datos, "Promoción actualizada.")
          }
        />
      )}
      {vista}
    </div>
  );
}
