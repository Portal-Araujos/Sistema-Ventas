"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useCallback, useEffect, useState } from "react";
import { usePermissions } from "@/components/shared/PermissionsProvider";
import { Button } from "@/components/ui/button";
import ArqueoAsignacion from "./arqueo-asignacion";
import AsignarLote from "./asignar-lote";
import DisponiblesLote from "./disponibles-lote";
import EditarCaducidadLote from "./editar-caducidad-lote";
import ReporteCanjes from "./reporte-canjes";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import AuditoriasPendientes from "./auditorias-pendientes";
import MisBilletes from "../../mis-billetes/page";

type Campana = {
  id: string;
  nombre: string;
  activa: boolean;
  porcentajeMaximo: string;
  montoMaximo: string;
  alertaAuditoriaHoras: number;
  compraBase: string;
  beneficioPorTramo: number;
};
type Lote = {
  id: string;
  denominacion: number;
  tipoCaducidad: string;
  fechaCaducidad: string | null;
  diasCaducidad: number | null;
  consecutivoInicio: number;
  consecutivoFin: number;
  campana: { nombre: string };
  _count: { billetes: number };
};
type Billete = {
  codigo: string;
  estado: string;
  denominacion: number;
  fechaCaducidad: string | null;
  clienteNombre: string | null;
  clienteCedula: string | null;
  venta: { numContrato: string } | null;
  institucion: { nombre: string } | null;
  vendedorActual: { nombre: string } | null;
};

