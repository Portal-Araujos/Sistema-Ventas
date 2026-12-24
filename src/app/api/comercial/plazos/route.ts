import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { leerDecimal } from "@/lib/precios";

const error = (mensaje: string, status: number) =>
  NextResponse.json({ error: mensaje }, { status });

const codigoPrisma = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError ? e.code : null;

function leerPlazo(body: Record<string, unknown>) {
  const meses = Number(body.meses);
  if (!Number.isInteger(meses) || meses < 1 || meses > 120)
    return "Los meses deben ser un número entero entre 1 y 120";
  const porcentajes = [body.porcentajeTextil, body.porcentajeElectro].map(
    (valor) =>
      valor === null || valor === undefined || valor === ""
        ? null
        : (leerDecimal(valor, 3) ?? NaN),
  );
  if (porcentajes.some((p) => Number.isNaN(p)))
    return "Los porcentajes deben ir de 0 a 999,99";
  if (porcentajes.every((p) => p === null))
    return "Ingresa el porcentaje de Textil, de Electro o de ambos";
  return {
    meses,
    porcentajeTextil: porcentajes[0],
    porcentajeElectro: porcentajes[1],
    activo: body.activo !== false,
  };
}

async function autorizar() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "precios:plazos")) return forbiddenResponse();
  // Si algún plazo va sobre el costo, editar porcentajes permitiría deducirlo.
  if (
    !hasPermission(session, "precios:ver_costos") &&
    (await prisma.basePlazoLinea.count({ where: { base: "COSTO" } }))
  )
    return error(
      "Los plazos se calculan sobre el costo. Necesitas el permiso para ver costos.",
      403,
    );
  return null;
}

// Elige si el porcentaje de una bodega se aplica sobre el crédito o el costo.
export async function PATCH(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (
      !hasPermission(session, "precios:plazos") ||
      !hasPermission(session, "precios:ver_costos")
    )
      return forbiddenResponse();
    const { linea, base } = await request.json();
    if (
      (linea !== "TEXTIL" && linea !== "ELECTRO") ||
      (base !== "CREDITO" && base !== "COSTO")
    )
      return error("Elige crédito o costo", 400);
    return NextResponse.json(
      await prisma.basePlazoLinea.upsert({
        where: { linea },
        create: { linea, base },
        update: { base },
      }),
    );
  } catch (e) {
    console.error("Error al cambiar la base de los plazos:", e);
    return error("No se pudo guardar el cambio", 500);
  }
}

export async function POST(request: Request) {
  try {
    const rechazo = await autorizar();
    if (rechazo) return rechazo;
    const plazo = leerPlazo(await request.json());
    if (typeof plazo === "string") return error(plazo, 400);
    return NextResponse.json(await prisma.plazoCredito.create({ data: plazo }), {
      status: 201,
    });
  } catch (e) {
    if (codigoPrisma(e) === "P2002")
      return error("Ese plazo ya existe. Edítalo en la lista.", 409);
    console.error("Error al crear plazo:", e);
    return error("No se pudo crear el plazo", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const rechazo = await autorizar();
    if (rechazo) return rechazo;
    const plazo = leerPlazo(await request.json());
    if (typeof plazo === "string") return error(plazo, 400);
    const { meses, ...data } = plazo;
    return NextResponse.json(
      await prisma.plazoCredito.update({ where: { meses }, data }),
    );
  } catch (e) {
    if (codigoPrisma(e) === "P2025") return error("Ese plazo ya no existe", 404);
    console.error("Error al editar plazo:", e);
    return error("No se pudo guardar el plazo", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const rechazo = await autorizar();
    if (rechazo) return rechazo;
    const { meses } = await request.json();
    if (!Number.isInteger(meses)) return error("Plazo inválido", 400);
    await prisma.plazoCredito.delete({ where: { meses } });
    return NextResponse.json({ success: true });
  } catch (e) {
    if (codigoPrisma(e) === "P2025") return error("Ese plazo ya no existe", 404);
    console.error("Error al eliminar plazo:", e);
    return error("No se pudo eliminar el plazo", 500);
  }
}
