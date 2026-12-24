import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { billetesVisibles, esVendedor } from "@/lib/solo-propios";

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "billetes:reactivar")) return forbiddenResponse();
  const body = await request.json().catch(() => null);
  const codigo = typeof body?.codigo === "string" ? body.codigo.trim() : "";
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  if (
    !/^AD(1|5|10|20|50)-\d{6}$/.test(codigo) ||
    !motivo ||
    motivo.length > 2000
  )
    return NextResponse.json(
      { error: "Codigo y motivo validos son obligatorios" },
      { status: 400 },
    );
  if (
    esVendedor(session) &&
    (await prisma.billetePromocional.count({
      where: { codigo: codigo, ...billetesVisibles(session) },
    })) !== 1
  )
    return forbiddenResponse();
  try {
    await prisma.$transaction(async (tx) => {
      const billete = await tx.billetePromocional.findUnique({
        where: { codigo },
        include: { venta: true, lote: { include: { campana: true } } },
      });
      if (
        !billete ||
        billete.estado !== "BLOQUEADO" ||
        !billete.estadoAnteriorBloqueo ||
        !["ASIGNADO", "PENDIENTE_FACTURACION", "ACTIVADO"].includes(
          billete.estadoAnteriorBloqueo,
        )
      )
        throw new Error("ESTADO");
      if (billete.estadoAnteriorBloqueo === "ACTIVADO") {
        const venta = billete.venta;
        if (
          !venta ||
          !venta.verificacionFact?.trim() ||
          venta.verificacionFact.trim() !== venta.numContrato.trim() ||
          venta.valorContrato <= 0 ||
          !billete.montoOtorgado
        )
          throw new Error("REVISION");
        const valor = new Prisma.Decimal(venta.valorContrato);
        if (
          billete.montoOtorgado.gt(valor) ||
          billete.montoOtorgado.gt(billete.lote.campana.montoMaximo) ||
          billete.montoOtorgado
            .mul(100)
            .gt(valor.mul(billete.lote.campana.porcentajeMaximo))
        )
          throw new Error("REVISION");
        const hoy = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/Guayaquil",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());
        if (
          billete.fechaCaducidad &&
          billete.fechaCaducidad < new Date(`${hoy}T00:00:00.000Z`)
        )
          throw new Error("REVISION");
      }
      const cambiado = await tx.billetePromocional.updateMany({
        where: {
          id: billete.id,
          estado: "BLOQUEADO",
          estadoAnteriorBloqueo: billete.estadoAnteriorBloqueo,
        },
        data: {
          estado: billete.estadoAnteriorBloqueo,
          estadoAnteriorBloqueo: null,
          motivoBloqueo: null,
        },
      });
      if (cambiado.count !== 1) throw new Error("ESTADO");
      await tx.movimientoBillete.create({
        data: {
          billeteId: billete.id,
          tipoMovimiento: "REACTIVACION",
          estadoAnterior: "BLOQUEADO",
          estadoNuevo: billete.estadoAnteriorBloqueo,
          ejecutadoPorId: session.id,
          novedad: motivo,
        },
      });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (
      error instanceof Error &&
      ["ESTADO", "REVISION"].includes(error.message)
    )
      return NextResponse.json(
        {
          error:
            "El billete no puede reactivarse: revise su estado, auditoria, caducidad y limites de campana.",
        },
        { status: 409 },
      );
    console.error("Error reactivando billete", error);
    return NextResponse.json(
      { error: "No se pudo reactivar el billete" },
      { status: 500 },
    );
  }
}
