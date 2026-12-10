import { formatCopCurrency, VERIFIED_REFERENCE_COSTS } from "../planApi";
import type { ZonePreventionPlan } from "../planTypes";

export interface CostComparisonCardProps {
  zones: ZonePreventionPlan[];
  focusedZone: ZonePreventionPlan | null;
}

export function CostComparisonCard({
  zones,
  focusedZone,
}: CostComparisonCardProps) {
  const totalMitigar = zones.reduce((acc, z) => acc + z.costo_mitigar_cop, 0);
  const totalReubicar = zones.reduce((acc, z) => acc + z.costo_reubicar_cop, 0);
  const totalHybridPlan = zones.reduce(
    (acc, z) => acc + z.costo_plan_recomendado_cop,
    0,
  );

  const activeTitle = focusedZone
    ? `Zona ${focusedZone.id_zona} (${focusedZone.nombre_zona})`
    : "Consolidado Territorial (14 Zonas)";

  const mitigarCop = focusedZone ? focusedZone.costo_mitigar_cop : totalMitigar;
  const reubicarCop = focusedZone
    ? focusedZone.costo_reubicar_cop
    : totalReubicar;
  const planCop = focusedZone
    ? focusedZone.costo_plan_recomendado_cop
    : totalHybridPlan;

  const maxBar = Math.max(1, mitigarCop, reubicarCop, planCop);
  const savingsVsFullRelocation = reubicarCop - planCop;

  return (
    <section
      aria-label="Comparativa financiera Mitigar vs. Reubicar"
      className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Análisis costo-beneficio (Mitigar vs. Reubicar)
          </h3>
          <p className="mt-1 text-xs text-slate-600">{activeTitle}</p>
        </div>
        <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700">
          Costos de referencia
        </span>
      </div>

      <div className="mt-3 space-y-3 text-xs">
        <div>
          <div className="flex justify-between gap-2 text-slate-700">
            <span>Obras de mitigación</span>
            <strong className="font-mono text-sky-800">
              {formatCopCurrency(mitigarCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-sky-500"
              style={{
                width: `${Math.min(100, Math.round((mitigarCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between gap-2 text-slate-700">
            <span>
              Reubicación de viviendas
            </span>
            <strong className="font-mono text-rose-800">
              {formatCopCurrency(reubicarCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-rose-500"
              style={{
                width: `${Math.min(100, Math.round((reubicarCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between gap-2 text-slate-900">
            <span className="font-semibold text-emerald-800">
              Plan recomendado
            </span>
            <strong className="font-mono text-emerald-800">
              {formatCopCurrency(planCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-400"
              style={{
                width: `${Math.min(100, Math.round((planCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>

      <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700">
        {savingsVsFullRelocation > 0 ? (
          <>
            El plan escalonado ahorra{" "}
            <strong className="text-emerald-800">
              {formatCopCurrency(savingsVsFullRelocation)}
            </strong>{" "}
            frente a reubicar todas las viviendas evaluadas. El plan reserva la reubicación para los casos en que las obras no ofrecen condiciones seguras.
          </>
        ) : (
          <>
            El plan combina reubicación y obras de mitigación según el riesgo de cada vivienda.
          </>
        )}
      </p>

      <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
        <summary className="cursor-pointer font-semibold text-slate-700">
          Ver costos de referencia por medida
        </summary>
        <ul className="mt-2 space-y-1">
          {VERIFIED_REFERENCE_COSTS.map((c) => (
            <li
              key={c.intervencion}
              className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1 last:border-none"
            >
              <span>
                {c.intervencion}{" "}
                <span className="text-slate-500">({c.unidad})</span>
              </span>
              <span className="font-mono text-slate-800">
                ${c.costo_referencia_cop.toLocaleString("es-CO")}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
