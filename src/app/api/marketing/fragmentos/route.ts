import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";

const MAX_FRAGMENTO = 512 * 1024;

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const indice = Number(params.get("indice"));
  if (
    !/^[0-9a-f-]{36}$/i.test(id) ||
    !Number.isInteger(indice) ||
    indice < 0 ||
    indice >= 100
  ) {
    return NextResponse.json({ error: "Fragmento invalido" }, { status: 400 });
  }
  const datos = Buffer.from(await request.arrayBuffer());
  if (!datos.length || datos.length > MAX_FRAGMENTO)
    return NextResponse.json(
      { error: "Tamano de fragmento invalido" },
      { status: 400 },
    );
  try {
    if (indice === 0) {
      await prisma.$executeRaw`DELETE FROM marketing_fragmentos_carga WHERE created_at < NOW() - INTERVAL '24 hours'`;
    }
    await prisma.$executeRaw`INSERT INTO marketing_fragmentos_carga (carga_temporal, usuario_id, indice, datos) VALUES (${id}, ${session.id}, ${indice}, ${datos}) ON CONFLICT (carga_temporal, indice) DO NOTHING`;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error al guardar fragmento:", error);
    return NextResponse.json(
      { error: "No se pudo guardar el fragmento" },
      { status: 500 },
    );
  }
}
