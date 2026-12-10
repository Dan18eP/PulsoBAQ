import { formatCopCurrency } from "../planApi";
import type { ZonePreventionPlan } from "../planTypes";
import { formatThreatLabel, getMeasureBadgeClasses } from "../types";

export interface ZonePlanViewProps {
  zones: ZonePreventionPlan[];
  selectedZoneId: string | null;
  simulatedActiveZones: Set<string>;
  onSelectZone: (zone: ZonePreventionPlan) => void;
  onSimulateSingleZone: (idZona: string) => void;
  onFilterInmueblesByZone: (idZona: string) => void;
}

export function ZonePlanView({
  zones,
  selectedZoneId,
  simulatedActiveZones,
  onSelectZone,
  onSimulateSingleZone,
  onFilterInmueblesByZone,
}: ZonePlanViewProps) {
  return (
    <section
      aria-label="Plan de prevención priorizado para las 14 zonas"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3.5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Entregable Oficial #3 · Pregunta #1 del Jurado
          </span>
          <h2 className="mt-0.5 text-base font-bold text-slate-100">
            Plan de Prevención por Zona (#1 a #14): ¿Qué zonas atiendo primero,
            con qué medida y por qué?
          </h2>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
          {zones.length} zonas · 7 inundación · 5 deslizamiento · 2 incendio
        </span>
      </div>

      <div className="divide-y divide-slate-800">
        {zones.map((z) => {
          const isSelected = z.id_zona === selectedZoneId;
          const isSimulated = simulatedActiveZones.has(z.id_zona);
          const cheapeastIsRelocate = z.costo_reubicar_cop < z.costo_mitigar_cop;

          return (
            <article
              key={z.id_zona}
              onClick={() => onSelectZone(z)}
              className={`cursor-pointer p-4 transition ${
                isSelected
                  ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-400/50"
                  : "hover:bg-slate-800/50"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-extrabold text-emerald-300">
                      Orden #{z.orden_intervencion}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-100">
                      {z.id_zona}
                    </span>
                    <h3 className="text-sm font-bold text-slate-100">
                      {z.nombre_zona}
                    </h3>
                    <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300">
                      {formatThreatLabel(z.tipo_amenaza)}
                    </span>
                    {isSimulated && (
                      <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                        Activa en simulador
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-slate-400">
                    {z.localidad} · Barrios:{" "}
                    <span className="text-slate-300">
                      {z.barrios.join(", ")}
                    </span>{" "}
                    · Cobertura: <strong>{z.inmuebles_total} inmuebles</strong>{" "}
                    ({z.personas_total} personas)
                  </p>
                </div>

                {/* Medida principal y complementarias */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold ${getMeasureBadgeClasses(
                      z.medida_principal,
                    )}`}
                  >
                    {z.medida_principal}
                  </span>
                  {z.medidas_complementarias.map((mc) => (
                    <span
                      key={mc}
                      className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                    >
                      +{mc}
                    </span>
                  ))}
                </div>
              </div>

              {/* Meta de reducción + vulnerables + comparativa COP en rejilla compacta */}
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <p className="text-[11px] text-slate-400">
                    Impacto en Críticos y Vulnerables
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-100">
                    Críticos:{" "}
                    <span className="text-red-300">
                      {z.inmuebles_criticos_antes}
                    </span>{" "}
                    →{" "}
                    <span className="text-emerald-300">
                      {z.inmuebles_criticos_despues}
                    </span>{" "}
                    <span className="text-[11px] text-slate-400">
                      (Altos: {z.inmuebles_altos_antes})
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {z.k_anonimato_critico_suprimido
                      ? "Población vulnerable en crítico: suprimida (k < 3)"
                      : `Población vulnerable en crítico: ${z.personas_vulnerables_critico_antes ?? 0}`}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <p className="text-[11px] text-slate-400">
                    Comparativa Mitigar vs. Reubicar
                  </p>
                  <p className="mt-0.5 text-slate-200">
                    Mitigar:{" "}
                    <strong className="font-mono text-sky-300">
                      {formatCopCurrency(z.costo_mitigar_cop)}
                    </strong>
                  </p>
                  <p className="text-slate-200">
                    Reubicar:{" "}
                    <strong className="font-mono text-rose-300">
                      {formatCopCurrency(z.costo_reubicar_cop)}
                    </strong>{" "}
                    {cheapeastIsRelocate && (
                      <span className="text-[10px] text-emerald-300">
                        (más eficiente)
                      </span>
                    )}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <p className="text-[11px] text-slate-400">
                    Control Territorial y Habeas Data
                  </p>
                  <p className="mt-0.5 text-slate-200">
                    Obras 2026 sin visita:{" "}
                    <strong className="text-amber-300">
                      {z.obras_2026_sin_visita}
                    </strong>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Notificables Ley 1581:{" "}
                    <strong className="text-emerald-300">
                      {z.hogares_acepta_notificaciones}
                    </strong>{" "}
                    / {z.hogares_total} hogares
                  </p>
                </div>
              </div>

              {/* Justificación explicable ("Por qué") */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <ul className="space-y-0.5 text-xs text-slate-300">
                  {z.porque_explicable.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className="flex flex-wrap gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onSimulateSingleZone(z.id_zona)}
                    className="min-h-[34px] rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Simular {z.id_zona}
                  </button>
                  <button
                    type="button"
                    onClick={() => onFilterInmueblesByZone(z.id_zona)}
                    className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Ver {z.inmuebles_total} predios
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
