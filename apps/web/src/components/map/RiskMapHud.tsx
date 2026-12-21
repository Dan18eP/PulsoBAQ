import type { Inmueble25DCollection } from "./types";

export type RiskMapScope = "zonas" | "predios" | "criticos" | "vulnerables";

export function riskMapScopeData(collection: Inmueble25DCollection | null) {
  const critical = collection?.features.filter((feature) => feature.properties.nivel_riesgo === "CRITICO") ?? [];
  const vulnerable = critical.filter((feature) => (feature.properties.personas_vulnerables ?? 0) > 0);
  return {
    critical,
    vulnerable,
    criticalPeople: critical.reduce((sum, feature) => sum + (feature.properties.num_personas ?? 0), 0),
    vulnerablePeople: vulnerable.reduce((sum, feature) => sum + (feature.properties.personas_vulnerables ?? 0), 0),
  };
}

interface RiskMapHudProps {
  scope: RiskMapScope;
  onChange: (scope: RiskMapScope) => void;
  zones: number;
  properties: number;
  critical: number;
  vulnerable: number;
  criticalPeople: number;
  loaded: boolean;
}

export function RiskMapHud({
  scope,
  onChange,
  zones,
  properties,
  critical,
  vulnerable,
  criticalPeople,
  loaded,
}: RiskMapHudProps) {
  const entries = [
    { scope: "zonas", value: zones, label: "Zonas", color: "bg-slate-900 text-white" },
    { scope: "predios", value: properties, label: "Predios", color: "bg-emerald-100 text-emerald-900" },
    { scope: "criticos", value: critical, label: "Críticos", color: "bg-red-100 text-red-900" },
    { scope: "vulnerables", value: vulnerable, label: "Vulnerables", color: "bg-amber-100 text-amber-900" },
  ] as const;
  return (
    <div role="group" aria-label="Capas de priorización" className="flex flex-wrap items-center gap-1.5">
      {entries.map((entry) => {
        const ready = entry.scope === "zonas" || loaded;
        return (
          <button
            key={entry.scope}
            type="button"
            disabled={!ready}
            aria-pressed={scope === entry.scope}
            onClick={() => onChange(entry.scope)}
            className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition disabled:opacity-60 ${scope === entry.scope ? entry.color : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            {entry.scope === "vulnerables" && ready && vulnerable > 0 && vulnerable < 3 ? "< 3" : ready ? entry.value : "—"} {entry.label}
          </button>
        );
      })}
      {loaded && scope === "vulnerables" && (
        <span className="text-xs font-medium text-slate-600">{criticalPeople} personas en riesgo crítico</span>
      )}
    </div>
  );
}
