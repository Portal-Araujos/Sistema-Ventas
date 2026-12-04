import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:asignar")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const loteId = body?.loteId,
    vendedorId = body?.vendedorId;
  if (
    typeof loteId !== "string" ||
    typeof vendedorId !== "string" ||
    !loteId ||
    !vendedorId
  )
    return NextResponse.json(
      { error: "Seleccione lote y vendedor" },
      { status: 400 },
    );
  try {
    const asignados = await prisma.$transaction(
      async (tx) => {
        const vendedor = await tx.usuario.findUnique({
          where: { id: vendedorId },
          select: {
            activo: true,
            bloqueado: true,
            rol: { select: { nombre: true } },
          },
        });
        if (
          !vendedor ||
          !vendedor.activo ||
          vendedor.bloqueado ||
          vendedor.rol.nombre !== "vendedor"
        )
          throw new Error("VENDEDOR");
        const billetes = await tx.billetePromocional.findMany({
          where: { loteId },
          orderBy: { codigo: "asc" },
          select: { id: true, estado: true, vendedorActualId: true },
        });
        if (
          !billetes.length ||
          billetes.some((b) => b.estado !== "DISPONIBLE" || b.vendedorActualId)
        )
          throw new Error("DISPONIBILIDAD");
        const ids = billetes.map((b) => b.id);
        const cambio = await tx.billetePromocional.updateMany({
          where: {
            id: { in: ids },
            estado: "DISPONIBLE",
            vendedorActualId: null,
          },
          data: { estado: "ASIGNADO", vendedorActualId: vendedorId },
        });
        if (cambio.count !== ids.length) throw new Error("DISPONIBILIDAD");
        for (let i = 0; i < ids.length; i += 500)
          await tx.movimientoBillete.createMany({
            data: ids.slice(i, i + 500).map((billeteId) => ({
              billeteId,
              tipoMovimiento: "ASIGNACION",
              estadoAnterior: "DISPONIBLE",
              estadoNuevo: "ASIGNADO",
              usuarioDestinoId: vendedorId,
              ejecutadoPorId: session.id,
            })),
          });
        return ids.length;
      },
      { timeout: 60000 },
    );
    return NextResponse.json({ asignados });
  } catch (error) {
    if (error instanceof Error && error.message === "VENDEDOR")
      return NextResponse.json(
        { error: "El vendedor no esta disponible" },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "DISPONIBILIDAD")
      return NextResponse.json(
        {
          error:
            "El lote no existe o contiene billetes que ya no estan disponibles; use asignacion por rango.",
        },
        { status: 409 },
      );
    console.error("Error asignando lote", error);
    return NextResponse.json(
      { error: "No se pudo asignar el lote" },
      { status: 500 },
    );
  }
}
