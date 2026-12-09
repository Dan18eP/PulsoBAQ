import { useState } from "react";
import { RISK_LABELS } from "./styles";
import type { Map25DBaseStyle, Map25DMode, RiskLevel } from "./types";

interface MapLegendProps {
  mode: Map25DMode;
  baseStyle: Map25DBaseStyle;
  onChangeBaseStyle: (style: Map25DBaseStyle) => void;
  showVegetation: boolean;
  onToggleVegetation: () => void;
  isOfflineFallback?: boolean;
}

const RISK_ORDER: RiskLevel[] = ["CRITICO", "ALTO", "MODERADO", "BAJO"];

export function MapLegend({
  mode,
  baseStyle,
  onChangeBaseStyle,
  showVegetation,
  onToggleVegetation,
  isOfflineFallback = false,
}: MapLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-10 max-w-[265px] rounded-2xl border border-navy-100 bg-white/95 text-xs text-navy-600 shadow-lg backdrop-blur-md">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
          <span className="font-display font-semibold tracking-tight text-navy-600">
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
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-sm font-bold text-ink-soft transition hover:bg-navy-50 hover:text-navy-600 sm:min-h-[28px] sm:min-w-[28px]"
        >
          {collapsed ? "+" : "−"}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-2.5 border-t border-navy-100 px-3 py-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {RISK_ORDER.map((level) => {
              const item = RISK_LABELS[level];
              return (
                <div key={level} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate text-[11px] font-medium text-navy-600">
                    {item.label}{" "}
                    <span className="text-ink-muted">({item.range})</span>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-navy-100 pt-2 text-[11px] text-ink-soft">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 bg-sky-500" />
              Cauce
            </span>
            <button
              type="button"
              onClick={onToggleVegetation}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                showVegetation
                  ? "bg-green-50 text-green-700 ring-1 ring-green-200"
                  : "bg-navy-50 text-ink-muted"
              }`}
            >
              {showVegetation ? "Vegetación 2.5D: Sí" : "Vegetación: No"}
            </button>
          </div>

          <div className="flex gap-1 border-t border-navy-100 pt-2">
            <button
              type="button"
              onClick={() => onChangeBaseStyle("liberty")}
              className={`min-h-[44px] flex-1 rounded-xl px-2 py-1 text-[11px] font-semibold transition sm:min-h-[30px] ${
                baseStyle === "liberty"
                  ? "bg-navy-600 text-white shadow-sm"
                  : "bg-navy-50 text-ink-soft hover:bg-navy-100"
              }`}
            >
              Vectorial 2.5D
            </button>
            <button
              type="button"
              onClick={() => onChangeBaseStyle("satellite")}
              className={`min-h-[44px] flex-1 rounded-xl px-2 py-1 text-[11px] font-semibold transition sm:min-h-[30px] ${
                baseStyle === "satellite"
                  ? "bg-navy-600 text-white shadow-sm"
                  : "bg-navy-50 text-ink-soft hover:bg-navy-100"
              }`}
            >
              Satelital Esri
            </button>
          </div>

          {isOfflineFallback && (
            <p className="rounded-lg bg-yellow-50 px-2 py-1 text-[10px] font-medium text-yellow-700">
              Modo offline activo (capas locales)
            </p>
          )}
        </div>
      )}
    </div>
  );
}
