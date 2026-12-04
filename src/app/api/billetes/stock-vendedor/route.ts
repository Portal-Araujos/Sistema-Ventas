import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getApiSession, unauthorizedResponse } from "@/lib/api-auth";

export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  const billetes = await prisma.billetePromocional.findMany({
    where: {
      vendedorActualId: session.id,
      estado: "ASIGNADO",
      lote: { campana: { activa: true } },
    },
    orderBy: [{ denominacion: "desc" }, { consecutivo: "asc" }],
    select: {
      codigo: true,
      denominacion: true,
      lote: {
        select: { campanaId: true, campana: { select: { nombre: true, compraBase: true, beneficioPorTramo: true, montoMaximo: true, porcentajeMaximo: true } } },
      },
    },
  });
  return NextResponse.json({ billetes });
}
