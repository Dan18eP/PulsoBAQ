import {
  formatThreatLabel,
  getMeasureBadgeClasses,
  getRiskBadgeClasses,
  type InmueblePriorizadoDto,
} from "../types";

export interface InmueblesListProps {
  items: InmueblePriorizadoDto[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  selectedId: string | null;
  onSelect: (inmueble: InmueblePriorizadoDto) => void;
  onPageChange: (nextPage: number) => void;
  onClearFilters?: () => void;
  onPageSizeChange: (pageSize: number) => void;
}

const paginationButton = "min-h-9 rounded-lg border border-slate-200 px-2.5 font-semibold hover:bg-slate-50 disabled:opacity-50";

export function InmueblesList({
  items,
  total,
  page,
  pageSize,
  loading,
  selectedId,
  onSelect,
  onPageChange,
  onPageSizeChange,
  onClearFilters,
}: InmueblesListProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = first + items.length - 1;

  return (
    <section aria-labelledby="prioritization-heading" aria-busy={loading} className="w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 id="prioritization-heading" className="text-sm font-bold">Inmuebles priorizados</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Haz clic en cualquier fila para abrir el análisis detallado y la explicación del riesgo.
          </p>
          {onClearFilters && (
            <button type="button" onClick={onClearFilters} className="mt-1 rounded text-xs font-semibold text-slate-800 underline underline-offset-2">
              Limpiar filtros
            </button>
          )}
          <p role="status" className="mt-0.5 text-xs text-slate-600">
            {loading ? "Cargando inmuebles…" : items.length > 0
              ? `Mostrando ${first}–${last} de ${total}`
              : `Mostrando 0 de ${total}`}
          </p>
        </div>

        <nav aria-label="Paginación de inmuebles" className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2 text-slate-600">
            Filas por página
            <select
              className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-slate-900"
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
            >
              {[10, 15, 25].map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
          <button type="button" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)} className={paginationButton}>
            Anterior
          </button>
          <span className="px-1 tabular-nums">Pág. <strong>{page}</strong> / {totalPages}</span>
          <button type="button" disabled={page >= totalPages || loading} onClick={() => onPageChange(page + 1)} className={paginationButton}>
            Siguiente
          </button>
        </nav>
      </div>

      {items.length === 0 && !loading ? (
        <p className="p-8 text-center text-sm text-slate-600">
          {total > 0 ? "Vuelve a la página anterior para ver los resultados." : "Ningún inmueble coincide con los filtros seleccionados."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] border-collapse text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2.5">Prioridad</th>
                <th scope="col" className="px-3 py-2.5">Inmueble</th>
                <th scope="col" className="px-3 py-2.5">Zona y barrio</th>
                <th scope="col" className="px-3 py-2.5">Amenaza</th>
                <th scope="col" className="px-3 py-2.5">Riesgo (0–100)</th>
                <th scope="col" className="px-3 py-2.5">Población</th>
                <th scope="col" className="px-3 py-2.5">Medida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr
                  key={item.id_inmueble}
                  onClick={() => onSelect(item)}
                  className={`cursor-pointer transition focus-within:bg-slate-50 ${item.id_inmueble === selectedId ? "bg-emerald-50" : "hover:bg-slate-50"}`}
                >
                  <td className="px-3 py-2.5 font-semibold tabular-nums">#{item.posicion_priorizacion}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(item);
                      }}
                      className="rounded font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900"
                    >
                      {item.id_inmueble}
                    </button>
                    {item.construccion_nueva_2026 && item.sin_visita_tecnica && (
                      <span className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-900">2026 sin visita</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="mr-1.5 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-semibold">{item.id_zona}</span>
                    {item.barrio}
                    <div className="mt-0.5 text-slate-600">{item.localidad}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    {formatThreatLabel(item.tipo_amenaza)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-semibold ${getRiskBadgeClasses(item.nivel_riesgo)}`}>
                      <span className="tabular-nums">{item.puntaje_riesgo}</span>
                      <span className="text-[10px]">{item.nivel_riesgo}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    {item.num_personas} pers. ({item.num_hogares} hog.)
                    <div className="text-slate-600">
                      {item.personas_vulnerables > 0 ? `${item.personas_vulnerables} personas vulnerables` : "Sin grupos priorizados"}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getMeasureBadgeClasses(item.medida_recomendada)}`}>
                      {item.medida_recomendada}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
