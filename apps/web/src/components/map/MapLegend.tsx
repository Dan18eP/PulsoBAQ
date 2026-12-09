import { useState } from "react";
import { RISK_LABELS } from "./styles";
import type { Map25DBaseStyle, Map25DMode, RiskLevel } from "./types";

interface MapLegendProps {
  mode: Map25DMode;
  baseStyle: Map25DBaseStyle;
  onChangeBaseStyle: (style: Map25DBaseStyle) => void;
  isOfflineFallback?: boolean;
}

const RISK_ORDER: RiskLevel[] = ["CRITICO", "ALTO", "MODERADO", "BAJO"];

export function MapLegend({
  mode,
  baseStyle,
  onChangeBaseStyle,
  isOfflineFallback = false,
}: MapLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-10 max-w-[260px] rounded-xl border border-slate-700/80 bg-slate-900/90 text-xs text-slate-100 shadow-lg backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-semibold tracking-tight">
            {mode === "consulta"
              ? "Riesgo Zonal (Ley 1581)"
              : mode === "campo"
                ? "Terreno 2.5D · Vigía"
                : "Gemelo Digital 2.5D"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? "Expandir leyenda" : "Contraer leyenda"}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white sm:min-h-[28px] sm:min-w-[28px]"
        >
          {collapsed ? "+" : "−"}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-2.5 border-t border-slate-800 px-3 py-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {RISK_ORDER.map((level) => {
              const item = RISK_LABELS[level];
              return (
                <div key={level} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate text-[11px] text-slate-200">
                    {item.label}{" "}
                    <span className="text-slate-400">({item.range})</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-sky-400" />
              Cauce / Arroyo
            </span>
            {mode === "campo" && (
              <span className="flex items-center gap-1 text-amber-300">
                <span className="h-2 w-2 rounded-full border border-amber-300 bg-amber-400/30" />
                Obra 2026
              </span>
            )}
          </div>

          <div className="flex gap-1 border-t border-slate-800 pt-2">
            <button
              type="button"
              onClick={() => onChangeBaseStyle("liberty")}
              className={`min-h-[44px] flex-1 rounded-lg px-2 py-1 text-[11px] font-medium transition sm:min-h-[30px] ${
                baseStyle === "liberty"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50"
                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Vectorial 2.5D
            </button>
            <button
              type="button"
              onClick={() => onChangeBaseStyle("satellite")}
              className={`min-h-[44px] flex-1 rounded-lg px-2 py-1 text-[11px] font-medium transition sm:min-h-[30px] ${
                baseStyle === "satellite"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50"
                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Satelital Esri
            </button>
          </div>

          {isOfflineFallback && (
            <p className="rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-300">
              Modo offline activo (capas locales)
            </p>
          )}
        </div>
      )}
    </div>
  );
}
