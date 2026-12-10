import { useEffect, useState } from "react";
import type {
  Map25DBaseStyle,
  Map25DMode,
  SimulatorIntensity,
} from "./types";

interface MapLegendProps {
  mode: Map25DMode;
  baseStyle: Map25DBaseStyle;
  onChangeBaseStyle: (style: Map25DBaseStyle) => void;
  showVegetation: boolean;
  onToggleVegetation: () => void;
  showCommons: boolean;
  onToggleCommons: () => void;
  showJurisdiction: boolean;
  onToggleJurisdiction: () => void;
  showMobility: boolean;
  onToggleMobility: () => void;
  showTerrain: boolean;
  onToggleTerrain: () => void;
  terrainExaggeration: number;
  onChangeTerrainExaggeration: (exaggeration: number) => void;
  simIntensity: SimulatorIntensity;
  onChangeSimIntensity: (intensity: SimulatorIntensity) => void;
  simPlaying: boolean;
  onToggleSimPlaying: () => void;
  isolateSingleZone: boolean;
  onToggleIsolateZone: () => void;
  focusedZonaId: string | null;
  layersMenuOpen: boolean;
  isOfflineFallback?: boolean;
  hideLegendButton?: boolean;
}

const DISASTER_LEGEND = [
  {
    label: "Inundación (Leve → Crítico)",
    gradient: "linear-gradient(90deg, #bfdbfe, #3b82f6, #1e3a8a)",
  },
  {
    label: "Incendio (Leve → Crítico)",
    gradient: "linear-gradient(90deg, #fecaca, #ef4444, #991b1b)",
  },
  {
    label: "Deslizamiento (Leve → Crítico)",
    gradient: "linear-gradient(90deg, #fde68a, #fb923c, #9a3412)",
  },
  {
    label: "Arroyo activo",
    gradient: "linear-gradient(90deg, #38bdf8, #0284c7)",
  },
] as const;

