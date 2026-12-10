import { formatCopCurrency } from "../planApi";
import {
  MEASURE_RESIDUAL_FACTORS,
  type MitigationSimulationResult,
  type SimulationMode,
  type VulnerableKpisSummary,
  type ZonePreventionPlan,
} from "../planTypes";

export interface RiskSimulatorPanelProps {
  mode: SimulationMode;
  selectedZones: string[];
  zones: ZonePreventionPlan[];
  baseline?: VulnerableKpisSummary;
  result: MitigationSimulationResult | null;
  simulating: boolean;
  isFallback?: boolean;
  onChangeMode: (nextMode: SimulationMode) => void;
  onToggleZone: (idZona: string) => void;
  onSelectTopCriticalZones: () => void;
}

export function RiskSimulatorPanel({
  mode,
  selectedZones,
  zones,
  baseline,
  result,
  simulating,
  isFallback = false,
  onChangeMode,
  onToggleZone,
  onSelectTopCriticalZones,
}: RiskSimulatorPanelProps) {
  const critCount = baseline?.por_nivel.CRITICO.inmuebles ?? 0;
  const critPers = baseline?.por_nivel.CRITICO.personas ?? 0;
  const modes: Array<{ id: SimulationMode; label: string; subtitle: string }> =
    [
      {
        id: "baseline",
        label: "Línea Base (Sin Plan)",
        subtitle: `${critCount} críticos · ${critPers} pers.`,
      },
      {
        id: "fase_48h",
        label: "Fase 1 · 48h Operativa",
        subtitle: "Vigilar + Comunicar",
      },
      {
        id: "fase_estructural",
        label: "Fase 2 · Estructural",
        subtitle: "Mitigar + Reubicar (E=0)",
      },
      {
        id: "plan_completo",
        label: `Plan Completo (${zones.length} Zonas)`,
        subtitle: "Plan mixto por predio",
      },
      {
        id: "zonas_seleccionadas",
        label: `Zonas Seleccionadas (${selectedZones.length})`,
        subtitle: "Por orden #1..#14",
      },
    ];

  return (
    <section
      aria-label="Simulador interactivo Antes vs. Después"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Simulador Antes vs. Después · Pregunta #2 del Jurado
          </span>
          <h2 className="mt-0.5 text-base font-bold text-slate-100">
            ¿Cuántos inmuebles críticos bajarían de nivel si se ejecuta el plan?
          </h2>
          <p className="text-xs text-slate-400">
            Recalcula la fórmula multiplicativa Ley 1523 por componente (
            <code>REUBICAR</code> aplica{" "}
            <code>factorE = {MEASURE_RESIDUAL_FACTORS.REUBICAR.factorE}</code>{" "}
            llevando la exposición a cero) y recolorea el Mapa 2.5D en vivo.
          </p>
        </div>

        {mode !== "baseline" && (
          <button
            type="button"
            onClick={() => onChangeMode("baseline")}
            className="min-h-[36px] rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Restaurar Antes (Línea Base)
          </button>
        )}
      </div>

      {/* Botonera de modos de simulación */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {modes.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMode(m.id)}
              className={`min-h-[54px] rounded-xl border px-3 py-2 text-left transition ${
                active
                  ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-100 ring-1 ring-emerald-400/40"
                  : "border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700"
              }`}
            >
              <div className="text-xs font-bold">{m.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {m.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selector rápido de zonas cuando está en modo zonas_seleccionadas */}
      {mode === "zonas_seleccionadas" && (
        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">
              Activa o desactiva zonas específicas en el simulador:
            </span>
            <button
              type="button"
              onClick={onSelectTopCriticalZones}
              className="min-h-[32px] rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              Seleccionar las 9 zonas con predios críticos (#1–#9)
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {zones.map((z) => {
              const checked = selectedZones.includes(z.id_zona);
              return (
                <button
                  key={z.id_zona}
                  type="button"
                  onClick={() => onToggleZone(z.id_zona)}
                  className={`min-h-[32px] rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                    checked
                      ? "border-emerald-400/60 bg-emerald-500/20 font-bold text-emerald-200"
                      : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  #{z.orden_intervencion} {z.id_zona} (
                  {z.inmuebles_criticos_antes} crít.)
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Resultado cuantitativo Antes vs. Después */}
      {result && mode !== "baseline" && (
        <div className="mt-3.5 grid grid-cols-1 gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
              Meta de Reducción de Críticos
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-200">
              {result.inmuebles_criticos_bajan_nivel} de {result.antes.criticos}{" "}
              <span className="text-xs font-semibold text-emerald-300">
                bajan de nivel
              </span>
            </p>
            <p className="text-xs text-slate-300">
              Críticos restantes:{" "}
              <strong>{result.despues.criticos} inmuebles</strong> · Altos:{" "}
              {result.antes.altos} → <strong>{result.despues.altos}</strong>
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-300">
              Población Vulnerable Protegida
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-100">
              {result.personas_salen_de_critico}{" "}
              <span className="text-xs font-semibold text-violet-200">
                personas salen de crítico
              </span>
            </p>
            <p className="text-xs text-slate-300">
              <strong>{result.menores_5_protegidos}</strong> menores &lt;5a ·{" "}
              <strong>{result.adultos_mayores_protegidos}</strong> adultos 60+ ·{" "}
              <strong>{result.discapacidad_protegidos}</strong> con discapacidad
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
              Inversión Estimada ({result.zonas_activas.length} zonas)
            </p>
            <p className="mt-1 text-xl font-extrabold text-sky-200">
              {simulating
                ? "Calculando..."
                : formatCopCurrency(result.costo_total_plan_cop)}
            </p>
            <p className="text-xs text-slate-400">
              {result.costo_fase_48h_cop != null &&
              result.costo_fase_estructural_cop != null
                ? `48h: ${formatCopCurrency(result.costo_fase_48h_cop)} · Estructural: ${formatCopCurrency(result.costo_fase_estructural_cop)}`
                : "Cálculo basado en catálogo costos_referencia.csv"}
            </p>
          </div>
        </div>
      )}

      {result && mode !== "baseline" && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-200">
              {isFallback ? "Simulador local sobre predios:" : "API simulación:"}
            </span>
            {result.desglose_intervenciones && (
              <span>
                REUBICAR: <strong>{result.desglose_intervenciones.REUBICAR}</strong> ·
                MITIGAR: <strong>{result.desglose_intervenciones.MITIGAR}</strong> ·
                VIGILAR: <strong>{result.desglose_intervenciones.VIGILAR}</strong> ·
                COMUNICAR: <strong>{result.desglose_intervenciones.COMUNICAR}</strong>
              </span>
            )}
          </div>
          {result.supuestos_costeo?.[0] && (
            <span className="text-[10px] text-slate-400">
              {result.supuestos_costeo[0]}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
