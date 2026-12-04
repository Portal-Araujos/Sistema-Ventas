import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { claveIdentificacion } from "@/lib/marketing";

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();
  const id = new URL(request.url).searchParams.get("cargaId") || "";
  if (!id)
    return NextResponse.json(
      { error: "Seleccione una cartera" },
      { status: 400 },
    );
  try {
    const carga = await prisma.marketingCarga.findUnique({
      where: { id },
      select: { id: true, empresaId: true, createdAt: true },
    });
    if (!carga)
      return NextResponse.json(
        { error: "Cartera no encontrada" },
        { status: 404 },
      );
    const [actuales, anteriores] = await Promise.all([
      prisma.marketingCliente.findMany({
        where: { cargaId: id },
        select: {
          identificacion: true,
          nombreCliente: true,
          numDocumento: true,
          ven: true,
        },
      }),
      prisma.marketingCliente.findMany({
        where: {
          carga: {
            empresaId: carga.empresaId,
            createdAt: { lt: carga.createdAt },
          },
        },
        select: { identificacion: true, ven: true },
      }),
    ]);
    const cantidad = (valor: string) =>
      /^\d+$/.test(valor.trim()) ? Number(valor.trim()) : null;
    const atrasados = new Set(
      anteriores
        .filter((fila) => (cantidad(fila.ven) ?? 0) > 0)
        .map((fila) => claveIdentificacion(fila.identificacion)),
    );
    const clientes = new Map<
      string,
      {
        identificacion: string;
        nombre: string;
        documentos: number;
        vencidas: number;
        incompleto: boolean;
      }
    >();
    for (const fila of actuales) {
      const clave = claveIdentificacion(fila.identificacion);
      if (!clave) continue;
      const cliente = clientes.get(clave) ?? {
        identificacion: fila.identificacion,
        nombre: fila.nombreCliente,
        documentos: 0,
        vencidas: 0,
        incompleto: false,
      };
      const vencidas = cantidad(fila.ven);
      cliente.documentos++;
      if (vencidas === null) cliente.incompleto = true;
      else cliente.vencidas += vencidas;
      clientes.set(clave, cliente);
    }
    const resultado = [...clientes.entries()].map(([clave, cliente]) => ({
      ...cliente,
      clasificacion:
        cliente.vencidas > 0
          ? "BAJO"
          : cliente.incompleto
            ? "REVISION"
            : atrasados.has(clave)
              ? "MEDIO"
              : "PREMIUM",
    }));
    return NextResponse.json({ clientes: resultado });
  } catch (error) {
    console.error("Error de clasificacion:", error);
    return NextResponse.json(
      { error: "No se pudo clasificar la cartera" },
      { status: 500 },
    );
  }
}
