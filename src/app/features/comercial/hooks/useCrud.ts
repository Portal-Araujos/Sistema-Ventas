"use client";

import { useCallback, useEffect, useState } from "react";

// Carga una lista de la API y la vuelve a pedir después de cada cambio.
export function useCrud<T>(
  ruta: string,
  campo: string,
  avisar: (ok: boolean, texto: string) => void,
) {
  const [items, setItems] = useState<T[] | null>(null);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch(ruta);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setItems(json[campo]);
    } catch (e) {
      setItems((previos) => previos ?? []);
      avisar(false, e instanceof Error ? e.message : "Error al cargar");
    }
  }, [ruta, campo, avisar]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const enviar = async (
    method: "POST" | "PUT" | "DELETE",
    body: object,
    mensaje: string,
  ) => {
    try {
      const res = await fetch(ruta, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      avisar(true, mensaje);
      await cargar();
      return true;
    } catch (e) {
      avisar(false, e instanceof Error ? e.message : "No se pudo guardar");
      return false;
    }
  };

  return { items, enviar };
}
