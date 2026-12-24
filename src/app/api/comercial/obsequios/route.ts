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
import {
  INCLUDE_OBSEQUIO as INCLUDE,
  rangoObsequio as rango,
  serializarObsequio as serializar,
} from "@/lib/datos-comerciales";
import { rangosSeCruzan, textoRango } from "@/lib/promociones";

class ReglaError extends Error {}

const error = (mensaje: string, status: number) =>
  NextResponse.json({ error: mensaje }, { status });

function leerObsequio(body: Record<string, unknown>) {
  const desde = leerDecimal(body.desde);
  if (!desde) return "El valor desde debe ser mayor a 0";
  const sinLimite =
    body.hasta === null || body.hasta === undefined || body.hasta === "";
  const hasta = sinLimite ? null : leerDecimal(body.hasta);
  if (!sinLimite && (hasta === null || hasta < desde))
    return "El valor hasta no puede ser menor que el valor desde";
  const cantidad = Number(body.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 100)
    return "La cantidad debe ser un número entero entre 1 y 100";
  const { linea, productoId } = body;
  if (
    (linea !== "TEXTIL" && linea !== "ELECTRO") ||
    !Number.isSafeInteger(productoId)
  )
    return "Selecciona el producto que se regala";
  return {
    desde,
    hasta,
    cantidad,
    activo: body.activo !== false,
    skuTextilId: linea === "TEXTIL" ? Number(productoId) : null,
    electroId: linea === "ELECTRO" ? Number(productoId) : null,
  };
}

// Dos obsequios activos no pueden cubrir el mismo valor de compra.
async function validarCruces(
  propuesta: { id?: number; desde: number; hasta: number | null },
  tx: Prisma.TransactionClient,
) {
  const activos = await tx.obsequio.findMany({
    where: { activo: true, id: { not: propuesta.id } },
  });
  const cruce = activos.map(rango).find((o) => rangosSeCruzan(o, propuesta));
  if (cruce)
    throw new ReglaError(
      `Ese rango se cruza con otro obsequio activo: ${textoRango(cruce)}`,
    );
}

// El candado evita que dos personas guarden a la vez rangos que se cruzan.
const conCandado = <T>(accion: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('obsequios'))`;
    return accion(tx);
  });

async function autorizar(accion: string) {
  const session = await getApiSession();
  if (!session) return { rechazo: unauthorizedResponse() };
  if (!hasPermission(session, `obsequios:${accion}`))
    return { rechazo: forbiddenResponse() };
  return { session };
}

function responderError(e: unknown, mensaje: string) {
  if (e instanceof ReglaError) return error(e.message, 409);
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2025") return error("Ese obsequio ya no existe", 404);
    if (e.code === "P2003")
      return error("Ese producto ya no existe. Actualiza la página.", 409);
  }
  console.error(mensaje, e);
  return error(mensaje, 500);
}

export async function GET() {
  try {
    const { rechazo } = await autorizar("ver");
    if (rechazo) return rechazo;
    const obsequios = await prisma.obsequio.findMany({
      include: INCLUDE,
      orderBy: [{ desde: "asc" }, { id: "asc" }],
    });
    return NextResponse.json({ obsequios: obsequios.map(serializar) });
  } catch (e) {
    return responderError(e, "No se pudieron cargar los obsequios");
  }
}

export async function POST(request: Request) {
  try {
    const { rechazo, session } = await autorizar("crear");
    if (rechazo) return rechazo;
    const data = leerObsequio(await request.json());
    if (typeof data === "string") return error(data, 400);
    const creado = await conCandado(async (tx) => {
      if (data.activo) await validarCruces(data, tx);
      return tx.obsequio.create({
        data: { ...data, creadoPorId: session.id },
        include: INCLUDE,
      });
    });
    return NextResponse.json(serializar(creado), { status: 201 });
  } catch (e) {
    return responderError(e, "No se pudo crear el obsequio");
  }
}

// Con solo { id, activo } activa o desactiva; con el resto de campos edita todo.
export async function PUT(request: Request) {
  try {
    const { rechazo } = await autorizar("editar");
    if (rechazo) return rechazo;
    const body = await request.json();
    if (!Number.isSafeInteger(body.id)) return error("Obsequio inválido", 400);
    const id: number = body.id;
    const soloEstado = body.desde === undefined;
    if (soloEstado && typeof body.activo !== "boolean")
      return error("Estado inválido", 400);
    const data = soloEstado ? { activo: body.activo } : leerObsequio(body);
    if (typeof data === "string") return error(data, 400);
    const editado = await conCandado(async (tx) => {
      const actualizado = await tx.obsequio.update({
        where: { id },
        data,
        include: INCLUDE,
      });
      if (actualizado.activo)
        await validarCruces({ id, ...rango(actualizado) }, tx);
      return actualizado;
    });
    return NextResponse.json(serializar(editado));
  } catch (e) {
    return responderError(e, "No se pudo guardar el obsequio");
  }
}

export async function DELETE(request: Request) {
  try {
    const { rechazo } = await autorizar("eliminar");
    if (rechazo) return rechazo;
    const { id } = await request.json();
    if (!Number.isSafeInteger(id)) return error("Obsequio inválido", 400);
    await prisma.obsequio.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (e) {
    return responderError(e, "No se pudo eliminar el obsequio");
  }
}
