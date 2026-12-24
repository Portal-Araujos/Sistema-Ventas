// Lectura de precios, promociones y obsequios desde la base (solo servidor).
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { productoElectro, productoTextil } from "@/lib/catalogo-productos";
import { armarProductoVenta, type ProductoVenta } from "@/lib/cotizacion";
import type { BasesPlazo, LineaProducto, Plazo } from "@/lib/precios";
import {
  estadoPromocion,
  hoyEcuador,
  type Alcance,
  type Obsequio,
  type Promocion,
} from "@/lib/promociones";

export const INCLUDE_PROMOCION = {
  alcance: {
    include: { skuTextil: true, electro: true },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.PromocionInclude;

export const INCLUDE_OBSEQUIO = {
  skuTextil: true,
  electro: true,
} satisfies Prisma.ObsequioInclude;

export const aNumero = (valor: Prisma.Decimal | null | undefined) =>
  valor == null ? null : Number(valor);

export const fechaISO = (fecha: Date) => fecha.toISOString().slice(0, 10);

export function serializarPromocion(
  p: Prisma.PromocionGetPayload<{ include: typeof INCLUDE_PROMOCION }>,
): Promocion {
  return {
    id: p.id,
    nombre: p.nombre,
    tipoDescuento: p.tipoDescuento,
    valor: Number(p.valor),
    modalidad: p.modalidad,
    fechaInicio: fechaISO(p.fechaInicio),
    fechaFin: fechaISO(p.fechaFin),
    activo: p.activo,
    alcance: p.alcance.map((a): Alcance => {
      const producto = a.skuTextil
        ? productoTextil(a.skuTextil)
        : a.electro
          ? productoElectro(a.electro)
          : null;
      return {
        linea: a.linea,
        tipo: a.tipo,
        productoId: producto?.id ?? null,
        etiqueta: producto
          ? `${producto.codigo} · ${producto.nombre} ${producto.detalle}`
          : (a.tipo ??
            (a.linea === "TEXTIL" ? "Todo Textil" : "Todo Electro")),
      };
    }),
  };
}

export const rangoObsequio = (o: {
  desde: Prisma.Decimal;
  hasta: Prisma.Decimal | null;
}) => ({ desde: Number(o.desde), hasta: aNumero(o.hasta) });

export function serializarObsequio(
  o: Prisma.ObsequioGetPayload<{ include: typeof INCLUDE_OBSEQUIO }>,
): Obsequio {
  return {
    id: o.id,
    ...rangoObsequio(o),
    cantidad: o.cantidad,
    activo: o.activo,
    producto: o.skuTextil
      ? productoTextil(o.skuTextil)
      : productoElectro(o.electro!), // La base exige exactamente un producto
  };
}

export async function cargarPlazos() {
  const [plazosDb, basesDb] = await Promise.all([
    prisma.plazoCredito.findMany({ orderBy: { meses: "asc" } }),
    prisma.basePlazoLinea.findMany(),
  ]);
  const bases: BasesPlazo = { TEXTIL: "CREDITO", ELECTRO: "CREDITO" };
  for (const { linea, base } of basesDb) bases[linea] = base;
  const plazos = plazosDb.map((p) => ({
    meses: p.meses,
    porcentajeTextil: aNumero(p.porcentajeTextil),
    porcentajeElectro: aNumero(p.porcentajeElectro),
    activo: p.activo,
  }));
  return { plazos, bases } satisfies { plazos: Plazo[]; bases: BasesPlazo };
}

// Todo lo que se puede vender hoy, con los precios finales ya calculados.
export async function cargarVentaDisponible() {
  const hoy = hoyEcuador();
  const [textiles, electros, { plazos, bases }, promocionesDb, obsequiosDb] =
    await Promise.all([
      prisma.catalogoSKU.findMany({
        where: { activo: true },
        include: { precio: true },
        orderBy: { codigo: "asc" },
      }),
      prisma.catalogoElectro.findMany({
        where: { activo: true },
        include: { precio: true },
        orderBy: { codigo: "asc" },
      }),
      cargarPlazos(),
      prisma.promocion.findMany({
        where: { activo: true },
        include: INCLUDE_PROMOCION,
        orderBy: { id: "asc" },
      }),
      prisma.obsequio.findMany({
        where: { activo: true },
        include: INCLUDE_OBSEQUIO,
        orderBy: { desde: "asc" },
      }),
    ]);
  const promociones = promocionesDb
    .map(serializarPromocion)
    .filter((p) => estadoPromocion(p, hoy) === "Vigente");
  const armar = (
    producto: ReturnType<typeof productoTextil>,
    precio: (typeof textiles)[number]["precio"],
    linea: LineaProducto,
  ): ProductoVenta =>
    armarProductoVenta(
      producto,
      {
        precioCredito: aNumero(precio?.precioCredito),
        precioContado: aNumero(precio?.precioContado),
        costo: aNumero(precio?.costo),
      },
      bases[linea],
      plazos,
      promociones,
      hoy,
    );
  return {
    productos: [
      ...textiles.map((s) => armar(productoTextil(s), s.precio, "TEXTIL")),
      ...electros.map((e) => armar(productoElectro(e), e.precio, "ELECTRO")),
    ],
    plazos: plazos.filter((p) => p.activo).map((p) => p.meses),
    obsequios: obsequiosDb
      .map(serializarObsequio)
      .filter((o) => o.producto.activo),
    textiles,
    electros,
  };
}
