import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  forbiddenResponse,
  getApiSession,
  hasPermission,
  unauthorizedResponse,
} from "@/lib/api-auth";
import { vincularBilletesEnVenta } from "@/lib/billetes/vincular";
import { BODEGAS, type Bodega } from "@/lib/bodegas";
import {
  cotizar,
  MAX_CANTIDAD,
  MESES_DEL_ANIO,
  type CondicionPago,
} from "@/lib/cotizacion";
import { cargarVentaDisponible } from "@/lib/datos-comerciales";
import { leerDecimal } from "@/lib/precios";
import { hoyEcuador } from "@/lib/promociones";

class VentaError extends Error {
  constructor(
    mensaje: string,
    readonly status = 400,
  ) {
    super(mensaje);
  }
}

const texto = (valor: unknown, maximo: number) => {
  const limpio = typeof valor === "string" ? valor.trim() : "";
  if (limpio.length > maximo)
    throw new VentaError(`Un texto supera el máximo de ${maximo} letras`);
  return limpio;
};

const entero = (valor: unknown, minimo: number, maximo: number) =>
  Number.isInteger(valor) &&
  (valor as number) >= minimo &&
  (valor as number) <= maximo;

const idOpcional = (valor: unknown) => {
  if (valor === null || valor === undefined || valor === "") return null;
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new VentaError("Una de las opciones elegidas no es válida");
  return id;
};

function leerCondicion(body: Record<string, unknown>): CondicionPago {
  if (body.modalidad === "CONTADO") {
    if (body.meses || Number(body.entrada))
      throw new VentaError("Al contado no se permite plazo ni entrada");
    return { modalidad: "CONTADO" };
  }
  if (body.modalidad !== "CREDITO")
    throw new VentaError("Elige contado o crédito");
  const meses = Number(body.meses);
  if (!entero(meses, 1, 120)) throw new VentaError("Elige el plazo");
  const entrada = leerDecimal(body.entrada || 0);
  if (entrada === null)
    throw new VentaError("La entrada debe tener máximo 2 decimales");
  return { modalidad: "CREDITO", meses, entrada };
}

type LineaPedida = {
  linea: Bodega;
  id: number;
  cantidad: number;
  entregados: number;
  bordado: string;
  observacion: string;
};

function leerLineas(valor: unknown): LineaPedida[] {
  if (!Array.isArray(valor) || !valor.length || valor.length > 300)
    throw new VentaError("Agrega al menos un producto");
  return valor.map((l) => {
    if (!BODEGAS.includes(l?.linea) || !entero(l.id, 1, 2 ** 31 - 1))
      throw new VentaError("Hay un producto inválido");
    if (!entero(l.cantidad, 1, MAX_CANTIDAD))
      throw new VentaError("Revisa las cantidades");
    if (!entero(l.entregados ?? 0, 0, l.cantidad))
      throw new VentaError("No puedes entregar más de lo que se vende");
    const bordado = texto(l.bordado, 300);
    // "ELECTRO" en bordado es la marca interna de los equipos.
    if (bordado.toUpperCase() === "ELECTRO")
      throw new VentaError("Ese texto de bordado no está permitido");
    return {
      linea: l.linea,
      id: l.id,
      cantidad: l.cantidad,
      entregados: l.entregados ?? 0,
      bordado,
      observacion: texto(l.observacion, 500),
    };
  });
}

