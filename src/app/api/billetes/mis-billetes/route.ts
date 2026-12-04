import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  const todos =
    session.rol !== "vendedor" && hasPermission(session, "billetes:ver_todos");
  const billetes = await prisma.billetePromocional.findMany({
    where: todos
      ? { vendedorActualId: { not: null } }
      : { vendedorActualId: session.id },
    orderBy: { codigo: "asc" },
    select: {
      vendedorActual: { select: { id: true, nombre: true } },
      codigo: true,
      denominacion: true,
      estado: true,
      fechaCaducidad: true,
      venta: { select: { numContrato: true } },
      lote: { select: { campana: { select: { nombre: true } } } },
    },
  });
  return NextResponse.json({ billetes, todos });
}
