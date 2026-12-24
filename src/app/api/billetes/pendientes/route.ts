import { NextResponse } from "next/server";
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
  const puedeVerTodos =
    session.rol !== "vendedor" &&
    [
      "billetes:ver",
      "billetes:revisar",
      "ventas:validar",
      "ventas:validar_masivo",
    ].some((p) => hasPermission(session, p));
  if (
    !puedeVerTodos &&
    session.rol !== "vendedor" &&
    !hasPermission(session, "ventas:crear")
  )
    return forbiddenResponse();
  const billetes = await prisma.billetePromocional.findMany({
    where: {
      estado: "PENDIENTE_FACTURACION",
      ventaId: { not: null },
      ...(!puedeVerTodos ? { vendedorActualId: session.id } : {}),
    },
    select: {
      ventaId: true,
      codigo: true,
      createdAt: true,
      lote: {
        select: {
          campana: { select: { nombre: true, alertaAuditoriaHoras: true } },
        },
      },
      venta: {
        select: { numContrato: true, vendedor: { select: { nombre: true } } },
      },
      movimientos: {
        where: { tipoMovimiento: "PENDIENTE_FACTURACION" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const ahora = Date.now();
  const pendientes = new Map<
    string,
    {
      ventaId: string;
      contrato: string;
      vendedor: string;
      campana: string;
      desde: Date;
      horasAlerta: number;
      billetes: number;
      vencida: boolean;
    }
  >();
  for (const billete of billetes) {
    if (!billete.ventaId || !billete.venta) continue;
    const desde = billete.movimientos[0]?.createdAt ?? billete.createdAt;
    const horasAlerta = billete.lote.campana.alertaAuditoriaHoras;
    const clave = `${billete.ventaId}|${billete.lote.campana.nombre}`;
    const previo = pendientes.get(clave);
    if (previo) {
      previo.billetes++;
      if (desde < previo.desde) previo.desde = desde;
      previo.vencida ||= ahora - desde.getTime() >= horasAlerta * 3600000;
    } else
      pendientes.set(clave, {
        ventaId: billete.ventaId,
        contrato: billete.venta.numContrato,
        vendedor: billete.venta.vendedor.nombre,
        campana: billete.lote.campana.nombre,
        desde,
        horasAlerta,
        billetes: 1,
        vencida: ahora - desde.getTime() >= horasAlerta * 3600000,
      });
  }
  return NextResponse.json({ pendientes: [...pendientes.values()] });
}