export function MapLegend({
  mode,
  baseStyle,
  onChangeBaseStyle,
  showVegetation,
  onToggleVegetation,
  showCommons,
  onToggleCommons,
  showJurisdiction,
  onToggleJurisdiction,
  showMobility,
  onToggleMobility,
  showTerrain,
  onToggleTerrain,
  terrainExaggeration,
  onChangeTerrainExaggeration,
  simIntensity,
  onChangeSimIntensity,
  simPlaying,
  onToggleSimPlaying,
  isolateSingleZone,
  onToggleIsolateZone,
  focusedZonaId,
  layersMenuOpen,
  isOfflineFallback = false,
  hideLegendButton = false,
}: MapLegendProps) {
  const [legendOpen, setLegendOpen] = useState(true);
  const [pulseHint, setPulseHint] = useState(false);

  useEffect(() => {
    const collapseTimer = setTimeout(() => {
      setLegendOpen(false);
      setPulseHint(true);
    }, 4500);
    const stopPulseTimer = setTimeout(() => {
      setPulseHint(false);
    }, 6200);
    return () => {
      clearTimeout(collapseTimer);
      clearTimeout(stopPulseTimer);
    };
  }, []);

  return (
    <>
      {layersMenuOpen && (
        <div className="animate-gentle-enter pointer-events-auto absolute right-14 top-3 z-20 w-64 rounded-2xl border border-navy-100 bg-white/95 p-3 text-xs text-navy-600 shadow-xl">
          <p className="font-display text-xs font-bold text-navy-600">
            Capas, Relieve 3D y Simulador
          </p>

          <div className="mt-2 flex gap-1">
            <button
              type="button"
              onClick={() => onChangeBaseStyle("liberty")}
              className={`min-h-[30px] flex-1 rounded-xl px-2 text-[11px] font-semibold transition ${
                baseStyle === "liberty"
                  ? "bg-navy-600 text-white"
                  : "bg-navy-50 text-ink-soft hover:bg-navy-100"
              }`}
            >
              Vectorial
            </button>
            <button
              type="button"
              onClick={() => onChangeBaseStyle("satellite")}
              className={`min-h-[30px] flex-1 rounded-xl px-2 text-[11px] font-semibold transition ${
                baseStyle === "satellite"
                  ? "bg-navy-600 text-white"
                  : "bg-navy-50 text-ink-soft hover:bg-navy-100"
              }`}
            >
              Satelital
            </button>
          </div>

          <div className="mt-2.5 space-y-1.5 border-t border-navy-100 pt-2">
            <button
              type="button"
              onClick={onToggleVegetation}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Zonas verdes 2.5D</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  showVegetation
                    ? "bg-green-100 text-green-700"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {showVegetation ? "Sí" : "No"}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleCommons}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Zonas comunes y parques</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  showCommons
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {showCommons ? "Sí" : "No"}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleJurisdiction}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Límite Distrital BAQ</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  showJurisdiction
                    ? "bg-navy-600 text-yellow-400"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {showJurisdiction ? "Sí" : "No"}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMobility}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Vehículos y peatones</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  showMobility
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {showMobility ? "Sí" : "No"}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleTerrain}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Relieve 3D (Terrarium)</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  showTerrain
                    ? "bg-sky-100 text-sky-700"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {showTerrain ? `${terrainExaggeration}×` : "No"}
              </span>
            </button>

            {showTerrain && (
              <div className="flex gap-1 px-2">
                {[1.5, 2.5, 4].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => onChangeTerrainExaggeration(ex)}
                    className={`flex-1 rounded-lg py-1 text-[10px] font-bold transition ${
                      terrainExaggeration === ex
                        ? "bg-navy-600 text-yellow-400"
                        : "bg-navy-50 text-ink-soft hover:bg-navy-100"
                    }`}
                  >
                    {ex}×
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleIsolateZone}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Solo sector en foco</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  isolateSingleZone
                    ? "bg-navy-600 text-yellow-400"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {isolateSingleZone ? focusedZonaId ?? "Foco" : "Todos"}
              </span>
            </button>
          </div>

          <div className="mt-2.5 border-t border-navy-100 pt-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-navy-600">
                Simulador de Desastre
              </span>
              <button
                type="button"
                onClick={onToggleSimPlaying}
                className="rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-bold text-navy-600 hover:bg-navy-100"
              >
                {simPlaying ? "Pausar" : "Reanudar"}
              </button>
            </div>
            <div className="mt-1.5 flex gap-1">
              {(["moderado", "alerta", "critico"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onChangeSimIntensity(lvl)}
                  className={`flex-1 rounded-lg py-1 text-[10px] font-bold capitalize transition ${
                    simIntensity === lvl
                      ? { moderado: "bg-yellow-100 text-yellow-900", alerta: "bg-orange-100 text-orange-900", critico: "bg-red-100 text-red-900" }[lvl]
                      : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {baseStyle === "satellite" && (
            <p className="mt-2 rounded-lg bg-sky-50 px-2 py-1 text-[10px] font-medium text-sky-800">
              Satelital limpio: capas 2.5D sintéticas ocultas para correlación real.
            </p>
          )}

          {isOfflineFallback && (
            <p className="mt-2 rounded-lg bg-yellow-50 px-2 py-1 text-[10px] font-medium text-yellow-700">
              Modo offline activo
            </p>
          )}
        </div>
      )}

      {!hideLegendButton && (
      <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex flex-col items-start gap-2">
        <div
          className={`origin-bottom-left rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-[11px] font-medium text-navy-600 shadow-lg transition-all duration-500 ease-in-out ${
            legendOpen
              ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
              : "pointer-events-none translate-y-2 scale-75 opacity-0"
          }`}
        >
          <p className="mb-1.5 font-bold text-navy-600">
            {mode === "consulta" ? "Simulación ilustrativa sobre edificios" : "Simulación 2.5D"}
          </p>
          <div className="flex flex-col gap-1.5">
            {DISASTER_LEGEND.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-2 whitespace-nowrap">
                <span
                  className="h-2.5 w-5 shrink-0 rounded-full"
                  style={{ background: item.gradient }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPulseHint(false);
            setLegendOpen((prev) => !prev);
          }}
          aria-label={legendOpen ? "Ocultar leyenda de colores" : "Mostrar leyenda de colores"}
          aria-expanded={legendOpen}
          className="pointer-events-auto relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-xs font-bold text-navy-600 shadow-md transition hover:bg-navy-50 active:scale-95"
        >
          {pulseHint && (
            <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/50" />
          )}
          <span className="relative">i</span>
        </button>
      </div>
      )}
    </>
  );
}