function leerContrato(valor: unknown) {
  const c = (valor ?? {}) as Record<string, unknown>;
  const institucionId = texto(c.institucionId, 100);
  if (!institucionId) throw new VentaError("Selecciona la institución");
  const numContrato = texto(c.numContrato, 20);
  if (!/^\d+$/.test(numContrato))
    throw new VentaError("Ingresa el número de contrato, solo con números");
  const nombreCliente = texto(c.nombreCliente, 150);
  if (!nombreCliente) throw new VentaError("Ingresa el nombre del cliente");
  const numeroCedula = texto(c.numeroCedula, 13);
  if (numeroCedula && !/^\d{10}(\d{3})?$/.test(numeroCedula))
    throw new VentaError("La cédula debe tener 10 números, o 13 si es RUC");
  const tipoCobroId = idOpcional(c.tipoCobroId);
  if (!tipoCobroId) throw new VentaError("Selecciona el tipo de cobro");
  const mesCobro = texto(c.mesCobro, 20);
  if (!MESES_DEL_ANIO.includes(mesCobro))
    throw new VentaError("Selecciona el mes de inicio de cobro");
  const fecha = texto(c.fechaRequerida, 10);
  const fechaRequerida = new Date(`${fecha}T12:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    isNaN(fechaRequerida.getTime()) ||
    fechaRequerida.toISOString().slice(0, 10) !== fecha ||
    fecha < hoyEcuador()
  )
    throw new VentaError("La fecha de entrega debe ser de hoy en adelante");
  return {
    institucionId,
    numContrato,
    nombreCliente,
    numeroCedula: numeroCedula || null,
    tipoCobroId,
    tipoClienteId: idOpcional(c.tipoClienteId),
    mesCobro,
    fechaRequerida,
    observacion: texto(c.observacion, 1000) || null,
  };
}

export async function GET() {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "simulador:ver")) return forbiddenResponse();
    const { productos, plazos, obsequios } = await cargarVentaDisponible();
    return NextResponse.json({ productos, plazos, obsequios });
  } catch (error) {
    console.error("Error al cargar el simulador:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el simulador" },
      { status: 500 },
    );
  }
}

// Registra 1 venta y un pedido en borrador por cada bodega, con el mismo contrato.
export async function POST(request: Request) {
  try {
    const session = await getApiSession();
    if (!session) return unauthorizedResponse();
    if (!hasPermission(session, "simulador:registrar"))
      return forbiddenResponse();

    const body = await request.json();
    const condicion = leerCondicion(body);
    const pedidas = leerLineas(body.lineas);
    const contrato = leerContrato(body.contrato);

    // Los precios se vuelven a calcular aquí: no se confía en los de la pantalla.
    const { productos, obsequios, textiles, electros } =
      await cargarVentaDisponible();
    const porClave = new Map(productos.map((p) => [`${p.linea}-${p.id}`, p]));
    const cotizacion = cotizar(
      pedidas.map((l) => {
        const producto = porClave.get(`${l.linea}-${l.id}`);
        if (!producto)
          throw new VentaError(
            "Un producto ya no está disponible. Actualiza la página.",
            409,
          );
        return { producto, cantidad: l.cantidad };
      }),
      condicion,
      obsequios,
    );
    const { total, entrada, saldo, cuota, obsequio } = cotizacion;
    if (
      !cotizacion.completa ||
      total !== body.total ||
      (obsequio?.id ?? null) !== (body.obsequioId ?? null) ||
      (obsequio && obsequio.cantidad !== body.obsequioCantidad)
    )
      throw new VentaError(
        "Los precios, promociones u obsequios cambiaron. Revisa la cotización actualizada.",
        409,
      );
    if (condicion.modalidad === "CREDITO" && entrada >= total)
      throw new VentaError("La entrada debe ser menor que el precio total");

    const items: (LineaPedida & { esObsequio: boolean })[] = pedidas.map(
      (l) => ({ ...l, esObsequio: false }),
    );
    if (obsequio) {
      const entregados = body.obsequioEntregados ?? 0;
      if (!entero(entregados, 0, obsequio.cantidad))
        throw new VentaError("Revisa la cantidad entregada del obsequio");
      items.push({
        linea: obsequio.producto.linea,
        id: obsequio.producto.id,
        cantidad: obsequio.cantidad,
        entregados,
        bordado: "",
        observacion: "",
        esObsequio: true,
      });
    }

    const [institucion, estadosCliente, estadosContrato, seguridad] =
      await Promise.all([
        prisma.institution.findUnique({
          where: { id: contrato.institucionId },
          select: { vendedorId: true },
        }),
        prisma.estadoCliente.findMany(),
        prisma.estadoContrato.findMany(),
        prisma.configuracionSeguridad.findUnique({ where: { id: 1 } }),
      ]);
    if (!institucion) throw new VentaError("La institución ya no existe", 404);
    // Igual que en Pedidos: un vendedor vende a su nombre aunque la escuela esté
    // asignada a otro; los demás registran a nombre del vendedor asignado.
    const vendedorId =
      session.rol === "vendedor"
        ? session.id
        : (institucion.vendedorId ?? session.id);
    if (body.billetes && vendedorId !== session.id)
      throw new VentaError("Solo puedes usar tus propios billetes", 403);

    const encargado: Record<Bodega, string> = {
      TEXTIL: seguridad?.encargadoBodegaTextilId || session.id,
      ELECTRO: seguridad?.encargadoBodegaElectroId || session.id,
    };
    const bodegas = BODEGAS.filter((b) => items.some((i) => i.linea === b));
    const conPendientes = bodegas.filter((b) =>
      items.some((i) => i.linea === b && i.entregados < i.cantidad),
    );
    const estado = !conPendientes.length
      ? "entregado"
      : conPendientes.length > 1
        ? "pendiente"
        : conPendientes[0].toLowerCase();
    const buscarEstado = (
      catalogo: { id: number; nombre: string }[],
      nombre: string,
    ) =>
      catalogo.find((e) => e.nombre.toLowerCase().includes(nombre))?.id ?? null;

    const ahora = new Date();
    const detallesDe = (item: (typeof items)[number]) => {
      let base;
      if (item.linea === "TEXTIL") {
        const s = textiles.find((t) => t.id === item.id)!;
        base = {
          skuCodigo: s.codigo,
          tipoRopa: s.tipoRopa,
          color: s.color,
          genero: s.genero,
          talla: s.talla,
          bordado: item.bordado || null,
        };
      } else {
        // Mismo formato que usa el formulario de Pedidos para los equipos.
        const e = electros.find((x) => x.id === item.id)!;
        base = {
          skuCodigo: e.codigo,
          tipoRopa: e.familia,
          color: `${e.producto} - ${e.marcaModelo}`,
          genero: e.garantia || "S/G",
          talla: "N/A",
          bordado: "ELECTRO",
        };
      }
      const comun = {
        ...base,
        observacion: item.observacion || null,
        esObsequio: item.esObsequio,
      };
      const pendientes = item.cantidad - item.entregados;
      return [
        ...(item.entregados
          ? [
              {
                ...comun,
                cantidad: item.entregados,
                estadoOperacion: "Entregado",
                recibidoPorVendedor: true,
                fechaRecepcion: ahora,
                usuarioReceptorId: vendedorId,
              },
            ]
          : []),
        ...(pendientes ? [{ ...comun, cantidad: pendientes }] : []),
      ];
    };

    // Queda guardado cómo se llegó al valor, aunque luego cambien los precios.
    const respaldo = {
      condicion,
      total,
      ahorro: cotizacion.ahorro,
      entrada,
      saldo,
      cuota,
      montoObsequio: cotizacion.montoObsequio,
      lineas: cotizacion.lineas.map((l) => ({
        linea: l.producto.linea,
        codigo: l.producto.codigo,
        nombre: `${l.producto.nombre} ${l.producto.detalle}`,
        cantidad: l.cantidad,
        precioLista: l.precio!.lista,
        precioFinal: l.precio!.final,
        promocion: l.precio!.promocion,
        subtotal: l.subtotal,
      })),
      obsequio: obsequio && {
        codigo: obsequio.producto.codigo,
        nombre: `${obsequio.producto.nombre} ${obsequio.producto.detalle}`,
        cantidad: obsequio.cantidad,
      },
    } satisfies Prisma.InputJsonObject;

    const esContado = condicion.modalidad === "CONTADO";
    await prisma.$transaction(
      async (tx) => {
        // Evita registrar dos veces el mismo contrato si se guarda a la vez.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contrato:${contrato.numContrato}`}))`;
        const repetido = { numContrato: contrato.numContrato };
        if (
          (await tx.venta.count({ where: repetido })) ||
          (await tx.pedido.count({ where: repetido }))
        )
          throw new VentaError(
            `El contrato N° ${contrato.numContrato} ya está registrado`,
            409,
          );
        const venta = await tx.venta.create({
          data: {
            institucionId: contrato.institucionId,
            vendedorId,
            numContrato: contrato.numContrato,
            nombreCliente: contrato.nombreCliente,
            valorContrato: total,
            // Al contado se paga todo: no queda saldo ni cuotas.
            abono: esContado ? total : entrada,
            meses: esContado ? 1 : condicion.meses,
            mesCobro: contrato.mesCobro,
            cuotaMensual: cuota,
            tipoCobroId: contrato.tipoCobroId,
            tipoClienteId: contrato.tipoClienteId,
            estadoClienteId: buscarEstado(estadosCliente, estado),
            estadoContratoId: buscarEstado(estadosContrato, "pendiente"),
            tieneCedula: !!contrato.numeroCedula,
            numeroCedula: contrato.numeroCedula,
            estadoTicket: "Pendiente Facturación",
            cotizacion: respaldo,
          },
        });
        const pedidos = [];
        for (const bodega of bodegas)
          pedidos.push(
            await tx.pedido.create({
              data: {
                institucionId: contrato.institucionId,
                usuarioId: vendedorId,
                operarioAsignadoId: encargado[bodega],
                tipoPedido: bodega,
                numContrato: contrato.numContrato,
                nombreCliente: contrato.nombreCliente,
                fechaRequerida: contrato.fechaRequerida,
                observacion: contrato.observacion,
                estado: "Borrador",
                detalles: {
                  create: items
                    .filter((i) => i.linea === bodega)
                    .flatMap(detallesDe),
                },
              },
            }),
          );
        if (body.billetes)
          try {
            await vincularBilletesEnVenta(
              tx,
              venta.id,
              session.id,
              body.billetes,
              pedidos.length === 1 ? pedidos[0].id : undefined,
            );
          } catch (e) {
            console.error("Error vinculando billetes:", e);
            throw new VentaError(
              "No se pudieron usar los billetes: revisa los números, tu stock y los límites de la campaña.",
              409,
            );
          }
      },
      { timeout: 30000 },
    );
    return NextResponse.json(
      { numContrato: contrato.numContrato, bodegas },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof VentaError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    console.error("Error al registrar la venta del simulador:", error);
    return NextResponse.json(
      { error: "No se pudo registrar la venta" },
      { status: 500 },
    );
  }
}
