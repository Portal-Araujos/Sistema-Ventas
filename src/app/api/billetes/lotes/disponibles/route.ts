import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (
    !hasPermission(session, "billetes:asignar") &&
    !hasPermission(session, "billetes:ver")
  )
    return forbiddenResponse();
  const loteId = new URL(request.url).searchParams.get("loteId");
  if (!loteId)
    return NextResponse.json({ error: "Seleccione un lote" }, { status: 400 });
  const billetes = await prisma.billetePromocional.findMany({
    where: { loteId, estado: "DISPONIBLE", vendedorActualId: null },
    orderBy: { consecutivo: "asc" },
    select: { codigo: true, consecutivo: true },
  });
  return NextResponse.json({ billetes });
}
