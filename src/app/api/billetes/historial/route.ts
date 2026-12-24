import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { billetesVisibles } from "@/lib/solo-propios";
export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (
    !hasPermission(session, "billetes:ver") &&
    !hasPermission(session, "billetes:revisar")
  )
    return forbiddenResponse();
  const codigo = new URL(request.url).searchParams.get("codigo") || "";
  if (!/^AD(1|5|10|20|50)-\d{6}$/.test(codigo))
    return NextResponse.json({ error: "Codigo invalido" }, { status: 400 });
  const billete = await prisma.billetePromocional.findFirst({
    where: { codigo, ...billetesVisibles(session) },
    select: {
      codigo: true,
      estado: true,
      motivoBloqueo: true,
      movimientos: {
        orderBy: { createdAt: "desc" },
        select: {
          tipoMovimiento: true,
          estadoAnterior: true,
          estadoNuevo: true,
          novedad: true,
          createdAt: true,
          ejecutadoPor: { select: { nombre: true } },
          usuarioOrigen: { select: { nombre: true } },
          usuarioDestino: { select: { nombre: true } },
        },
      },
    },
  });
  if (!billete)
    return NextResponse.json(
      { error: "Billete no encontrado" },
      { status: 404 },
    );
  return NextResponse.json(billete);
}
