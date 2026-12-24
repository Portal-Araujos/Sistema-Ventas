import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { esVendedor } from "@/lib/solo-propios";

export async function PUT(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    const { visitaId, habilitar } = await request.json();
    if (
      esVendedor(session) &&
      !(await prisma.visitaAgenda.count({
        where: { id: visitaId, usuarioId: session.id },
      }))
    )
      return forbiddenResponse();
    const actualizado = await prisma.visitaAgenda.update({
      where: { id: visitaId },
      data: { edicionFechaHabilitada: habilitar },
    });
    return NextResponse.json({
      success: true,
      estado: actualizado.edicionFechaHabilitada,
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Error al cambiar candado" },
      { status: 500 },
    );
  }
}
export async function POST(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    const { visitaId, nuevaFecha } = await request.json();
    const visita = await prisma.visitaAgenda.findUnique({
      where: { id: visitaId },
    });
    if (!visita || !visita.edicionFechaHabilitada) {
      return NextResponse.json(
        { error: "Esta visita no está habilitada para edición" },
        { status: 403 },
      );
    }
    if (esVendedor(session) && visita.usuarioId !== session.id)
      return forbiddenResponse();
    const fechaBase = new Date(`${nuevaFecha}T12:00:00Z`);
    const ventas = await prisma.venta.findMany({ where: { visitaId } });
    const ventasConContrato = ventas.filter((v) => v.numContrato);
    await prisma.$transaction([
      prisma.visitaAgenda.update({
        where: { id: visitaId },
        data: { createdAt: fechaBase, edicionFechaHabilitada: false },
      }),
      prisma.venta.updateMany({
        where: { visitaId },
        data: { fechaVenta: fechaBase },
      }),
      ...(ventasConContrato.length > 0
        ? [
            prisma.pedido.updateMany({
              // Solo los pedidos de esas ventas, no los de otro vendedor.
              where: {
                OR: ventasConContrato.map((v) => ({
                  numContrato: v.numContrato,
                  institucionId: v.institucionId,
                  usuarioId: v.vendedorId,
                })),
              },
              data: { fechaPedido: fechaBase, createdAt: fechaBase },
            }),
          ]
        : []),
    ]);
    return NextResponse.json({
      success: true,
      message: "Fechas actualizadas correctamente",
    });
  } catch (error) {
    console.error("Error retroactivo:", error);
    return NextResponse.json(
      { error: "Error al actualizar las fechas" },
      { status: 500 },
    );
  }
}
