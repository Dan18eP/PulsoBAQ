import { formatCopCurrency } from "../planApi";
import {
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
        label: "Línea Base",
        subtitle: `${critCount} críticos · ${critPers} pers.`,
      },
      {
        id: "fase_48h",
        label: "Fase 1 · 48h",
        subtitle: "Vigilar + Comunicar",
      },
      {
        id: "fase_estructural",
        label: "Fase 2 · Estructural",
        subtitle: "Mitigar y reubicar",
      },
      {
        id: "plan_completo",
        label: "Plan Completo",
        subtitle: "Plan mixto por predio",
      },
      {
        id: "zonas_seleccionadas",
        label: "Zonas Seleccionadas",
        subtitle: `${selectedZones.length} zonas seleccionadas`,
      },
    ];

  return (
    <section
      aria-label="Simulador interactivo Antes vs. Después"
      className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-4"
    >
      <h2 className="text-base font-bold text-slate-900">
        Simulador de Impacto Antes vs. Después
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Compara cuántos inmuebles salen de riesgo crítico al aplicar medidas operativas, estructurales o de reubicación.
      </p>

      {/* Botonera de modos de simulación */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {modes.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeMode(m.id)}
              className={`min-h-12 rounded-xl border px-3 py-2 text-left transition ${
                active
                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500/20"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
              }`}
            >
              <div className="text-xs font-bold">{m.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-600">
                {m.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selector rápido de zonas cuando está en modo zonas_seleccionadas */}
      {mode === "zonas_seleccionadas" && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Activa o desactiva zonas específicas en el simulador:
            </span>
            <button
              type="button"
              onClick={onSelectTopCriticalZones}
              className="min-h-[32px] rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Seleccionar zonas con inmuebles críticos
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {zones.map((z) => {
              const checked = selectedZones.includes(z.id_zona);
              return (
                <button
                  key={z.id_zona}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => onToggleZone(z.id_zona)}
                  className={`min-h-[32px] rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                    checked
                      ? "border-emerald-200 bg-emerald-50 font-bold text-emerald-800"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300"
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

      {simulating && <p role="status" className="mt-3 text-xs text-slate-600">Calculando el escenario…</p>}

      {/* Resultado cuantitativo Antes vs. Después */}
      {result && mode !== "baseline" && (
        <div className="mt-3.5 grid grid-cols-1 gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
              Meta de Reducción de Críticos
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-800">
              {result.inmuebles_criticos_bajan_nivel} de {result.antes.criticos}{" "}
              <span className="text-xs font-semibold text-emerald-800">
                bajan de nivel
              </span>
            </p>
            <p className="text-xs text-slate-700">
              Críticos restantes:{" "}
              <strong>{result.despues.criticos} inmuebles</strong> · Altos:{" "}
              {result.antes.altos} → <strong>{result.despues.altos}</strong>
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-800">
              Población Vulnerable Protegida
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {result.personas_salen_de_critico}{" "}
              <span className="text-xs font-semibold text-violet-800">
                personas salen de crítico
              </span>
            </p>
            <p className="text-xs text-slate-700">
              <strong>{result.personas_vulnerables_protegidas}</strong>{" "}
              personas vulnerables protegidas
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800">
              Inversión Estimada ({result.zonas_activas.length} zonas)
            </p>
            <p className="mt-1 text-xl font-extrabold text-sky-800">
              {simulating
                ? "Calculando..."
                : formatCopCurrency(result.costo_total_plan_cop)}
            </p>
            <p className="text-xs text-slate-600">
              {result.costo_fase_48h_cop != null &&
              result.costo_fase_estructural_cop != null
                ? `48h: ${formatCopCurrency(result.costo_fase_48h_cop)} · Estructural: ${formatCopCurrency(result.costo_fase_estructural_cop)}`
                : "Estimación con costos de referencia"}
            </p>
          </div>
        </div>
      )}

      {result && mode !== "baseline" && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-800">
              {isFallback ? "Estimación de respaldo" : "Medidas aplicadas"}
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
            <span className="text-[10px] text-slate-600">
              {result.supuestos_costeo[0]}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
