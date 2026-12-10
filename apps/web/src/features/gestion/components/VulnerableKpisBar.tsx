import type {
  MitigationSimulationResult,
  SimulationMode,
  VulnerableKpisSummary,
} from "../planTypes";

interface VulnerableKpisBarProps {
  baseline: VulnerableKpisSummary;
  simulationMode: SimulationMode;
  simulationResult: MitigationSimulationResult | null;
  isFallback?: boolean;
  lastUpdatedAt?: string | null;
}

const riskIndicators = [
  { level: "CRITICO", key: "criticos", label: "Crítico", dot: "bg-red-600" },
  { level: "ALTO", key: "altos", label: "Alto", dot: "bg-orange-500" },
  { level: "MODERADO", key: "moderados", label: "Moderado", dot: "bg-[#FACC15]" },
  { level: "BAJO", key: "bajos", label: "Bajo", dot: "bg-emerald-600" },
] as const;

export function VulnerableKpisBar({
  baseline,
  simulationMode,
  simulationResult,
  isFallback = false,
  lastUpdatedAt,
}: VulnerableKpisBarProps) {
  const result = simulationMode === "baseline" ? null : simulationResult;
  const baselineVulnerable = baseline.por_nivel.CRITICO.personas_vulnerables;
  const indicators = [
    ...riskIndicators.map(({ level, key, label, dot }) => ({
      label,
      dot,
      value: result?.despues[key] ?? baseline.por_nivel[level].inmuebles,
      previous: baseline.por_nivel[level].inmuebles,
      detail: undefined,
    })),
    {
      label: "Población vulnerable crítica",
      dot: "bg-indigo-600",
      value: result?.despues.personas_vulnerables_critico ?? baselineVulnerable,
      previous: baselineVulnerable,
      detail: "Personas en riesgo crítico (dato agregado · Ley 1581)",
    },
  ];

  return (
    <section aria-labelledby="risk-indicators-heading" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2">
        <div>
          <h2 id="risk-indicators-heading" className="text-sm font-bold">Indicadores territoriales</h2>
          <p className="text-xs text-slate-600">
            {baseline.total_inmuebles} inmuebles · {baseline.total_hogares.toLocaleString("es-CO")} hogares · {baseline.total_personas.toLocaleString("es-CO")} personas
          </p>
        </div>
        {lastUpdatedAt && (
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isFallback ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>
            {isFallback ? "Datos de respaldo" : "Datos actualizados"} · {lastUpdatedAt}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <dl aria-live="polite" className="grid min-w-[34rem] grid-cols-5 divide-x divide-slate-200/80">
          {indicators.map(({ label, dot, value, previous, detail }) => (
            <div key={label} className="min-w-0 px-4 py-2.5">
              <dt className="flex items-baseline gap-2 text-xs font-semibold text-slate-700">
                <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
                {label}
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                {value}
                {result && value !== previous && (
                  <span className="ml-2 text-xs font-medium text-slate-600">Antes {previous}</span>
                )}
              </dd>
              {detail && <dd className="sr-only">{detail}</dd>}
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
