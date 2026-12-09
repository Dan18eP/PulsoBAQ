import {
  formatThreatLabel,
  type InmueblePriorizadoDto,
  type OpenDataLayerOption,
  type RiskLevel,
} from "../types";

/**
 * Interfaz de props lista para conectar `<Map25D />` de `apps/web/src/components/map/` (HU-18 · #19)
 * sin colisiones entre ramas. Mientras HU-18 aterriza en `develop`, provee un visor espacial
 * interactivo WGS84 de los inmuebles filtrados y las 14 zonas de amenaza.
 */
export interface GestionMap25DProps {
  items: InmueblePriorizadoDto[];
  selectedId: string | null;
  onSelectInmueble: (inmueble: InmueblePriorizadoDto) => void;
  activeThreatFilter: string;
  openDataEnabled: boolean;
  openDataLayers: OpenDataLayerOption[];
}

const RISK_DOT_COLOR: Record<RiskLevel, string> = {
  CRITICO: "#ef4444",
  ALTO: "#f97316",
  MODERADO: "#eab308",
  BAJO: "#22c55e",
};

export function Map25D({
  items,
  selectedId,
  onSelectInmueble,
  activeThreatFilter,
  openDataEnabled,
  openDataLayers,
}: GestionMap25DProps) {
  // Bounding box seguro para Barranquilla / sample oficial WGS84
  const lats = items.map((i) => i.latitud);
  const lngs = items.map((i) => i.longitud);
  const minLat = lats.length > 0 ? Math.min(...lats) - 0.004 : 10.935;
  const maxLat = lats.length > 0 ? Math.max(...lats) + 0.004 : 11.01;
  const minLng = lngs.length > 0 ? Math.min(...lngs) - 0.004 : -74.84;
  const maxLng = lngs.length > 0 ? Math.max(...lngs) + 0.004 : -74.76;

  const latSpan = Math.max(0.005, maxLat - minLat);
  const lngSpan = Math.max(0.005, maxLng - minLng);

  const counts = {
    CRITICO: items.filter((i) => i.nivel_riesgo === "CRITICO").length,
    ALTO: items.filter((i) => i.nivel_riesgo === "ALTO").length,
    MODERADO: items.filter((i) => i.nivel_riesgo === "MODERADO").length,
    BAJO: items.filter((i) => i.nivel_riesgo === "BAJO").length,
  };

  const activeZones = Array.from(new Set(items.map((i) => i.id_zona))).sort();
  const activeOpenLayers = openDataLayers.filter((l) => l.enabled);

  return (
    <section
      aria-label="Visor territorial 2.5D de zonas de amenaza e inmuebles"
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg"
    >
      {/* Cabecera del Slot Map25D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Gemelo Territorial 2.5D · Zonas de Amenaza e Inmuebles
          </h2>
          <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
            WGS84 · {activeZones.length} zona(s) visibles
          </span>
          {activeThreatFilter && (
            <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
              Filtro: {formatThreatLabel(activeThreatFilter)}
            </span>
          )}
        </div>

        {/* Leyenda oficial 0–100 */}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-red-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            Crítico ({counts.CRITICO})
          </span>
          <span className="inline-flex items-center gap-1 text-orange-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />
            Alto ({counts.ALTO})
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Moderado ({counts.MODERADO})
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Bajo ({counts.BAJO})
          </span>
        </div>
      </div>

      {/* Lienzo espacial interactivo (Slot directo para `<SharedMap25D />` de HU-18) */}
      <div
        data-map-slot="hu-18-maplibre-25d"
        className="relative h-[320px] w-full bg-[radial-gradient(circle_at_30%_20%,rgba(16,185,129,0.08),transparent_55%),radial-gradient(circle_at_80%_75%,rgba(239,68,68,0.10),transparent_55%)] bg-slate-950 sm:h-[400px]"
      >
        <svg
          viewBox="0 0 800 420"
          className="h-full w-full"
          role="img"
          aria-label="Distribución georreferenciada de inmuebles por nivel de riesgo"
        >
          {/* Retícula cartográfica */}
          {[1, 2, 3, 4, 5, 6, 7].map((col) => (
            <line
              key={`v-${col}`}
              x1={col * 100}
              y1={0}
              x2={col * 100}
              y2={420}
              stroke="rgba(148,163,184,0.08)"
              strokeDasharray="4 4"
            />
          ))}
          {[1, 2, 3, 4].map((row) => (
            <line
              key={`h-${row}`}
              x1={0}
              y1={row * 84}
              x2={800}
              y2={row * 84}
              stroke="rgba(148,163,184,0.08)"
              strokeDasharray="4 4"
            />
          ))}

          {/* Trazo esquemático de cauces / ribera cuando la capa abierta o zonas ZI están activas */}
          <path
            d="M 90 360 Q 260 280, 430 220 T 740 70"
            fill="none"
            stroke={
              openDataEnabled
                ? "rgba(56,189,248,0.45)"
                : "rgba(56,189,248,0.18)"
            }
            strokeWidth={openDataEnabled ? 3 : 1.5}
            strokeDasharray="8 5"
          />

          {/* Inmuebles extruidos/proyectados desde coordenadas reales WGS84 */}
          {items.map((item) => {
            const x =
              48 + ((item.longitud - minLng) / lngSpan) * (800 - 96);
            const y =
              372 - ((item.latitud - minLat) / latSpan) * (420 - 96);
            const isSelected = item.id_inmueble === selectedId;
            const color = RISK_DOT_COLOR[item.nivel_riesgo] ?? "#22c55e";
            const extrusionHeight = Math.min(
              22,
              6 + item.num_pisos * 4 + Math.round(item.puntaje_riesgo / 18),
            );

            return (
              <g
                key={item.id_inmueble}
                onClick={() => onSelectInmueble(item)}
                className="cursor-pointer"
              >
                <title>
                  {`${item.id_inmueble} · ${item.barrio} (${item.id_zona}) · Riesgo ${item.puntaje_riesgo}/100 (${item.nivel_riesgo})`}
                </title>
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={14}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth={2}
                  />
                )}
                {/* Barra vertical 2.5D proporcional a pisos/riesgo */}
                <rect
                  x={x - 3.5}
                  y={y - extrusionHeight}
                  width={7}
                  height={extrusionHeight}
                  rx={1.5}
                  fill={color}
                  fillOpacity={isSelected ? 1 : 0.85}
                  stroke={isSelected ? "#ffffff" : "rgba(15,23,42,0.8)"}
                  strokeWidth={isSelected ? 1.5 : 0.8}
                />
              </g>
            );
          })}
        </svg>

        {/* Overlay inferior con estado del slot MapLibre 2.5D y capas abiertas */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
          <div className="rounded-lg border border-slate-800/90 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-xs">
            Toca cualquier predio para abrir explicabilidad `0–100` · Slot
            preparado para <code>&lt;Map25D /&gt;</code> MapLibre (HU-18)
          </div>

          {openDataEnabled && activeOpenLayers.length > 0 && (
            <div className="rounded-lg border border-sky-500/40 bg-sky-950/90 px-3 py-1.5 text-[11px] text-sky-200 backdrop-blur-xs">
              Capas abiertas activas:{" "}
              {activeOpenLayers.map((l) => l.label).join(" · ")}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
