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
}

export function InmueblesList({
  items,
  total,
  page,
  pageSize,
  loading,
  selectedId,
  onSelect,
  onPageChange,
}: InmueblesListProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section
      aria-label="Lista priorizada de inmuebles"
      className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-bold text-slate-100">
            Lista Priorizada de Inmuebles (Ley 1523)
          </h2>
          <p className="text-xs text-slate-400">
            {loading
              ? "Calculando priorización..."
              : `Mostrando ${items.length} de ${total} inmuebles ordenados por riesgo y vulnerabilidad`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-slate-200 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-700"
          >
            Anterior
          </button>
          <span className="px-2 text-slate-300">
            Pág. <strong>{page}</strong> / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange(page + 1)}
            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-slate-200 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-700"
          >
            Siguiente
          </button>
        </div>
      </div>

      {items.length === 0 && !loading ? (
        <div className="p-8 text-center text-sm text-slate-400">
          Ningún inmueble coincide con los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Vista Mobile-First: Tarjetas táctiles apilables (< lg) */}
          <div className="divide-y divide-slate-800 lg:hidden">
            {items.map((item) => {
              const isSelected = item.id_inmueble === selectedId;
              const vulnCount =
                item.menores_5 +
                item.adultos_mayores +
                item.personas_discapacidad;

              return (
                <button
                  key={item.id_inmueble}
                  type="button"
                  onClick={() => onSelect(item)}
                  className={`w-full p-4 text-left transition ${
                    isSelected
                      ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-400/50"
                      : "hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                          #{item.posicion_priorizacion}
                        </span>
                        <span className="font-mono text-sm font-semibold text-slate-100">
                          {item.id_inmueble}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
                          {item.id_zona}
                        </span>
                        {item.construccion_nueva_2026 &&
                          item.sin_visita_tecnica && (
                            <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                              Obra 2026 sin visita
                            </span>
                          )}
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        {item.barrio} ·{" "}
                        <span className="text-slate-400">{item.localidad}</span>
                      </p>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${getRiskBadgeClasses(
                          item.nivel_riesgo,
                        )}`}
                      >
                        {item.puntaje_riesgo}/100 · {item.nivel_riesgo}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      {formatThreatLabel(item.tipo_amenaza)} ·{" "}
                      {item.num_personas} pers. ({vulnCount} vuln.)
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-semibold ${getMeasureBadgeClasses(
                        item.medida_recomendada,
                      )}`}
                    >
                      {item.medida_recomendada}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Vista Escritorio: Tabla densa sincronizada (>= lg) */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Inmueble</th>
                  <th className="px-3 py-2.5">Zona / Barrio</th>
                  <th className="px-3 py-2.5">Amenaza</th>
                  <th className="px-3 py-2.5">Puntaje (0–100)</th>
                  <th className="px-3 py-2.5">Población / Vuln.</th>
                  <th className="px-3 py-2.5">Medida</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {items.map((item) => {
                  const isSelected = item.id_inmueble === selectedId;
                  const vulnCount =
                    item.menores_5 +
                    item.adultos_mayores +
                    item.personas_discapacidad;

                  return (
                    <tr
                      key={item.id_inmueble}
                      onClick={() => onSelect(item)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? "bg-emerald-500/15"
                          : "hover:bg-slate-800/60"
                      }`}
                    >
                      <td className="px-3 py-2.5 font-mono font-bold text-emerald-300">
                        #{item.posicion_priorizacion}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono font-semibold text-slate-100">
                          {item.id_inmueble}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.tipo_ocupacion} · {item.estado_estructural}
                        </div>
                        {item.construccion_nueva_2026 &&
                          item.sin_visita_tecnica && (
                            <span className="mt-0.5 inline-block rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-amber-200">
                              2026 sin visita
                            </span>
                          )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-200">
                          <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px]">
                            {item.id_zona}
                          </span>
                          {item.barrio}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.localidad}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-200">
                        <div>{formatThreatLabel(item.tipo_amenaza)}</div>
                        <div className="text-[11px] text-slate-400">
                          Sitio: {item.nivel_amenaza}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-bold ${getRiskBadgeClasses(
                            item.nivel_riesgo,
                          )}`}
                        >
                          <span>{item.puntaje_riesgo}</span>
                          <span className="text-[10px] opacity-90">
                            {item.nivel_riesgo}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300">
                        <div>
                          {item.num_personas} pers. ({item.num_hogares} hog.)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {vulnCount > 0
                            ? `${item.menores_5} <5a · ${item.adultos_mayores} 60+ · ${item.personas_discapacidad} disc.`
                            : "Sin grupos priorizados"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getMeasureBadgeClasses(
                            item.medida_recomendada,
                          )}`}
                        >
                          {item.medida_recomendada}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
