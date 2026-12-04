import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getApiSession, unauthorizedResponse } from "@/lib/api-auth";
import { vincularBilletesEnVenta } from "@/lib/billetes/vincular";
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  if (typeof body?.ventaId !== "string") return NextResponse.json({ error: "Venta invalida" }, { status: 400 });
  try {
    await prisma.$transaction((tx) => vincularBilletesEnVenta(tx, body.ventaId, session.id, { codigos: body.codigos, monto: body.monto, montoBase: body.montoBase }), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    return NextResponse.json({ vinculados: body.codigos.length }, { status: 201 });
  } catch (error) {
    console.error("Error vinculando billetes", error);
    return NextResponse.json({ error: "No se pudo vincular: revise venta, stock y limites de campana." }, { status: 409 });
  }
}
