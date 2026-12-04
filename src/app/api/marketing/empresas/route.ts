import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";

export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();
  return NextResponse.json(
    await prisma.marketingEmpresa.findMany({ orderBy: { nombre: "asc" } }),
  );
}
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();
  const body = await request.json().catch(() => ({}));
  const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
  if (!nombre || nombre.length > 100)
    return NextResponse.json({ error: "Nombre invalido" }, { status: 400 });
  try {
    const existe = await prisma.marketingEmpresa.findFirst({
      where: { nombre: { equals: nombre, mode: "insensitive" } },
    });
    if (existe)
      return NextResponse.json(
        { error: "Ya existe una empresa con ese nombre" },
        { status: 409 },
      );
    return NextResponse.json(
      await prisma.marketingEmpresa.create({ data: { nombre } }),
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { error: "No se pudo crear la empresa" },
      { status: 500 },
    );
  }
}
