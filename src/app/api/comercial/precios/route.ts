import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { productoElectro, productoTextil } from "@/lib/catalogo-productos";
import { aNumero, cargarPlazos } from "@/lib/datos-comerciales";
import {
  leerDecimal,
  porcentajeDe,
  precioAPlazo,
  type LineaProducto,
  type ProductoPrecio,
} from "@/lib/precios";

const CAMPOS = ["precioCredito", "precioContado", "costo"] as const;

export async function GET() {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "precios:ver")) return forbiddenResponse();
    const verCostos = hasPermission(session, "precios:ver_costos");

    const [textiles, electros, { plazos, bases }] = await Promise.all([
      prisma.catalogoSKU.findMany({
        include: { precio: true },
        orderBy: { codigo: "asc" },
      }),
      prisma.catalogoElectro.findMany({
        include: { precio: true },
        orderBy: { codigo: "asc" },
      }),
      cargarPlazos(),
    ]);

    const precios = (
      precio: (typeof textiles)[number]["precio"],
      linea: LineaProducto,
    ) => {
      const precioCredito = aNumero(precio?.precioCredito);
      const costo = aNumero(precio?.costo);
      const base = bases[linea] === "COSTO" ? costo : precioCredito;
      const precioPorPlazo: Record<number, number> = {};
      for (const plazo of plazos) {
        const porcentaje = porcentajeDe(plazo, linea);
        if (plazo.activo && porcentaje != null && base)
          precioPorPlazo[plazo.meses] = precioAPlazo(base, porcentaje);
      }
      return {
        precioCredito,
        precioContado: aNumero(precio?.precioContado),
        ...(verCostos ? { costo } : {}),
        precioPorPlazo,
      };
    };
    const productos: ProductoPrecio[] = [
      ...textiles.map((s) => ({
        ...productoTextil(s),
        ...precios(s.precio, "TEXTIL"),
      })),
      ...electros.map((e) => ({
        ...productoElectro(e),
        ...precios(e.precio, "ELECTRO"),
      })),
    ];
    // Con el precio final y el porcentaje se podría deducir el costo.
    const ocultar = (linea: LineaProducto, porcentaje?: number | null) =>
      !verCostos && bases[linea] === "COSTO" && porcentaje !== null
        ? undefined
        : porcentaje;
    return NextResponse.json({
      productos,
      bases,
      plazos: plazos.map((p) => ({
        ...p,
        porcentajeTextil: ocultar("TEXTIL", p.porcentajeTextil),
        porcentajeElectro: ocultar("ELECTRO", p.porcentajeElectro),
      })),
    });
  } catch (error) {
    console.error("Error al cargar precios:", error);
    return NextResponse.json(
      { error: "Error al cargar los precios" },
      { status: 500 },
    );
  }
}

// Actualiza uno o varios productos. Un campo ausente no cambia; null quita el valor.
export async function PUT(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    const body = await request.json();
    const { linea } = body;
    const ids: number[] = Array.isArray(body.ids) ? [...new Set<number>(body.ids)] : [];
    if (
      !["TEXTIL", "ELECTRO"].includes(linea) ||
      !ids.length ||
      ids.length > 5000 ||
      !ids.every((id) => Number.isSafeInteger(id) && id > 0)
    )
      return NextResponse.json(
        { error: "Selecciona los productos a actualizar" },
        { status: 400 },
      );

    const data: Partial<Record<(typeof CAMPOS)[number], number | null>> = {};
    for (const campo of CAMPOS) {
      if (body[campo] === undefined) continue;
      if (body[campo] === null) {
        data[campo] = null;
        continue;
      }
      const valor = leerDecimal(body[campo]);
      if (valor === null || (valor === 0 && campo !== "costo"))
        return NextResponse.json(
          { error: "Ingresa valores mayores a 0, con máximo 2 decimales" },
          { status: 400 },
        );
      data[campo] = valor;
    }
    const cambios = Object.values(data);
    if (!cambios.length)
      return NextResponse.json(
        { error: "No hay cambios para guardar" },
        { status: 400 },
      );
    if (
      (cambios.includes(null) && !hasPermission(session, "precios:eliminar")) ||
      (cambios.some((v) => v !== null) &&
        !hasPermission(session, "precios:editar")) ||
      (data.costo !== undefined && !hasPermission(session, "precios:ver_costos"))
    )
      return forbiddenResponse();

    const esElectro = linea === "ELECTRO";
    const existentes = esElectro
      ? await prisma.catalogoElectro.count({ where: { id: { in: ids } } })
      : await prisma.catalogoSKU.count({ where: { id: { in: ids } } });
    if (existentes !== ids.length)
      return NextResponse.json(
        { error: "Algunos productos ya no existen. Actualiza la página." },
        { status: 404 },
      );
    await prisma.$transaction([
      prisma.precioProducto.createMany({
        data: ids.map((id) =>
          esElectro ? { electroId: id } : { skuTextilId: id },
        ),
        skipDuplicates: true,
      }),
      prisma.precioProducto.updateMany({
        where: esElectro
          ? { electroId: { in: ids } }
          : { skuTextilId: { in: ids } },
        data: { ...data, actualizadoPorId: session.id },
      }),
    ]);
    return NextResponse.json({ success: true, actualizados: ids.length });
  } catch (error) {
    console.error("Error al guardar precios:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar los precios" },
      { status: 500 },
    );
  }
}
