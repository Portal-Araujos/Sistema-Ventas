"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Layers,
  Monitor,
  Pencil,
  Search,
  Shirt,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Allowed,
  usePermissions,
} from "@/components/shared/PermissionsProvider";
import PlazosDialog from "@/app/features/precios/components/PlazosDialog";
import PrecioDialog from "@/app/features/precios/components/PrecioDialog";
import {
  dinero,
  porcentajeDe,
  type BasesPlazo,
  type LineaProducto,
  type Plazo,
  type ProductoPrecio,
} from "@/lib/precios";

const POR_PAGINA = 15;

export default function PreciosPage() {
  const { can } = usePermissions();
  const [productos, setProductos] = useState<ProductoPrecio[]>([]);
  const [plazos, setPlazos] = useState<Plazo[]>([]);
  const [bases, setBases] = useState<BasesPlazo>({
    TEXTIL: "CREDITO",
    ELECTRO: "CREDITO",
  });
  const [cargando, setCargando] = useState(true);
  const [linea, setLinea] = useState<LineaProducto>("TEXTIL");
  const [busqueda, setBusqueda] = useState("");
  const [tipo, setTipo] = useState("");
  const [soloSinPrecio, setSoloSinPrecio] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());
  const [enEdicion, setEnEdicion] = useState<ProductoPrecio[] | null>(null);
  const [plazosAbierto, setPlazosAbierto] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );

  const avisar = useCallback((ok: boolean, texto: string) => {
    setToast({ ok, texto });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch("/api/comercial/precios");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setProductos(json.productos);
      setPlazos(json.plazos);
      setBases(json.bases);
    } catch (e) {
      avisar(
        false,
        e instanceof Error ? e.message : "Error al cargar los precios",
      );
    } finally {
      setCargando(false);
    }
  }, [avisar]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const reiniciar = () => {
    setPagina(1);
    setSeleccion(new Set());
  };

  const deLinea = useMemo(
    () => productos.filter((p) => p.linea === linea),
    [productos, linea],
  );
  const tipos = useMemo(
    () => [...new Set(deLinea.map((p) => p.tipo))].sort(),
    [deLinea],
  );
  const filtrados = useMemo(() => {
    const terminos = busqueda.trim().toLowerCase().split(/\s+/);
    return deLinea.filter((p) => {
      const texto =
        `${p.codigo} ${p.tipo} ${p.nombre} ${p.detalle}`.toLowerCase();
      return (
        (!tipo || p.tipo === tipo) &&
        (!soloSinPrecio || p.precioCredito === null) &&
        terminos.every((t) => texto.includes(t))
      );
    });
  }, [deLinea, busqueda, tipo, soloSinPrecio]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtrados.slice(
    (paginaActual - 1) * POR_PAGINA,
    paginaActual * POR_PAGINA,
  );
  const plazosLinea = plazos.filter(
    (p) => p.activo && porcentajeDe(p, linea) !== null,
  );
  const sinPrecio = deLinea.filter((p) => p.precioCredito === null).length;
  const verCostos = can("precios:ver_costos");
  const puedeEditar = can("precios:editar");
  const puedePlazos =
    can("precios:plazos") &&
    (verCostos || !Object.values(bases).includes("COSTO"));
  const seleccionados = filtrados.filter((p) => seleccion.has(p.id));
  const paraBloque = seleccionados.length ? seleccionados : filtrados;
  const todos = !!filtrados.length && seleccionados.length === filtrados.length;
  const columnas =
    5 + (puedeEditar ? 1 : 0) + (verCostos ? 1 : 0) + plazosLinea.length;

  const guardar = async (
    items: ProductoPrecio[],
    cambios: Record<string, string | null | undefined>,
  ) => {
    try {
      const res = await fetch("/api/comercial/precios", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          linea: items[0].linea,
          ids: items.map((p) => p.id),
          ...cambios,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      avisar(
        true,
        items.length === 1
          ? "Precio actualizado."
          : `Precio actualizado en ${items.length} productos.`,
      );
      setSeleccion(new Set());
      await cargar();
      return true;
    } catch (e) {
      avisar(false, e instanceof Error ? e.message : "No se pudo guardar.");
      return false;
    }
  };

  const monto = (valor: number | null | undefined) =>
    valor == null ? <span className="text-gray-300">—</span> : dinero(valor);

  const pestana = (
    valor: LineaProducto,
    activa: string,
    icono: React.ReactNode,
    texto: string,
  ) => (
    <button
      className={`flex items-center gap-2 px-6 py-3 font-bold text-sm transition-all border-b-2 ${linea === valor ? activa : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-50"}`}
      onClick={() => {
        setLinea(valor);
        setTipo("");
        reiniciar();
      }}
    >
      {icono} {texto}
    </button>
  );

  return (
    <div className="p-4 md:p-8 flex flex-col gap-6 min-h-screen bg-gray-50/50">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <DollarSign className="text-primary" /> Precios y Costos
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Asigna el precio de cada producto. Los precios a plazos se calculan
            solos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puedePlazos && (
            <Button
              variant="outline"
              className="font-bold bg-white"
              onClick={() => setPlazosAbierto(true)}
            >
              <CalendarClock size={16} className="mr-1" /> Plazos y porcentajes
            </Button>
          )}
          <Allowed permission="precios:editar">
            <Button
              className="bg-primary hover:bg-primary/90 text-white font-bold shadow-md"
              disabled={!paraBloque.length}
              onClick={() => setEnEdicion(paraBloque)}
            >
              <Layers size={16} className="mr-1" /> Aplicar en bloque (
              {paraBloque.length})
            </Button>
          </Allowed>
        </div>
      </div>

      <div className="flex border-b border-gray-200 overflow-x-auto">
        {pestana(
          "TEXTIL",
          "border-blue-600 text-blue-700 bg-blue-50/50",
          <Shirt size={16} />,
          "Bodega Textil (Prendas)",
        )}
        {pestana(
          "ELECTRO",
          "border-purple-600 text-purple-700 bg-purple-50/50",
          <Monitor size={16} />,
          "Bodega Electro (Tecnología)",
        )}
      </div>

      {!cargando && puedePlazos && !plazosLinea.length && (
        <p className="text-xs text-blue-800 bg-blue-50 border border-blue-100 rounded-xl p-3 font-medium">
          Esta bodega todavía no tiene plazos. Agrega los meses y su porcentaje
          en <strong>Plazos y porcentajes</strong>, y aquí aparecerá una columna
          por cada plazo.
        </p>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50/50 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative w-full lg:max-w-xs">
            <Search
              size={16}
              className="absolute left-3 top-2.5 text-gray-400"
            />
            <Input
              placeholder="Buscar por código o producto..."
              className="pl-9 h-9 text-sm bg-white"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                reiniciar();
              }}
            />
          </div>
          <select
            aria-label="Filtrar por tipo de producto"
            className="h-9 border rounded-md px-3 text-xs font-bold bg-white w-full lg:w-56"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              reiniciar();
            }}
          >
            <option value="">
              {linea === "TEXTIL" ? "Todas las prendas" : "Todas las familias"}
            </option>
            {tipos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-gray-300 accent-primary"
              checked={soloSinPrecio}
              onChange={(e) => {
                setSoloSinPrecio(e.target.checked);
                reiniciar();
              }}
            />
            Solo sin precio ({sinPrecio})
          </label>
          <div className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1.5 rounded-md whitespace-nowrap lg:ml-auto">
            {seleccionados.length
              ? `${seleccionados.length} seleccionados`
              : `Mostrando: ${filtrados.length} productos`}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader
              className={
                linea === "TEXTIL" ? "bg-blue-50/30" : "bg-purple-50/30"
              }
            >
              <TableRow>
                {puedeEditar && (
                  <TableHead className="w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los productos filtrados"
                      className="h-4 w-4 accent-primary cursor-pointer"
                      checked={todos}
                      onChange={() =>
                        setSeleccion(
                          todos
                            ? new Set()
                            : new Set(filtrados.map((p) => p.id)),
                        )
                      }
                    />
                  </TableHead>
                )}
                <TableHead className="font-bold text-gray-700">
                  Código
                </TableHead>
                <TableHead className="font-bold text-gray-700">
                  Producto
                </TableHead>
                {verCostos && (
                  <TableHead className="font-bold text-gray-700 text-right">
                    Costo
                  </TableHead>
                )}
                <TableHead className="font-bold text-gray-700 text-right">
                  Contado
                </TableHead>
                <TableHead className="font-bold text-primary text-right">
                  Crédito
                </TableHead>
                {plazosLinea.map((p) => (
                  <TableHead
                    key={p.meses}
                    className="font-bold text-gray-700 text-right"
                  >
                    {p.meses} {p.meses === 1 ? "mes" : "meses"}
                    {porcentajeDe(p, linea) !== undefined && (
                      <span className="block text-[10px] font-medium text-gray-500">
                        +{porcentajeDe(p, linea)!.toLocaleString("es-EC")} % al{" "}
                        {bases[linea] === "COSTO" ? "costo" : "crédito"}
                      </span>
                    )}
                  </TableHead>
                ))}
                <TableHead className="font-bold text-gray-700 text-center">
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cargando || !visibles.length ? (
                <TableRow>
                  <TableCell
                    colSpan={columnas}
                    className="text-center py-12 text-gray-500"
                  >
                    {cargando
                      ? "Cargando precios..."
                      : "No hay productos con estos filtros."}
                  </TableCell>
                </TableRow>
              ) : (
                visibles.map((p) => (
                  <TableRow
                    key={p.id}
                    className={`hover:bg-gray-50 ${p.activo ? "" : "opacity-60 bg-gray-50/50"}`}
                  >
                    {puedeEditar && (
                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${p.codigo}`}
                          className="h-4 w-4 accent-primary cursor-pointer"
                          checked={seleccion.has(p.id)}
                          onChange={() => {
                            const nueva = new Set(seleccion);
                            if (!nueva.delete(p.id)) nueva.add(p.id);
                            setSeleccion(nueva);
                          }}
                        />
                      </TableCell>
                    )}
                    <TableCell
                      className={`font-black ${linea === "TEXTIL" ? "text-blue-700" : "text-purple-700"}`}
                    >
                      {p.codigo}
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-gray-900">
                        {p.nombre}
                        {!p.activo && (
                          <span className="ml-2 text-[10px] text-red-600">
                            Inactivo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500">{p.detalle}</div>
                    </TableCell>
                    {verCostos && (
                      <TableCell className="text-right text-gray-600">
                        {monto(p.costo)}
                      </TableCell>
                    )}
                    <TableCell className="text-right font-bold text-gray-900">
                      {monto(p.precioContado)}
                    </TableCell>
                    <TableCell className="text-right font-black text-primary">
                      {monto(p.precioCredito)}
                    </TableCell>
                    {plazosLinea.map((plazo) => (
                      <TableCell
                        key={plazo.meses}
                        className="text-right font-medium text-gray-700"
                      >
                        {monto(p.precioPorPlazo[plazo.meses])}
                      </TableCell>
                    ))}
                    <TableCell className="text-center whitespace-nowrap">
                      <Allowed permission="precios:editar">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Editar precio"
                          aria-label={`Editar precio de ${p.codigo}`}
                          onClick={() => setEnEdicion([p])}
                        >
                          <Pencil size={15} />
                        </Button>
                      </Allowed>
                      {(p.precioCredito !== null ||
                        p.precioContado !== null) && (
                        <Allowed permission="precios:eliminar">
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Quitar precios"
                            aria-label={`Quitar precios de ${p.codigo}`}
                            className="text-red-500 hover:bg-red-50"
                            onClick={() => {
                              if (
                                confirm(
                                  `¿Quitar los precios de crédito y contado de ${p.codigo}?`,
                                )
                              )
                                guardar([p], {
                                  precioCredito: null,
                                  precioContado: null,
                                });
                            }}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </Allowed>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {totalPaginas > 1 && (
          <div className="p-4 border-t flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50/50">
            <span className="text-xs text-gray-500 font-medium">
              Página {paginaActual} de {totalPaginas}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                disabled={paginaActual === 1}
                onClick={() => setPagina(paginaActual - 1)}
              >
                <ChevronLeft size={14} className="mr-1" /> Ant.
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                disabled={paginaActual === totalPaginas}
                onClick={() => setPagina(paginaActual + 1)}
              >
                Sig. <ChevronRight size={14} className="ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {plazosAbierto && (
        <PlazosDialog
          plazos={plazos}
          bases={bases}
          onClose={() => setPlazosAbierto(false)}
          onError={(texto) => avisar(false, texto)}
          onGuardado={async (texto) => {
            avisar(true, texto);
            await cargar();
          }}
        />
      )}
      {enEdicion && (
        <PrecioDialog
          productos={enEdicion}
          plazos={plazos.filter((p) => p.activo)}
          base={bases[enEdicion[0].linea]}
          onClose={() => setEnEdicion(null)}
          onGuardar={guardar}
        />
      )}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-99999 px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 text-white ${toast.ok ? "bg-emerald-600" : "bg-red-600"}`}
        >
          {toast.ok ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <span className="font-bold text-sm">{toast.texto}</span>
        </div>
      )}
    </div>
  );
}
