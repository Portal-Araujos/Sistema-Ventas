"use client";

import { useCallback, useState } from "react";
import { Gift, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Allowed } from "@/components/shared/PermissionsProvider";
import ObsequioDialog from "@/app/features/comercial/components/ObsequioDialog";
import { EtiquetaBodega } from "@/app/features/comercial/components/BuscadorProducto";
import { useAviso } from "@/app/features/comercial/hooks/useAviso";
import { useCatalogo } from "@/app/features/comercial/hooks/useCatalogo";
import { useCrud } from "@/app/features/comercial/hooks/useCrud";
import { textoRango, type Obsequio } from "@/lib/promociones";

export default function ObsequiosPage() {
  const { avisar, vista } = useAviso();
  const productos = useCatalogo(
    useCallback((mensaje: string) => avisar(false, mensaje), [avisar]),
  );
  const { items, enviar } = useCrud<Obsequio>(
    "/api/comercial/obsequios",
    "obsequios",
    avisar,
  );
  // null = cerrado; "nuevo" o el obsequio en edición
  const [abierto, setAbierto] = useState<Obsequio | "nuevo" | null>(null);

  return (
    <div className="p-4 md:p-8 flex flex-col gap-6 min-h-screen bg-gray-50/50">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Gift className="text-primary" /> Obsequios Autorizados
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Define qué producto se regala según el valor de la compra.
          </p>
        </div>
        <Allowed permission="obsequios:crear">
          <Button
            className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md"
            onClick={() => setAbierto("nuevo")}
          >
            <Plus size={16} className="mr-1" /> Nuevo obsequio
          </Button>
        </Allowed>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
        <Table>
          <TableHeader className="bg-gray-50">
            <TableRow>
              {[
                "Valor de la compra",
                "Producto que se regala",
                "Cantidad",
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
            {!items?.length && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center py-12 text-gray-500"
                >
                  {items === null
                    ? "Cargando obsequios..."
                    : "Todavía no hay obsequios."}
                </TableCell>
              </TableRow>
            )}
            {items?.map((o) => (
              <TableRow
                key={o.id}
                className={`hover:bg-gray-50 ${o.activo ? "" : "opacity-60"}`}
              >
                <TableCell className="font-black text-gray-900 whitespace-nowrap">
                  {textoRango(o)}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <EtiquetaBodega linea={o.producto.linea} />
                    <span className="font-bold text-gray-900">
                      {o.producto.nombre}
                    </span>
                    {!o.producto.activo && (
                      <span className="text-[10px] font-bold text-red-600">
                        Producto inactivo
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500">
                    {o.producto.codigo} · {o.producto.detalle}
                  </div>
                </TableCell>
                <TableCell className="font-bold">{o.cantidad}</TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={
                      o.activo
                        ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                        : "bg-red-50 text-red-600 border-red-200"
                    }
                  >
                    {o.activo ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Allowed permission="obsequios:editar">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Editar obsequio"
                      aria-label={`Editar obsequio ${textoRango(o)}`}
                      onClick={() => setAbierto(o)}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title={o.activo ? "Desactivar" : "Activar"}
                      aria-label={`${o.activo ? "Desactivar" : "Activar"} obsequio ${textoRango(o)}`}
                      className={o.activo ? "text-red-500" : "text-emerald-500"}
                      onClick={() =>
                        enviar(
                          "PUT",
                          { id: o.id, activo: !o.activo },
                          o.activo
                            ? "Obsequio desactivado."
                            : "Obsequio activado.",
                        )
                      }
                    >
                      <Power size={15} />
                    </Button>
                  </Allowed>
                  <Allowed permission="obsequios:eliminar">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Eliminar obsequio"
                      aria-label={`Eliminar obsequio ${textoRango(o)}`}
                      className="text-red-500 hover:bg-red-50"
                      onClick={() => {
                        if (confirm(`¿Eliminar el obsequio ${textoRango(o)}?`))
                          enviar(
                            "DELETE",
                            { id: o.id },
                            "Obsequio eliminado.",
                          );
                      }}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </Allowed>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {abierto && (
        <ObsequioDialog
          obsequio={abierto === "nuevo" ? null : abierto}
          productos={productos}
          onClose={() => setAbierto(null)}
          onGuardar={(datos) =>
            abierto === "nuevo"
              ? enviar("POST", datos, "Obsequio creado.")
              : enviar("PUT", datos, "Obsequio actualizado.")
          }
        />
      )}
      {vista}
    </div>
  );
}
