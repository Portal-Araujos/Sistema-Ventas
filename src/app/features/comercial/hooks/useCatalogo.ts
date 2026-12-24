"use client";

import { useEffect, useState } from "react";
import { productoElectro, productoTextil } from "@/lib/catalogo-productos";
import type { ProductoCatalogo } from "@/lib/promociones";

// Productos activos de las dos bodegas. null mientras carga.
export function useCatalogo(onError: (mensaje: string) => void) {
  const [productos, setProductos] = useState<ProductoCatalogo[] | null>(null);
  useEffect(() => {
    let vigente = true;
    const leer = async (ruta: string) => {
      const res = await fetch(ruta);
      if (!res.ok) throw new Error();
      return (await res.json()).raw;
    };
    Promise.all([leer("/api/pedidos/sku"), leer("/api/pedidos/electro")])
      .then(([textil, electro]) => {
        if (vigente)
          setProductos(
            [
              ...textil.map(productoTextil),
              ...electro.map(productoElectro),
            ].filter((p: ProductoCatalogo) => p.activo),
          );
      })
      .catch(() => vigente && onError("Error al cargar los productos"));
    return () => {
      vigente = false;
    };
  }, [onError]);
  return productos;
}
