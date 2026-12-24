import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { activarBilletesDeVenta } from "@/lib/billetes/facturacion";
import {
  getApiSession,
  hasPermission,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";
import { esVendedor } from "@/lib/solo-propios";

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "ventas:validar_masivo"))
    return forbiddenResponse();
  try {
    const { validaciones } = await request.json();
    if (!validaciones || validaciones.length === 0) {
      return NextResponse.json(
        { error: "No hay datos para procesar" },
        { status: 400 },
      );
    }
    if (
      esVendedor(session) &&
      (await prisma.venta.count({
        where: {
          id: { in: validaciones.map((v: { id: string }) => v.id) },
          vendedorId: { not: session.id },
        },
      }))
    )
      return forbiddenResponse();
    await prisma.$transaction(async (tx) => {
      for (const v of validaciones) {
        await tx.venta.update({
          where: { id: v.id },
          data: {
            verificacionFact: v.verificacion,
            observacionesFact: v.observaciones,
            estadoTicket: v.estadoTicket,
          },
        });
        await activarBilletesDeVenta(tx, v.id, session.id);
      }
    });
    return NextResponse.json({
      success: true,
      actualizados: validaciones.length,
    });
  } catch (error) {
    console.error("Error en validación masiva:", error);
    return NextResponse.json(
      { error: "Error interno en validación masiva" },
      { status: 500 },
    );
  }
}
