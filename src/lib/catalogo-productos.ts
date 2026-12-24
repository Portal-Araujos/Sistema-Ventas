import type { CatalogoElectro, CatalogoSKU } from "@prisma/client";
import type { ProductoCatalogo } from "@/lib/promociones";

// Presenta los dos catálogos con la misma forma.
export function productoTextil(
  s: Omit<CatalogoSKU, "categoriaItem">,
): ProductoCatalogo {
  return {
    linea: "TEXTIL",
    id: s.id,
    codigo: s.codigo,
    tipo: s.tipoRopa,
    nombre: s.tipoRopa,
    detalle: [s.color, s.genero, s.talla].filter(Boolean).join(" · "),
    activo: s.activo,
  };
}

export function productoElectro(
  e: Omit<CatalogoElectro, "createdAt" | "updatedAt">,
): ProductoCatalogo {
  return {
    linea: "ELECTRO",
    id: e.id,
    codigo: e.codigo,
    tipo: e.familia,
    nombre: e.producto || e.familia,
    detalle: [e.marcaModelo, e.garantia].filter(Boolean).join(" · "),
    activo: e.activo,
  };
}
