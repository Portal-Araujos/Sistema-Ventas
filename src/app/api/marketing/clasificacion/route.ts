import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { clasificarCarga } from "@/lib/marketing/clasificacion-consulta";

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();
  const id = new URL(request.url).searchParams.get("cargaId") || "";
  if (!id)
    return NextResponse.json(
      { error: "Seleccione una cartera" },
      { status: 400 },
    );
  try {
    const carga = await prisma.marketingCarga.findUnique({
      where: { id },
      select: { id: true, empresaId: true, createdAt: true },
    });
    if (!carga)
      return NextResponse.json(
        { error: "Cartera no encontrada" },
        { status: 404 },
      );
    return NextResponse.json({ clientes: await clasificarCarga(carga) });
  } catch (error) {
    console.error("Error de clasificacion:", error);
    return NextResponse.json(
      { error: "No se pudo clasificar la cartera" },
      { status: 500 },
    );
  }
}
