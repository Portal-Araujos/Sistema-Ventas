import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";

export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (
    !hasPermission(session, "billetes:ver") &&
    !hasPermission(session, "billetes:campanas")
  )
    return forbiddenResponse();
  const campanas = await prisma.campanaBilletes.findMany({
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(campanas);
}
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:campanas")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
  const porcentaje = String(body?.porcentajeMaximo ?? "");
  const monto = String(body?.montoMaximo ?? "");
  const horas = body?.alertaAuditoriaHoras;
  const compraBase = String(body?.compraBase ?? "10");
  const beneficio = Number(body?.beneficioPorTramo ?? 1);
  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(compraBase) || Number(compraBase) <= 0 || !Number.isSafeInteger(beneficio) || beneficio < 1 || beneficio > 100000 ||
    !nombre ||
    nombre.length > 150 ||
    !/^\d{1,3}(\.\d{1,2})?$/.test(porcentaje) ||
    Number(porcentaje) <= 0 ||
    Number(porcentaje) > 100 ||
    !/^\d{1,10}(\.\d{1,2})?$/.test(monto) ||
    Number(monto) <= 0 ||
    !Number.isSafeInteger(horas) ||
    horas < 1 ||
    horas > 87600
  )
    return NextResponse.json(
      { error: "Datos de campana invalidos" },
      { status: 400 },
    );
  const campana = await prisma.campanaBilletes.create({
    data: {
      nombre,
      porcentajeMaximo: new Prisma.Decimal(porcentaje),
      montoMaximo: new Prisma.Decimal(monto),
      alertaAuditoriaHoras: horas,
      compraBase: new Prisma.Decimal(compraBase),
      beneficioPorTramo: beneficio,
      creadoPorId: session.id,
    },
  });
  return NextResponse.json(campana, { status: 201 });
}
export async function PUT(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:campanas")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
  const porcentaje = String(body?.porcentajeMaximo ?? "");
  const monto = String(body?.montoMaximo ?? "");
  const horas = body?.alertaAuditoriaHoras;
  const compraBase = String(body?.compraBase ?? "10");
  const beneficio = Number(body?.beneficioPorTramo ?? 1);
  if (
    !id ||
    !/^\d{1,10}(\.\d{1,2})?$/.test(compraBase) || Number(compraBase) <= 0 || !Number.isSafeInteger(beneficio) || beneficio < 1 || beneficio > 100000 ||
    !nombre ||
    nombre.length > 150 ||
    !/^\d{1,3}(\.\d{1,2})?$/.test(porcentaje) ||
    Number(porcentaje) <= 0 ||
    Number(porcentaje) > 100 ||
    !/^\d{1,10}(\.\d{1,2})?$/.test(monto) ||
    Number(monto) <= 0 ||
    !Number.isSafeInteger(horas) ||
    horas < 1 ||
    horas > 87600 ||
    typeof body?.activa !== "boolean"
  )
    return NextResponse.json(
      { error: "Datos de campana invalidos" },
      { status: 400 },
    );
  try {
    const campana = await prisma.$transaction(
      async (tx) => {
        const actual = await tx.campanaBilletes.findUnique({ where: { id } });
        if (!actual) throw new Error("NO_EXISTE");
        const limiteCambia =
          !actual.porcentajeMaximo.eq(new Prisma.Decimal(porcentaje)) ||
          !actual.montoMaximo.eq(new Prisma.Decimal(monto)) || !actual.compraBase.eq(new Prisma.Decimal(compraBase)) || actual.beneficioPorTramo !== beneficio;
        if (
          limiteCambia &&
          (await tx.billetePromocional.count({
            where: { lote: { campanaId: id }, ventaId: { not: null } },
          }))
        )
          throw new Error("LIMITES_EN_USO");
        return tx.campanaBilletes.update({
          where: { id },
          data: {
            nombre,
            porcentajeMaximo: new Prisma.Decimal(porcentaje),
            montoMaximo: new Prisma.Decimal(monto),
            alertaAuditoriaHoras: horas,
            compraBase: new Prisma.Decimal(compraBase),
            beneficioPorTramo: beneficio,
            activa: body.activa,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    return NextResponse.json(campana);
  } catch (error) {
    if (error instanceof Error && error.message === "NO_EXISTE")
      return NextResponse.json(
        { error: "Campana no encontrada" },
        { status: 404 },
      );
    if (error instanceof Error && error.message === "LIMITES_EN_USO")
      return NextResponse.json(
        {
          error:
            "La campana ya tiene billetes vinculados a ventas; sus limites no pueden cambiarse. Cree otra campana para los nuevos limites.",
        },
        { status: 409 },
      );
    console.error("Error al editar campana", error);
    return NextResponse.json(
      { error: "No se pudo editar la campana" },
      { status: 500 },
    );
  }
}
