import { useEffect, useRef } from "react";
import { VisitHistoryPanel } from '../../campo/VisitHistoryPanel';
import {
  formatThreatLabel,
  getMeasureBadgeClasses,
  getRiskBadgeClasses,
  type InmuebleDetalleDto,
  type InmueblePriorizadoDto,
  type RiskComponent,
} from "../types";

export interface InmuebleDetailSheetProps {
  inmueble: InmueblePriorizadoDto;
  detail: InmuebleDetalleDto | null;
  loadingDetail: boolean;
  downloadingCsv: boolean;
  onClose: () => void;
  onDownloadCsv: () => void;
}

const COMPONENT_LABELS: Record<
  RiskComponent,
  { label: string; badgeClass: string }
> = {
  amenaza: {
    label: "Amenaza",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
  vuln_fisica: {
    label: "Vuln. Física",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  vuln_social: {
    label: "Vuln. Social",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
  },
  exposicion: {
    label: "Exposición",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
};

export function InmuebleDetailSheet({
  inmueble,
  detail,
  loadingDetail,
  downloadingCsv,
  onClose,
  onDownloadCsv,
}: InmuebleDetailSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const record = detail ?? inmueble;
  const pctAmenaza = Math.round(record.score_amenaza * 100);
  const pctFisica = Math.round(record.vuln_fisica * 100);
  const pctSocial = Math.round(record.vuln_social * 100);
  const imputacionesEntries = detail
    ? Object.entries(detail.imputaciones ?? {})
    : [];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="inmueble-detail-heading"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-lg overflow-y-auto overscroll-contain border-l border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/40 sm:rounded-l-2xl sm:p-6"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div>
          <h2 id="inmueble-detail-heading" className="mb-3 text-base font-bold">
            Explicabilidad por Predio (0–100)
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800">
              Prioridad #{record.posicion_priorizacion}
            </span>
            <h3 className="font-mono text-base font-bold">
              {record.id_inmueble}
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getRiskBadgeClasses(
                record.nivel_riesgo,
              )}`}
            >
              {record.puntaje_riesgo}/100 · {record.nivel_riesgo}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700">
            {record.direccion_aprox} · <strong>{record.barrio}</strong> (
            {record.id_zona})
          </p>
          <p className="text-[11px] text-slate-600">
            {record.localidad} · Amenaza por{" "}
            {formatThreatLabel(record.tipo_amenaza)} (sitio:{" "}
            {record.nivel_amenaza})
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Cerrar detalle del inmueble"
          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-300 bg-slate-100 px-2.5 text-sm text-slate-800 hover:bg-slate-100"
        >
          ×
        </button>
      </div>

      {/* Fórmula Multiplicativa Ley 1523 */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Desglose Multiplicativo Ley 1523
          </span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getMeasureBadgeClasses(
              record.medida_recomendada,
            )}`}
          >
            Medida: {record.medida_recomendada}
          </span>
        </div>
        <p className="mt-1 font-mono text-[11px] text-slate-600">
          R = A({record.score_amenaza.toFixed(2)}) × [0.55·VF(
          {record.vuln_fisica.toFixed(2)}) + 0.45·VS(
          {record.vuln_social.toFixed(2)})] × E(
          {record.exposicion_factor.toFixed(2)})
        </p>

        <div className="mt-3 space-y-2.5 text-xs">
          <div>
            <div className="flex justify-between text-slate-700">
              <span>Amenaza del sitio (A)</span>
              <span className="font-mono font-semibold text-rose-800">
                {pctAmenaza}% ({record.score_amenaza.toFixed(2)})
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-rose-500"
                style={{ width: `${Math.min(100, pctAmenaza)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-slate-700">
              <span>Vulnerabilidad Física (VF · peso 0.55)</span>
              <span className="font-mono font-semibold text-amber-800">
                {pctFisica}% ({record.vuln_fisica.toFixed(2)})
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-amber-500"
                style={{ width: `${Math.min(100, pctFisica)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-slate-700">
              <span>Vulnerabilidad Social (VS · peso 0.45)</span>
              <span className="font-mono font-semibold text-violet-800">
                {pctSocial}% ({record.vuln_social.toFixed(2)})
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: `${Math.min(100, pctSocial)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-slate-700">
            <span>Factor de Exposición (E · 0.60–1.35)</span>
            <span className="font-mono font-semibold text-sky-800">
              ×{record.exposicion_factor.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Factores Explicativos Exactos */}
      <div className="mt-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
          ¿Por qué obtuvo {record.puntaje_riesgo}/100? (Factores observables)
        </h4>
        {record.factores_explicativos.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600">
            Sin factores críticos adicionales sobre la línea base de zona.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {record.factores_explicativos.map((f, idx) => {
              const meta =
                COMPONENT_LABELS[f.componente] ?? COMPONENT_LABELS.amenaza;
              return (
                <li
                  key={`${f.factor}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span
                      className={`mr-2 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-slate-800">{f.factor}</span>
                  </div>
                  <span className="shrink-0 font-mono font-bold text-rose-800">
                    {f.impacto}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Ficha física y social resumida (sin PII de hogares individuales) */}
      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <p className="text-[11px] text-slate-600">Construcción</p>
          <p className="mt-0.5 font-medium text-slate-800">
            {record.material_predominante} · {record.estado_estructural}
          </p>
          <p className="text-[11px] text-slate-600">
            {record.num_pisos} piso(s) · {record.area_construida_m2} m² ·{" "}
            {record.tipo_ocupacion}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <p className="text-[11px] text-slate-600">Exposición Social</p>
          <p className="mt-0.5 font-medium text-slate-800">
            {record.num_personas} personas · {record.num_hogares} hogar(es)
          </p>
          <p className="text-[11px] text-slate-600">
            {record.personas_vulnerables} personas vulnerables
          </p>
        </div>
      </div>

      {loadingDetail ? (
        <p className="mt-3 text-[11px] text-slate-600">
          Cargando atributos físicos detallados...
        </p>
      ) : (
        detail && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {detail.distancia_cauce_m != null && (
                <span>
                  Dist. cauce: <strong>{detail.distancia_cauce_m} m</strong>
                </span>
              )}
              {detail.pendiente_terreno_pct != null && (
                <span>
                  Pendiente: <strong>{detail.pendiente_terreno_pct}%</strong>
                </span>
              )}
              {detail.distancia_vegetacion_m != null && (
                <span>
                  Dist. vegetación:{" "}
                  <strong>{detail.distancia_vegetacion_m} m</strong>
                </span>
              )}
              <span>
                Alcantarillado:{" "}
                <strong>{detail.tiene_alcantarillado ? "Sí" : "No"}</strong>
              </span>
              <span>
                Eventos previos: <strong>{detail.eventos_previos}</strong>
              </span>
              <span>
                Última visita:{" "}
                <strong>
                  {detail.fecha_ultima_visita ?? "Sin visita técnica"}
                </strong>
              </span>
            </div>
            {imputacionesEntries.length > 0 && (
              <p className="mt-1.5 text-amber-800">
                Datos estimados:{" "}
                {imputacionesEntries
                  .map(([k, v]) => `${k} (${v})`)
                  .join(", ")}
              </p>
            )}
          </div>
        )
      )}

      <VisitHistoryPanel scope="gestion" inmuebleId={inmueble.id_inmueble} />

      <div className="mt-4 pt-1">
        <button
          type="button"
          disabled={downloadingCsv}
          onClick={onDownloadCsv}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          {downloadingCsv
            ? "Exportando…"
            : "Exportar CSV"}
        </button>
      </div>
    </dialog>
  );
}
