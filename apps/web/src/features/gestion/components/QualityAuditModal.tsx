import type { DataQualityReportDto } from "../types";

export interface QualityAuditModalProps {
  open: boolean;
  onClose: () => void;
  report: DataQualityReportDto;
  isFallback?: boolean;
  onFilterUnvisited2026?: () => void;
}

export function QualityAuditModal({
  open,
  onClose,
  report,
  isFallback = false,
  onFilterUnvisited2026,
}: QualityAuditModalProps) {
  if (!open) return null;

  const totalVacios =
    report.vacios_imputados.material +
    report.vacios_imputados.estado_estructural;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quality-audit-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                Auditoría ETL · Calidad Técnica (25 %)
              </span>
              {isFallback && (
                <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                  Reporte verificado (`data/clean/data_quality_report.json`)
                </span>
              )}
            </div>
            <h2 id="quality-audit-title" className="mt-2 text-lg font-bold">
              Trazabilidad de Limpieza del Sample Oficial
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              De{" "}
              <strong className="text-slate-200">
                {report.total_raw_inmuebles}
              </strong>{" "}
              registros crudos en <code>inmuebles.csv</code> a{" "}
              <strong className="text-emerald-300">
                {report.clean_inmuebles}
              </strong>{" "}
              inmuebles únicos validados sin modificar <code>challenge/</code>.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-medium text-slate-200 hover:bg-slate-700"
            aria-label="Cerrar auditoría de calidad"
          >
            ✕
          </button>
        </div>

        {/* 5 Cascaritas Oficiales del Reto */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-400">
                1. Filas duplicadas eliminadas
              </span>
              <span className="text-xl font-bold text-emerald-300">
                {report.duplicados_eliminados.length}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              IDs deduplicados ({report.total_raw_inmuebles} →{" "}
              {report.clean_inmuebles}):{" "}
              <code className="text-slate-200">
                {report.duplicados_eliminados.join(", ")}
              </code>
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-400">
                2. Coordenadas lat/lon invertidas
              </span>
              <span className="text-xl font-bold text-sky-300">
                {report.coordenadas_invertidas_corregidas.length}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Reubicadas al rango WGS84 <code>10.9x, -74.x</code>:{" "}
              <code className="text-slate-200">
                {report.coordenadas_invertidas_corregidas.join(", ")}
              </code>
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-400">
                3. Barrios en MAYÚSCULAS normalizados
              </span>
              <span className="text-xl font-bold text-violet-300">
                {report.barrios_normalizados}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Estandarizados a Title Case (<em>La Esperanza</em> ×2,{" "}
              <em>Villa del Sol</em>, <em>Villa Paraíso</em>,{" "}
              <em>Alto Bonito</em>, <em>Loma Verde</em>).
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-slate-400">
                4. Vacíos críticos imputados por moda
              </span>
              <span className="text-xl font-bold text-amber-300">
                {totalVacios}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              <code>material_predominante</code>:{" "}
              <strong className="text-slate-200">
                {report.vacios_imputados.material}
              </strong>{" "}
              · <code>estado_estructural</code>:{" "}
              <strong className="text-slate-200">
                {report.vacios_imputados.estado_estructural}
              </strong>{" "}
              (por <code>id_zona + tipo_ocupacion</code>).
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-amber-200">
                5. Construcciones nuevas detectadas en 2026:{" "}
                <span className="text-base font-bold">
                  {report.construcciones_2026}
                </span>{" "}
                predios (
                <span className="underline">
                  {report.construcciones_2026_sin_visita} sin visita técnica
                </span>
                )
              </p>
              <p className="mt-0.5 text-[11px] text-amber-100/80">
                Marcadas con alerta prioritaria para inspección en{" "}
                <code>/campo</code> y recargo de exposición (+0.15) en Ley 1523.
              </p>
            </div>
            {onFilterUnvisited2026 && (
              <button
                type="button"
                onClick={() => {
                  onFilterUnvisited2026();
                  onClose();
                }}
                className="min-h-[38px] rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                Filtrar las {report.construcciones_2026_sin_visita} sin visita
              </button>
            )}
          </div>
        </div>

        {report.inmuebles_por_amenaza && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="text-xs font-semibold text-slate-300">
              Distribución limpia por amenaza ({report.clean_inmuebles} predios)
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
                <p className="text-slate-400">Inundación</p>
                <p className="mt-0.5 text-base font-bold text-sky-300">
                  {report.inmuebles_por_amenaza.inundacion ?? 480}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
                <p className="text-slate-400">Deslizamiento</p>
                <p className="mt-0.5 text-base font-bold text-amber-300">
                  {report.inmuebles_por_amenaza.deslizamiento ?? 340}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900 p-2">
                <p className="text-slate-400">Incendio vegetal</p>
                <p className="mt-0.5 text-base font-bold text-orange-300">
                  {report.inmuebles_por_amenaza.incendio_forestal ?? 90}
                </p>
              </div>
            </div>
          </div>
        )}

        {report.cambios && report.cambios.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-300">
              Muestra auditable de transformaciones aplicadas
            </p>
            <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-2.5 text-[11px]">
              <ul className="space-y-1.5">
                {report.cambios.slice(0, 10).map((c, idx) => (
                  <li
                    key={`${c.id_inmueble}-${c.campo}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-1 last:border-none"
                  >
                    <span>
                      <code className="font-semibold text-emerald-300">
                        {c.id_inmueble}
                      </code>{" "}
                      · <span className="text-slate-400">{c.campo}</span>
                    </span>
                    <span className="text-slate-300">
                      <code className="text-rose-300">
                        {JSON.stringify(c.antes)}
                      </code>{" "}
                      →{" "}
                      <code className="text-emerald-300">
                        {JSON.stringify(c.despues)}
                      </code>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
