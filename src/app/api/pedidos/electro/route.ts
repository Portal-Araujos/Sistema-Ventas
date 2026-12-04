import {
  getApiSession,
  hasPermission,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/api-auth";
import { getJwtSecret } from "@/lib/jwt";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";

// 1. OBTENER EL INVENTARIO ELECTRO
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const whereClause: any = {};

    if (q.trim().length > 0) {
      whereClause.OR = [
        { codigo: { contains: q, mode: "insensitive" } },
        { producto: { contains: q, mode: "insensitive" } },
        { familia: { contains: q, mode: "insensitive" } },
        { marcaModelo: { contains: q, mode: "insensitive" } },
      ];
    }

    const catalogos = await prisma.catalogoElectro.findMany({
      where: whereClause,
      orderBy: { codigo: "asc" },
    });

    return NextResponse.json({ success: true, raw: catalogos });
  } catch (error) {
    console.error("Error al cargar Catálogo Electro:", error);
    return NextResponse.json(
      { error: "Error al cargar catálogo de tecnología" },
      { status: 500 },
    );
  }
}

// 2. GUARDAR UNO O VARIOS EQUIPOS (MASIVO O INDIVIDUAL)
export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("session_token")?.value;
    if (!token)
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    await jwtVerify(token, getJwtSecret());

    const body = await request.json();
    const datosArray = Array.isArray(body) ? body : body.equipos;

    if (!datosArray || !Array.isArray(datosArray)) {
      return NextResponse.json(
        { error: "Formato de datos incorrecto" },
        { status: 400 },
      );
    }

    const dataLimpia = datosArray
      .map((item: any) => ({
        codigo: item.codigo ? String(item.codigo).trim().toUpperCase() : "",
        producto: item.producto
          ? String(item.producto).trim().toUpperCase()
          : "",
        familia: item.familia ? String(item.familia).trim().toUpperCase() : "",
        marcaModelo: item.marcaModelo
          ? String(item.marcaModelo).trim().toUpperCase()
          : "",
        garantia: item.garantia
          ? String(item.garantia).trim().toUpperCase()
          : "N/A",
        activo: item.activo !== undefined ? item.activo : true,
      }))
      .filter((item) => item.codigo !== "" && item.familia !== "");

    if (dataLimpia.length === 0) {
      return NextResponse.json(
        { error: "Datos inválidos o vacíos." },
        { status: 400 },
      );
    }

    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (
      !body.importacion &&
      dataLimpia.length === 1 &&
      !hasPermission(session, "skus:editar") &&
      (await prisma.catalogoElectro.findUnique({
        where: { codigo: dataLimpia[0].codigo },
      }))
    )
      return NextResponse.json(
        { error: "El código ya existe. Usa la acción de edición." },
        { status: 409 },
      );
    const operaciones = dataLimpia.map((equipo) =>
      prisma.catalogoElectro.upsert({
        where: { codigo: equipo.codigo },
        update: {
          familia: equipo.familia,
          producto: equipo.producto,
          marcaModelo: equipo.marcaModelo,
          garantia: equipo.garantia,
          activo: equipo.activo,
        },
        create: {
          codigo: equipo.codigo,
          familia: equipo.familia,
          producto: equipo.producto,
          marcaModelo: equipo.marcaModelo,
          garantia: equipo.garantia,
          activo: equipo.activo,
        },
      }),
    );

    await prisma.$transaction(operaciones);

    return NextResponse.json({
      success: true,
      message: `¡Subida exitosa! Se procesaron ${dataLimpia.length} equipos en bodega.`,
    });
  } catch (error) {
    console.error("Error subiendo Equipos:", error);
    return NextResponse.json(
      { error: "Error al procesar los equipos" },
      { status: 500 },
    );
  }
}

// 3. ACTIVAR / DESACTIVAR UN EQUIPO
export async function PUT(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    const body = await request.json();
    const { id, activo } = body;
    const campos = [
      "codigo",
      "familia",
      "producto",
      "marcaModelo",
      "garantia",
    ] as const;
    const editar = campos.some((campo) => body[campo] !== undefined);
    if (!hasPermission(session, editar ? "skus:editar" : "skus:activar"))
      return forbiddenResponse();
    if (!Number.isSafeInteger(Number(id)) || Number(id) < 1)
      return NextResponse.json(
        { error: "Datos del c\u00f3digo inv\u00e1lidos" },
        { status: 400 },
      );
    const data: {
      codigo?: string;
      familia?: string;
      producto?: string;
      marcaModelo?: string;
      garantia?: string;
      activo?: boolean;
    } = {};
    for (const campo of campos) {
      if (body[campo] === undefined) continue;
      if (
        typeof body[campo] !== "string" ||
        (campo !== "producto" && !body[campo].trim())
      )
        return NextResponse.json(
          { error: "Completa los campos obligatorios con datos v\u00e1lidos." },
          { status: 400 },
        );
      data[campo] = body[campo].trim().toUpperCase();
    }
    if (
      (!editar && activo === undefined) ||
      (activo !== undefined && typeof activo !== "boolean")
    )
      return NextResponse.json(
        { error: "Estado inv\u00e1lido" },
        { status: 400 },
      );
    if (activo !== undefined) {
      if (!hasPermission(session, "skus:activar")) return forbiddenResponse();
      data.activo = activo;
    }
    const item = await prisma.catalogoElectro.update({
      where: { id: Number(id) },
      data,
    });
    // Orders contain their original SKU as a snapshot; never rewrite those rows.
    return NextResponse.json({ success: true, data: item });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "code" in error &&
      error.code === "P2002"
    )
      return NextResponse.json(
        { error: "Ese código ya existe" },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "No se pudo actualizar el código" },
      { status: 500 },
    );
  }
}
