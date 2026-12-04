import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { Prisma, TipoCaducidadBillete } from "@prisma/client";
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
  const lotes = await prisma.loteBillete.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      campana: { select: { nombre: true } },
      _count: { select: { billetes: true } },
    },
  });
  return NextResponse.json({ lotes });
}

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:campanas")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const {
    campanaId,
    denominacion,
    inicio,
    fin,
    tipoCaducidad,
    fechaCaducidad,
    diasCaducidad,
  } = body || {};
  const tipos = Object.values(TipoCaducidadBillete);
  const fecha =
    typeof fechaCaducidad === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(fechaCaducidad)
      ? new Date(`${fechaCaducidad}T00:00:00.000Z`)
      : null;
  if (
    typeof campanaId !== "string" ||
    ![1, 5, 10, 20, 50].includes(denominacion) ||
    !Number.isSafeInteger(inicio) ||
    !Number.isSafeInteger(fin) ||
    inicio < 1 ||
    fin > 999999 ||
    fin < inicio ||
    fin - inicio >= 5000 ||
    !tipos.includes(tipoCaducidad) ||
    (tipoCaducidad === "FECHA_FIJA" &&
      (!fecha ||
        Number.isNaN(fecha.getTime()) ||
        fecha.toISOString().slice(0, 10) !== fechaCaducidad)) ||
    (tipoCaducidad === "DIAS_DESDE_ACTIVACION" &&
      (!Number.isSafeInteger(diasCaducidad) ||
        diasCaducidad < 1 ||
        diasCaducidad > 36500))
  )
    return NextResponse.json(
      { error: "Datos de lote invalidos" },
      { status: 400 },
    );
  try {
    const lote = await prisma.$transaction(
      async (tx) => {
        const campana = await tx.campanaBilletes.findUnique({
          where: { id: campanaId },
        });
        if (!campana?.activa) throw new Error("CAMPANA");
        const existente = await tx.billetePromocional.findFirst({
          where: { denominacion, consecutivo: { gte: inicio, lte: fin } },
          orderBy: { consecutivo: "asc" },
          select: { codigo: true },
        });
        if (existente) throw new Error(`DUPLICADO:${existente.codigo}`);
        const creado = await tx.loteBillete.create({
          data: {
            campanaId,
            denominacion,
            consecutivoInicio: inicio,
            consecutivoFin: fin,
            tipoCaducidad,
            fechaCaducidad: tipoCaducidad === "FECHA_FIJA" ? fecha : null,
            diasCaducidad:
              tipoCaducidad === "DIAS_DESDE_ACTIVACION" ? diasCaducidad : null,
            creadoPorId: session.id,
          },
        });
        for (let primer = inicio; primer <= fin; primer += 500) {
          const billetes = Array.from(
            { length: Math.min(500, fin - primer + 1) },
            (_, i) => {
              const consecutivo = primer + i;
              return {
                id: randomUUID(),
                loteId: creado.id,
                denominacion,
                consecutivo,
                codigo: `AD${denominacion}-${String(consecutivo).padStart(6, "0")}`,
              };
            },
          );
          await tx.billetePromocional.createMany({ data: billetes });
          await tx.movimientoBillete.createMany({
            data: billetes.map((billete) => ({
              billeteId: billete.id,
              tipoMovimiento: "CREACION",
              estadoNuevo: "DISPONIBLE",
              ejecutadoPorId: session.id,
            })),
          });
        }
        return creado;
      },
      { timeout: 120000 },
    );
    return NextResponse.json(lote, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return NextResponse.json(
        { error: "El rango contiene codigos ya existentes" },
        { status: 409 },
      );
    if (error instanceof Error && error.message.startsWith("DUPLICADO:"))
      return NextResponse.json(
        {
          error: `El billete ${error.message.slice(10)} ya existe en un lote anterior.`,
        },
        { status: 409 },
      );
    if (error instanceof Error && error.message === "CAMPANA")
      return NextResponse.json(
        { error: "Campana inexistente o inactiva" },
        { status: 400 },
      );
    console.error("Error creando lote", error);
    return NextResponse.json(
      { error: "No se pudo crear el lote" },
      { status: 500 },
    );
  }
}
export async function PUT(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:campanas")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const { id, tipoCaducidad, fechaCaducidad, diasCaducidad } = body || {};
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  const fecha = typeof fechaCaducidad === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fechaCaducidad) ? new Date(`${fechaCaducidad}T00:00:00.000Z`) : null;
  if (typeof id !== "string" || !id || !motivo || motivo.length > 1000 || !Object.values(TipoCaducidadBillete).includes(tipoCaducidad) || (tipoCaducidad === "FECHA_FIJA" && (!fecha || Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== fechaCaducidad)) || (tipoCaducidad === "DIAS_DESDE_ACTIVACION" && (!Number.isSafeInteger(diasCaducidad) || diasCaducidad < 1 || diasCaducidad > 36500))) return NextResponse.json({ error: "Datos de caducidad invalidos o motivo ausente" }, { status: 400 });
  try {
    const actualizado = await prisma.$transaction(async (tx) => {
      const lotes = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM billetes_lotes WHERE id = ${id} FOR UPDATE`;
      if (!lotes.length) throw new Error("NO_EXISTE");
      const anterior = await tx.loteBillete.findUniqueOrThrow({ where: { id } });
      const lote = await tx.loteBillete.update({ where: { id }, data: { tipoCaducidad, fechaCaducidad: tipoCaducidad === "FECHA_FIJA" ? fecha : null, diasCaducidad: tipoCaducidad === "DIAS_DESDE_ACTIVACION" ? diasCaducidad : null } });
      const billetes = await tx.billetePromocional.findMany({ where: { loteId: id }, select: { id: true, estado: true } });
      const detalle = JSON.stringify({ motivo, anterior: { tipo: anterior.tipoCaducidad, fecha: anterior.fechaCaducidad, dias: anterior.diasCaducidad }, nuevo: { tipo: tipoCaducidad, fecha: fechaCaducidad || null, dias: tipoCaducidad === "DIAS_DESDE_ACTIVACION" ? diasCaducidad : null } });
      for (let i = 0; i < billetes.length; i += 500) await tx.movimientoBillete.createMany({ data: billetes.slice(i, i + 500).map((b) => ({ billeteId: b.id, tipoMovimiento: "CAMBIO_CADUCIDAD_LOTE", estadoAnterior: b.estado, estadoNuevo: b.estado, ejecutadoPorId: session.id, novedad: detalle })) });
      return lote;
    }, { timeout: 60000 });
    return NextResponse.json(actualizado);
  } catch (error) {
    if (error instanceof Error && error.message === "NO_EXISTE") return NextResponse.json({ error: "Lote no encontrado" }, { status: 404 });
    console.error("Error editando lote", error);
    return NextResponse.json({ error: "No se pudo editar el lote" }, { status: 500 });
  }
}
