import type { ExpressionSpecification, FilterSpecification, StyleSpecification } from "maplibre-gl";
import type { Map25DFilters, Map25DMode, RiskLevel, SimulatorIntensity, TipoAmenaza } from "./types";

export const TERRAIN_SOURCE_ID = "terreno-mapzen";
export const DEFAULT_TERRAIN_EXAGGERATION = 2.5;

export const TERRAIN_DEM_SOURCE = {
  type: "raster-dem" as const,
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  tileSize: 256,
  encoding: "terrarium" as const,
  maxzoom: 15,
};

export function resolveTerrainSpec(options: {
  viewDimension: "2.5d" | "2d";
  showTerrain: boolean;
  isOfflineFallback: boolean;
  exaggeration?: number;
}): { source: string; exaggeration: number } | null {
  if (
    options.viewDimension !== "2.5d" ||
    !options.showTerrain ||
    options.isOfflineFallback
  ) {
    return null;
  }
  return {
    source: TERRAIN_SOURCE_ID,
    exaggeration: options.exaggeration ?? DEFAULT_TERRAIN_EXAGGERATION,
  };
}

export const SIMULATOR_INTENSITY_MULTIPLIER: Record<SimulatorIntensity, number> = {
  moderado: 0.55,
  alerta: 0.8,
  critico: 1.0,
};

/**
 * Escala de color suave -> saturado directamente sobre cada vivienda según tipo de amenaza
 * y nivel de afectación (`intensidad` en [0.15, 1.0]).
 */
export const AFFECTED_BUILDING_COLOR_EXPR: ExpressionSpecification = [
  "match",
  ["get", "tipo_amenaza"],
  "inundacion",
  [
    "interpolate",
    ["linear"],
    ["coalesce", ["get", "intensidad"], 0.4],
    0.15,
    "#dbeafe",
    0.5,
    "#60a5fa",
    0.8,
    "#2563eb",
    1.0,
    "#1e3a8a",
  ],
  "incendio_forestal",
  [
    "interpolate",
    ["linear"],
    ["coalesce", ["get", "intensidad"], 0.4],
    0.15,
    "#fed7aa",
    0.5,
    "#f87171",
    0.8,
    "#dc2626",
    1.0,
    "#991b1b",
  ],
  "deslizamiento",
  [
    "interpolate",
    ["linear"],
    ["coalesce", ["get", "intensidad"], 0.4],
    0.15,
    "#fef3c7",
    0.5,
    "#fb923c",
    0.8,
    "#c2410c",
    1.0,
    "#7c2d12",
  ],
  "#94a3b8",
];

export const BARRANQUILLA_CENTER: [number, number] = [-74.8299, 10.976];

/**
 * Límites suaves de navegación alrededor del Distrito Especial, Industrial y
 * Portuario de Barranquilla para mantener siempre el contexto territorial.
 */
export const BARRANQUILLA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-74.96, 10.86],
  [-74.71, 11.13],
];

export const MAX_VECTOR_ZOOM = 20;

/**
 * Límite máximo de zoom en vista Satelital Esri World Imagery para Barranquilla.
 * La fuente raster fija `maxzoom: 17` y MapLibre realiza overzoom nítido hasta 18.2
 * evitando solicitar teselas vacías o que la capa se apague dejando el mapa blanco.
 */
export const MAX_SATELLITE_ZOOM = 18.2;

export const DEFAULT_CAMERA = {
  center: BARRANQUILLA_CENTER,
  zoom: 14.3,
  pitch: 48,
  bearing: -15,
} as const;

export const OPENFREEMAP_LIBERTY_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export const ESRI_SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  name: "Esri World Imagery",
  sources: {
    "esri-world-imagery": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    },
  },
  layers: [
    {
      id: "esri-satellite-bg",
      type: "background",
      paint: {
        "background-color": "#0f1d2d",
      },
    },
    {
      id: "esri-satellite-base",
      type: "raster",
      source: "esri-world-imagery",
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

/**
 * Estilo offline ligero con tono botánico natural (cero zonas blancas planas)
 * y polígono del Río Magdalena para operar incluso sin conexión.
 */
export function createOfflineBarranquillaStyle(isDark: boolean): StyleSpecification {
  return {
    version: 8,
    name: "PulsoBQ Offline Barranquilla",
    sources: {
      "offline-magdalena": {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [
                  [
                    [-74.768, 10.915],
                    [-74.73, 10.915],
                    [-74.73, 11.06],
                    [-74.768, 11.06],
                    [-74.775, 11.0],
                    [-74.768, 10.915],
                  ],
                ],
              },
              properties: {},
            },
          ],
        },
      },
    },
    layers: [
      {
        id: "offline-background",
        type: "background",
        paint: {
          "background-color": isDark ? "#0b1220" : "#eef3eb",
        },
      },
      {
        id: "offline-water-fill",
        type: "fill",
        source: "offline-magdalena",
        paint: {
          "fill-color": isDark ? "#0f172a" : "#93c5fd",
        },
      },
    ],
  };
}

