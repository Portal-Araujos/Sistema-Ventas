import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import {
  aISO,
  claveIdentificacion,
  etiquetaCarga,
  fechaCorteDeCarga,
  parsearExcel,
} from "@/lib/marketing";
import { registrarAuditoriaMarketing } from "@/lib/marketing/auditoria";

const MAX_TAMANO = 50 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorizedResponse();
  if (!hasPermission(session, "marketing:administrar"))
    return forbiddenResponse();

  try {
    const formData = await request.formData();
    let archivo = formData.get("archivo");
    const temporal = String(formData.get("cargaTemporal") ?? "");
    if (temporal) {
      const cantidad = Number(formData.get("fragmentos"));
      const nombre = String(
        formData.get("nombreArchivo") ?? "cartera.xlsx",
      ).slice(0, 255);
      if (
        !/^[0-9a-f-]{36}$/i.test(temporal) ||
        !Number.isInteger(cantidad) ||
        cantidad < 1 ||
        cantidad > 100
      ) {
        return NextResponse.json(
          { error: "Carga temporal invalida" },
          { status: 400 },
        );
      }
      const partes = await prisma.$queryRaw<
        { indice: number; datos: Uint8Array }[]
      >`SELECT indice, datos FROM marketing_fragmentos_carga WHERE carga_temporal = ${temporal} AND usuario_id = ${session.id} ORDER BY indice`;
      if (
        partes.length !== cantidad ||
        partes.some((parte, i) => parte.indice !== i)
      ) {
        return NextResponse.json(
          { error: "La carga esta incompleta; vuelva a intentarlo" },
          { status: 400 },
        );
      }
      const contenido = Buffer.concat(
        partes.map((parte) => Buffer.from(parte.datos)),
      );
      if (contenido.length > MAX_TAMANO)
        return NextResponse.json(
          { error: "El archivo supera 50 MB" },
          { status: 400 },
        );
      archivo = new File([contenido], nombre);
      await prisma.$executeRaw`DELETE FROM marketing_fragmentos_carga WHERE carga_temporal = ${temporal} AND usuario_id = ${session.id}`;
    }
    if (!(archivo instanceof File)) {
      return NextResponse.json(
        { error: "Selecciona un archivo Excel" },
        { status: 400 },
      );
    }
    if (archivo.size > MAX_TAMANO) {
      return NextResponse.json(
        { error: "El archivo no puede superar 50 MB" },
        { status: 400 },
      );
    }

    const empresaId = String(formData.get("empresaId") || "principal");
    if (
      !(await prisma.marketingEmpresa.findUnique({ where: { id: empresaId } }))
    )
      return NextResponse.json(
        { error: "Empresa no encontrada" },
        { status: 400 },
      );
    const semanaNumero = Number(formData.get("semana"));
    const mes = Number(formData.get("mes"));
    const anio = Number(formData.get("anio"));
    const anioMinimoBruto = formData.get("anioMinimoSinContrato");
    const anioMinimoSinContrato =
      anioMinimoBruto === null || anioMinimoBruto === ""
        ? null
        : Number(anioMinimoBruto);
    if (
      !Number.isInteger(semanaNumero) ||
      semanaNumero < 1 ||
      semanaNumero > 5 ||
      !Number.isInteger(mes) ||
      mes < 1 ||
      mes > 12 ||
      !Number.isInteger(anio) ||
      anio < 1900 ||
      anio > 2100
    ) {
      return NextResponse.json(
        { error: "Selecciona una semana del mes, mes y año válidos" },
        { status: 400 },
      );
    }
    if (
      anioMinimoSinContrato !== null &&
      (!Number.isInteger(anioMinimoSinContrato) ||
        anioMinimoSinContrato < 1900 ||
        anioMinimoSinContrato > 2100)
    ) {
      return NextResponse.json(
        { error: "Selecciona un año mínimo sin contrato válido" },
        { status: 400 },
      );
    }

    const { filas, faltantes, descartados } = parsearExcel(
      await archivo.arrayBuffer(),
    );
    if (faltantes.length) {
      return NextResponse.json(
        { error: `Faltan columnas obligatorias: ${faltantes.join(", ")}` },
        { status: 400 },
      );
    }
    if (!filas.length) {
      return NextResponse.json(
        { error: "El archivo no contiene registros" },
        { status: 400 },
      );
    }

    let nuevaCargaId = "";
    let fechaCarga = new Date();
    await prisma.$transaction(
      async (tx) => {
        await tx.marketingCarga.updateMany({
          where: { activo: true, empresaId },
          data: { activo: false },
        });
        const nueva = await tx.marketingCarga.create({
          data: {
            empresaId,
            nombreArchivo: archivo.name.slice(0, 255),
            activo: true,
            totalRegistros: filas.length,
            creadoPorId: session.id,
            semanaNumero,
            mes,
            anio,
          },
          select: { id: true, createdAt: true },
        });
        for (let inicio = 0; inicio < filas.length; inicio += 500) {
          await tx.marketingCliente.createMany({
            data: filas.slice(inicio, inicio + 500).map((fila) => ({
              cargaId: nueva.id,
              fila: fila.fila,
              identificacion: fila.identificacion,
              nombreCliente: fila.nombreCliente,
              numDocumento: fila.numDocumento,
              fechaEmision: fila.fechaEmision,
              fechaVence: fila.fechaVence,
              total: fila.total,
              ctas: fila.ctas,
              abonado: fila.abonado,
              cob: fila.cob,
              saldo: fila.saldo,
              ven: fila.ven,
              dias: fila.dias,
              movil: fila.movil,
              vendedor: fila.vendedor,
              cuota: fila.cuota,
              saldoFecha: fila.saldoFecha,
              categoriaOrigen: fila.categoriaOrigen,
              provincia: fila.provincia,
              ciudad: fila.ciudad,
              direccion: fila.direccion,
            })),
          });
        }
        nuevaCargaId = nueva.id;
        fechaCarga = nueva.createdAt;
      },
      { timeout: 120000 },
    );

    const etiqueta = etiquetaCarga({
      semanaNumero,
      mes,
      anio,
      createdAt: fechaCarga,
    });
    const fechaCorteISO = aISO(
      fechaCorteDeCarga({ semanaNumero, mes, anio, createdAt: fechaCarga }),
    );
    const identificacionesUnicas = new Set(
      filas.map((fila) => claveIdentificacion(fila.identificacion)),
    ).size;

    await registrarAuditoriaMarketing({
      accion: "CARGA_SUBIDA",
      cargaId: nuevaCargaId,
      nombreArchivo: archivo.name.slice(0, 255),
      detalles: {
        cargaId: nuevaCargaId,
        totalRegistros: filas.length,
        descartados,
        identificacionesUnicas,
        semana: etiqueta,
        fechaCorte: fechaCorteISO,
        anioMinimoSinContrato,
      },
      usuarioId: session.id,
    });

    return NextResponse.json(
      {
        cargaId: nuevaCargaId,
        totalRegistros: filas.length,
        descartados,
        anioMinimoSinContrato,
        semana: etiqueta,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Error cargando Excel de Marketing:", error);
    return NextResponse.json(
      { error: "No se pudo procesar el archivo" },
      { status: 500 },
    );
  }
}
