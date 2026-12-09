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
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
            Viabilidad Financiera (Bonus +15 % Viabilidad Pública)
          </span>
          <h3 className="mt-0.5 text-sm font-bold text-slate-100">
            Comparativa COP: Mitigar vs. Reubicar — {activeTitle}
          </h3>
        </div>
        <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
          Fuente: costos_referencia.csv
        </span>
      </div>

      <div className="mt-3 space-y-3 text-xs">
        <div>
          <div className="flex justify-between text-slate-300">
            <span>Escenario A · Solo Obras de Mitigación</span>
            <strong className="font-mono text-sky-300">
              {formatCopCurrency(mitigarCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-500"
              style={{
                width: `${Math.min(100, Math.round((mitigarCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-slate-300">
            <span>
              Escenario B · Reubicación VIP/VIS Masiva ($135M / vivienda)
            </span>
            <strong className="font-mono text-rose-300">
              {formatCopCurrency(reubicarCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-rose-500"
              style={{
                width: `${Math.min(100, Math.round((reubicarCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-slate-100">
            <span className="font-semibold text-emerald-300">
              Plan Recomendado Ley 1523 (Combinación óptima por zona)
            </span>
            <strong className="font-mono text-emerald-300">
              {formatCopCurrency(planCop)}
            </strong>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-400"
              style={{
                width: `${Math.min(100, Math.round((planCop / maxBar) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>

      <p className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300">
        {savingsVsFullRelocation > 0 ? (
          <>
            El plan escalonado ahorra{" "}
            <strong className="text-emerald-300">
              {formatCopCurrency(savingsVsFullRelocation)}
            </strong>{" "}
            frente a la reubicación masiva, reservando VIP/VIS ($135M) solo
            donde la obra física no garantiza habitabilidad segura.
          </>
        ) : (
          <>
            Combina reubicación definitiva de críticos extremos con mitigación
            estructural sobre viviendas de riesgo alto para eliminar riesgo
            residual.
          </>
        )}
      </p>

      <details className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 p-2.5 text-[11px] text-slate-400">
        <summary className="cursor-pointer font-semibold text-slate-300">
          Ver catálogo oficial de costos unitarios (8 rubros)
        </summary>
        <ul className="mt-2 space-y-1">
          {VERIFIED_REFERENCE_COSTS.map((c) => (
            <li
              key={c.intervencion}
              className="flex items-center justify-between gap-2 border-b border-slate-900 pb-1 last:border-none"
            >
              <span>
                {c.intervencion}{" "}
                <span className="text-slate-500">({c.unidad})</span>
              </span>
              <span className="font-mono text-slate-200">
                ${c.costo_referencia_cop.toLocaleString("es-CO")}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
