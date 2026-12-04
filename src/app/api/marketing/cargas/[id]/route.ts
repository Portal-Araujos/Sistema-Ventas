import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:mantenimiento"))
    return forbiddenResponse();

  try {
    const { id } = await params;
    const carga = await prisma.marketingCarga.findUnique({
      where: { id },
      select: {
        id: true,
        nombreArchivo: true,
        empresaId: true,
        activo: true,
        _count: { select: { clientes: true } },
      },
    });
    if (!carga) {
      return NextResponse.json(
        { error: "Carga no encontrada" },
        { status: 404 },
      );
    }
    const gestiones = await prisma.marketingAuditoria.count({
      where: {
        cargaId: id,
        accion: { notIn: ["CARGA_SUBIDA", "CARGA_ELIMINADA"] },
      },
    });
    if (
      gestiones > 0 &&
      new URL(request.url).searchParams.get("confirmarGestiones") !== "true"
    ) {
      return NextResponse.json(
        {
          error: "Esta cartera cuenta con gestiones realizadas.",
          requiereConfirmacion: true,
          gestiones,
        },
        { status: 409 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.marketingAuditoria.create({
        data: {
          accion: "CARGA_ELIMINADA",
          cargaId: carga.id,
          nombreArchivo: carga.nombreArchivo,
          detalles: JSON.stringify({
            modo: "individual",
            clientesEliminados: carga._count.clientes,
          }),
          usuarioId: session.id,
        },
      });
      await tx.marketingCarga.delete({ where: { id: carga.id } });
      if (carga.activo) {
        const anterior = await tx.marketingCarga.findFirst({
          where: { empresaId: carga.empresaId },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (anterior)
          await tx.marketingCarga.update({
            where: { id: anterior.id },
            data: { activo: true },
          });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error eliminando carga de Marketing:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la carga" },
      { status: 500 },
    );
  }
}