export default function BilletesPage() {
  const { can, session } = usePermissions();
  const [tab, setTab] = useState<"inventario" | "arqueo" | "canje" | "mios">(
    session?.rol === "vendedor" ? "mios" : "inventario",
  );
  const [campanas, setCampanas] = useState<Campana[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [mensaje, setMensaje] = useState("");
  useEffect(() => {
    if (!mensaje) return;
    const temporizador = setTimeout(() => setMensaje(""), 5000);
    return () => clearTimeout(temporizador);
  }, [mensaje]);
  const [editarId, setEditarId] = useState("");
  const [editActiva, setEditActiva] = useState(true);
  const [nombre, setNombre] = useState("");
  const [porcentaje, setPorcentaje] = useState("");
  const [monto, setMonto] = useState("");
  const [horas, setHoras] = useState("48");
  const [compraBase, setCompraBase] = useState("10");
  const [beneficio, setBeneficio] = useState("1");
  const [campanaId, setCampanaId] = useState("");
  const [denominacion, setDenominacion] = useState("1");
  const [inicio, setInicio] = useState("");
  const [fin, setFin] = useState("");
  const [caducidad, setCaducidad] = useState("SIN_CADUCIDAD");
  const [fecha, setFecha] = useState("");
  const [dias, setDias] = useState("");
  const [numero, setNumero] = useState("");
  const [canjeAbierto, setCanjeAbierto] = useState(false);
  const [versionCanjes, setVersionCanjes] = useState(0);
  const [canasta, setCanasta] = useState<Billete[]>([]);
  const [persona, setPersona] = useState("");
  const [telefono, setTelefono] = useState("");
  const [entrega, setEntrega] = useState("");
  const [novedad, setNovedad] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const puedeInventario = can("billetes:ver") || can("billetes:campanas");
  const cargar = useCallback(async () => {
    if (!puedeInventario) return;
    try {
      const [a, b] = await Promise.all([
        fetch("/api/billetes/campanas"),
        fetch("/api/billetes/lotes"),
      ]);
      if (!a.ok || !b.ok) throw new Error("No se pudo cargar el inventario.");
      setCampanas(await a.json());
      setLotes((await b.json()).lotes);
    } catch {
      setMensaje("No se pudo cargar el inventario de billetes.");
    }
  }, [puedeInventario]);
  useEffect(() => {
    void Promise.resolve().then(cargar);
  }, [cargar]);
  const post = async (url: string, datos: unknown) => {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
    });
    const cuerpo = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok)
      throw new Error(cuerpo.error || "No se pudo completar la operacion.");
    return cuerpo;
  };
  const ejecutar = async (accion: () => Promise<void>) => {
    setOcupado(true);
    setMensaje("");
    try {
      await accion();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "Ocurrio un error.");
    } finally {
      setOcupado(false);
    }
  };
  const agregar = () =>
    ejecutar(async () => {
      if (!/^\d{1,6}$/.test(numero) || Number(numero) < 1)
        throw new Error("Ingrese un numero de hasta seis digitos.");
      const codigo = `AD${denominacion}-${numero.padStart(6, "0")}`;
      if (canasta.some((b) => b.codigo === codigo))
        throw new Error("El billete ya esta en la canasta.");
      const respuesta = await fetch(
        `/api/billetes/canje?codigo=${encodeURIComponent(codigo)}`,
      );
      const billete = await respuesta.json();
      if (!respuesta.ok)
        throw new Error(billete.error || "No se pudo consultar el billete.");
      const hoy = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Guayaquil",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      if (billete.estado !== "ACTIVADO") {
        const vendedor = billete.vendedorActual?.nombre
          ? ` Vendedor: ${billete.vendedorActual.nombre}.`
          : "";
        const detalle: Record<string, string> = {
          DISPONIBLE:
            "El billete esta en inventario y aun no se entrega a un vendedor.",
          ASIGNADO: `El billete esta asignado a un vendedor, pero aun no esta vinculado a una venta.${vendedor}`,
          PENDIENTE_FACTURACION: `El billete esta vinculado a una venta, pero falta la auditoria de Facturacion.${vendedor}`,
          BLOQUEADO:
            "El billete esta bloqueado y requiere revision autorizada.",
          CANJEADO:
            "El billete ya fue canjeado y no puede utilizarse nuevamente.",
          ANULADO: "El billete fue anulado y no puede canjearse.",
          EXTRAVIADO:
            "El billete fue reportado como extraviado y no puede canjearse.",
        };
        throw new Error(
          detalle[billete.estado] ||
            `El billete no se puede canjear: ${billete.estado}.`,
        );
      }
      if (billete.fechaCaducidad && billete.fechaCaducidad.slice(0, 10) < hoy)
        throw new Error("Billete caducado.");
      setCanasta((actual) => [...actual, billete]);
      setNumero("");
    });
  const campo = "w-full rounded border border-gray-300 px-3 py-2 text-sm";
  return (
    <main className="space-y-4 p-4 md:p-8">
      <h1 className="text-2xl font-bold">Billetes promocionales</h1>
      {mensaje && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[9999] max-w-[calc(100vw-2rem)] rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-xl"
        >
          {mensaje}
        </div>
      )}
      <div className="flex flex-wrap gap-2 border-b border-gray-200">
        <Button
          variant={tab === "mios" ? "default" : "outline"}
          onClick={() => setTab("mios")}
        >
          Mis billetes
        </Button>
        {session?.rol !== "vendedor" && (
          <Button
            variant={tab === "inventario" ? "default" : "outline"}
            onClick={() => setTab("inventario")}
          >
            Inventario y lotes
          </Button>
        )}{" "}
        {session?.rol !== "vendedor" && (
          <Button
            variant={tab === "arqueo" ? "default" : "outline"}
            onClick={() => setTab("arqueo")}
          >
            Asignacion y arqueo
          </Button>
        )}{" "}
        {session?.rol !== "vendedor" && (
          <Button
            variant={tab === "canje" ? "default" : "outline"}
            onClick={() => setTab("canje")}
          >
            Canje en local
          </Button>
        )}
      </div>
      {tab === "mios" && <MisBilletes />}
      {tab === "inventario" && (
        <div className="space-y-4">
          <AuditoriasPendientes />
          {can("billetes:campanas") && (
            <div className="grid gap-4 md:grid-cols-2">
              <form
                className="space-y-2 rounded-xl border border-border shadow-sm bg-white p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ejecutar(async () => {
                    const datos = {
                      id: editarId,
                      nombre,
                      porcentajeMaximo: porcentaje,
                      montoMaximo: monto,
                      alertaAuditoriaHoras: Number(horas),
                      compraBase, beneficioPorTramo: Number(beneficio),
                      activa: editActiva,
                    };
                    if (editarId) {
                      const respuesta = await fetch("/api/billetes/campanas", {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(datos),
                      });
                      const cuerpo = await respuesta.json();
                      if (!respuesta.ok)
                        throw new Error(cuerpo.error || "No se pudo editar.");
                    } else await post("/api/billetes/campanas", datos);
                    setNombre("");
                    setEditarId("");
                    setMensaje(
                      editarId ? "Campana actualizada." : "Campana creada.",
                    );
                    await cargar();
                  });
                }}
              >
                <h2 className="font-semibold">
                  {editarId ? "Editar campana" : "Nueva campaña"}
                </h2>
                <input
                  required
                  aria-label="Nombre"
                  placeholder="Nombre"
                  className={campo}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                />
                <input
                  required
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  aria-label="Porcentaje maximo"
                  placeholder="Porcentaje maximo"
                  className={campo}
                  value={porcentaje}
                  onChange={(e) => setPorcentaje(e.target.value)}
                />
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  aria-label="Monto maximo"
                  placeholder="Monto maximo"
                  className={campo}
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                />
                <label className="block text-sm">Por cada monto de compra<input required type="number" min="0.01" step="0.01" className={campo} value={compraBase} onChange={(e) => setCompraBase(e.target.value)} /></label>
                <label className="block text-sm">Dolares en billetes por cada tramo<input required type="number" min="1" step="1" className={campo} value={beneficio} onChange={(e) => setBeneficio(e.target.value)} /></label>
                <label className="block text-sm">
                  Alerta de auditoria (horas)
                  <input
                    required
                    type="number"
                    min="1"
                    max="87600"
                    className={campo}
                    value={horas}
                    onChange={(e) => setHoras(e.target.value)}
                  />
                </label>
                {editarId && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editActiva}
                      onChange={(e) => setEditActiva(e.target.checked)}
                    />{" "}
                    Campana activa
                  </label>
                )}
                <Button disabled={ocupado}>
                  {editarId ? "Guardar cambios" : "Crear campaña"}
                </Button>
                {editarId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditarId("");
                      setNombre("");
                    }}
                  >
                    Cancelar
                  </Button>
                )}
              </form>
              <form
                className="space-y-2 rounded-xl border border-border shadow-sm bg-white p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void ejecutar(async () => {
                    await post("/api/billetes/lotes", {
                      campanaId,
                      denominacion: Number(denominacion),
                      inicio: Number(inicio),
                      fin: Number(fin),
                      tipoCaducidad: caducidad,
                      fechaCaducidad: fecha,
                      diasCaducidad: Number(dias),
                    });
                    setMensaje("Lote creado.");
                    await cargar();
                  });
                }}
              >
                <h2 className="font-semibold">Nuevo lote</h2>
                <select
                  required
                  className={campo}
                  value={campanaId}
                  onChange={(e) => setCampanaId(e.target.value)}
                >
                  <option value="">Seleccione una campana</option>
                  {campanas
                    .filter((c) => c.activa)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                </select>
                <select
                  className={campo}
                  value={denominacion}
                  onChange={(e) => setDenominacion(e.target.value)}
                >
                  {[1, 5, 10, 20, 50].map((n) => (
                    <option key={n} value={n}>
                      AD{n}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    required
                    type="number"
                    min="1"
                    max="999999"
                    aria-label="Desde"
                    placeholder="Desde"
                    className={campo}
                    value={inicio}
                    onChange={(e) => setInicio(e.target.value)}
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    max="999999"
                    aria-label="Hasta"
                    placeholder="Hasta"
                    className={campo}
                    value={fin}
                    onChange={(e) => setFin(e.target.value)}
                  />
                </div>
                <select
                  className={campo}
                  value={caducidad}
                  onChange={(e) => setCaducidad(e.target.value)}
                >
                  <option value="SIN_CADUCIDAD">Sin caducidad</option>
                  <option value="FECHA_FIJA">Fecha fija</option>
                  <option value="DIAS_DESDE_ACTIVACION">
                    Dias desde activacion
                  </option>
                </select>
                {caducidad === "FECHA_FIJA" && (
                  <input
                    required
                    type="date"
                    aria-label="Fecha de caducidad"
                    className={campo}
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                  />
                )}
                {caducidad === "DIAS_DESDE_ACTIVACION" && (
                  <input
                    required
                    type="number"
                    min="1"
                    aria-label="Dias de caducidad"
                    placeholder="Dias"
                    className={campo}
                    value={dias}
                    onChange={(e) => setDias(e.target.value)}
                  />
                )}
                <Button disabled={ocupado}>Crear lote</Button>
              </form>
            </div>
          )}
          {can("billetes:campanas") && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto flex flex-col p-4">
              <h2 className="font-semibold">Campañas registradas</h2>
              <div className="mt-2 max-h-[min(60vh,32rem)] space-y-2 overflow-y-auto">
                {campanas.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"
                  >
                    <span>
                      Campaña: {c.nombre} - Estado{" "}
                      {c.activa ? "Activa" : "Inactiva"} - Porcentaje maximo:{" "}
                      {c.porcentajeMaximo}% - Monto maximo ${c.montoMaximo} -
                      Alerta auditoria: {c.alertaAuditoriaHoras} h
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setEditarId(c.id);
                        setNombre(c.nombre);
                        setPorcentaje(String(c.porcentajeMaximo));
                        setMonto(String(c.montoMaximo));
                        setHoras(String(c.alertaAuditoriaHoras));
                        setCompraBase(String(c.compraBase)); setBeneficio(String(c.beneficioPorTramo));
                        setEditActiva(c.activa);
                      }}
                    >
                      Editar
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto flex flex-col p-4">
            <h2 className="font-semibold">Lotes registrados</h2>
            <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="mt-3 w-full min-w-96 text-left text-sm">
              <TableHeader className="sticky top-0 z-10 bg-gray-50">
                <TableRow>
                  <TableHead className="font-semibold text-gray-700">
                    Campaña
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Denominación
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Rango
                  </TableHead>
                  <TableHead className="font-semibold text-gray-700">
                    Billetes
                  </TableHead>
                  {can("billetes:campanas") && <TableHead className="font-semibold text-gray-700">Caducidad</TableHead>}
                  {can("billetes:asignar") && (
                    <TableHead className="font-semibold text-gray-700">
                      Asignación
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {lotes.map((l) => (
                  <TableRow key={l.id} className="border-t">
                    <TableCell className="py-2">{l.campana.nombre}</TableCell>
                    <TableCell>AD{l.denominacion}</TableCell>
                    <TableCell>
                      {l.consecutivoInicio} - {l.consecutivoFin}
                    </TableCell>
                    <TableCell>{l._count.billetes}</TableCell>
                    {can("billetes:campanas") && <TableCell><EditarCaducidadLote lote={l} onActualizado={() => { setMensaje("Caducidad del lote actualizada."); void cargar(); }} /></TableCell>}
                    {can("billetes:asignar") && (
                      <TableCell>
                        <DisponiblesLote loteId={l.id} />
                        <AsignarLote
                          loteId={l.id}
                          onAsignado={() => void cargar()}
                        />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
      {tab === "arqueo" && <ArqueoAsignacion />}
      {tab === "canje" && (can("billetes:canjear") || can("billetes:ver")) && (
        <div className="space-y-4">
          {can("billetes:canjear") && (
            <Button type="button" onClick={() => setCanjeAbierto(true)}>
              Registrar canje
            </Button>
          )}
          <ReporteCanjes actualizacion={versionCanjes} />
          <Dialog open={canjeAbierto} onOpenChange={setCanjeAbierto}>
            <DialogContent className="max-h-[90vh] overflow-y-auto bg-white sm:max-w-5xl">
              <DialogHeader>
                <DialogTitle>Canje de billetes</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <select
                    className="rounded border border-gray-300 px-3 py-2"
                    value={denominacion}
                    onChange={(e) => setDenominacion(e.target.value)}
                  >
                    {[1, 5, 10, 20, 50].map((n) => (
                      <option key={n} value={n}>
                        AD{n}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Numero de billete"
                    inputMode="numeric"
                    className="rounded border border-gray-300 px-3 py-2"
                    placeholder="Numero"
                    value={numero}
                    onChange={(e) =>
                      setNumero(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                  />
                  <Button type="button" disabled={ocupado} onClick={agregar}>
                    Agregar
                  </Button>
                </div>
                <div className="overflow-x-auto">
                  <Table containerClassName="max-h-[min(60vh,32rem)] overflow-auto" className="w-full shadow-sm border border-gray-200 text-left text-sm">
                    <TableHeader className="sticky top-0 z-10 bg-gray-50">
                      <TableRow>
                        <TableHead className="font-semibold text-gray-700">
                          Código
                        </TableHead>
                        <TableHead className="font-semibold text-gray-700">
                          Cliente / cedula
                        </TableHead>
                        <TableHead className="font-semibold text-gray-700">
                          Institución
                        </TableHead>
                        <TableHead className="font-semibold text-gray-700">
                          Contrato
                        </TableHead>
                        <TableHead className="font-semibold text-gray-700">
                          Vendedor
                        </TableHead>
                        <TableHead className="font-semibold text-gray-700"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {canasta.map((b) => (
                        <TableRow key={b.codigo} className="border-t">
                          <TableCell className="py-2">{b.codigo}</TableCell>
                          <TableCell>
                            {b.clienteNombre || "-"} / {b.clienteCedula || "-"}
                          </TableCell>
                          <TableCell>{b.institucion?.nombre || "-"}</TableCell>
                          <TableCell>{b.venta?.numContrato || "-"}</TableCell>
                          <TableCell>
                            {b.vendedorActual?.nombre || "-"}
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              className="text-red-700"
                              onClick={() =>
                                setCanasta((actual) =>
                                  actual.filter(
                                    (item) => item.codigo !== b.codigo,
                                  ),
                                )
                              }
                            >
                              Quitar
                            </button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p>
                  Total: ${canasta.reduce((sum, b) => sum + b.denominacion, 0)}
                </p>
                <input
                  className={campo}
                  placeholder="Nombre de quien reclama"
                  value={persona}
                  onChange={(e) => setPersona(e.target.value)}
                />
                <input
                  className={campo}
                  placeholder="Telefono o referencia"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                />
                <input
                  className={campo}
                  placeholder="Que se entrego"
                  value={entrega}
                  onChange={(e) => setEntrega(e.target.value)}
                />
                <input
                  className={campo}
                  placeholder="Novedad opcional"
                  value={novedad}
                  onChange={(e) => setNovedad(e.target.value)}
                />
                <Button
                  disabled={ocupado || !canasta.length}
                  onClick={() =>
                    void ejecutar(async () => {
                      await post("/api/billetes/canje", {
                        codigos: canasta.map((b) => b.codigo),
                        personaReclama: persona,
                        telefono,
                        descripcionEntrega: entrega,
                        novedad,
                      });
                      setCanasta([]);
                      setPersona("");
                      setTelefono("");
                      setEntrega("");
                      setNovedad("");
                      setMensaje("Canje registrado correctamente.");
                      setCanjeAbierto(false);
                      setVersionCanjes((actual) => actual + 1);
                    })
                  }
                >
                  Confirmar canje
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </main>
  );
}
