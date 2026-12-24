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
  fechaISO,
  INCLUDE_PROMOCION as INCLUDE,
  serializarPromocion as serializar,
} from "@/lib/datos-comerciales";

const error = (mensaje: string, status: number) =>
  NextResponse.json({ error: mensaje }, { status });

function leerFecha(valor: unknown) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor))
    return null;
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  return !isNaN(fecha.getTime()) && fechaISO(fecha) === valor ? fecha : null;
}

type FilaAlcance = {
  linea: "TEXTIL" | "ELECTRO";
  tipo: string | null;
  skuTextilId: number | null;
  electroId: number | null;
};

function leerAlcance(valor: unknown): FilaAlcance[] | null {
  if (!Array.isArray(valor) || !valor.length || valor.length > 2000)
    return null;
  const filas = new Map<string, FilaAlcance>();
  for (const a of valor) {
    if (!a || (a.linea !== "TEXTIL" && a.linea !== "ELECTRO")) return null;
    const linea: FilaAlcance["linea"] = a.linea;
    const tipo = a.tipo ?? null;
    const id = a.productoId ?? null;
    if (
      (tipo !== null &&
        (typeof tipo !== "string" || !tipo.trim() || tipo.length > 200)) ||
      (id !== null && (!Number.isSafeInteger(id) || id < 1)) ||
      (tipo !== null && id !== null)
    )
      return null;
    filas.set(`${linea}|${tipo}|${id}`, {
      linea,
      tipo,
      skuTextilId: linea === "TEXTIL" ? id : null,
      electroId: linea === "ELECTRO" ? id : null,
    });
  }
  // Si ya entra toda la bodega, el detalle de esa bodega sobra.
  const completas = new Set(
    [...filas.values()]
      .filter((f) => !f.tipo && !f.skuTextilId && !f.electroId)
      .map((f) => f.linea),
  );
  return [...filas.values()].filter(
    (f) =>
      !completas.has(f.linea) || (!f.tipo && !f.skuTextilId && !f.electroId),
  );
}

function leerPromocion(body: Record<string, unknown>) {
  const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
  if (!nombre || nombre.length > 120)
    return "Escribe un nombre de hasta 120 letras";
  const { tipoDescuento, modalidad } = body;
  if (tipoDescuento !== "PORCENTAJE" && tipoDescuento !== "MONTO")
    return "Elige el tipo de descuento";
  if (modalidad !== "AMBAS" && modalidad !== "CREDITO" && modalidad !== "CONTADO")
    return "Elige en qué ventas aplica";
  const valor = leerDecimal(body.valor);
  if (!valor) return "El descuento debe ser mayor a 0, con máximo 2 decimales";
  if (tipoDescuento === "PORCENTAJE" && valor >= 100)
    return "El porcentaje debe ser menor a 100";
  const fechaInicio = leerFecha(body.fechaInicio);
  const fechaFin = leerFecha(body.fechaFin);
  if (!fechaInicio || !fechaFin) return "Indica la fecha de inicio y de fin";
  if (fechaFin < fechaInicio)
    return "La fecha de fin no puede ser anterior a la de inicio";
  const alcance = leerAlcance(body.alcance);
  if (!alcance) return "Selecciona al menos un producto o categoría";
  return {
    datos: {
      nombre,
      tipoDescuento,
      modalidad,
      valor,
      fechaInicio,
      fechaFin,
      activo: body.activo !== false,
    } as const,
    alcance,
  };
}

async function autorizar(accion: string) {
  const session = await getApiSession();
  if (!session) return { rechazo: unauthorizedResponse() };
  if (!hasPermission(session, `promociones:${accion}`))
    return { rechazo: forbiddenResponse() };
  return { session };
}

function responderError(e: unknown, mensaje: string) {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2025") return error("Esa promoción ya no existe", 404);
    if (e.code === "P2003")
      return error("Un producto ya no existe. Actualiza la página.", 409);
  }
  console.error(mensaje, e);
  return error(mensaje, 500);
}

export async function GET() {
  try {
    const { rechazo } = await autorizar("ver");
    if (rechazo) return rechazo;
    const promociones = await prisma.promocion.findMany({
      include: INCLUDE,
      orderBy: [{ fechaInicio: "desc" }, { id: "desc" }],
    });
    return NextResponse.json({ promociones: promociones.map(serializar) });
  } catch (e) {
    return responderError(e, "No se pudieron cargar las promociones");
  }
}

export async function POST(request: Request) {
  try {
    const { rechazo, session } = await autorizar("crear");
    if (rechazo) return rechazo;
    const leida = leerPromocion(await request.json());
    if (typeof leida === "string") return error(leida, 400);
    const creada = await prisma.promocion.create({
      data: {
        ...leida.datos,
        creadoPorId: session.id,
        alcance: { createMany: { data: leida.alcance } },
      },
      include: INCLUDE,
    });
    return NextResponse.json(serializar(creada), { status: 201 });
  } catch (e) {
    return responderError(e, "No se pudo crear la promoción");
  }
}

// Con solo { id, activo } activa o desactiva; con el resto de campos edita todo.
export async function PUT(request: Request) {
  try {
    const { rechazo } = await autorizar("editar");
    if (rechazo) return rechazo;
    const body = await request.json();
    if (!Number.isSafeInteger(body.id)) return error("Promoción inválida", 400);
    let data: Prisma.PromocionUpdateInput;
    if (body.nombre === undefined) {
      if (typeof body.activo !== "boolean") return error("Estado inválido", 400);
      data = { activo: body.activo };
    } else {
      const leida = leerPromocion(body);
      if (typeof leida === "string") return error(leida, 400);
      data = {
        ...leida.datos,
        alcance: { deleteMany: {}, createMany: { data: leida.alcance } },
      };
    }
    const editada = await prisma.promocion.update({
      where: { id: body.id },
      data,
      include: INCLUDE,
    });
    return NextResponse.json(serializar(editada));
  } catch (e) {
    return responderError(e, "No se pudo guardar la promoción");
  }
}

export async function DELETE(request: Request) {
  try {
    const { rechazo } = await autorizar("eliminar");
    if (rechazo) return rechazo;
    const { id } = await request.json();
    if (!Number.isSafeInteger(id)) return error("Promoción inválida", 400);
    await prisma.promocion.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (e) {
    return responderError(e, "No se pudo eliminar la promoción");
  }
}
