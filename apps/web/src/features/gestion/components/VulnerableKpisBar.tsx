import type {
  MitigationSimulationResult,
  SimulationMode,
  VulnerableKpisSummary,
} from "../planTypes";

export interface VulnerableKpisBarProps {
  baseline: VulnerableKpisSummary;
  simulationMode: SimulationMode;
  simulationResult: MitigationSimulationResult | null;
  sourceLabel?: string;
  isFallback?: boolean;
  lastUpdatedAt?: string | null;
}

export function VulnerableKpisBar({
  baseline,
  simulationMode,
  simulationResult,
  sourceLabel,
  isFallback = false,
  lastUpdatedAt,
}: VulnerableKpisBarProps) {
  const isSimulated = simulationMode !== "baseline" && simulationResult != null;

  const criticos = isSimulated
    ? simulationResult.despues.criticos
    : baseline.por_nivel.CRITICO.inmuebles;
  const altos = isSimulated
    ? simulationResult.despues.altos
    : baseline.por_nivel.ALTO.inmuebles;
  const moderados = isSimulated
    ? simulationResult.despues.moderados
    : baseline.por_nivel.MODERADO.inmuebles;
  const bajos = isSimulated
    ? simulationResult.despues.bajos
    : baseline.por_nivel.BAJO.inmuebles;

  const personasCritico = isSimulated
    ? simulationResult.despues.personas_critico
    : baseline.por_nivel.CRITICO.personas;
  const menores5Critico = isSimulated
    ? simulationResult.despues.menores_5_critico
    : baseline.por_nivel.CRITICO.menores_5;
  const adultosCritico = isSimulated
    ? simulationResult.despues.adultos_mayores_critico
    : baseline.por_nivel.CRITICO.adultos_mayores;
  const discapacidadCritico = isSimulated
    ? simulationResult.despues.discapacidad_critico
    : baseline.por_nivel.CRITICO.personas_discapacidad;

  return (
    <section
      aria-label="Indicadores obligatorios de riesgo y población vulnerable crítica"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            KPIs Territoriales y Población Vulnerable en Riesgo Crítico
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
            {baseline.total_inmuebles} inmuebles ·{" "}
            {baseline.total_hogares.toLocaleString("es-CO")} hogares ·{" "}
            {baseline.total_personas.toLocaleString("es-CO")} personas
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
              isFallback
                ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {sourceLabel ?? (isFallback ? "Modo respaldo local" : "PostgreSQL en vivo")}
            {lastUpdatedAt ? ` · ${lastUpdatedAt}` : ""}
          </span>
        </div>

        {isSimulated && (
          <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
            Simulación activa: −{simulationResult.inmuebles_criticos_bajan_nivel}{" "}
            inmuebles críticos / −{simulationResult.personas_salen_de_critico}{" "}
            personas en crítico
          </span>
        )}
      </div>

      {/* Tarjetas por nivel de riesgo + Grupos vulnerables priorizados (25 % Impacto) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-red-300">
            CRÍTICO (85–100)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-red-200">
            {criticos}
            {isSimulated && (
              <span className="ml-1.5 text-xs font-normal text-red-300/80 line-through">
                {baseline.por_nivel.CRITICO.inmuebles}
              </span>
            )}
          </p>
          <p className="text-[11px] text-red-200/80">
            {personasCritico} personas expuestas
          </p>
        </div>

        <div className="rounded-xl border border-orange-500/35 bg-orange-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-orange-300">
            ALTO (70–84)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-orange-200">
            {altos}
            {isSimulated && (
              <span className="ml-1.5 text-xs font-normal text-orange-300/80 line-through">
                {baseline.por_nivel.ALTO.inmuebles}
              </span>
            )}
          </p>
          <p className="text-[11px] text-orange-200/80">
            Base: {baseline.por_nivel.ALTO.personas} pers.
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-amber-300">
            MODERADO (40–69)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-amber-200">
            {moderados}
          </p>
          <p className="text-[11px] text-amber-200/80">
            Base: {baseline.por_nivel.MODERADO.personas.toLocaleString("es-CO")}{" "}
            pers.
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-emerald-300">
            BAJO (0–39)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-emerald-200">
            {bajos}
          </p>
          <p className="text-[11px] text-emerald-200/80">
            Base: {baseline.por_nivel.BAJO.personas.toLocaleString("es-CO")}{" "}
            pers.
          </p>
        </div>

        {/* 3 Grupos Vulnerables Obligatorios en Riesgo Crítico */}
        <div className="rounded-xl border border-violet-500/35 bg-violet-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-violet-300">
            Menores &lt;5a (Crítico)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-violet-100">
            {menores5Critico}
            {isSimulated && (
              <span className="ml-1.5 text-xs font-semibold text-emerald-300">
                (−{simulationResult.menores_5_protegidos})
              </span>
            )}
          </p>
          <p className="text-[11px] text-violet-200/80">
            Base crítica: {baseline.por_nivel.CRITICO.menores_5} niños
          </p>
        </div>

        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-sky-300">
            Adultos 60+ (Crítico)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-sky-100">
            {adultosCritico}
            {isSimulated && (
              <span className="ml-1.5 text-xs font-semibold text-emerald-300">
                (−{simulationResult.adultos_mayores_protegidos})
              </span>
            )}
          </p>
          <p className="text-[11px] text-sky-200/80">
            Base crítica: {baseline.por_nivel.CRITICO.adultos_mayores} mayores
          </p>
        </div>

        <div className="rounded-xl border border-teal-500/35 bg-teal-500/10 p-2.5 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-semibold text-teal-300">
            Discapacidad (Crítico)
          </p>
          <p className="mt-0.5 text-xl font-extrabold text-teal-100">
            {discapacidadCritico}
            {isSimulated && (
              <span className="ml-1.5 text-xs font-semibold text-emerald-300">
                (−{simulationResult.discapacidad_protegidos})
              </span>
            )}
          </p>
          <p className="text-[11px] text-teal-200/80">
            Base crítica: {baseline.por_nivel.CRITICO.personas_discapacidad}{" "}
            pers.
          </p>
        </div>
      </div>
    </section>
  );
}
