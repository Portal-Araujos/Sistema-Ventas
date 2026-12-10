import prisma from "@/lib/prisma";
import { claveIdentificacion } from "./semaforo";
import type { ClienteClasificado } from "./clasificacion";

export async function clasificarCarga(carga: {
  id: string;
  empresaId: string;
  createdAt: Date;
}): Promise<ClienteClasificado[]> {
  const { id } = carga;
  const [actuales, anteriores] = await Promise.all([
    prisma.marketingCliente.findMany({
      where: { cargaId: id },
      select: {
        identificacion: true,
        nombreCliente: true,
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
  return [...clientes.entries()].map(([clave, cliente]) => ({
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
}
