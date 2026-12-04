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
  const codigos: unknown = body?.codigos;
  const vendedorId = body?.vendedorId;
  if (
    typeof vendedorId !== "string" ||
    !Array.isArray(codigos) ||
    codigos.length < 1 ||
    codigos.length > 500 ||
    !codigos.every(
      (c) => typeof c === "string" && /^AD(1|5|10|20|50)-\d{6}$/.test(c),
    ) ||
    new Set(codigos).size !== codigos.length
  )
    return NextResponse.json(
      { error: "Datos de asignacion invalidos" },
      { status: 400 },
    );
  try {
    const resultado = await prisma.$transaction(async (tx) => {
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
        where: { codigo: { in: codigos as string[] } },
        orderBy: { codigo: "asc" },
        select: { id: true, codigo: true },
      });
      if (billetes.length !== codigos.length) throw new Error("NO_DISPONIBLE");
      for (const billete of billetes) {
        const resultado = await tx.billetePromocional.updateMany({
          where: {
            id: billete.id,
            estado: "DISPONIBLE",
            vendedorActualId: null,
          },
          data: { estado: "ASIGNADO", vendedorActualId: vendedorId },
        });
        if (resultado.count !== 1) throw new Error("NO_DISPONIBLE");
        await tx.movimientoBillete.create({
          data: {
            billeteId: billete.id,
            tipoMovimiento: "ASIGNACION",
            estadoAnterior: "DISPONIBLE",
            estadoNuevo: "ASIGNADO",
            usuarioDestinoId: vendedorId,
            ejecutadoPorId: session.id,
          },
        });
      }
      return billetes.length;
    });
    return NextResponse.json({ asignados: resultado });
  } catch (error) {
    if (error instanceof Error && error.message === "VENDEDOR")
      return NextResponse.json(
        { error: "Vendedor no disponible" },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "NO_DISPONIBLE")
      return NextResponse.json(
        { error: "Uno o mas billetes no existen o ya no estan disponibles" },
        { status: 409 },
      );
    console.error("Error asignando billetes", error);
    return NextResponse.json(
      { error: "No se pudo completar la asignacion" },
      { status: 500 },
    );
  }
}
