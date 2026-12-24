import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { billetesVisibles, esVendedor } from "@/lib/solo-propios";
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (
    !hasPermission(session, "billetes:canjear") &&
    !hasPermission(session, "billetes:ver")
  )
    return forbiddenResponse();
  const canjes = await prisma.canjeBillete.findMany({
    where: esVendedor(session)
      ? {
          OR: [
            { usuarioCajeroId: session.id },
            { billetes: { some: billetesVisibles(session) } },
          ],
        }
      : {},
    orderBy: { fechaReclamo: "desc" },
    select: {
      id: true,
      fechaReclamo: true,
      personaReclama: true,
      telefono: true,
      totalCanjeado: true,
      descripcionEntrega: true,
      novedad: true,
      skuReferencia: { select: { codigo: true, tipoRopa: true } },
      usuarioCajero: { select: { nombre: true } },
      billetes: {
        where: billetesVisibles(session),
        select: { codigo: true, denominacion: true },
      },
    },
  });
  return NextResponse.json({ canjes });
}
