"use client";

import {
  Allowed,
  usePermissions,
} from "@/components/shared/PermissionsProvider";

import TicketAttachments, {
  errorDeAdjuntos,
  pegarArchivosTicket,
} from "@/components/shared/TicketAttachments";

import { tarjetaVenta, compararVentas } from "@/lib/ventas-tabla";
import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import TicketAssignees from "@/components/shared/TicketAssignees";

import React, { useState, useEffect, useRef } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import * as XLSX from "xlsx";
import {
  DollarSign,
  Plus,
  Upload,
  CheckCircle2,
  ShieldCheck,
  Edit3,
  AlertCircle,
  Pencil,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  Ticket,
  Database,
  UploadCloud,
  Clock,
  X,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { textoBordado } from "@/lib/prendas";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import ContratoVentaForm from "@/components/shared/ContratoVentaForm";

const MESES_LISTA = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export default function VentasPage() {
  const { can, session: permissionSession } = usePermissions();
  const [ventas, setVentas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogos, setCatalogos] = useState<any>(null);
  const [userRol, setUserRol] = useState<string>("vendedor");
  const [userPermisos, setUserPermisos] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filtros, setFiltros] = useState({
    vendedorNombre: "",
    estadoContratoId: "",
    estadoClienteId: "",
    mesCobro: "",
  });
  const [filtroTarjeta, setFiltroTarjeta] = useState<
    "Todas" | "Pendientes" | "Novedades" | "Aprobadas"
  >("Todas");
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tarjetaURL = params.get("tarjeta");
      if (
        tarjetaURL === "Todas" ||
        tarjetaURL === "Pendientes" ||
        tarjetaURL === "Novedades" ||
        tarjetaURL === "Aprobadas"
      ) {
        setFiltroTarjeta(tarjetaURL);
      }
    }
  }, []);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);
  const ordenarPor = (key: string) => {
    setSortConfig((prev) => ({
      key,
      direction: prev?.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
    setCurrentPage(1);
  };
  const encabezadoOrden = (key: string, label: string) => (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-left hover:text-blue-700"
      onClick={() => ordenarPor(key)}
      title={`Ordenar por ${label}`}
      aria-label={`Ordenar por ${label}`}
    >
      {label}
      {sortConfig?.key !== key ? (
        <ArrowUpDown size={12} />
      ) : sortConfig.direction === "asc" ? (
        <ArrowUp size={12} />
      ) : (
        <ArrowDown size={12} />
      )}
    </button>
  );
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;
  const [toastMsg, setToastMsg] = useState<{
    tipo: "exito" | "error" | "alerta";
    texto: string;
  } | null>(null);
  const showToast = (tipo: "exito" | "error" | "alerta", texto: string) => {
    setToastMsg({ tipo, texto });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const [openCreate, setOpenCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [institucionesDisponibles, setInstitucionesDisponibles] = useState<
    any[]
  >([]);
  const [departamentos, setDepartamentos] = useState<any[]>([]);
  const [ticketModal, setTicketModal] = useState<{
    open: boolean;
    tipo: string;
    institucionId: string;
    asignadosIds: string[];
    prioridad: string;
    asunto: string;
    mensajeInicial: string;
    institucionNombre: string;
    asignadoNombre: string;
    fechaLimite: string;
  }>({
    open: false,
    tipo: "",
    institucionId: "",
    asignadosIds: [],
    prioridad: "Media",
    asunto: "",
    mensajeInicial: "",
    institucionNombre: "",
    asignadoNombre: "",
    fechaLimite: "",
  });

  const [archivoTicketVenta, setArchivoTicketVenta] = useState<File[]>([]);
  const [usuariosSeleccionadosTicket, setUsuariosSeleccionadosTicket] =
    useState<any[]>([]);
  const hoyStr = new Date().toISOString().split("T")[0];
  const initialFormVenta = {
    id: "",
    cantonId: "",
    institucionId: "",
    institucionNombre: "",
    fechaVenta: hoyStr,
    numContrato: "",
    nombreCliente: "",
    valorContrato: "",
    meses: "12",
    mesCobro: "Enero",
    cuotaMensual: "",
    abono: "",
    estadoClienteId: "",
    estadoContratoId: "",
    tipoCobroId: "",
    tipoClienteId: "",
    tieneCedula: false,
    numeroCedula: "",
    observacionesFact: "",
    verificacionFact: "",
    observacion: "",
  };
  const [formVenta, setFormVenta] = useState(initialFormVenta);

  const [factModal, setFactModal] = useState<{ open: boolean; venta: any }>({
    open: false,
    venta: null,
  });
  const [factData, setFactData] = useState({
    observacionesFact: "",
    verificacionFact: "",
  });

  const [activeTab, setActiveTab] = useState<"ventas" | "base">("ventas");
  const [baseConsultas, setBaseConsultas] = useState<any[]>([]);
  const [searchBase, setSearchBase] = useState("");
  const [uploadingBase, setUploadingBase] = useState(false);
  const fileBaseRef = useRef<HTMLInputElement>(null);
  const [currentPageBase, setCurrentPageBase] = useState(1);

  const [baseImportModal, setBaseImportModal] = useState(false);
  const [baseExcelColumns, setBaseExcelColumns] = useState<string[]>([]);
  const [baseRawData, setBaseRawData] = useState<any[]>([]);
  const [baseMapping, setBaseMapping] = useState({
    identificacion: "",
    nombres: "",
    liquidoPagar: "",
    modalidad: "",
    escuela: "",
  });

  const [isImportingBase, setIsImportingBase] = useState(false);
  const [baseConfirmModal, setBaseConfirmModal] = useState({
    open: false,
    nuevos: [] as any[],
    modificados: [] as any[],
    mappedData: [] as any[],
  });
  const [modalBaseManual, setModalBaseManual] = useState(false);
  const [formBase, setFormBase] = useState({
    id: "",
    identificacion: "",
    nombres: "",
    liquidoPagar: "",
    modalidadId: "",
    institucionId: "",
  });
  const [searchInstModal, setSearchInstModal] = useState("");
  const [showInstDropdown, setShowInstDropdown] = useState(false);
  const [resultadosInstModal, setResultadosInstModal] = useState<any[]>([]);
  const handleBuscarInstitucionModal = async (termino: string) => {
    setSearchInstModal(termino);

    if (termino.trim().length < 2) {
      setResultadosInstModal([]);
      setShowInstDropdown(false);

      if (termino.trim() === "") {
        setFormBase((prev) => ({
          ...prev,
          institucionId: "",
        }));
      }

      return;
    }

    try {
      const res = await fetch(
        `/api/instituciones?selector=ventas&search=${encodeURIComponent(termino)}&limit=50`,
      );

      const json = await res.json();

      const lista = Array.isArray(json) ? json : json.data || [];

      setResultadosInstModal(lista);
      setShowInstDropdown(true);
    } catch (error) {
      console.error("Error buscando institución:", error);
      setResultadosInstModal([]);
      setShowInstDropdown(false);
    }
  };
  const handleOpenCreateBase = () => {
    setFormBase({
      id: "",
      identificacion: "",
      nombres: "",
      liquidoPagar: "",
      modalidadId: "",
      institucionId: "",
    });
    setSearchInstModal("");
    setResultadosInstModal([]);
    setShowInstDropdown(false);
    setModalBaseManual(true);
  };

  const handleOpenEditBase = (cliente: any) => {
    setFormBase({
      id: cliente.id,
      identificacion: cliente.identificacion || "",
      nombres: cliente.nombres || "",
      liquidoPagar: cliente.liquidoPagar?.toString() || "",
      modalidadId: cliente.modalidadId?.toString() || "",
      institucionId: cliente.institucionId || "",
    });

    setSearchInstModal(cliente.institucion?.nombre || "");
    setResultadosInstModal([]);
    setShowInstDropdown(false);
    setModalBaseManual(true);
  };

  const handleSaveBaseManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formBase.identificacion || !formBase.nombres)
      return showToast("alerta", "La cédula y los nombres son obligatorios.");

    setSaving(true);
    try {
      const method = formBase.id ? "PUT" : "POST";
      const res = await fetch("/api/base-consultas", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formBase),
      });
      if (!res.ok) throw new Error();
      showToast(
        "exito",
        formBase.id
          ? "Cliente actualizado correctamente."
          : "Cliente registrado correctamente.",
      );
      setModalBaseManual(false);
      cargarBaseConsultas();
    } catch (error) {
      showToast("error", "Error al guardar el cliente.");
    } finally {
      setSaving(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [masivoModal, setMasivoModal] = useState({
    open: false,
    encontrados: [] as any[],
    noEncontrados: [] as any[],
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filtros, filtroTarjeta]);

  const cargarDatos = async () => {
    setLoading(true);
    try {
      const [resVentas, resCat, resInst, resDeptos] = await Promise.all([
        fetch("/api/ventas"),
        fetch("/api/catalogos"),
        fetch("/api/instituciones?selector=ventas"),
        fetch("/api/departamentos"),
      ]);

      const dataVentas = await resVentas.json();
      const dataCat = await resCat.json();
      const dataInst = await resInst.json();
      const dataDeptos = await resDeptos.json();

      setVentas(Array.isArray(dataVentas) ? dataVentas : []);
      setCatalogos(dataCat);
      setInstitucionesDisponibles(
        Array.isArray(dataInst)
          ? dataInst
          : Array.isArray(dataInst.data)
            ? dataInst.data
            : [],
      );
      setDepartamentos(Array.isArray(dataDeptos) ? dataDeptos : []);

      if (dataCat.userRol) setUserRol(dataCat.userRol);
      if (dataCat.userPermisos) setUserPermisos(dataCat.userPermisos);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };
  const cargarBaseConsultas = async (search = "") => {
    try {
      const res = await fetch(
        `/api/base-consultas?search=${encodeURIComponent(search)}&limit=100`,
      );

      const data = await res.json();

      setBaseConsultas(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("Error buscando clientes:", e);
    }
  };

  useEffect(() => {
    if (activeTab !== "base") return;

    const timer = setTimeout(() => {
      cargarBaseConsultas(searchBase);
      setCurrentPageBase(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchBase, activeTab]);

  const handleUploadBaseExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];

        // Extraemos la primera fila para sacar los nombres de las columnas
        const headers = XLSX.utils.sheet_to_json(ws, {
          header: 1,
        })[0] as string[];
        const data = XLSX.utils.sheet_to_json(ws);

        if (!headers || headers.length === 0 || data.length === 0) {
          return showToast(
            "error",
            "El archivo de Excel está vacío o es inválido.",
          );
        }

        setBaseExcelColumns(headers);
        setBaseRawData(data);
        setBaseMapping({
          identificacion: "",
          nombres: "",
          liquidoPagar: "",
          modalidad: "",
          escuela: "",
        });
        setBaseImportModal(true); // Abrimos el modal de mapeo
      } catch (error) {
        showToast("error", "Hubo un error al leer el archivo Excel.");
      } finally {
        if (fileBaseRef.current) fileBaseRef.current.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  // 2. Transforma la data según lo que el usuario eligió y la manda al Backend
  // 2. Transforma la data, cruza con la base de datos y MUESTRA RESUMEN DE CAMBIOS
  const analizarCambiosExcel = () => {
    if (!baseMapping.identificacion || !baseMapping.nombres) {
      return showToast(
        "alerta",
        "Es obligatorio enlazar la Identificación y los Nombres.",
      );
    }

    const mappedData = baseRawData
      .map((row) => ({
        identificacion: String(row[baseMapping.identificacion] || "").trim(),
        nombres: String(row[baseMapping.nombres] || "").trim(),
        liquidoPagar: baseMapping.liquidoPagar
          ? parseFloat(row[baseMapping.liquidoPagar]) || 0
          : 0,
        modalidad: baseMapping.modalidad
          ? String(row[baseMapping.modalidad] || "").trim()
          : "",
        escuela: baseMapping.escuela
          ? String(row[baseMapping.escuela] || "").trim()
          : "",
      }))
      .filter((r) => r.identificacion && r.nombres); // Filtramos filas vacías

    const nuevos: any[] = [];
    const modificados: any[] = [];

    // Cruzamos la data contra lo que ya está en pantalla (baseConsultas)
    mappedData.forEach((excelRow) => {
      const clienteBD = baseConsultas.find(
        (c) => String(c.identificacion).trim() === excelRow.identificacion,
      );

      if (clienteBD) {
        const saldoAnterior = parseFloat(clienteBD.liquidoPagar) || 0;
        // Solo avisamos si el saldo realmente cambia
        if (saldoAnterior !== excelRow.liquidoPagar) {
          modificados.push({
            identificacion: excelRow.identificacion,
            nombres: excelRow.nombres,
            saldoAnterior: saldoAnterior,
            saldoNuevo: excelRow.liquidoPagar,
          });
        }
      } else {
        nuevos.push(excelRow);
      }
    });

    setBaseConfirmModal({ open: true, nuevos, modificados, mappedData });
    setBaseImportModal(false); // Oculta el modal de mapeo
  };

  // 3. Envío definitivo a la Base de Datos tras confirmar
  const confirmarImportacionBase = async () => {
    setIsImportingBase(true);
    try {
      const res = await fetch("/api/base-consultas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masivo: baseConfirmModal.mappedData }),
      });

      if (!res.ok) throw new Error();
      showToast("exito", "Base de datos actualizada con éxito.");
      setBaseConfirmModal((prev) => ({ ...prev, open: false }));
      cargarBaseConsultas();
    } catch (error) {
      showToast("error", "Hubo un error procesando el Excel en el servidor.");
    } finally {
      setIsImportingBase(false);
    }
  };
  useEffect(() => {
    cargarDatos();
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const bstr = evt.target?.result;
      const wb = XLSX.read(bstr, { type: "binary" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(ws);
      const encontrados: any[] = [];
      const noEncontrados: any[] = [];
      data.forEach((row: any) => {
        const contratoExcel = String(row.Contrato || row.contrato || "").trim();
        const ventaDB = ventas.find((v) => v.numContrato === contratoExcel);
        if (ventaDB) {
          const verificacion = String(
            row.Verificacion || row.verificacion || "",
          ).trim();
          const observaciones = row.Observaciones || row.observaciones || "";
          const estadoTicket =
            verificacion === contratoExcel
              ? "Validado ✅"
              : "Rechazado ❌ - Número no coincide";
          encontrados.push({
            id: ventaDB.id,
            contrato: contratoExcel,
            verificacion,
            observaciones,
            estadoTicket,
          });
        } else {
          noEncontrados.push({ contratoExcel });
        }
      });
      setMasivoModal({ open: true, encontrados, noEncontrados });
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const confirmarValidacionMasiva = async () => {
    setSaving(true);
    try {
      await fetch("/api/ventas/masivo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ validaciones: masivoModal.encontrados }),
      });
      setMasivoModal({ open: false, encontrados: [], noEncontrados: [] });
      showToast("exito", "¡Validación masiva aplicada con éxito!");
      cargarDatos();
    } catch (e) {
      showToast("error", "Error al procesar el Excel.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenCreateFromExcel = (contrato: string) => {
    setMasivoModal({ ...masivoModal, open: false });
    setFormVenta({ ...initialFormVenta, numContrato: contrato });
    setOpenCreate(true);
  };

  const handleOpenEdit = (v: any) => {
    setFormVenta({
      id: v.id,
      cantonId: v.cantonId?.toString() || "",
      institucionId: v.institucionId?.toString() || "",
      institucionNombre: v.institucionNombre || "",
      fechaVenta: hoyStr,
      numContrato: v.numContrato || "",
      nombreCliente: v.nombreCliente || "",
      valorContrato: v.valorContrato?.toString() || "",
      abono: v.abono?.toString() || "",
      meses: v.meses?.toString() || "12",
      mesCobro: v.mesCobro,
      cuotaMensual: v.cuotaMensual?.toString() || "",
      estadoClienteId: v.estadoClienteId?.toString() || "",
      estadoContratoId: v.estadoContratoId?.toString() || "",
      tipoCobroId: v.tipoCobroId?.toString() || "",
      tipoClienteId: v.tipoClienteId?.toString() || "",
      tieneCedula: !!v.tieneCedula,
      numeroCedula: v.numeroCedula || "",
      observacion: v.observacion || "",
      observacionesFact:
        v.observacionesFact === "Sin observaciones"
          ? ""
          : v.observacionesFact || "",
      verificacionFact:
        v.verificacionFact === "Sin validar" ? "" : v.verificacionFact || "",
    });
    setOpenCreate(true);
  };

  const handleCrearVenta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formVenta.institucionId)
      return showToast("error", "Seleccione la escuela.");
    if (!formVenta.numContrato)
      return showToast("error", "Ingrese el N° de contrato.");

    setSaving(true);
    try {
      const method = formVenta.id ? "PUT" : "POST";
      const res = await fetch("/api/ventas", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formVenta,
          ...(!puedeValidar
            ? { observacionesFact: undefined, verificacionFact: undefined }
            : {}),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "No se pudo guardar");
      setOpenCreate(false);
      setFormVenta(initialFormVenta);
      showToast(
        "exito",
        formVenta.id
          ? "Contrato actualizado con éxito"
          : "Contrato registrado con éxito",
      );
      cargarDatos();
    } catch (e: any) {
      showToast(
        "error",
        e instanceof Error ? e.message : "Hubo un problema al guardar.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGuardarFacturacion = async () => {
    if (
      factData.verificacionFact &&
      factData.verificacionFact !== factModal.venta.numContrato
    ) {
      showToast(
        "alerta",
        `El número de verificación (${factData.verificacionFact}) no coincide con el contrato N° ${factModal.venta.numContrato}.`,
      );
      return;
    }
    try {
      const res = await fetch("/api/ventas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: factModal.venta.id,
          observacionesFact: factData.observacionesFact,
          verificacionFact: factData.verificacionFact,
        }),
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(result.error || "No se pudo guardar la auditoría");
      setFactModal({ open: false, venta: null });
      showToast("exito", "Auditoría guardada con éxito.");
      cargarDatos();
    } catch (e) {
      showToast("error", "Hubo un error al guardar la auditoría.");
    }
  };

  const handleOpenTicket = (v: any) => {
    setTicketModal({
      open: true,
      tipo: departamentos.length > 0 ? departamentos[0].nombre : "",
      institucionId: v.institucionId,
      asignadosIds: [v.vendedorId],
      prioridad: "Alta",
      asunto: `Revisión de Contrato N° ${v.numContrato}`,
      mensajeInicial: "",
      institucionNombre: v.institucionNombre,
      asignadoNombre: v.vendedorNombre,
      fechaLimite: "",
    });
  };

  const handleCrearTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketModal.tipo)
      return showToast("alerta", "Selecciona el Área Responsable");
    if (!ticketModal.fechaLimite)
      return showToast("alerta", "Selecciona la Fecha Límite de resolución");

    if (!ticketModal.mensajeInicial.trim() && !archivoTicketVenta.length) {
      return showToast(
        "alerta",
        "Escribe las instrucciones o adjunta un archivo",
      );
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("accion", "crearTicket");
      formData.append("tipo", ticketModal.tipo);
      formData.append("institucionId", ticketModal.institucionId);
      formData.append("prioridad", ticketModal.prioridad);
      formData.append("asunto", ticketModal.asunto);
      formData.append("fechaLimite", ticketModal.fechaLimite);

      // Unimos el asignado automático con los extra que el usuario elija
      const todosAsignados = Array.from(
        new Set([
          ...ticketModal.asignadosIds,
          ...usuariosSeleccionadosTicket.map((u) => u.id),
        ]),
      );
      formData.append("asignadosIds", JSON.stringify(todosAsignados));

      const textoInicial = ticketModal.mensajeInicial.trim()
        ? ticketModal.mensajeInicial
        : archivoTicketVenta[0]?.type.startsWith("audio/")
          ? "🎵 Nota de voz de solicitud"
          : "📎 Archivo adjunto enviado";

      formData.append("mensajeInicial", textoInicial);

      archivoTicketVenta.forEach((file) => formData.append("file", file));

      const res = await fetch("/api/tickets", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        setTicketModal((prev) => ({
          ...prev,
          open: false,
          mensajeInicial: "",
          fechaLimite: "",
        }));
        setArchivoTicketVenta([]);
        setUsuariosSeleccionadosTicket([]);
        showToast("exito", "¡Ticket generado y asignado!");
      } else {
        showToast("error", await errorDeAdjuntos(res, archivoTicketVenta));
      }
    } catch (error) {
      showToast("error", "Error de conexión");
    } finally {
      setSaving(false);
    }
  };
  const puedeValidar = can("ventas:validar");
  const esAdmin = userRol === "super_admin" || userRol === "administrador";
  const puedeVerBase =
    userRol === "super_admin" || userPermisos.includes("base_consultas:ver");

  const vendedoresUnicos = Array.from(
    new Set(ventas.map((v) => v.vendedorNombre)),
  ).filter(Boolean);
  const escuelasDelCanton = formVenta.cantonId
    ? institucionesDisponibles.filter(
        (i) => i.cantonId === parseInt(formVenta.cantonId),
      )
    : [];

  const kpiPendientes = ventas.filter(
    (v) => tarjetaVenta(v) === "Pendientes",
  ).length;
  const kpiNovedades = ventas.filter(
    (v) => tarjetaVenta(v) === "Novedades",
  ).length;
  const kpiAprobadas = ventas.filter(
    (v) => tarjetaVenta(v) === "Aprobadas",
  ).length;
  let ventasFiltradas = ventas.filter(
    (v) => filtroTarjeta === "Todas" || tarjetaVenta(v) === filtroTarjeta,
  );

  if (searchTerm) {
    const termino = searchTerm
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

    ventasFiltradas = ventasFiltradas.filter((v) => {
      const contrato = String(v.numContrato || "").toLowerCase();
      const escuela = String(v.institucionNombre || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      return contrato.includes(termino) || escuela.includes(termino);
    });
  }
  if (filtros.vendedorNombre)
    ventasFiltradas = ventasFiltradas.filter(
      (v) => v.vendedorNombre === filtros.vendedorNombre,
    );
  if (filtros.estadoContratoId)
    ventasFiltradas = ventasFiltradas.filter(
      (v) => String(v.estadoContratoId) === filtros.estadoContratoId,
    );
  if (filtros.estadoClienteId)
    ventasFiltradas = ventasFiltradas.filter(
      (v) => String(v.estadoClienteId) === filtros.estadoClienteId,
    );
  if (filtros.mesCobro)
    ventasFiltradas = ventasFiltradas.filter(
      (v) => v.mesCobro === filtros.mesCobro,
    );
  if (sortConfig)
    ventasFiltradas = [...ventasFiltradas].sort((a, b) =>
      compararVentas(a, b, sortConfig.key, sortConfig.direction),
    );
  const totalPages = Math.max(
    1,
    Math.ceil(ventasFiltradas.length / itemsPerPage),
  );
  const ventasPaginadas = ventasFiltradas.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  const exportarExcel = () => {
    const dataToExport = ventasFiltradas.map((v) => ({
      "N° Contrato": v.numContrato,
      "Institución / Escuela": v.institucionNombre,
      Vendedor: v.vendedorNombre,
      "Fecha de Venta": v.fechaVenta,
      "Monto Contrato ($)": v.valorContrato,
      "Meses Plazo": v.meses,
      "Cuota Mensual ($)": v.cuotaMensual,
      "Mes de Cobro": v.mesCobro,
      "Tipo de Cobro": v.tipoCobroNombre,
      "Estado del Cliente": v.estadoClienteNombre,
      "Estado del Contrato": v.estadoContratoNombre,
      "Verificación Facturación":
        v.verificacionFact !== "Sin validar" ? v.verificacionFact : "Pendiente",
      "Observaciones / Novedades":
        v.observacionesFact !== "Sin observaciones" ? v.observacionesFact : "",
      "Entregó Cédula": v.tieneCedula ? "SÍ" : "NO",
      Cédula: v.numeroCedula,
    }));
    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Base_Ventas");
    XLSX.writeFile(wb, "Reporte_Ventas_Sistema.xlsx");
  };

  return (
    <>
      <div className="p-4 md:p-8 flex flex-col gap-6 min-h-screen relative">
        {puedeVerBase && (
          <div className="flex gap-6 border-b border-gray-200">
            <button
              onClick={() => setActiveTab("ventas")}
              className={`pb-3 px-2 font-black text-sm uppercase tracking-wide border-b-4 transition-all ${activeTab === "ventas" ? "border-red-600 text-red-600" : "border-transparent text-gray-500 hover:text-red-600"}`}
            >
              Gestión de Ventas
            </button>
            <button
              onClick={() => setActiveTab("base")}
              className={`pb-3 px-2 font-black text-sm uppercase tracking-wide border-b-4 transition-all ${activeTab === "base" ? "border-red-600 text-red-600" : "border-transparent text-gray-500 hover:text-red-600"}`}
            >
              Base de Consultas (Crédito)
            </button>
          </div>
        )}
        {activeTab === "ventas" && (
          <>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
                  <DollarSign className="text-emerald-600" /> Facturación y
                  Tickets de Venta
                </h1>
                <p className="text-xs md:text-sm text-gray-500 mt-0.5">
                  Control de contratos, validación y reportes gerenciales
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Allowed permission="ventas:exportar">
                  <Button
                    variant="outline"
                    onClick={exportarExcel}
                    className="text-blue-700 border-blue-200 hover:bg-blue-50"
                  >
                    <Download size={16} className="mr-2" /> Exportar a Excel
                  </Button>
                </Allowed>
                {can("ventas:validar_masivo") && (
                  <>
                    <input
                      type="file"
                      accept=".xlsx, .xls"
                      className="hidden"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                    />
                    <Allowed permission="ventas:validar_masivo">
                      <Button
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                      >
                        <Upload size={16} className="mr-2" /> Validar Masivo
                      </Button>
                    </Allowed>
                  </>
                )}
                <Allowed permission="ventas:crear">
                  <Button
                    onClick={() => {
                      setFormVenta(initialFormVenta);
                      setOpenCreate(true);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    <Plus size={18} className="mr-1" /> Registrar Venta
                  </Button>
                </Allowed>
              </div>
            </div>

            {/* --- KPIS --- */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div
                onClick={() => setFiltroTarjeta("Todas")}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${filtroTarjeta === "Todas" ? "bg-blue-600 text-white shadow-md" : "bg-white hover:border-blue-300"}`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${filtroTarjeta === "Todas" ? "text-blue-100" : "text-gray-500"}`}
                >
                  📘 Total Ventas
                </p>
                <h3 className="text-2xl font-extrabold mt-1">
                  {ventas.length}
                </h3>
              </div>
              <div
                onClick={() => setFiltroTarjeta("Pendientes")}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${filtroTarjeta === "Pendientes" ? "bg-gray-600 text-white shadow-md" : "bg-white hover:border-gray-400"}`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${filtroTarjeta === "Pendientes" ? "text-gray-200" : "text-gray-500"}`}
                >
                  ⏳ Pendientes Auditoría
                </p>
                <h3 className="text-2xl font-extrabold mt-1">
                  {kpiPendientes}
                </h3>
              </div>
              <div
                onClick={() => setFiltroTarjeta("Novedades")}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${filtroTarjeta === "Novedades" ? "bg-amber-500 text-white shadow-md" : "bg-white hover:border-amber-400"}`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${filtroTarjeta === "Novedades" ? "text-amber-100" : "text-amber-600"}`}
                >
                  ⚠️ Con Novedades
                </p>
                <h3 className="text-2xl font-extrabold mt-1">{kpiNovedades}</h3>
              </div>
              <div
                onClick={() => setFiltroTarjeta("Aprobadas")}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${filtroTarjeta === "Aprobadas" ? "bg-emerald-600 text-white shadow-md" : "bg-white hover:border-emerald-300"}`}
              >
                <p
                  className={`text-[10px] font-bold uppercase ${filtroTarjeta === "Aprobadas" ? "text-emerald-100" : "text-emerald-600"}`}
                >
                  ✅ Aprobadas / Validadas
                </p>
                <h3 className="text-2xl font-extrabold mt-1">{kpiAprobadas}</h3>
              </div>
            </div>

            {/* --- FILTROS --- */}
            <div
              className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm grid grid-cols-1 gap-3 ${esAdmin ? "md:grid-cols-5" : "md:grid-cols-4"}`}
            >
              <div className="relative">
                <Label className="text-[11px] font-bold text-gray-500">
                  Buscar Contrato o Escuela
                </Label>
                <div className="relative mt-1">
                  <Search
                    size={14}
                    className="absolute left-2.5 top-2.5 text-gray-400"
                  />
                  <Input
                    placeholder="Ej: 100234 o Simón Bolívar..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 h-9 text-xs focus-visible:ring-blue-500"
                  />
                </div>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-gray-500">
                  Vendedor
                </Label>
                <select
                  className="w-full h-9 border rounded-md px-2 text-xs mt-1 bg-white outline-none"
                  value={filtros.vendedorNombre}
                  onChange={(e) =>
                    setFiltros({ ...filtros, vendedorNombre: e.target.value })
                  }
                >
                  <option value="">Todos los Vendedores</option>
                  {vendedoresUnicos.map((v) => (
                    <option key={v as string} value={v as string}>
                      {v as string}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-gray-500">
                  Estado Contrato
                </Label>
                <select
                  className="w-full h-9 border rounded-md px-2 text-xs mt-1 bg-white outline-none"
                  value={filtros.estadoContratoId}
                  onChange={(e) =>
                    setFiltros({ ...filtros, estadoContratoId: e.target.value })
                  }
                >
                  <option value="">Todos</option>
                  {catalogos?.estadosContrato?.map((e: any) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-gray-500">
                  Estado Cliente
                </Label>
                <select
                  className="w-full h-9 border rounded-md px-2 text-xs mt-1 bg-white outline-none"
                  value={filtros.estadoClienteId}
                  onChange={(e) =>
                    setFiltros({ ...filtros, estadoClienteId: e.target.value })
                  }
                >
                  <option value="">Todos</option>
                  {catalogos?.estadosCliente?.map((e: any) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-[11px] font-bold text-gray-500">
                  Mes Cobro
                </Label>
                <select
                  className="w-full h-9 border rounded-md px-2 text-xs mt-1 bg-white outline-none"
                  value={filtros.mesCobro}
                  onChange={(e) =>
                    setFiltros({ ...filtros, mesCobro: e.target.value })
                  }
                >
                  <option value="">Todos</option>
                  {MESES_LISTA.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* --- TABLA --- */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto flex flex-col">
              <Table className="w-full table-fixed min-w-1300px">
                <TableHeader className="bg-gray-50/80">
                  <TableRow>
                    <TableHead className="font-semibold text-gray-700 w-44">
                      {encabezadoOrden("numContrato", "Contrato")}
                      <br />
                      {encabezadoOrden("institucionNombre", "Escuela")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 w-36">
                      {encabezadoOrden("vendedorNombre", "Vendedor")}
                      <br />
                      {encabezadoOrden("fechaVentaISO", "Fecha")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 w-40">
                      {encabezadoOrden("nombreCliente", "Cliente / Cédula")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-32">
                      {encabezadoOrden("valorContrato", "Valor")}
                      <br />
                      {encabezadoOrden("cuotaMensual", "Cuota")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-28">
                      {encabezadoOrden("mesCobro", "Cobro / Mes")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-32">
                      {encabezadoOrden("estadoContratoNombre", "Estados")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-28">
                      {encabezadoOrden("verificacionFact", "Verificación")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 w-48">
                      {encabezadoOrden("observacionesFact", "Observaciones")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-32">
                      {encabezadoOrden("prendas", "Prendas")}
                      <br />
                      {encabezadoOrden("prendas", "Bordado")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-36">
                      {encabezadoOrden("fechaDespacho", "Fecha Despacho")}
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-32">
                      Acción
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-8">
                        Cargando...
                      </TableCell>
                    </TableRow>
                  ) : ventasPaginadas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-8">
                        No hay ventas que coincidan con este filtro.
                      </TableCell>
                    </TableRow>
                  ) : (
                    ventasPaginadas.map((v) => (
                      <TableRow key={v.id} className="hover:bg-gray-50">
                        <TableCell className="w-44">
                          <div
                            className="font-bold text-gray-900 text-sm truncate"
                            title={v.numContrato}
                          >
                            N° {v.numContrato}
                          </div>
                          <div
                            className="text-xs text-primary font-semibold truncate"
                            title={v.institucionNombre}
                          >
                            {v.institucionNombre}
                          </div>
                        </TableCell>
                        {/* CELDA: VENDEDOR */}
                        <TableCell className="w-36">
                          <div
                            className="text-xs font-bold text-gray-800 truncate"
                            title={v.vendedorNombre}
                          >
                            👤 {v.vendedorNombre}
                          </div>
                          <div className="text-[10px] text-gray-500 font-medium mt-0.5">
                            {v.fechaVenta}
                          </div>
                        </TableCell>

                        {/*  NUEVA CELDA: CLIENTE Y CÉDULA  */}
                        <TableCell className="w-40 align-middle">
                          <div
                            className="text-xs font-bold text-gray-900 truncate"
                            title={v.nombreCliente}
                          >
                            {v.nombreCliente || "Sin Cliente"}
                          </div>
                          <div className="text-[10px] text-gray-900 font-mono mt-0.5 flex items-center gap-1">
                            {v.tieneCedula ? (
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-200"
                              >
                                C.I.
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[9px] px-1 py-0 bg-red-50 text-red-700 border-red-200"
                              >
                                S/C
                              </Badge>
                            )}
                            {v.numeroCedula || "No registrada"}
                          </div>
                        </TableCell>
                        <TableCell className="text-center w-32">
                          <div className="text-sm font-extrabold text-emerald-700">
                            ${v.valorContrato.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-gray-500 font-medium">
                            {v.meses} m x ${v.cuotaMensual.toFixed(2)}
                          </div>
                        </TableCell>
                        <TableCell className="text-center w-28">
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-200 text-[10px] truncate max-w-full block"
                          >
                            {v.tipoCobroNombre}
                          </Badge>
                          <div className="text-xs font-semibold text-gray-700 mt-0.5">
                            📅 {v.mesCobro}
                          </div>
                        </TableCell>
                        <TableCell className="text-center w-32">
                          <span
                            className="block text-[10px] px-1.5 py-0.5 rounded font-bold bg-purple-50 text-purple-700 border border-purple-200 mb-1 truncate"
                            title={v.estadoClienteNombre}
                          >
                            Cli: {v.estadoClienteNombre}
                          </span>
                          <span
                            className="block text-[10px] px-1.5 py-0.5 rounded font-bold bg-amber-50 text-amber-700 border border-amber-200 truncate"
                            title={v.estadoContratoNombre}
                          >
                            Con: {v.estadoContratoNombre}
                          </span>
                        </TableCell>
                        <TableCell className="text-center w-28">
                          <span
                            className={`text-xs px-2 py-1 rounded-md font-bold block truncate ${v.verificacionFact !== "Sin validar" ? "bg-emerald-100 text-emerald-700 border border-emerald-300" : "bg-gray-100 text-gray-500"}`}
                          >
                            {v.verificacionFact !== "Sin validar"
                              ? v.verificacionFact
                              : "Pendiente"}
                          </span>
                        </TableCell>
                        <TableCell className="w-48 max-w-192px] align-middle">
                          <div
                            className={`text-[11px] font-medium italic overflow-wrap: break-word line-clamp-2 max-w-192px] overflow-hidden ${v.observacionesFact !== "Sin observaciones" && v.observacionesFact.trim() !== "" ? "text-amber-700 bg-amber-50 p-1.5 rounded border border-amber-200" : "text-gray-400"}`}
                            title={v.observacionesFact}
                          >
                            {v.observacionesFact}
                          </div>
                        </TableCell>
                        <TableCell className="text-center w-32 align-middle">
                          <Popover>
                            <PopoverTrigger asChild>
                              <Badge
                                variant="outline"
                                className="cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200 text-[10px] font-bold transition-colors"
                              >
                                Ver {v.prendas?.length || 0} prendas
                              </Badge>
                            </PopoverTrigger>
                            <PopoverContent
                              side="top"
                              align="center"
                              className="w-64 bg-gray-900 text-white border-gray-800 p-3 shadow-2xl z-9999"
                            >
                              <p className="font-bold text-blue-300 mb-2 border-b border-gray-700 pb-1 text-left text-xs">
                                Detalle de Prendas y Bordados
                              </p>
                              <div className="space-y-2 max-h-48 overflow-y-auto text-left hide-scrollbar pr-1">
                                {v.prendas?.map((p: any, idx: number) => (
                                  <div
                                    key={idx}
                                    className="border-b border-gray-700 pb-2 last:border-0 last:pb-0"
                                  >
                                    <p className="font-bold text-gray-200 text-[11px] leading-tight">
                                      {p.tipoRopa}{" "}
                                      <span className="font-normal text-gray-400">
                                        ({p.color} - {p.talla})
                                      </span>
                                    </p>
                                    {textoBordado(p.bordado) || p.observacion ? (
                                      <div className="pl-2 mt-1 border-l-2 border-blue-500 space-y-0.5">
                                        {textoBordado(p.bordado) && (
                                          <p className="text-[10px] text-blue-200">
                                            🧵{" "}
                                            <span className="font-semibold text-white">
                                              Bordado:
                                            </span>{" "}
                                            {p.bordado}
                                          </p>
                                        )}
                                        {p.observacion && (
                                          <p className="text-[10px] text-amber-200">
                                            ⚠️{" "}
                                            <span className="font-semibold text-white">
                                              Obs:
                                            </span>{" "}
                                            {p.observacion}
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-[9px] text-gray-500 italic pl-2 mt-0.5">
                                        {p.bordado
                                          ? "Equipo electro"
                                          : "Prenda estándar (Sin bordado)"}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </TableCell>
                        <TableCell className="text-center w-36 align-middle">
                          <span
                            className={`text-[10px] font-bold px-2 py-1 rounded border inline-block text-center whitespace-nowrap ${
                              v.fechaDespacho
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-gray-50 text-gray-400 border-gray-200 italic"
                            }`}
                          >
                            {v.fechaDespacho || "Sin fecha de despacho"}
                          </span>
                        </TableCell>
                        <TableCell className="text-center w-32">
                          <div className="flex justify-center gap-1">
                            <Allowed permission="tickets:crear">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 w-8 text-amber-600 border-amber-200 hover:bg-amber-50 p-0"
                                onClick={() => handleOpenTicket(v)}
                                title="Crear Ticket de Novedad"
                              >
                                <Ticket size={14} />
                              </Button>
                            </Allowed>
                            <Allowed permission="ventas:editar">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 text-blue-600 hover:bg-blue-50 p-0"
                                onClick={() => handleOpenEdit(v)}
                                title="Editar Contrato"
                              >
                                <Pencil size={14} />
                              </Button>
                            </Allowed>
                            {puedeValidar && (
                              <Allowed permission="ventas:validar">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 text-xs text-primary border-primary/30 px-2"
                                  onClick={() => {
                                    setFactData({
                                      observacionesFact:
                                        v.observacionesFact ===
                                        "Sin observaciones"
                                          ? ""
                                          : v.observacionesFact,
                                      verificacionFact:
                                        v.verificacionFact === "Sin validar"
                                          ? ""
                                          : v.verificacionFact,
                                    });
                                    setFactModal({ open: true, venta: v });
                                  }}
                                >
                                  <Edit3 /> Auditar
                                </Button>
                              </Allowed>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {totalPages > 1 && (
                <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50/50 rounded-b-xl">
                  <span className="text-xs text-gray-500 font-medium">
                    Mostrando {(currentPage - 1) * itemsPerPage + 1} a{" "}
                    {Math.min(
                      currentPage * itemsPerPage,
                      ventasFiltradas.length,
                    )}{" "}
                    de {ventasFiltradas.length} contratos
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-8"
                    >
                      <ChevronLeft size={14} className="mr-1" /> Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={currentPage === totalPages}
                      className="h-8"
                    >
                      Siguiente <ChevronRight size={14} className="ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === "base" && puedeVerBase && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
                  <Database className="text-emerald-600" /> Base de Consultas de
                  Clientes
                </h1>
                <p className="text-sm text-gray-500 mt-1">
                  Busca capacidad de endeudamiento y estado laboral.
                </p>
              </div>

              {can("base_consultas:crear") && (
                <div className="flex gap-2">
                  <Allowed permission="ventas:crear">
                    <Allowed permission="base_consultas:crear">
                      <Button
                        variant="outline"
                        onClick={handleOpenCreateBase}
                        className="bg-primary hover:bg-primary/90 text-white font-bold shadow-sm"
                      >
                        <Plus className="mr-1" size={16} /> Nuevo Manual
                      </Button>
                    </Allowed>
                  </Allowed>
                  <input
                    type="file"
                    accept=".xlsx, .xls"
                    className="hidden"
                    ref={fileBaseRef}
                    onChange={handleUploadBaseExcel}
                  />
                  <Allowed permission="base_consultas:crear">
                    <Button
                      onClick={() => fileBaseRef.current?.click()}
                      disabled={uploadingBase}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md"
                    >
                      <UploadCloud className="mr-2" size={18} />{" "}
                      {uploadingBase ? "Procesando..." : "Subir Base (Excel)"}
                    </Button>
                  </Allowed>
                </div>
              )}
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row items-center gap-4">
              <div className="relative w-full md:w-1/2">
                <Label className="text-[11px] font-bold text-gray-500 uppercase">
                  Buscador Inteligente
                </Label>
                <div className="relative mt-1">
                  <Search
                    className="absolute left-3 top-2.5 text-gray-400"
                    size={16}
                  />
                  <Input
                    className="pl-9 h-10 bg-gray-50 focus:bg-white border-gray-300 focus-visible:ring-emerald-500 font-semibold"
                    onChange={(e) => {
                      setSearchBase(e.target.value);
                      setCurrentPageBase(1);
                    }}
                    placeholder="Escribe el nombre o número de cédula del cliente..."
                    value={searchBase}
                  />
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <Table>
                <TableHeader className="bg-gray-50/80">
                  <TableRow>
                    <TableHead className="font-semibold text-gray-700">
                      Identificación
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700">
                      Nombres Completos
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700">
                      Institución / Escuela
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center">
                      Modalidad Laboral
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-right">
                      Líquido a Pagar
                    </TableHead>
                    <TableHead className="font-semibold text-gray-700 text-center w-24">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {baseConsultas
                    .filter(
                      (c) =>
                        c.nombres
                          .toLowerCase()
                          .includes(searchBase.toLowerCase()) ||
                        c.identificacion.includes(searchBase),
                    )
                    .slice(
                      (currentPageBase - 1) * itemsPerPage,
                      currentPageBase * itemsPerPage,
                    )
                    .map((cliente) => (
                      <TableRow className="hover:bg-gray-50" key={cliente.id}>
                        <TableCell className="font-mono font-bold text-gray-900">
                          {cliente.identificacion}
                        </TableCell>
                        <TableCell className="font-extrabold text-gray-900">
                          {cliente.nombres}
                        </TableCell>
                        <TableCell className="text-gray-600 font-medium text-xs">
                          {cliente.institucion?.nombre || (
                            <span className="text-gray-400 italic">
                              Sin escuela asignada
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className="bg-gray-100 text-gray-700 border-gray-200 uppercase text-[10px]"
                            variant="outline"
                          >
                            {cliente.modalidad?.nombre || "No Especificado"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-black text-emerald-700 text-base">
                          ${cliente.liquidoPagar.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Allowed permission="base_consultas:editar">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 text-red-600 hover:bg-red-50 p-0"
                              onClick={() => handleOpenEditBase(cliente)}
                              title="Editar Cliente / Vincular Escuela"
                            >
                              <Pencil size={14} />
                            </Button>
                          </Allowed>
                        </TableCell>
                      </TableRow>
                    ))}
                  {baseConsultas.filter(
                    (c) =>
                      c.nombres
                        .toLowerCase()
                        .includes(searchBase.toLowerCase()) ||
                      c.identificacion.includes(searchBase),
                  ).length === 0 && (
                    <TableRow>
                      <TableCell
                        className="text-center py-8 text-gray-500 font-medium"
                        colSpan={6}
                      >
                        No se encontraron clientes.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              {Math.ceil(
                baseConsultas.filter(
                  (c) =>
                    c.nombres
                      .toLowerCase()
                      .includes(searchBase.toLowerCase()) ||
                    c.identificacion.includes(searchBase),
                ).length / itemsPerPage,
              ) > 1 && (
                <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50/50 rounded-b-xl">
                  <span className="text-xs text-gray-500 font-medium">
                    Mostrando {(currentPageBase - 1) * itemsPerPage + 1} a{" "}
                    {Math.min(
                      currentPageBase * itemsPerPage,
                      baseConsultas.filter(
                        (c) =>
                          c.nombres
                            .toLowerCase()
                            .includes(searchBase.toLowerCase()) ||
                          c.identificacion.includes(searchBase),
                      ).length,
                    )}{" "}
                    de{" "}
                    {
                      baseConsultas.filter(
                        (c) =>
                          c.nombres
                            .toLowerCase()
                            .includes(searchBase.toLowerCase()) ||
                          c.identificacion.includes(searchBase),
                      ).length
                    }{" "}
                    clientes
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCurrentPageBase((p) => Math.max(1, p - 1))
                      }
                      disabled={currentPageBase === 1}
                      className="h-8"
                    >
                      <ChevronLeft size={14} className="mr-1" /> Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCurrentPageBase((p) =>
                          Math.min(
                            Math.ceil(
                              baseConsultas.filter(
                                (c) =>
                                  c.nombres
                                    .toLowerCase()
                                    .includes(searchBase.toLowerCase()) ||
                                  c.identificacion.includes(searchBase),
                              ).length / itemsPerPage,
                            ),
                            p + 1,
                          ),
                        )
                      }
                      disabled={
                        currentPageBase ===
                        Math.ceil(
                          baseConsultas.filter(
                            (c) =>
                              c.nombres
                                .toLowerCase()
                                .includes(searchBase.toLowerCase()) ||
                              c.identificacion.includes(searchBase),
                          ).length / itemsPerPage,
                        )
                      }
                      className="h-8"
                    >
                      Siguiente <ChevronRight size={14} className="ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <Dialog
        open={baseImportModal}
        onOpenChange={(val) => !isImportingBase && setBaseImportModal(val)}
      >
        <DialogContent className="sm:max-w-xl bg-white p-6 rounded-xl border-t-4 border-t-emerald-500">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">
              Enlazar Columnas del Excel
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
            <p className="text-xs text-gray-600 mb-3 font-medium">
              Selecciona qué columna de tu Excel corresponde a cada campo del
              sistema.
            </p>

            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold w-1/2 text-gray-700">
                Identificación (Cédula) *
              </Label>
              <select
                className="w-1/2 h-9 border border-gray-300 rounded-md px-2 text-xs bg-white focus:ring-emerald-500 outline-none"
                value={baseMapping.identificacion}
                onChange={(e) =>
                  setBaseMapping({
                    ...baseMapping,
                    identificacion: e.target.value,
                  })
                }
              >
                <option value="">Seleccione...</option>
                {baseExcelColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold w-1/2 text-gray-700">
                Nombres Completos *
              </Label>
              <select
                className="w-1/2 h-9 border border-gray-300 rounded-md px-2 text-xs bg-white focus:ring-emerald-500 outline-none"
                value={baseMapping.nombres}
                onChange={(e) =>
                  setBaseMapping({ ...baseMapping, nombres: e.target.value })
                }
              >
                <option value="">Seleccione...</option>
                {baseExcelColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold w-1/2 text-gray-700">
                Líquido a Pagar ($)
              </Label>
              <select
                className="w-1/2 h-9 border border-gray-300 rounded-md px-2 text-xs bg-white focus:ring-emerald-500 outline-none"
                value={baseMapping.liquidoPagar}
                onChange={(e) =>
                  setBaseMapping({
                    ...baseMapping,
                    liquidoPagar: e.target.value,
                  })
                }
              >
                <option value="">-- Ignorar si no existe --</option>
                {baseExcelColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold w-1/2 text-gray-700">
                Modalidad Laboral
              </Label>
              <select
                className="w-1/2 h-9 border border-gray-300 rounded-md px-2 text-xs bg-white focus:ring-emerald-500 outline-none"
                value={baseMapping.modalidad}
                onChange={(e) =>
                  setBaseMapping({ ...baseMapping, modalidad: e.target.value })
                }
              >
                <option value="">-- Ignorar si no existe --</option>
                {baseExcelColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold w-1/2 text-gray-700">
                Institución / Escuela
              </Label>
              <select
                className="w-1/2 h-9 border border-gray-300 rounded-md px-2 text-xs bg-white focus:ring-emerald-500 outline-none"
                value={baseMapping.escuela}
                onChange={(e) =>
                  setBaseMapping({ ...baseMapping, escuela: e.target.value })
                }
              >
                <option value="">-- Ignorar si no existe --</option>
                {baseExcelColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter className="mt-6 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBaseImportModal(false)}
              disabled={isImportingBase}
            >
              Cancelar
            </Button>
            <Allowed permission="base_consultas:crear">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                onClick={analizarCambiosExcel}
                disabled={
                  isImportingBase ||
                  !baseMapping.identificacion ||
                  !baseMapping.nombres
                }
              >
                {isImportingBase ? "Importando..." : "Subir Base de Datos"}
              </Button>
            </Allowed>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/*  NUEVO MODAL: RESUMEN DE CAMBIOS ANTES DE GUARDAR  */}
      <Dialog
        open={baseConfirmModal.open}
        onOpenChange={(val) =>
          !isImportingBase &&
          setBaseConfirmModal((prev) => ({ ...prev, open: val }))
        }
      >
        <DialogContent className="sm:max-w-3xl bg-white p-6 rounded-xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Database className="text-emerald-600" /> Resumen de Actualización
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-5 mt-2 pr-2">
            <p className="text-sm text-gray-600 font-medium">
              Por favor revisa el impacto que tendrá este Excel en la base de
              datos antes de confirmar:
            </p>

            {/* SECCIÓN 1: Saldos Modificados */}
            <div className="bg-amber-50 rounded-xl border border-amber-200 overflow-hidden">
              <div className="p-3 bg-amber-100/50 border-b border-amber-200 flex justify-between items-center">
                <h3 className="text-sm font-bold text-amber-900 flex items-center gap-2">
                  <AlertCircle size={16} />{" "}
                  {baseConfirmModal.modificados.length} Saldos Cambiarán
                </h3>
              </div>
              <div className="max-h-40 overflow-y-auto p-2">
                {baseConfirmModal.modificados.length === 0 ? (
                  <p className="text-xs text-amber-700 p-2 italic text-center">
                    Ningún saldo existente será modificado.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-amber-800 border-b border-amber-200/50">
                      <tr>
                        <th className="p-2">Identificación</th>
                        <th className="p-2">Cliente</th>
                        <th className="p-2 text-right">Sueldo Anterior</th>
                        <th className="p-2 text-right">Nuevo Sueldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baseConfirmModal.modificados.map((m, i) => (
                        <tr
                          key={i}
                          className="border-b border-amber-100 last:border-0 hover:bg-amber-100/50"
                        >
                          <td className="p-2 font-mono">{m.identificacion}</td>
                          <td className="p-2 font-bold truncate max-w-150px">
                            {m.nombres}
                          </td>
                          <td className="p-2 text-right text-gray-500 line-through">
                            ${m.saldoAnterior.toFixed(2)}
                          </td>
                          <td className="p-2 text-right font-black text-amber-600">
                            ${m.saldoNuevo.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
            <div className="bg-emerald-50 rounded-xl border border-emerald-200 overflow-hidden">
              <div className="p-3 bg-emerald-100/50 border-b border-emerald-200 flex justify-between items-center">
                <h3 className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                  <Plus size={16} /> {baseConfirmModal.nuevos.length} Nuevos
                  Clientes Detectados
                </h3>
              </div>
              <div className="max-h-40 overflow-y-auto p-2">
                {baseConfirmModal.nuevos.length === 0 ? (
                  <p className="text-xs text-emerald-700 p-2 italic text-center">
                    No se creará ningún cliente nuevo.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="text-emerald-800 border-b border-emerald-200/50">
                      <tr>
                        <th className="p-2">Identificación</th>
                        <th className="p-2">Cliente</th>
                        <th className="p-2 text-right">Liquido a Pagar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baseConfirmModal.nuevos.slice(0, 50).map((n, i) => (
                        <tr
                          key={i}
                          className="border-b border-emerald-100 last:border-0 hover:bg-emerald-100/50"
                        >
                          <td className="p-2 font-mono">{n.identificacion}</td>
                          <td className="p-2 font-bold truncate max-w-200px">
                            {n.nombres}
                          </td>
                          <td className="p-2 text-right font-black text-emerald-600">
                            ${n.liquidoPagar.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
          <DialogFooter className="mt-4 pt-4 border-t flex justify-end gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() =>
                setBaseConfirmModal((prev) => ({ ...prev, open: false }))
              }
              disabled={isImportingBase}
            >
              Cancelar
            </Button>
            <Allowed permission="base_consultas:crear">
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                onClick={confirmarImportacionBase}
                disabled={isImportingBase}
              >
                {isImportingBase
                  ? "Guardando en Base de Datos..."
                  : "Confirmar y Procesar Cambios"}
              </Button>
            </Allowed>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={modalBaseManual} onOpenChange={setModalBaseManual}>
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-xl border-t-4 border-t-red-500">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-red-900">
              {formBase.id ? "Editar Cliente" : "Nuevo Cliente (Manual)"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveBaseManual} className="space-y-4 mt-2">
            <div className="grid grid-cols-1 gap-3">
              <div>
                <Label className="text-xs font-bold text-red-700">
                  Identificación / Cédula *
                </Label>
                <Input
                  required
                  value={formBase.identificacion}
                  onChange={(e) =>
                    setFormBase({ ...formBase, identificacion: e.target.value })
                  }
                  className="h-10 text-xs mt-1"
                  placeholder="Ej: 1712345678"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-red-700">
                  Nombres Completos *
                </Label>
                <Input
                  required
                  value={formBase.nombres}
                  onChange={(e) =>
                    setFormBase({
                      ...formBase,
                      nombres: e.target.value.toUpperCase(),
                    })
                  }
                  className="h-10 text-xs mt-1 uppercase"
                  placeholder="Ej: PEREZ JUAN"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-red-700">
                  Líquido a Pagar ($)
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formBase.liquidoPagar}
                  onChange={(e) =>
                    setFormBase({ ...formBase, liquidoPagar: e.target.value })
                  }
                  className="h-10 text-xs mt-1 font-bold text-emerald-700"
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label className="text-xs font-bold text-red-700">
                  Modalidad Laboral
                </Label>
                <select
                  className="w-full h-10 border border-gray-300 rounded-md px-3 text-xs bg-white mt-1 outline-none focus:border-emerald-500"
                  value={formBase.modalidadId}
                  onChange={(e) =>
                    setFormBase({ ...formBase, modalidadId: e.target.value })
                  }
                >
                  <option value="">-- No Especificado --</option>
                  {catalogos?.modalidadesLaborales?.map((m: any) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 relative">
                <Label className="text-xs font-bold text-red-700">
                  Vincular a Institución / Escuela
                </Label>

                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3 top-2.5 text-gray-400"
                  />
                  <Input
                    placeholder="Ej. Pomasqui, Simón Bolívar..."
                    className="pl-9 pr-8 h-10 text-sm bg-gray-50 focus:bg-white border-gray-300 focus:border-emerald-500"
                    value={searchInstModal}
                    onChange={(e) => {
                      handleBuscarInstitucionModal(e.target.value);
                    }}
                    onFocus={() => {
                      if (
                        searchInstModal.trim().length >= 2 &&
                        resultadosInstModal.length > 0
                      ) {
                        setShowInstDropdown(true);
                      }
                    }}
                    autoComplete="off"
                  />

                  {searchInstModal && (
                    <button
                      type="button"
                      className="absolute right-3 top-3 text-gray-400 hover:text-red-500 transition-colors"
                      onClick={() => {
                        setFormBase((prev) => ({
                          ...prev,
                          institucionId: "",
                        }));

                        setSearchInstModal("");
                        setResultadosInstModal([]);
                        setShowInstDropdown(false);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                {showInstDropdown && searchInstModal.trim().length >= 2 && (
                  <ul
                    className="
                      absolute
                      z-50
                      w-full
                      bg-white
                      border
                      border-gray-200
                      shadow-xl
                      rounded-lg
                      mt-1
                      max-h-64
                      overflow-y-auto
                    "
                  >
                    {resultadosInstModal.length === 0 ? (
                      <li className="px-4 py-3 text-xs text-gray-500 text-center italic">
                        No se encontraron escuelas...
                      </li>
                    ) : (
                      resultadosInstModal.map((inst: any) => (
                        <li
                          key={inst.id}
                          className="
                            px-4
                            py-2.5
                            hover:bg-emerald-50
                            cursor-pointer
                            border-b
                            border-gray-100
                            last:border-0
                            transition-colors
                          "
                          onClick={() => {
                            setFormBase((prev) => ({
                              ...prev,
                              institucionId: inst.id,
                            }));

                            setSearchInstModal(inst.nombre);
                            setShowInstDropdown(false);
                          }}
                        >
                          <p className="text-sm font-bold text-gray-800">
                            {inst.nombre}
                          </p>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
            </div>
            <DialogFooter className="mt-5 flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalBaseManual(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="bg-red-600 hover:bg-red-700 text-white font-bold"
                disabled={saving}
              >
                {saving ? "Guardando..." : "Guardar Cliente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="sm:max-w-3xl bg-white p-6 rounded-2xl overflow-y-auto max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <DollarSign className="text-emerald-600" />{" "}
              {formVenta.id
                ? "Editar Contrato de Venta"
                : "Registrar Contrato de Venta"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCrearVenta} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
              <div>
                <Label className="text-xs font-bold text-gray-700">
                  1. Selecciona Cantón *
                </Label>
                <select
                  required
                  disabled={!!formVenta.id}
                  className="w-full h-10 border rounded-md px-2 text-xs bg-white mt-1 disabled:bg-gray-100 disabled:text-gray-500"
                  value={formVenta.cantonId}
                  onChange={(e) =>
                    setFormVenta({
                      ...formVenta,
                      cantonId: e.target.value,
                      institucionId: "",
                    })
                  }
                >
                  <option value="">Seleccione Cantón...</option>
                  {catalogos?.provincias
                    ?.flatMap((p: any) => p.cantones)
                    ?.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label className="text-xs font-bold text-gray-700">
                  2. Escuela / Institución *
                </Label>
                <select
                  required
                  disabled={!!formVenta.id || !formVenta.cantonId}
                  className="w-full h-10 border rounded-md px-2 text-xs bg-white mt-1 disabled:bg-gray-100 disabled:text-gray-500"
                  value={formVenta.institucionId}
                  onChange={(e) =>
                    setFormVenta({
                      ...formVenta,
                      institucionId: e.target.value,
                    })
                  }
                >
                  <option value="">Seleccione Escuela...</option>
                  {escuelasDelCanton.map((i: any) => (
                    <option key={i.id} value={i.id}>
                      {i.nombre}
                    </option>
                  ))}
                  {!!formVenta.id &&
                    !escuelasDelCanton.some(
                      (i) => i.id == formVenta.institucionId,
                    ) && (
                      <option value={formVenta.institucionId}>
                        {formVenta.institucionNombre || "Escuela Actual"}
                      </option>
                    )}
                </select>
              </div>
            </div>
            <ContratoVentaForm
              data={formVenta}
              onChange={(newData) => setFormVenta({ ...formVenta, ...newData })}
              catalogos={catalogos}
              mostrarPrendas={false}
              isNuevo={!formVenta.id}
              permitirBilletes={!formVenta.id}
              bloquearEstadoEntrega={!!formVenta.id}
            />

            <div
              className={`p-4 rounded-xl border ${formVenta.observacionesFact ? "bg-amber-50 border-amber-200" : "bg-gray-50 border-gray-200"}`}
            >
              <span
                className={`text-[11px] font-bold uppercase 'block' mb-2 flex items-center gap-1 ${formVenta.observacionesFact ? "text-amber-800" : "text-gray-600"}`}
              >
                <ShieldCheck size={14} />{" "}
                {puedeValidar
                  ? "Sección de Auditoría (Tú puedes editar)"
                  : "Notas de Auditoría (Solo Lectura)"}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-1">
                  <Label className="text-[10px] font-bold text-gray-700 uppercase">
                    Verificación (Aprobación)
                  </Label>
                  <Input
                    type="text"
                    readOnly={!puedeValidar}
                    className={`h-9 text-xs mt-1 font-mono ${!puedeValidar ? "bg-gray-100/80 cursor-not-allowed text-gray-500" : "bg-white focus-visible:ring-amber-500 border-amber-300"}`}
                    value={formVenta.verificacionFact}
                    onChange={(e) =>
                      setFormVenta({
                        ...formVenta,
                        verificacionFact: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="Ej: 100234"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label className="text-[10px] font-bold text-gray-700 uppercase">
                    Observaciones / Novedades
                  </Label>
                  <textarea
                    readOnly={!puedeValidar}
                    className={`w-full border rounded-md p-2 text-xs mt-1 min-h-60px outline-none ${!puedeValidar ? "bg-gray-100/80 cursor-not-allowed text-gray-700 font-medium" : "bg-white focus:ring-2 focus:ring-amber-500 border-amber-300 shadow-sm"}`}
                    value={formVenta.observacionesFact}
                    onChange={(e) =>
                      setFormVenta({
                        ...formVenta,
                        observacionesFact: e.target.value,
                      })
                    }
                    placeholder={
                      puedeValidar
                        ? "Escribe aquí si hay errores..."
                        : "Sin observaciones aún..."
                    }
                  />
                </div>
              </div>
            </div>
            <DialogFooter className="pt-2 flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenCreate(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {saving ? "Guardando..." : "Guardar Venta"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={masivoModal.open}
        onOpenChange={(val) => setMasivoModal({ ...masivoModal, open: val })}
      >
        <DialogContent className="sm:max-w-2xl bg-white p-6 rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900">
              Resultado de Importación Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100">
              <h3 className="font-bold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 size={18} /> {masivoModal.encontrados.length}{" "}
                Contratos Coincidentes
              </h3>
              <div className="mt-2 max-h-32 overflow-y-auto text-[10px] font-mono bg-white p-2 rounded border border-emerald-200">
                {masivoModal.encontrados.map((n, i) => (
                  <div key={i}>Contrato N° {n.contrato}</div>
                ))}
              </div>
            </div>
            {masivoModal.noEncontrados.length > 0 && (
              <div className="bg-red-50 p-4 rounded-xl border border-red-100">
                <h3 className="font-bold text-red-800 flex items-center gap-2">
                  <AlertCircle size={18} /> {masivoModal.noEncontrados.length}{" "}
                  Contratos NO Encontrados
                </h3>
                <p className="text-xs text-red-600 mt-1 mb-2">
                  No existen en la base de datos. Haz clic en "Registrar" para
                  crearlos manualmente:
                </p>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {masivoModal.noEncontrados.map((n, i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center bg-white p-2 rounded border border-red-200"
                    >
                      <span className="text-xs font-mono text-gray-900">
                        Contrato: {n.contratoExcel}
                      </span>
                      <Allowed permission="ventas:crear">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs border-primary text-primary"
                          onClick={() =>
                            handleOpenCreateFromExcel(n.contratoExcel)
                          }
                        >
                          <Plus size={12} className="mr-1" /> Registrar
                        </Button>
                      </Allowed>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="mt-4 flex gap-2 justify-end">
            <Button
              variant="outline"
              onClick={() =>
                setMasivoModal({
                  open: false,
                  encontrados: [],
                  noEncontrados: [],
                })
              }
            >
              Cancelar
            </Button>
            <Allowed permission="ventas:validar_masivo">
              <Button
                className="bg-emerald-600 text-white font-bold"
                disabled={saving || masivoModal.encontrados.length === 0}
                onClick={confirmarValidacionMasiva}
              >
                Aplicar Validaciones
              </Button>
            </Allowed>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={factModal.open}
        onOpenChange={(val) => setFactModal({ ...factModal, open: val })}
      >
        <DialogContent className="sm:max-w-md bg-white p-6 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-gray-900">
              Auditoría / Facturación
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-3">
            <div>
              <Label className="text-xs font-semibold text-red-600">
                Verificación (Si es incorrecto, el sistema te bloqueará)
              </Label>
              <Input
                type="text"
                pattern="[0-9]+"
                placeholder="Ej: 100234"
                value={factData.verificacionFact}
                onChange={(e) =>
                  setFactData({
                    ...factData,
                    verificacionFact: e.target.value.replace(/\D/g, ""),
                  })
                }
              />
            </div>
            <div>
              <Label className="text-xs font-semibold">Observaciones</Label>
              <textarea
                className="w-full border rounded-md p-2 text-xs bg-white h-24 outline-none focus:ring-2 focus:ring-amber-400"
                value={factData.observacionesFact}
                onChange={(e) =>
                  setFactData({
                    ...factData,
                    observacionesFact: e.target.value,
                  })
                }
              />
            </div>
          </div>
          <DialogFooter className="mt-4">
            <Allowed permission="ventas:validar">
              <Button
                variant="outline"
                onClick={() => setFactModal({ open: false, venta: null })}
              >
                Cancelar
              </Button>
            </Allowed>
            <Allowed permission="ventas:validar">
              <Button
                className="bg-primary text-white font-bold"
                onClick={handleGuardarFacturacion}
              >
                Guardar
              </Button>
            </Allowed>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={ticketModal.open}
        onOpenChange={(val) => setTicketModal({ ...ticketModal, open: val })}
      >
        <DialogContent className="sm:max-w-xl bg-white p-6 rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900 flex items-center gap-2 border-b pb-3">
              <Ticket className="text-amber-600" /> Generar Ticket de Novedad
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCrearTicket} className="space-y-4 mt-2">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 space-y-2">
              <div>
                <Label className="text-[10px] font-bold text-gray-500 uppercase">
                  Institución{" "}
                </Label>
                <div className="text-xs font-bold text-gray-800">
                  {ticketModal.institucionNombre}
                </div>
              </div>
              <div>
                <Label className="text-[10px] font-bold text-gray-500 uppercase">
                  Vendedor Asignado Automáticamente
                </Label>
                <div className="text-xs font-bold text-primary">
                  {ticketModal.asignadoNombre}
                </div>
              </div>
            </div>

            {/* ASIGNAR PERSONAS EXTRA */}
            <div className="space-y-2 relative">
              <Label className="text-[10px] font-bold text-gray-700 uppercase flex items-center gap-1">
                <User size={12} /> Añadir más personas al ticket (Opcional)
              </Label>
              <TicketAssignees
                usuarios={catalogos?.usuarios || []}
                value={usuariosSeleccionadosTicket.map((u) => u.id)}
                onChange={(ids) =>
                  setUsuariosSeleccionadosTicket(
                    (catalogos?.usuarios || []).filter((u: any) =>
                      ids.includes(u.id),
                    ),
                  )
                }
                disabled={saving}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-gray-700">
                  Área Responsable *
                </Label>
                <select
                  className="w-full h-10 border rounded-md px-2 text-xs bg-white mt-1 outline-none text-blue-700 font-bold"
                  value={ticketModal.tipo}
                  onChange={(e) =>
                    setTicketModal({ ...ticketModal, tipo: e.target.value })
                  }
                >
                  <option value="">- Seleccionar -</option>
                  {departamentos.map((d) => (
                    <option key={d.id} value={d.nombre}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-xs font-bold text-gray-700">
                  Urgencia
                </Label>
                <select
                  className="w-full h-10 border rounded-md px-2 text-xs bg-white mt-1 outline-none font-bold"
                  value={ticketModal.prioridad}
                  onChange={(e) =>
                    setTicketModal({
                      ...ticketModal,
                      prioridad: e.target.value,
                    })
                  }
                >
                  <option value="Baja">🟢 Baja</option>
                  <option value="Media">🟡 Media</option>
                  <option value="Alta">🟠 Alta</option>
                  <option value="Urgente">🔴 Urgente</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-bold text-gray-700">
                  Asunto del Ticket *
                </Label>
                <Input
                  required
                  value={ticketModal.asunto}
                  onChange={(e) =>
                    setTicketModal({ ...ticketModal, asunto: e.target.value })
                  }
                  className="mt-1 h-10 font-bold bg-gray-50"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold text-gray-700 uppercase flex items-center gap-1">
                  <Clock size={12} /> Fecha Límite (SLA) *
                </Label>
                <Input
                  type="date"
                  required
                  min={new Date().toISOString().split("T")[0]}
                  className="h-10 mt-1 bg-white border-gray-300 text-sm font-bold text-red-600"
                  value={ticketModal.fechaLimite}
                  onChange={(e) =>
                    setTicketModal({
                      ...ticketModal,
                      fechaLimite: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            {/* DRAG AND DROP ZONE */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold text-gray-700 uppercase">
                Instrucciones / Novedad y Adjuntos *
              </Label>
              <textarea
                className="w-full h-24 rounded border border-gray-300 p-3 text-sm"
                placeholder="Escribe los detalles o pega una captura (Ctrl+V)..."
                value={ticketModal.mensajeInicial}
                onChange={(e) =>
                  setTicketModal({
                    ...ticketModal,
                    mensajeInicial: e.target.value,
                  })
                }
                onPaste={(e) =>
                  pegarArchivosTicket(
                    e,
                    archivoTicketVenta,
                    setArchivoTicketVenta,
                  )
                }
              />
              <TicketAttachments
                archivos={archivoTicketVenta}
                onChange={setArchivoTicketVenta}
                disabled={saving}
              />
            </div>

            <DialogFooter className="pt-2 flex gap-2 justify-end border-t border-gray-100 mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTicketModal({ ...ticketModal, open: false });
                  setArchivoTicketVenta([]);
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-md"
              >
                {saving ? "Enviando..." : "Crear y Asignar Ticket"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-9999 px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-8 fade-in duration-300 ${toastMsg.tipo === "exito" ? "bg-emerald-600 text-white" : toastMsg.tipo === "alerta" ? "bg-amber-500 text-white" : "bg-red-600 text-white"}`}
        >
          {toastMsg.tipo === "exito" ? (
            <CheckCircle2 size={20} className="text-emerald-100" />
          ) : (
            <AlertCircle size={20} className="text-white/90" />
          )}
          <span className="font-bold text-sm tracking-wide">
            {toastMsg.texto}
          </span>
        </div>
      )}
    </>
  );
}
