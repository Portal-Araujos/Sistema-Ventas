interface TicketExportable {
  codigo: string;
  prioridad: string;
  institucion?: { nombre: string } | null;
  asunto: string;
  tipo: string;
  creador?: { nombre: string } | null;
  asignados?: { nombre: string }[];
  createdAt: string;
  fechaLimite?: string | null;
  fechaCierre?: string | null;
  estado: string;
}

const encabezados = [
  "N° TICKET", "PRIORIDAD", "INSTITUCIÓN", "ASUNTO", "ÁREA ASIGNADA",
  "DE", "PARA", "FECHA DE CREACIÓN", "FECHA LÍMITE", "FECHA DE CIERRE", "ESTADO",
];

const zonaHoraria = "America/Guayaquil";
const fecha = new Intl.DateTimeFormat("es-EC", {
  timeZone: zonaHoraria,
  dateStyle: "short",
});
const fechaHora = new Intl.DateTimeFormat("es-EC", {
  timeZone: zonaHoraria,
  dateStyle: "short",
  timeStyle: "short",
});

function filaTicket(ticket: TicketExportable): string[] {
  return [
    ticket.codigo,
    ticket.prioridad,
    ticket.institucion?.nombre ?? "",
    ticket.asunto,
    ticket.tipo,
    ticket.creador?.nombre ?? "",
    ticket.asignados?.map(({ nombre }) => nombre).join(", ") ?? "",
    fechaHora.format(new Date(ticket.createdAt)),
    ticket.fechaLimite ? fecha.format(new Date(ticket.fechaLimite)) : "",
    ticket.fechaCierre ? fechaHora.format(new Date(ticket.fechaCierre)) : "",
    ticket.estado,
  ];
}

export async function exportarTickets(
  formato: "excel" | "pdf",
  tickets: TicketExportable[],
  masivo: boolean,
  pestana: string,
) {
  const grupos = new Map<string, string[][]>();
  if (!masivo) grupos.set(pestana, []);

  for (const ticket of tickets) {
    const nombre = masivo ? ticket.tipo || "Sin área" : pestana;
    if (!grupos.has(nombre)) grupos.set(nombre, []);
    grupos.get(nombre)!.push(filaTicket(ticket));
  }
  if (!grupos.size) grupos.set("Sin resultados", []);

  const sufijo = masivo ? "masivo" : pestana.replace(/[<>:"/\\|?*]/g, "-");
  const archivo = `Tickets_${sufijo}`;

  if (formato === "excel") {
    const XLSX = await import("xlsx");
    const libro = XLSX.utils.book_new();
    const nombresUsados = new Set<string>();
    for (const [nombre, filas] of grupos) {
      const base = nombre.replace(/[:\\/?*\[\]]/g, "-").replace(/^'+|'+$/g, "") || "Tickets";
      let hojaNombre = base.slice(0, 31).replace(/'+$/g, "");
      for (let numero = 2; nombresUsados.has(hojaNombre.toLowerCase()); numero++) {
        const final = ` (${numero})`;
        hojaNombre = base.slice(0, 31 - final.length) + final;
      }
      nombresUsados.add(hojaNombre.toLowerCase());

      const hoja = XLSX.utils.aoa_to_sheet([encabezados, ...filas]);
      hoja["!cols"] = [18, 14, 32, 48, 23, 24, 32, 24, 18, 24, 16].map(
        (wch) => ({ wch }),
      );
      XLSX.utils.book_append_sheet(libro, hoja, hojaNombre);
    }
    XLSX.writeFile(libro, `${archivo}.xlsx`);
    return;
  }

  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", format: "a4" });
  let primeraArea = true;
  for (const [nombre, filas] of grupos) {
    if (!primeraArea) pdf.addPage();
    primeraArea = false;
    autoTable(pdf, {
      head: [encabezados],
      body: filas,
      margin: { top: 20, right: 10, bottom: 10, left: 10 },
      styles: { fontSize: 8, cellPadding: 1.5, overflow: "linebreak" },
      rowPageBreak: "avoid",
      willDrawPage: () => {
        pdf.setFontSize(13);
        pdf.text(`Tickets — ${nombre}`, 10, 13, { maxWidth: 277 });
      },
    });
  }
  pdf.save(`${archivo}.pdf`);
}
