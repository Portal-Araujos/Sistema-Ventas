// Cálculo de una cotización, compartido por el simulador y el registro de la venta.
import {
  porcentajeDe,
  precioAPlazo,
  type BasePlazo,
  type Plazo,
} from "@/lib/precios";
import {
  mejorPromocion,
  obsequioPara,
  type Modalidad,
  type Obsequio,
  type ProductoCatalogo,
  type Promocion,
} from "@/lib/promociones";

export type PrecioVenta = {
  lista: number; // Sin promoción
  final: number;
  promocion: string | null;
};

// Precios ya calculados: no incluye el costo ni los porcentajes.
export type ProductoVenta = ProductoCatalogo & {
  contado: PrecioVenta | null;
  credito: Record<number, PrecioVenta>; // Por meses
  // Precio a crédito con promoción y sin recargo: decide el obsequio.
  paraObsequio: Record<Modalidad, number | null>;
};

export type CondicionPago =
  | { modalidad: "CONTADO" }
  | { modalidad: "CREDITO"; meses: number; entrada: number };

export const MESES_DEL_ANIO = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export const MAX_CANTIDAD = 9999;

export function armarProductoVenta(
  producto: ProductoCatalogo,
  precios: {
    precioCredito: number | null;
    precioContado: number | null;
    costo: number | null;
  },
  base: BasePlazo,
  plazos: Plazo[],
  promociones: Promocion[],
  hoy: string,
): ProductoVenta {
  const promo = (precio: number, modalidad: Modalidad) =>
    mejorPromocion(producto, precio, modalidad, promociones, hoy);

  const { precioCredito, precioContado, costo } = precios;
  let contado: PrecioVenta | null = null;
  if (precioContado) {
    const mejor = promo(precioContado, "CONTADO");
    contado = {
      lista: precioContado,
      final: mejor?.precio ?? precioContado,
      promocion: mejor?.promocion.nombre ?? null,
    };
  }

  const credito: Record<number, PrecioVenta> = {};
  const precioBase = base === "COSTO" ? costo : precioCredito;
  if (precioBase) {
    const mejor = promo(precioBase, "CREDITO");
    for (const plazo of plazos) {
      const porcentaje = porcentajeDe(plazo, producto.linea);
      if (!plazo.activo || porcentaje == null) continue;
      credito[plazo.meses] = {
        lista: precioAPlazo(precioBase, porcentaje),
        final: precioAPlazo(mejor?.precio ?? precioBase, porcentaje),
        promocion: mejor?.promocion.nombre ?? null,
      };
    }
  }

  const referencia = precioCredito ?? precioContado;
  const paraObsequio = (modalidad: Modalidad) =>
    referencia && (promo(referencia, modalidad)?.precio ?? referencia);
  return {
    ...producto,
    contado,
    credito,
    paraObsequio: {
      CREDITO: paraObsequio("CREDITO"),
      CONTADO: paraObsequio("CONTADO"),
    },
  };
}

export function precioDe(
  producto: ProductoVenta,
  condicion: CondicionPago,
): PrecioVenta | null {
  return condicion.modalidad === "CONTADO"
    ? producto.contado
    : (producto.credito[condicion.meses] ?? null);
}

const centavos = (valor: number) => Math.round(valor * 100);

// El recargo va en el precio de cada producto; la entrada se resta después del total.
export function cotizar(
  lineas: { producto: ProductoVenta; cantidad: number }[],
  condicion: CondicionPago,
  obsequios: Obsequio[],
) {
  let total = 0;
  let lista = 0;
  let monto = 0;
  const detalle = lineas.map(({ producto, cantidad }) => {
    const precio = precioDe(producto, condicion);
    const unitario = precio ? centavos(precio.final) : 0;
    total += unitario * cantidad;
    lista += (precio ? centavos(precio.lista) : 0) * cantidad;
    monto +=
      centavos(producto.paraObsequio[condicion.modalidad] ?? 0) * cantidad ||
      unitario * cantidad;
    return {
      producto,
      cantidad,
      precio,
      subtotal: (unitario * cantidad) / 100,
    };
  });
  const entrada =
    condicion.modalidad === "CREDITO" ? centavos(condicion.entrada) : 0;
  const saldo = total - entrada;
  const completa = detalle.length > 0 && detalle.every((d) => d.precio);
  return {
    lineas: detalle,
    completa, // Todos los productos tienen precio en esta condición
    total: total / 100,
    ahorro: (lista - total) / 100,
    entrada: entrada / 100,
    saldo: saldo / 100,
    cuota:
      condicion.modalidad === "CREDITO"
        ? Math.round(saldo / condicion.meses) / 100
        : 0,
    montoObsequio: monto / 100,
    obsequio: completa ? obsequioPara(monto / 100, obsequios) : null,
  };
}
