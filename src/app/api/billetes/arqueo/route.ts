import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { billetesVisibles, esVendedor } from "@/lib/solo-propios";

const ACCIONES = {
  DEVOLUCION: {
    permiso: "billetes:arqueo",
    estados: ["ASIGNADO"],
    destino: "DISPONIBLE",
  },
  BLOQUEO: {
    permiso: "billetes:bloquear",
    estados: ["ASIGNADO", "PENDIENTE_FACTURACION", "ACTIVADO"],
    destino: "BLOQUEADO",
  },
  ANULACION: {
    permiso: "billetes:anular",
    estados: [
      "DISPONIBLE",
      "ASIGNADO",
      "PENDIENTE_FACTURACION",
      "ACTIVADO",
      "BLOQUEADO",
    ],
    destino: "ANULADO",
  },
  EXTRAVIO: {
    permiso: "billetes:anular",
    estados: [
      "DISPONIBLE",
      "ASIGNADO",
      "PENDIENTE_FACTURACION",
      "ACTIVADO",
      "BLOQUEADO",
    ],
    destino: "EXTRAVIADO",
  },
} as const;

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (
    !hasPermission(session, "billetes:arqueo") &&
    !hasPermission(session, "billetes:ver")
  )
    return forbiddenResponse();
  const vendedorId = esVendedor(session)
    ? session.id
    : new URL(request.url).searchParams.get("vendedorId");
  if (!vendedorId)
    return NextResponse.json(
      { error: "Seleccione un vendedor" },
      { status: 400 },
    );
  const billetes = await prisma.billetePromocional.findMany({
    where: { vendedorActualId: vendedorId },
    orderBy: { codigo: "asc" },
    select: {
      id: true,
      codigo: true,
      estado: true,
      denominacion: true,
      ventaId: true,
    },
  });
  return NextResponse.json({ billetes });
}

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  const body = await request.json().catch(() => null);
  const accion = body?.accion as keyof typeof ACCIONES;
  const regla = ACCIONES[accion];
  if (!regla)
    return NextResponse.json({ error: "Accion invalida" }, { status: 400 });
  if (!hasPermission(session, regla.permiso)) return forbiddenResponse();
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  const codigos = body?.codigos;
  if (
    !Array.isArray(codigos) ||
    codigos.length < 1 ||
    codigos.length > 500 ||
    !codigos.every(
      (c) => typeof c === "string" && /^AD(1|5|10|20|50)-\d{6}$/.test(c),
    ) ||
    new Set(codigos).size !== codigos.length ||
    (accion !== "DEVOLUCION" && !motivo) ||
    motivo.length > 2000
  )
    return NextResponse.json(
      { error: "Datos invalidos o motivo requerido" },
      { status: 400 },
    );
  if (
    esVendedor(session) &&
    (await prisma.billetePromocional.count({
      where: { codigo: { in: codigos }, ...billetesVisibles(session) },
    })) !== codigos.length
  )
    return forbiddenResponse();
  try {
    const cantidad = await prisma.$transaction(async (tx) => {
      const billetes = await tx.billetePromocional.findMany({
        where: { codigo: { in: codigos } },
        orderBy: { codigo: "asc" },
        select: { id: true, estado: true, vendedorActualId: true },
      });
      if (billetes.length !== codigos.length) throw new Error("ESTADO");
      for (const billete of billetes) {
        if (!(regla.estados as readonly string[]).includes(billete.estado))
          throw new Error("ESTADO");
        const cambiado = await tx.billetePromocional.updateMany({
          where: { id: billete.id, estado: billete.estado },
          data: {
            estado: regla.destino,
            ...(accion === "DEVOLUCION" ? { vendedorActualId: null } : {}),
            ...(accion === "BLOQUEO"
              ? { estadoAnteriorBloqueo: billete.estado, motivoBloqueo: motivo }
              : {}),
          },
        });
        if (cambiado.count !== 1) throw new Error("ESTADO");
        await tx.movimientoBillete.create({
          data: {
            billeteId: billete.id,
            tipoMovimiento: accion,
            estadoAnterior: billete.estado,
            estadoNuevo: regla.destino,
            usuarioOrigenId: billete.vendedorActualId,
            ejecutadoPorId: session.id,
            novedad: motivo || null,
          },
        });
      }
      return billetes.length;
    });
    return NextResponse.json({ actualizados: cantidad });
  } catch (error) {
    if (error instanceof Error && error.message === "ESTADO")
      return NextResponse.json(
        {
          error:
            "Uno o mas billetes no permiten esta accion o cambiaron de estado",
        },
        { status: 409 },
      );
    console.error("Error en arqueo de billetes", error);
    return NextResponse.json(
      { error: "No se pudo completar la operacion" },
      { status: 500 },
    );
  }
}