export const RISK_COLORS: Record<RiskLevel, string> = {
  BAJO: "#22c55e",
  MODERADO: "#eab308",
  ALTO: "#f97316",
  CRITICO: "#ef4444",
};

export const RISK_LABELS: Record<RiskLevel, { label: string; range: string; color: string }> = {
  BAJO: { label: "Bajo", range: "0–39", color: RISK_COLORS.BAJO },
  MODERADO: { label: "Moderado", range: "40–69", color: RISK_COLORS.MODERADO },
  ALTO: { label: "Alto", range: "70–84", color: RISK_COLORS.ALTO },
  CRITICO: { label: "Crítico", range: "85–100", color: RISK_COLORS.CRITICO },
};

export const THREAT_COLORS: Record<TipoAmenaza, string> = {
  inundacion: "#ef4444",
  deslizamiento: "#f97316",
  incendio_forestal: "#eab308",
};

export function getRiskLevelFromScore(score: number): RiskLevel {
  if (score >= 85) return "CRITICO";
  if (score >= 70) return "ALTO";
  if (score >= 40) return "MODERADO";
  return "BAJO";
}

export function getRiskColorFromScore(score: number): string {
  return RISK_COLORS[getRiskLevelFromScore(score)];
}

export const EFFECTIVE_SCORE_EXPR: ExpressionSpecification = [
  "coalesce",
  ["feature-state", "puntaje_simulado"],
  ["get", "puntaje_riesgo"],
  0,
];

export const RISK_COLOR_EXPR: ExpressionSpecification = [
  "step",
  EFFECTIVE_SCORE_EXPR,
  RISK_COLORS.BAJO,
  40,
  RISK_COLORS.MODERADO,
  70,
  RISK_COLORS.ALTO,
  85,
  RISK_COLORS.CRITICO,
];

export const EXTRUSION_HEIGHT_EXPR: ExpressionSpecification = [
  "coalesce",
  ["get", "altura"],
  ["*", ["coalesce", ["get", "num_pisos"], 1], 3.2],
];

export const VEGETATION_COLOR_EXPR: ExpressionSpecification = [
  "match",
  ["get", "tono"],
  "deep",
  "#1f7d3a",
  "mid",
  "#279b48",
  "bright",
  "#4ade80",
  "#279b48",
];

export function buildZonasFilter(
  filters: Map25DFilters | undefined,
  elemento: "zona" | "cauce",
): FilterSpecification {
  const conditions: FilterSpecification[] = [["==", ["get", "elemento"], elemento]];

  if (filters?.localidad) {
    conditions.push(["==", ["get", "localidad"], filters.localidad]);
  }
  if (filters?.idZona) {
    conditions.push(["==", ["get", "id_zona"], filters.idZona]);
  }
  if (filters?.tipoAmenaza) {
    conditions.push(["==", ["get", "tipo_amenaza"], filters.tipoAmenaza]);
  }
  if (filters?.barrio) {
    conditions.push(["in", filters.barrio, ["coalesce", ["get", "barrios"], ""]]);
  }

  return conditions.length === 1
    ? conditions[0]
    : (["all", ...conditions] as FilterSpecification);
}

export function buildCriticalRedZonaFilter(
  filters: Map25DFilters | undefined,
): FilterSpecification {
  return [
    "all",
    buildZonasFilter(filters, "zona"),
    [
      "any",
      ["==", ["get", "nivel_amenaza"], "alta"],
      [">", ["coalesce", ["get", "inmuebles_criticos"], 0], 0],
    ],
  ] as FilterSpecification;
}

export function buildInmueblesFilter(
  filters: Map25DFilters | undefined,
  mode: Map25DMode,
): FilterSpecification | undefined {
  const conditions: FilterSpecification[] = [];

  if (filters?.localidad) {
    conditions.push(["==", ["get", "localidad"], filters.localidad]);
  }
  if (filters?.barrio) {
    conditions.push(["==", ["get", "barrio"], filters.barrio]);
  }
  if (filters?.idZona) {
    conditions.push(["==", ["get", "id_zona"], filters.idZona]);
  }
  if (filters?.tipoAmenaza) {
    conditions.push(["==", ["get", "tipo_amenaza"], filters.tipoAmenaza]);
  }
  if (filters?.soloObras2026SinVisita || mode === "campo") {
    if (filters?.soloObras2026SinVisita) {
      conditions.push(["==", ["get", "construccion_nueva_2026"], true]);
      conditions.push(["==", ["get", "sin_visita_tecnica"], true]);
    }
  }

  if (conditions.length === 0) return undefined;
  return conditions.length === 1
    ? conditions[0]
    : (["all", ...conditions] as FilterSpecification);
}
