import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { billetesVisibles, esVendedor } from "@/lib/solo-propios";

import { ErrorCanje, canjearBilletes } from "@/lib/billetes/canje";

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:canjear")) return forbiddenResponse();
  const codigo = new URL(request.url).searchParams.get("codigo") || "";
  if (!/^AD(1|5|10|20|50)-\d{6}$/.test(codigo))
    return NextResponse.json({ error: "Codigo invalido" }, { status: 400 });
  const billete = await prisma.billetePromocional.findFirst({
    where: { codigo, ...billetesVisibles(session) },
    select: {
      codigo: true,
      estado: true,
      denominacion: true,
      fechaCaducidad: true,
      clienteNombre: true,
      clienteCedula: true,
      venta: { select: { numContrato: true } },
      institucion: { select: { nombre: true } },
      vendedorActual: { select: { nombre: true } },
    },
  });
  if (!billete)
    return NextResponse.json(
      { error: "Billete no encontrado" },
      { status: 404 },
    );
  return NextResponse.json(billete);
}

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:canjear")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const codigos: unknown = body?.codigos;
  const persona =
    typeof body?.personaReclama === "string" ? body.personaReclama.trim() : "";
  const telefono =
    typeof body?.telefono === "string" ? body.telefono.trim() : "";
  const descripcion =
    typeof body?.descripcionEntrega === "string"
      ? body.descripcionEntrega.trim()
      : "";
  const novedad = typeof body?.novedad === "string" ? body.novedad.trim() : "";
  const skuId = body?.skuReferenciaId;
  if (
    !Array.isArray(codigos) ||
    codigos.length === 0 ||
    codigos.length > 100 ||
    !codigos.every(
      (c) => typeof c === "string" && /^AD(1|5|10|20|50)-\d{6}$/.test(c),
    ) ||
    new Set(codigos).size !== codigos.length ||
    !persona ||
    persona.length > 200 ||
    !telefono ||
    telefono.length > 50 ||
    descripcion.length > 2000 ||
    novedad.length > 2000 ||
    (!descripcion && !skuId) ||
    (skuId != null && (!Number.isSafeInteger(skuId) || skuId <= 0))
  ) {
    return NextResponse.json(
      { error: "Datos de canje invalidos o incompletos" },
      { status: 400 },
    );
  }
  if (
    esVendedor(session) &&
    (await prisma.billetePromocional.count({
      where: { codigo: { in: codigos as string[] }, ...billetesVisibles(session) },
    })) !== codigos.length
  )
    return forbiddenResponse();
  try {
    const resultado = await canjearBilletes({
      codigos: codigos as string[],
      persona,
      telefono,
      descripcion,
      novedad,
      skuId,
      usuarioId: session.id,
    });
    return NextResponse.json(resultado, { status: 201 });
  } catch (error) {
    if (error instanceof ErrorCanje)
      return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Error al canjear billetes", error);
    return NextResponse.json(
      { error: "No se pudo completar el canje" },
      { status: 500 },
    );
  }
}
