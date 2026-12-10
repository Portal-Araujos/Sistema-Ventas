export type FilasPorPagina = 25 | 50 | 100 | "todos";

export default function TamanoPagina({
  valor,
  onChange,
}: {
  valor: FilasPorPagina;
  onChange: (valor: FilasPorPagina) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2">
      Filas por página
      <select
        className="rounded border border-gray-300 bg-white px-2 py-1"
        value={valor}
        onChange={(evento) => {
          const valor = evento.target.value;
          onChange(valor === "todos" ? valor : (Number(valor) as FilasPorPagina));
        }}
      >
        <option value={25}>25</option>
        <option value={50}>50</option>
        <option value={100}>100</option>
        <option value="todos">Todos</option>
      </select>
    </label>
  );
}
