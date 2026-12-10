import type { Map25DBaseStyle, Map25DMode } from "./types";

interface MapLegendProps {
  mode: Map25DMode;
  baseStyle: Map25DBaseStyle;
  onChangeBaseStyle: (style: Map25DBaseStyle) => void;
  showVegetation: boolean;
  onToggleVegetation: () => void;
  isolateSingleZone: boolean;
  onToggleIsolateZone: () => void;
  focusedZonaId: string | null;
  layersMenuOpen: boolean;
  isOfflineFallback?: boolean;
}

const LEGEND_PILLS = [
  { label: "Alto (Rojo)", color: "#ef4444" },
  { label: "Medio (Naranja)", color: "#f97316" },
  { label: "Bajo (Amarillo)", color: "#eab308" },
] as const;

export function MapLegend({
  mode,
  baseStyle,
  onChangeBaseStyle,
  showVegetation,
  onToggleVegetation,
  isolateSingleZone,
  onToggleIsolateZone,
  focusedZonaId,
  layersMenuOpen,
  isOfflineFallback = false,
}: MapLegendProps) {
  return (
    <>
      {/* Drawer compacto de capas al pulsar el botón Layers en la columna derecha */}
      {layersMenuOpen && (
        <div className="animate-gentle-enter pointer-events-auto absolute right-14 top-3 z-20 w-56 rounded-2xl border border-navy-100 bg-white/95 p-3 text-xs text-navy-600 shadow-xl backdrop-blur-md">
          <p className="font-display text-xs font-bold text-navy-600">
            Capas y Escena Urbana
          </p>

          <div className="mt-2 flex gap-1">
            <button
              type="button"
              onClick={() => onChangeBaseStyle("liberty")}
              className={`min-h-[32px] flex-1 rounded-xl px-2 text-[11px] font-semibold transition ${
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
              className={`min-h-[32px] flex-1 rounded-xl px-2 text-[11px] font-semibold transition ${
                baseStyle === "satellite"
                  ? "bg-navy-600 text-white"
                  : "bg-navy-50 text-ink-soft hover:bg-navy-100"
              }`}
            >
              Satelital
            </button>
          </div>

          <div className="mt-2 space-y-1.5 border-t border-navy-100 pt-2">
            <button
              type="button"
              onClick={onToggleVegetation}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Parques y árboles 2.5D</span>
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
              onClick={onToggleIsolateZone}
              className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-[11px] font-semibold transition hover:bg-navy-50"
            >
              <span>Solo zona visible</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  isolateSingleZone
                    ? "bg-navy-600 text-yellow-400"
                    : "bg-navy-50 text-ink-muted"
                }`}
              >
                {isolateSingleZone ? focusedZonaId ?? "Foco" : "Todas"}
              </span>
            </button>
          </div>

          {isOfflineFallback && (
            <p className="mt-2 rounded-lg bg-yellow-50 px-2 py-1 text-[10px] font-medium text-yellow-700">
              Modo offline activo
            </p>
          )}
        </div>
      )}

      {/* Leyenda pill centrada inferior (idéntica al mockup Centro de Gestión del Riesgo) */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex max-w-[92%] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-navy-100 bg-white/95 px-4 py-1.5 text-[11px] font-medium text-navy-600 shadow-md backdrop-blur-md">
        <span className="font-semibold text-navy-600">
          {mode === "consulta" ? "Riesgo Zonal (Ley 1581):" : "Riesgo (Ley 1523):"}
        </span>
        {LEGEND_PILLS.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
          </span>
        ))}
        <span className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
          <span className="h-0.5 w-3.5 rounded-full bg-red-500" />
          <span>Línea crítica</span>
        </span>
        {mode !== "consulta" && (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-0.5 w-3.5 rounded-full bg-[#22d3ee]" />
            <span>Arroyo oficial</span>
          </span>
        )}
      </div>
    </>
  );
}
