import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  LngLatBounds,
  Popup,
  type GeoJSONSource,
  type GeoJSONSourceSpecification,
  type LayerSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  filterFeaturesInBounds,
  filterZonasForViewport,
  computeFeatureCenter,
  resolveFocusedZoneId,
  type ViewportBounds,
} from "./geoFilter";
import {
  buildRealBuildingsCollection,
  classifyRealBuildingsHazard,
  type RawRenderedBuilding,
} from "./realBuildingHazardMapper";
import { MapLegend } from "./MapLegend";
import { SAMPLE_ZONAS_MOCK } from "./sampleMock";
import {
  BARRANQUILLA_EXTERIOR_MASK_GEOJSON,
  BARRANQUILLA_JURISDICTION_GEOJSON,
  BARRANQUILLA_LOCALITIES_GEOJSON,
} from "./barranquillaJurisdiction";
import {
  AFFECTED_BUILDING_COLOR_EXPR,
  BARRANQUILLA_MAX_BOUNDS,
  buildInmueblesFilter,
  buildZonasFilter,
  computeF4MapCameraForZoom,
  createOfflineBarranquillaStyle,
  DEFAULT_CAMERA,
  DEFAULT_TERRAIN_EXAGGERATION,
  ESRI_SATELLITE_STYLE,
  EXTRUSION_HEIGHT_EXPR,
  F4_TRANSITION_START_ZOOM,
  MAX_SATELLITE_ZOOM,
  MAX_VECTOR_ZOOM,
  OPENFREEMAP_LIBERTY_STYLE,
  resolveTerrainSpec,
  RISK_COLOR_EXPR,
  TERRAIN_DEM_SOURCE,
  TERRAIN_SOURCE_ID,
} from "./styles";
import { buildThreatSimulationScene } from "./threatSimulationEngine";
import { buildUrbanCommonsGeoJson } from "./urbanCommonsGenerator";
import {
  buildMobilityState,
  MOBILITY_MIN_ZOOM,
  stepMobilityState,
  type MobilityPath,
  type MobilitySimulationState,
} from "./urbanMobilityEngine";
import type {
  Inmueble25DProperties,
  Map25DBaseStyle,
  Map25DProps,
  SimulatorIntensity,
  TipoAmenaza,
  ZonaAmenazaProperties,
} from "./types";
import { BARRANQUILLA_VEGETATION_GEOJSON } from "./vegetationGeoJson";

const ZONAS_SOURCE_ID = "pulsobq-zonas";
const INMUEBLES_SOURCE_ID = "pulsobq-inmuebles";
const INMUEBLES_OVERVIEW_SOURCE_ID = "pulsobq-inmuebles-overview";
const VEGETATION_SOURCE_ID = "pulsobq-vegetation";
const COMMONS_SOURCE_ID = "pulsobq-urban-commons";
const JURISDICTION_SOURCE_ID = "pulsobq-jurisdiction";
const EXTERIOR_MASK_SOURCE_ID = "pulsobq-exterior-mask";
const LOCALITIES_SOURCE_ID = "pulsobq-localities";
const MOBILITY_VEHICLES_SOURCE_ID = "pulsobq-mobility-vehicles";
const MOBILITY_PEDESTRIANS_SOURCE_ID = "pulsobq-mobility-pedestrians";
const SIM_BUILDINGS_SOURCE_ID = "pulsobq-sim-buildings";
const SIM_FLOOD_SOURCE_ID = "pulsobq-sim-flood";
const SIM_FLOOD_RIPPLES_SOURCE_ID = "pulsobq-sim-flood-ripples";
const SIM_FIRE_SOURCE_ID = "pulsobq-sim-fire";
const SIM_SLIDE_PITS_SOURCE_ID = "pulsobq-sim-slide-pits";
const SIM_SLIDE_CRACKS_SOURCE_ID = "pulsobq-sim-slide-cracks";
const SIM_FLOOD_HOTSPOTS_SOURCE_ID = "pulsobq-sim-flood-hotspots";
const SIM_FIRE_HOTSPOTS_SOURCE_ID = "pulsobq-sim-fire-hotspots";
const SIM_SLIDE_HOTSPOTS_SOURCE_ID = "pulsobq-sim-slide-hotspots";
const OPEN_LAYER_PREFIX = "pulsobq-open-";

const LAYER_IDS = {
  terrainHillshade: "pulsobq-terrain-hillshade",
  districtMask: "pulsobq-district-mask",
  districtBorderHalo: "pulsobq-district-border-halo",
  districtBorderLine: "pulsobq-district-border-line",
  localityLabels: "pulsobq-locality-labels",
  zonasFill: "pulsobq-zonas-fill",
  zonasOutline: "pulsobq-zonas-outline",
  contextBuildings2d: "pulsobq-context-buildings-2d",
  contextBuildings3d: "pulsobq-context-buildings-3d",
  contextBuildingsOutline: "pulsobq-context-buildings-outline",
  vegetationParkFill: "pulsobq-vegetation-park-fill",
  vegetationCanopy2d: "pulsobq-vegetation-canopy-2d",
  vegetationTrees3d: "pulsobq-vegetation-trees-3d",
  commons2d: "pulsobq-urban-commons-2d",
  commons3d: "pulsobq-urban-commons-3d",
  simFlood2d: "pulsobq-sim-flood-2d",
  simFlood3d: "pulsobq-sim-flood-3d",
  simFloodRipples: "pulsobq-sim-flood-ripples",
  simFloodAura: "pulsobq-sim-flood-aura",
  simFloodHit: "pulsobq-sim-flood-hit",
  simSlidePits2d: "pulsobq-sim-slide-pits-2d",
  simSlidePits3d: "pulsobq-sim-slide-pits-3d",
  simSlideAura: "pulsobq-sim-slide-aura",
  simSlideHit: "pulsobq-sim-slide-hit",
  simSlideCracks: "pulsobq-sim-slide-cracks",
  simBuildings2d: "pulsobq-sim-buildings-2d",
  simBuildings3d: "pulsobq-sim-buildings-3d",
  simFire2d: "pulsobq-sim-fire-2d",
  simFire3d: "pulsobq-sim-fire-3d",
  simFireAura: "pulsobq-sim-fire-aura",
  simFireHit: "pulsobq-sim-fire-hit",
  mobilityVehicles2d: "pulsobq-mobility-vehicles-2d",
  mobilityVehicles3d: "pulsobq-mobility-vehicles-3d",
  mobilityPedestrians: "pulsobq-mobility-pedestrians",
  caucesLine: "pulsobq-cauces-line",
  inmuebles2d: "pulsobq-inmuebles-2d",
  inmueblesOverview: "pulsobq-inmuebles-overview",
  inmueblesExtrusion: "pulsobq-inmuebles-extrusion",
  inmuebles2026Highlight: "pulsobq-inmuebles-2026-highlight",
} as const;

const EMPTY_FC = { type: "FeatureCollection" as const, features: [] };
const EMPTY_ZONE_IDS = new Set<string>();

type ViewDimension = "auto" | "2.5d" | "2d";

interface ContextLayerStatus {
  state: "loading" | "ready" | "error";
  drawable?: number;
  total?: number;
  error?: string;
}

interface ContextFeature {
  type: "Feature";
  id?: string | number;
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
}

interface ContextFeatureCollection {
  type: "FeatureCollection";
  features: ContextFeature[];
}

interface CleanContextData {
  data: ContextFeatureCollection;
  total: number;
  drawable: number;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readableValue(value: unknown, fallback: string): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

const CONTEXT_LAYER_LABELS: Record<string, string> = {
  arroyos_miciudad: "arroyos oficiales",
  bomberos_miciudad: "estaciones de bomberos",
  planes_comunitarios: "planes comunitarios",
};

function contextLayerLabel(id: string): string {
  return CONTEXT_LAYER_LABELS[id] ?? id;
}

/**
 * MapLibre/geojson-vt descarta silenciosamente las features sin geometría, pero
 * además dejan el conteo de la UI desalineado. Limpiamos el GeoJSON antes de
 * `addSource`, recortamos nombres vacíos y conservamos el total original para
 * poder reportar "414 de 417" en el visor.
 */
function sanitizeContextGeoJson(raw: unknown): CleanContextData {
  const source = raw as {
    type?: string;
    features?: Array<{
      type?: string;
      id?: string | number;
      geometry?: { type?: string; coordinates?: unknown } | null;
      properties?: Record<string, unknown>;
    }>;
  };
  const features = Array.isArray(source?.features) ? source.features : [];
  const cleaned: ContextFeature[] = [];

  for (const feature of features) {
    const geometry = feature?.geometry;
    if (!geometry?.type || !Array.isArray(geometry.coordinates)) continue;
    const properties = { ...(feature.properties ?? {}) };
    for (const [key, value] of Object.entries(properties)) {
      if (typeof value === "string") properties[key] = value.trim();
    }
    if (typeof properties.estado === "string" || "cuenca" in properties) {
      const estadoRaw = typeof properties.estado === "string" ? properties.estado : "";
      const nombreRaw = typeof properties.nombre === "string" ? properties.nombre : "";
      properties.es_critico =
        estadoRaw === "No_canalizado" ||
        estadoRaw === "Viacanal" ||
        estadoRaw === "En_ejecucion";
      properties.es_cerrado = estadoRaw === "Canalizado_cerrado";
      properties.nombre_label =
        nombreRaw.length > 0 && nombreRaw.toLowerCase() !== "viacanal"
          ? nombreRaw
          : "";
    }
    cleaned.push({
      type: "Feature",
      id: feature.id ?? (properties.objectid as string | number | undefined),
      properties,
      geometry: { type: geometry.type, coordinates: geometry.coordinates },
    });
  }

  return {
    data: { type: "FeatureCollection", features: cleaned },
    total: features.length,
    drawable: cleaned.length,
  };
}

function findLabelInsertBeforeId(map: MapLibreMap): string | undefined {
  const layers = map.getStyle()?.layers ?? [];
  const hit = layers.find(
    (layer) =>
      layer.type === "symbol" &&
      (layer.id.includes("label") || layer.id.includes("highway-name")),
  );
  return hit?.id;
}

function resolveStyleTextFont(map: MapLibreMap): string[] | null {
  const style = map.getStyle();
  if (!style?.glyphs) return null;
  for (const layer of style.layers ?? []) {
    if (layer.type === "symbol") {
      const font = (layer.layout as Record<string, unknown> | undefined)?.["text-font"];
      if (Array.isArray(font) && font.length > 0 && typeof font[0] === "string") {
        return font as string[];
      }
    }
  }
  return ["Noto Sans Regular"];
}

function openLayerGroupIds(layerId: string): string[] {
  return [
    layerId,
    `${layerId}-casing`,
    `${layerId}-channeled`,
    `${layerId}-closed`,
    `${layerId}-labels`,
  ];
}

function removeOpenLayerGroup(map: MapLibreMap, layerId: string) {
  for (const id of openLayerGroupIds(layerId)) {
    if (map.getLayer(id)) {
      try {
        map.removeLayer(id);
      } catch {
        // La capa pudo desaparecer durante un cambio de estilo.
      }
    }
  }
  if (map.getSource(layerId)) {
    try {
      map.removeSource(layerId);
    } catch {
      // Fuente todavía en uso por otra capa.
    }
  }
}

function buildContextPopupHtml(
  layerId: string,
  properties: Record<string, unknown>,
): string {
  if (layerId.includes("arroyos")) {
    const cuenca = readableValue(properties.cuenca, "Barranquilla");
    const nombre = readableValue(
      properties.nombre,
      `Ramal hídrico · ${cuenca}`,
    );
    const estado = readableValue(properties.estado, "Sin información").replace(
      /_/g,
      " ",
    );
    const codigo = readableValue(
      properties.objectid ?? properties.codigo,
      "—",
    );
    return `
      <div class="pulsobq-popup-card">
        <p class="pulsobq-popup-kicker">Arroyo oficial · MiCiudad</p>
        <p class="pulsobq-popup-title">${escapeHtml(nombre)}</p>
        <dl class="pulsobq-popup-grid">
          <dt>Estado</dt><dd>${escapeHtml(estado)}</dd>
          <dt>Cuenca</dt><dd>${escapeHtml(cuenca)}</dd>
          <dt>ID</dt><dd>${escapeHtml(codigo)}</dd>
        </dl>
      </div>`;
  }

  if (layerId.includes("bomberos")) {
    const nombre = readableValue(properties.nombre, "Estación de bomberos");
    const direccion = readableValue(properties.direccion, "Dirección no reportada");
    const barrio = readableValue(properties.nombre_barrio, "Barrio no reportado");
    const telefonos = readableValue(properties.telefonos, "Línea 119");
    return `
      <div class="pulsobq-popup-card">
        <p class="pulsobq-popup-kicker">Estación oficial · MiCiudad</p>
        <p class="pulsobq-popup-title">${escapeHtml(nombre)}</p>
        <dl class="pulsobq-popup-grid">
          <dt>Dirección</dt><dd>${escapeHtml(direccion)}</dd>
          <dt>Barrio</dt><dd>${escapeHtml(barrio)}</dd>
          <dt>Teléfonos</dt><dd>${escapeHtml(telefonos)}</dd>
        </dl>
      </div>`;
  }

  return "";
}

function getMapViewportBounds(map: MapLibreMap): ViewportBounds {
  const b = map.getBounds();
  return {
    west: b.getWest(),
    south: b.getSouth(),
    east: b.getEast(),
    north: b.getNorth(),
  };
}

function buildDisasterPopupHtml(properties: Record<string, unknown>): string {
  const nombreZona = readableValue(properties.nombre_zona, "Sector monitoreado");
  const idZona = readableValue(properties.id_zona, "—");
  const tipo = String(properties.tipo_amenaza ?? "");
  const tipoLabel =
    tipo === "inundacion"
      ? "Escenario ilustrativo de inundación"
      : tipo === "incendio_forestal"
        ? "Escenario ilustrativo de incendio"
        : "Escenario ilustrativo de deslizamiento";
  const rango = readableValue(properties.rango_label, "Severo");
  const resumen = readableValue(
    properties.resumen_fisico,
    "Simulación ilustrativa sobre zonas sintéticas; no es diagnóstico predial ni pronóstico.",
  );
  const barrios = readableValue(properties.barrios, "Barranquilla");
  const umbral =
    typeof properties.umbral_lluvia_mm_h === "number"
      ? `${properties.umbral_lluvia_mm_h} mm/h`
      : "Temp. seca";

  return `
    <div class="pulsobq-popup-card">
      <p class="pulsobq-popup-kicker">${escapeHtml(tipoLabel)} · ${escapeHtml(idZona)}</p>
      <p class="pulsobq-popup-title">${escapeHtml(nombreZona)}</p>
      <dl class="pulsobq-popup-grid">
        <dt>Rango visual</dt><dd>${escapeHtml(rango)}</dd>
        <dt>Simulación</dt><dd>${escapeHtml(resumen)}</dd>
        <dt>Barrios</dt><dd>${escapeHtml(barrios)}</dd>
        <dt>Umbral de muestra</dt><dd>${escapeHtml(umbral)}</dd>
      </dl>
    </div>`;
}

function buildMobilityPopupHtml(
  kind: "vehicle" | "pedestrian",
  properties: Record<string, unknown>,
): string {
  const via = readableValue(properties.via, "Vía urbana de Barranquilla");
  const aviso = readableValue(
    properties.aviso,
    "Circulación urbana monitoreada en Barranquilla.",
  );
  const caution = Boolean(properties.precaucion_arroyo);
  const title =
    kind === "pedestrian"
      ? "Tránsito peatonal en andén"
      : properties.tipo === "transmetro"
        ? "Corredor Transmetro"
        : properties.tipo === "taxi"
          ? "Transporte público urbano"
          : "Tránsito vehicular urbano";

  return `
    <div class="pulsobq-popup-card">
      <p class="pulsobq-popup-kicker">${escapeHtml(caution ? "Movilidad preventiva · Arroyo cercano" : "Movilidad urbana · Barranquilla")}</p>
      <p class="pulsobq-popup-title">${escapeHtml(title)}</p>
      <dl class="pulsobq-popup-grid">
        <dt>Corredor</dt><dd>${escapeHtml(via)}</dd>
        <dt>Estado</dt><dd>${escapeHtml(aviso)}</dd>
      </dl>
    </div>`;
}

function extractRenderedRoadPaths(
  map: MapLibreMap,
): Array<{ id: string; nombre: string; kind: MobilityPath["kind"]; coords: Array<[number, number]> }> {
  const styleLayers = map.getStyle()?.layers ?? [];
  const roadLayerIds = styleLayers
    .filter(
      (layer) =>
        layer.type === "line" &&
        !layer.id.startsWith("pulsobq-") &&
        (layer.id.includes("road") ||
          layer.id.includes("highway") ||
          layer.id.includes("street") ||
          layer.id.includes("path")),
    )
    .map((layer) => layer.id);

  if (roadLayerIds.length === 0) return [];
  const features = map.queryRenderedFeatures(undefined, { layers: roadLayerIds });
  const results: Array<{
    id: string;
    nombre: string;
    kind: MobilityPath["kind"];
    coords: Array<[number, number]>;
  }> = [];

  for (let i = 0; i < features.length && results.length < 24; i += 1) {
    const feat = features[i];
    const geom = feat.geometry;
    if (!geom) continue;
    const rawLines: number[][][] =
      geom.type === "LineString"
        ? [geom.coordinates as number[][]]
        : geom.type === "MultiLineString"
          ? (geom.coordinates as number[][][])
          : [];
    const props = (feat.properties ?? {}) as Record<string, unknown>;
    const cls = String(props.class ?? props.subclass ?? feat.layer.id).toLowerCase();
    const kind: MobilityPath["kind"] =
      cls.includes("foot") || cls.includes("path") || cls.includes("pedestrian")
        ? "pedestrian"
        : cls.includes("primary") ||
            cls.includes("secondary") ||
            cls.includes("trunk") ||
            cls.includes("motorway")
          ? "arterial"
          : "local";
    const nombre = readableValue(props.name ?? props.name_es, "Vía urbana de Barranquilla");

    for (const line of rawLines) {
      if (line.length < 2) continue;
      const coords = line
        .filter((p) => typeof p[0] === "number" && typeof p[1] === "number")
        .map((p) => [p[0], p[1]] as [number, number]);
      if (coords.length >= 2) {
        results.push({ id: `osm-road-${i}-${results.length}`, nombre, kind, coords });
        break;
      }
    }
  }
  return results;
}

function applySafeTerrain(
  map: MapLibreMap,
  spec: { source: string; exaggeration: number } | null,
  allowAddSource: boolean,
) {
  try {
    if (!spec) {
      map.setTerrain(null);
      return;
    }
    if (allowAddSource && !map.getSource(TERRAIN_SOURCE_ID) && map.getStyle()) {
      map.addSource(TERRAIN_SOURCE_ID, TERRAIN_DEM_SOURCE);
    }
    if (map.getSource(TERRAIN_SOURCE_ID)) {
      map.setTerrain(spec);
    }
  } catch {
    // Evita que un fallo de fuente DEM externa aborte el renderizado del mapa.
  }
}

function registerAlertPinImages(_map: MapLibreMap) {
  // Pines de radio removidos: la afectación se renderiza directamente sobre las viviendas y el terreno.
}

export function Map25D({
  mode,
  zonasGeoJson,
  inmueblesGeoJson,
  filters,
  simulationState,
  contextLayers,
  selectedInmuebleId,
  selectedZonaId,
  defaultBaseStyle = "liberty",
  darkMode = false,
  height = "100%",
  className = "",
  onSelectZona,
  onSelectInmueble,
  onSelectFeature,
  defaultIsolateZone,
  hideTopControls = false,
  fitManagedTerritory = false,
}: Map25DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const compassNeedleRef = useRef<SVGSVGElement | null>(null);

  const [baseStyle, setBaseStyle] = useState<Map25DBaseStyle>(defaultBaseStyle);
  const [viewDimension, setViewDimension] = useState<ViewDimension>("auto");
  const [isAuto3DActive, setIsAuto3DActive] = useState<boolean>(
    DEFAULT_CAMERA.zoom >= F4_TRANSITION_START_ZOOM,
  );
  const [showVegetation, setShowVegetation] = useState(false);
  const [showCommons, setShowCommons] = useState(false);
  const [showJurisdiction, setShowJurisdiction] = useState(true);
  const [showMobility, setShowMobility] = useState(false);
  const [showTerrain, setShowTerrain] = useState(false);
  const [terrainExaggeration, setTerrainExaggeration] = useState(DEFAULT_TERRAIN_EXAGGERATION);
  const [simIntensity, setSimIntensity] = useState<SimulatorIntensity>("alerta");
  const [simPlaying, setSimPlaying] = useState(true);
  const [satelliteZoomCapped, setSatelliteZoomCapped] = useState(false);
  const [isolateSingleZone, setIsolateSingleZone] = useState(
    defaultIsolateZone ?? mode === "consulta",
  );
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [focusedZonaId, setFocusedZonaId] = useState<string | null>(
    selectedZonaId ?? null,
  );
  const [isStyleLoading, setIsStyleLoading] = useState(true);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [contextStatus, setContextStatus] = useState<
    Record<string, ContextLayerStatus>
  >({});
  const openLayerIdListRef = useRef<string[]>([]);
  const openContextRequestRef = useRef(0);
  const popupRef = useRef<Popup | null>(null);
  const isMovingRef = useRef(false);
  const idleBuildingSyncKeyRef = useRef<string>("");
  const buildingSourceMetaRef = useRef<{
    sourceId: string;
    sourceLayer?: string;
  } | null>(null);
  const sourceDataTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postMoveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevSelectedZonaRef = useRef<string | null>(selectedZonaId ?? null);
  const mobilityStateRef = useRef<MobilitySimulationState>({
    paths: [],
    vehicles: [],
    pedestrians: [],
  });
  const baseStyleRef = useRef<Map25DBaseStyle>(baseStyle);
  baseStyleRef.current = baseStyle;

  const onSelectZonaRef = useRef(onSelectZona);
  const onSelectInmuebleRef = useRef(onSelectInmueble);
  const onSelectFeatureRef = useRef(onSelectFeature);
  onSelectZonaRef.current = onSelectZona;
  onSelectInmuebleRef.current = onSelectInmueble;
  onSelectFeatureRef.current = onSelectFeature;

  const activeZonas = useMemo(
    () => zonasGeoJson ?? SAMPLE_ZONAS_MOCK,
    [zonasGeoJson],
  );

  const urbanCommonsGeoJson = useMemo(
    () => buildUrbanCommonsGeoJson(activeZonas),
    [activeZonas],
  );

  // Ley 1581 de 2012: en modo 'consulta' jamás cargamos predios individuales al mapa.
  const activeInmuebles = useMemo(
    () => (mode === "consulta" ? null : (inmueblesGeoJson ?? null)),
    [mode, inmueblesGeoJson],
  );

  const overviewInmuebles = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: activeInmuebles?.features.flatMap((feature) => {
      const center = computeFeatureCenter(feature.geometry.coordinates);
      return center ? [{ ...feature, geometry: { type: "Point" as const, coordinates: center } }] : [];
    }) ?? [],
  }), [activeInmuebles]);

  const managedTerritoryBounds = useMemo(() => {
    if (!fitManagedTerritory) return null;
    const bounds = new LngLatBounds();
    for (const feature of activeZonas.features) {
      if (feature.properties.elemento !== "zona") continue;
      const rings = feature.geometry.type === "Polygon"
        ? feature.geometry.coordinates
        : feature.geometry.type === "MultiPolygon"
          ? feature.geometry.coordinates.flat()
          : [];
      for (const ring of rings) {
        for (const [longitude, latitude] of ring) bounds.extend([longitude, latitude]);
      }
    }
    return bounds.isEmpty() ? null : bounds;
  }, [activeZonas, fitManagedTerritory]);

  const fittedManagedTerritory = useRef(false);

  // Detecta zonas con reducción activa en el simulador Antes/Después para atenuar el desastre en el mapa
  const mitigatedZoneIds = useMemo(() => {
    if (!simulationState || !activeInmuebles) return EMPTY_ZONE_IDS;
    const ids = new Set<string>();
    for (const feat of activeInmuebles.features) {
      const ov = simulationState[feat.properties.id_inmueble];
      if (
        ov &&
        (feat.properties.nivel_riesgo === "CRITICO" || feat.properties.nivel_riesgo === "ALTO") &&
        (ov.puntaje_simulado === 0 || ov.nivel_simulado === "BAJO")
      ) {
        ids.add(feat.properties.id_zona);
      }
    }
    return ids;
  }, [simulationState, activeInmuebles]);

  const simScene = useMemo(
    () =>
      buildThreatSimulationScene(
        activeZonas,
        simIntensity,
        filters?.tipoAmenaza,
        mitigatedZoneIds.size > 0 ? mitigatedZoneIds : undefined,
      ),
    [activeZonas, simIntensity, filters?.tipoAmenaza, mitigatedZoneIds],
  );

  /**
   * Colorea directamente los edificios y viviendas reales existentes (OpenStreetMap / OpenFreeMap)
   * según su distancia y contención en zonas/focos de amenaza, evitando bloques sintéticos falsos.
   */
  const syncRealAffectedBuildings = useCallback(
    (map: MapLibreMap, targetZonaOverride?: string | null) => {
      const simBld = map.getSource(SIM_BUILDINGS_SOURCE_ID) as GeoJSONSource | undefined;
      if (!simBld) return;

      const bounds = getMapViewportBounds(map);
      const center = map.getCenter();
      const targetZonaId =
        targetZonaOverride !== undefined
          ? targetZonaOverride
          : resolveFocusedZoneId(activeZonas, [center.lng, center.lat], selectedZonaId);

      if (isOfflineFallback) {
        const scoped =
          isolateSingleZone && targetZonaId
            ? {
                ...simScene.affectedBuildings,
                features: simScene.affectedBuildings.features.filter(
                  (f) => f.properties.id_zona === targetZonaId,
                ),
              }
            : simScene.affectedBuildings;
        simBld.setData(
          filterFeaturesInBounds(scoped as Parameters<typeof filterFeaturesInBounds>[0], bounds),
        );
        return;
      }

      if (baseStyleRef.current === "satellite" || map.getZoom() < 13.2) {
        simBld.setData(EMPTY_FC);
        return;
      }

      // Descubrir source/source-layer de edificios OSM si aún no está cacheado
      if (!buildingSourceMetaRef.current || !map.getSource(buildingSourceMetaRef.current.sourceId)) {
        const found = (map.getStyle()?.layers ?? []).find((layer) => {
          const lSrc = layer as { source?: string; "source-layer"?: string };
          return (
            lSrc["source-layer"] === "building" &&
            Boolean(lSrc.source) &&
            !layer.id.startsWith("pulsobq-sim-")
          );
        }) as { source?: string; "source-layer"?: string } | undefined;
        if (found?.source) {
          buildingSourceMetaRef.current = {
            sourceId: found.source,
            sourceLayer: found["source-layer"] ?? "building",
          };
        }
      }

      const rawBuildings: RawRenderedBuilding[] = [];
      const pad = 0.0045;
      const minLon = bounds.west - pad;
      const maxLon = bounds.east + pad;
      const minLat = bounds.south - pad;
      const maxLat = bounds.north + pad;

      // 1. Consulta directa a las teselas vectoriales (querySourceFeatures) para obtener el 100%
      //    de viviendas OSM reales sin el recorte de proyección 3D que sufre queryRenderedFeatures con pitch=56°.
      const bMeta = buildingSourceMetaRef.current;
      if (bMeta && map.getSource(bMeta.sourceId)) {
        try {
          const sourceFeatures = map.querySourceFeatures(bMeta.sourceId, {
            ...(bMeta.sourceLayer ? { sourceLayer: bMeta.sourceLayer } : {}),
          });
          for (let i = 0; i < sourceFeatures.length; i += 1) {
            const f = sourceFeatures[i];
            const g = f.geometry;
            if (!g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) continue;
            if (g.type === "Polygon") {
              const firstPt = g.coordinates[0]?.[0];
              if (
                !firstPt ||
                firstPt[0] < minLon ||
                firstPt[0] > maxLon ||
                firstPt[1] < minLat ||
                firstPt[1] > maxLat
              ) {
                continue;
              }
            }
            rawBuildings.push({
              id: f.id,
              geometry: g as RawRenderedBuilding["geometry"],
              properties: (f.properties ?? null) as Record<string, unknown> | null,
            });
          }
        } catch {
          // Fallback a queryRenderedFeatures abajo
        }
      }

      // 2. Unión con queryRenderedFeatures para cubrir también teselas z13 del horizonte inclinado (56°);
      //    classifyRealBuildingsHazard deduplica automáticamente por centroide.
      const candidateLayers = [
        LAYER_IDS.contextBuildings3d,
        LAYER_IDS.contextBuildings2d,
      ].filter(
        (id) =>
          Boolean(map.getLayer(id)) &&
          map.getLayoutProperty(id, "visibility") !== "none",
      );
      if (candidateLayers.length > 0) {
        try {
          const canvas = map.getCanvas();
          const queryBox: [[number, number], [number, number]] | undefined =
            canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0
              ? [
                  [0, 0],
                  [canvas.clientWidth, canvas.clientHeight],
                ]
              : undefined;
          const rendered = map.queryRenderedFeatures(queryBox, {
            layers: candidateLayers,
          });
          for (let i = 0; i < rendered.length; i += 1) {
            const f = rendered[i];
            const g = f.geometry;
            if (!g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) continue;
            rawBuildings.push({
              id: f.id,
              geometry: g as RawRenderedBuilding["geometry"],
              properties: (f.properties ?? null) as Record<string, unknown> | null,
            });
          }
        } catch {
          // Sin capas disponibles durante transición de estilo
        }
      }

      const colored = classifyRealBuildingsHazard({
        buildings: rawBuildings,
        zonas: activeZonas,
        hotspots: [
          simScene.floodHotspots,
          simScene.fireHotspots,
          simScene.landslideHotspots,
        ],
        intensity: simIntensity,
        filterAmenaza: filters?.tipoAmenaza,
        focusedZonaId: targetZonaId,
        isolateSingleZone,
        mitigatedZoneIds: mitigatedZoneIds.size > 0 ? mitigatedZoneIds : undefined,
      });

      simBld.setData(buildRealBuildingsCollection(colored));
    },
    [
      activeZonas,
      filters?.tipoAmenaza,
      isOfflineFallback,
      isolateSingleZone,
      mitigatedZoneIds,
      selectedZonaId,
      simIntensity,
      simScene,
    ],
  );

  const syncRealAffectedBuildingsRef = useRef(syncRealAffectedBuildings);
  syncRealAffectedBuildingsRef.current = syncRealAffectedBuildings;

  /**
   * Viewport culling estricto + aislamiento de zona en foco:
   * actualiza vegetación, cauces y simuladores físicos (viviendas reales, agua, fuego, baches)
   * únicamente dentro de `map.getBounds()`.
   */
  const syncViewportSources = useCallback(
    (map: MapLibreMap) => {
      idleBuildingSyncKeyRef.current = "";
      const bounds = getMapViewportBounds(map);
      const center = map.getCenter();
      const targetZonaId = resolveFocusedZoneId(
        activeZonas,
        [center.lng, center.lat],
        selectedZonaId,
      );
      setFocusedZonaId(targetZonaId);

      const vegSrc = map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource | undefined;
      if (vegSrc) {
        vegSrc.setData(filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds));
      }

      const commonsSrc = map.getSource(COMMONS_SOURCE_ID) as GeoJSONSource | undefined;
      if (commonsSrc) {
        commonsSrc.setData(filterFeaturesInBounds(urbanCommonsGeoJson, bounds));
      }

      const visibleZonas = fitManagedTerritory && !isolateSingleZone
        ? activeZonas
        : filterZonasForViewport(activeZonas, bounds, targetZonaId, isolateSingleZone);
      const zonasSrc = map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource | undefined;
      if (zonasSrc && (!fitManagedTerritory || isolateSingleZone)) {
        zonasSrc.setData(visibleZonas);
      }

      const filterByFocus = <G extends { type: string; coordinates: unknown }, P extends { id_zona: string }>(
        col: { type: "FeatureCollection"; features: Array<{ type: "Feature"; id?: string | number; properties: P; geometry: G }> },
      ) => {
        const scoped =
          isolateSingleZone && targetZonaId
            ? { ...col, features: col.features.filter((f) => f.properties.id_zona === targetZonaId) }
            : col;
        return filterFeaturesInBounds(scoped as Parameters<typeof filterFeaturesInBounds>[0], bounds);
      };

      const simFld = map.getSource(SIM_FLOOD_SOURCE_ID) as GeoJSONSource | undefined;
      if (simFld) simFld.setData(filterByFocus(simScene.floodPolygons) as Parameters<GeoJSONSource["setData"]>[0]);

      const simRip = map.getSource(SIM_FLOOD_RIPPLES_SOURCE_ID) as GeoJSONSource | undefined;
      if (simRip) simRip.setData(filterByFocus(simScene.floodRipples) as Parameters<GeoJSONSource["setData"]>[0]);

      const simFire = map.getSource(SIM_FIRE_SOURCE_ID) as GeoJSONSource | undefined;
      if (simFire) simFire.setData(filterByFocus(simScene.fireVolumes) as Parameters<GeoJSONSource["setData"]>[0]);

      const simPits = map.getSource(SIM_SLIDE_PITS_SOURCE_ID) as GeoJSONSource | undefined;
      if (simPits) simPits.setData(filterByFocus(simScene.landslidePits) as Parameters<GeoJSONSource["setData"]>[0]);

      const simCracks = map.getSource(SIM_SLIDE_CRACKS_SOURCE_ID) as GeoJSONSource | undefined;
      if (simCracks) simCracks.setData(filterByFocus(simScene.landslideCracks) as Parameters<GeoJSONSource["setData"]>[0]);

      const simFloodSpots = map.getSource(SIM_FLOOD_HOTSPOTS_SOURCE_ID) as GeoJSONSource | undefined;
      if (simFloodSpots) simFloodSpots.setData(filterByFocus(simScene.floodHotspots) as Parameters<GeoJSONSource["setData"]>[0]);

      const simFireSpots = map.getSource(SIM_FIRE_HOTSPOTS_SOURCE_ID) as GeoJSONSource | undefined;
      if (simFireSpots) simFireSpots.setData(filterByFocus(simScene.fireHotspots) as Parameters<GeoJSONSource["setData"]>[0]);

      const simSlideSpots = map.getSource(SIM_SLIDE_HOTSPOTS_SOURCE_ID) as GeoJSONSource | undefined;
      if (simSlideSpots) simSlideSpots.setData(filterByFocus(simScene.landslideHotspots) as Parameters<GeoJSONSource["setData"]>[0]);

      syncRealAffectedBuildings(map, targetZonaId);

      if (!fitManagedTerritory && mode !== "consulta" && activeInmuebles) {
        const inmSrc = map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource | undefined;
        if (inmSrc) {
          inmSrc.setData(fitManagedTerritory ? activeInmuebles : filterFeaturesInBounds(activeInmuebles, bounds));
        }
      }

      // Movilidad urbana (vehículos + peatones) solo en viewport y a partir de zoom >= 14.2
      const vehSrc = map.getSource(MOBILITY_VEHICLES_SOURCE_ID) as GeoJSONSource | undefined;
      const pedSrc = map.getSource(MOBILITY_PEDESTRIANS_SOURCE_ID) as GeoJSONSource | undefined;
      if (!showMobility || map.getZoom() < MOBILITY_MIN_ZOOM) {
        mobilityStateRef.current = { paths: [], vehicles: [], pedestrians: [] };
        if (vehSrc) vehSrc.setData(EMPTY_FC);
        if (pedSrc) pedSrc.setData(EMPTY_FC);
      } else {
        const renderedRoads = extractRenderedRoadPaths(map);
        const nextMob = buildMobilityState({
          bounds,
          renderedRoads,
          zonas: activeZonas,
        });
        mobilityStateRef.current = nextMob;
        const frame = stepMobilityState(nextMob, 0);
        if (vehSrc) vehSrc.setData(frame.vehicles);
        if (pedSrc) pedSrc.setData(frame.pedestrians);
      }
    },
    [
      activeZonas,
      activeInmuebles,
      fitManagedTerritory,
      isolateSingleZone,
      mode,
      selectedZonaId,
      showMobility,
      simScene,
      syncRealAffectedBuildings,
      urbanCommonsGeoJson,
    ],
  );

  const resolveEffectiveIs3D = useCallback(
    (dim: ViewDimension, zoom: number) =>
      dim === "2.5d" || (dim === "auto" && zoom >= F4_TRANSITION_START_ZOOM),
    [],
  );

  const syncVisibilityForDimension = useCallback(
    (
      map: MapLibreMap,
      dim: ViewDimension,
      vegVisible: boolean,
      commonsVisible: boolean,
      jurisVisible: boolean,
      mobVisible: boolean,
    ) => {
      const isSat = baseStyleRef.current === "satellite";
      const is2D = isSat || !resolveEffectiveIs3D(dim, map.getZoom());
      const toggle = (id: string, visible: boolean) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
        }
      };

      toggle(LAYER_IDS.districtMask, jurisVisible);
      toggle(LAYER_IDS.districtBorderHalo, jurisVisible);
      toggle(LAYER_IDS.districtBorderLine, jurisVisible);
      toggle(LAYER_IDS.localityLabels, jurisVisible);

      // En vista Satelital ocultamos todos los modelados 2.5D sintéticos para mantener correlación real con la fotografía aérea
      toggle(LAYER_IDS.contextBuildings2d, !isSat && is2D);
      toggle(LAYER_IDS.contextBuildings3d, !isSat && !is2D);
      toggle(LAYER_IDS.contextBuildingsOutline, !isSat && !is2D);
      toggle(LAYER_IDS.vegetationParkFill, !isSat && vegVisible);
      toggle(LAYER_IDS.vegetationCanopy2d, !isSat && vegVisible && is2D);
      toggle(LAYER_IDS.vegetationTrees3d, !isSat && vegVisible && !is2D);
      toggle(LAYER_IDS.commons2d, !isSat && commonsVisible && is2D);
      toggle(LAYER_IDS.commons3d, !isSat && commonsVisible && !is2D);

      // Auras gaussianas GPU sin bordes esféricos (visibles tanto en Vectorial como en Satelital limpio)
      toggle(LAYER_IDS.simFloodAura, true);
      toggle(LAYER_IDS.simFloodHit, true);
      toggle(LAYER_IDS.simFireAura, true);
      toggle(LAYER_IDS.simFireHit, true);
      toggle(LAYER_IDS.simSlideAura, true);
      toggle(LAYER_IDS.simSlideHit, true);
      toggle(LAYER_IDS.simSlideCracks, true);

      // Edificios OSM reales coloreados por gradiente de amenaza en Vectorial (2D o 2.5D), ocultos en Satelital
      toggle(LAYER_IDS.simBuildings2d, !isSat && is2D);
      toggle(LAYER_IDS.simBuildings3d, !isSat && !is2D);
      toggle(LAYER_IDS.simFlood2d, false);
      toggle(LAYER_IDS.simFlood3d, false);
      toggle(LAYER_IDS.simFloodRipples, !isSat);
      toggle(LAYER_IDS.simFire2d, false);
      toggle(LAYER_IDS.simFire3d, false);
      toggle(LAYER_IDS.simSlidePits2d, false);
      toggle(LAYER_IDS.simSlidePits3d, false);

      toggle(LAYER_IDS.mobilityVehicles2d, !isSat && mobVisible && is2D);
      toggle(LAYER_IDS.mobilityVehicles3d, !isSat && mobVisible && !is2D);
      toggle(LAYER_IDS.mobilityPedestrians, !isSat && mobVisible);
      toggle(LAYER_IDS.inmueblesOverview, mode !== "consulta");
      toggle(LAYER_IDS.inmuebles2d, (isSat || is2D) && mode !== "consulta");
      toggle(LAYER_IDS.inmueblesExtrusion, !isSat && !is2D && mode !== "consulta");
    },
    [mode, resolveEffectiveIs3D],
  );

  const syncInmuebleLayers = useCallback((map: MapLibreMap) => {
      if (!map.getStyle()) return;
      const bounds = getMapViewportBounds(map);
      // 4. Inmuebles (solo en 'gestion' y 'campo', nunca en 'consulta' por Ley 1581)
      if (mode !== "consulta" && activeInmuebles) {
        const visibleInmuebles = fitManagedTerritory ? activeInmuebles : filterFeaturesInBounds(activeInmuebles, bounds);
        if (!map.getSource(INMUEBLES_SOURCE_ID)) {
          map.addSource(INMUEBLES_SOURCE_ID, {
            type: "geojson",
            data: visibleInmuebles,
            promoteId: "id_inmueble",
          });
        } else {
          (map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource).setData(visibleInmuebles);
        }

        const inmuebleFilter = buildInmueblesFilter(filters, mode);

        if (fitManagedTerritory) {
          const overviewSource = map.getSource(INMUEBLES_OVERVIEW_SOURCE_ID) as GeoJSONSource | undefined;
          if (overviewSource) {
            overviewSource.setData(overviewInmuebles);
          } else {
            map.addSource(INMUEBLES_OVERVIEW_SOURCE_ID, {
              type: "geojson",
              data: overviewInmuebles,
              promoteId: "id_inmueble",
            });
          }
          if (!map.getLayer(LAYER_IDS.inmueblesOverview)) {
            map.addLayer({
              id: LAYER_IDS.inmueblesOverview,
              type: "circle",
              source: INMUEBLES_OVERVIEW_SOURCE_ID,
              maxzoom: 15,
              ...(inmuebleFilter ? { filter: inmuebleFilter } : {}),
              paint: {
                "circle-color": RISK_COLOR_EXPR,
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.4, 15, 1.8],
                "circle-stroke-color": "#fff",
                "circle-stroke-width": 0.45,
              },
            });
          }
        }

        if (!map.getLayer(LAYER_IDS.inmuebles2d)) {
          map.addLayer({
            id: LAYER_IDS.inmuebles2d,
            type: "fill",
            source: INMUEBLES_SOURCE_ID,
            ...(inmuebleFilter ? { filter: inmuebleFilter } : {}),
            paint: {
              "fill-color": RISK_COLOR_EXPR,
              "fill-outline-color": "#142334",
              "fill-opacity": 0.85,
            },
          });
        }

        if (!map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
          map.addLayer({
            id: LAYER_IDS.inmueblesExtrusion,
            type: "fill-extrusion",
            source: INMUEBLES_SOURCE_ID,
            ...(inmuebleFilter ? { filter: inmuebleFilter } : {}),
            paint: {
              "fill-extrusion-color": RISK_COLOR_EXPR,
              "fill-extrusion-height": EXTRUSION_HEIGHT_EXPR,
              "fill-extrusion-base": 0,
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.92,
            },
          });
        }

        if (mode === "campo" && !map.getLayer(LAYER_IDS.inmuebles2026Highlight)) {
          map.addLayer({
            id: LAYER_IDS.inmuebles2026Highlight,
            type: "line",
            source: INMUEBLES_SOURCE_ID,
            filter: [
              "all",
              ["==", ["get", "construccion_nueva_2026"], true],
              ["==", ["get", "sin_visita_tecnica"], true],
            ],
            paint: { "line-color": "#eab308", "line-width": 2.5 },
          });
        }
      } else {
        if (map.getLayer(LAYER_IDS.inmueblesOverview)) map.removeLayer(LAYER_IDS.inmueblesOverview);
        if (map.getSource(INMUEBLES_OVERVIEW_SOURCE_ID)) map.removeSource(INMUEBLES_OVERVIEW_SOURCE_ID);
        if (map.getLayer(LAYER_IDS.inmuebles2026Highlight)) {
          map.removeLayer(LAYER_IDS.inmuebles2026Highlight);
        }
        if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
          map.removeLayer(LAYER_IDS.inmueblesExtrusion);
        }
        if (map.getLayer(LAYER_IDS.inmuebles2d)) {
          map.removeLayer(LAYER_IDS.inmuebles2d);
        }
        if (map.getSource(INMUEBLES_SOURCE_ID)) {
          map.removeSource(INMUEBLES_SOURCE_ID);
        }
      }

      syncVisibilityForDimension(map, viewDimension, showVegetation, showCommons, showJurisdiction, showMobility);
  }, [
    activeInmuebles, filters, fitManagedTerritory, mode, overviewInmuebles,
    showCommons, showJurisdiction, showMobility, showVegetation, syncVisibilityForDimension, viewDimension,
  ]);
  const syncInmuebleLayersRef = useRef(syncInmuebleLayers);
  syncInmuebleLayersRef.current = syncInmuebleLayers;

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getStyle()) {
      syncInmuebleLayers(map);
    } else if (map) {
      const syncWhenReady = () => syncInmuebleLayersRef.current(map);
      map.once("style.load", syncWhenReady);
      return () => { map.off("style.load", syncWhenReady); };
    }
  }, [syncInmuebleLayers]);

  const applyDomainLayers = useCallback(
    (map: MapLibreMap) => {
      if (!map.getStyle()) return;

      registerAlertPinImages(map);

      const bounds = getMapViewportBounds(map);
      const center = map.getCenter();
      const targetZonaId = resolveFocusedZoneId(
        activeZonas,
        [center.lng, center.lat],
        selectedZonaId,
      );
      setFocusedZonaId(targetZonaId);

      const style = map.getStyle();
      let buildingSourceId: string | undefined;
      let buildingSourceLayer: string | undefined;
      let insertBeforeId: string | undefined;

      style?.layers?.forEach((layer: LayerSpecification) => {
        const lWithSource = layer as { source?: string; "source-layer"?: string };
        const lid = layer.id.toLowerCase();

        if (!darkMode && layer.type === "background") {
          try {
            map.setPaintProperty(layer.id, "background-color", "#e6eff6");
          } catch {
            // Capa externa no mutable
          }
        }

        if (
          !darkMode &&
          layer.type === "fill" &&
          (lid.includes("park") ||
            lid.includes("grass") ||
            lid.includes("wood") ||
            lid.includes("forest") ||
            lid.includes("green") ||
            lid.includes("meadow") ||
            lid.includes("scrub") ||
            lid.includes("wetland") ||
            lid.includes("recreation") ||
            lid.includes("pitch") ||
            lid.includes("garden") ||
            lid.includes("cemetery") ||
            lid.includes("allotment"))
        ) {
          try {
            map.setPaintProperty(layer.id, "fill-color", "#9fd38c");
            map.setPaintProperty(layer.id, "fill-opacity", 0.78);
          } catch {
            // Capa externa no mutable
          }
        }

        if (!buildingSourceId && lWithSource["source-layer"] === "building" && lWithSource.source) {
          buildingSourceId = lWithSource.source;
          buildingSourceLayer = lWithSource["source-layer"];
          buildingSourceMetaRef.current = {
            sourceId: buildingSourceId,
            sourceLayer: buildingSourceLayer,
          };
        }
        if (layer.type === "fill-extrusion" && !layer.id.startsWith("pulsobq-")) {
          try {
            map.setLayoutProperty(layer.id, "visibility", "none");
          } catch {
            // No mutable
          }
        }
        if (
          !insertBeforeId &&
          layer.type === "symbol" &&
          (layer.id.includes("label") || layer.id.includes("highway-name"))
        ) {
          insertBeforeId = layer.id;
        }
      });
      insertBeforeId ??= findLabelInsertBeforeId(map);

      // 0. Relieve 3D real (`terreno-mapzen` Terrarium DEM) + sombreado topográfico suave
      if (!isOfflineFallback) {
        try {
          if (!map.getSource(TERRAIN_SOURCE_ID)) {
            map.addSource(TERRAIN_SOURCE_ID, TERRAIN_DEM_SOURCE);
          }
          if (!map.getLayer(LAYER_IDS.terrainHillshade)) {
            map.addLayer(
              {
                id: LAYER_IDS.terrainHillshade,
                type: "hillshade",
                source: TERRAIN_SOURCE_ID,
                paint: {
                  "hillshade-exaggeration": 0.2,
                  "hillshade-shadow-color": "#142334",
                  "hillshade-highlight-color": "#ffffff",
                  "hillshade-accent-color": "#279b48",
                },
              },
              insertBeforeId,
            );
          }
        } catch {
          // Fuente DEM opcional: no bloquear el resto de capas territoriales
        }
      }
      const currentZoom = map.getZoom();
      const effective3D = resolveEffectiveIs3D(viewDimension, currentZoom);
      setIsAuto3DActive(effective3D);
      applySafeTerrain(
        map,
        resolveTerrainSpec({
          viewDimension: effective3D ? "2.5d" : "2d",
          showTerrain,
          isOfflineFallback,
          exaggeration: terrainExaggeration,
        }),
        !isOfflineFallback,
      );

      // 0.5 Delimitación jurisdiccional oficial del Distrito de Barranquilla y 5 Localidades (POT)
      if (!map.getSource(EXTERIOR_MASK_SOURCE_ID)) {
        map.addSource(EXTERIOR_MASK_SOURCE_ID, {
          type: "geojson",
          data: BARRANQUILLA_EXTERIOR_MASK_GEOJSON as unknown as GeoJSONSourceSpecification["data"],
        });
      }
      if (!map.getSource(JURISDICTION_SOURCE_ID)) {
        map.addSource(JURISDICTION_SOURCE_ID, {
          type: "geojson",
          data: BARRANQUILLA_JURISDICTION_GEOJSON as unknown as GeoJSONSourceSpecification["data"],
        });
      }
      if (!map.getSource(LOCALITIES_SOURCE_ID)) {
        map.addSource(LOCALITIES_SOURCE_ID, {
          type: "geojson",
          data: BARRANQUILLA_LOCALITIES_GEOJSON as unknown as GeoJSONSourceSpecification["data"],
        });
      }
      if (!map.getLayer(LAYER_IDS.districtMask)) {
        map.addLayer(
          {
            id: LAYER_IDS.districtMask,
            type: "fill",
            source: EXTERIOR_MASK_SOURCE_ID,
            paint: {
              "fill-color": darkMode ? "#020617" : "#142334",
              "fill-opacity": baseStyle === "satellite" ? 0.24 : 0.08,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.districtBorderHalo)) {
        map.addLayer(
          {
            id: LAYER_IDS.districtBorderHalo,
            type: "line",
            source: JURISDICTION_SOURCE_ID,
            paint: {
              "line-color": baseStyle === "satellite" ? "#ffea00" : "#279b48",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 5, 16, 7.5],
              "line-opacity": 0.28,
              "line-blur": 1.6,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.districtBorderLine)) {
        map.addLayer(
          {
            id: LAYER_IDS.districtBorderLine,
            type: "line",
            source: JURISDICTION_SOURCE_ID,
            paint: {
              "line-color": baseStyle === "satellite" ? "#ffea00" : "#142334",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.8, 16, 2.8],
              "line-dasharray": [4, 2.2],
              "line-opacity": 0.85,
            },
          },
          insertBeforeId,
        );
      }
      const styleTextFont = resolveStyleTextFont(map);
      if (styleTextFont && !map.getLayer(LAYER_IDS.localityLabels)) {
        map.addLayer({
          id: LAYER_IDS.localityLabels,
          type: "symbol",
          source: LOCALITIES_SOURCE_ID,
          minzoom: 11,
          maxzoom: 14.6,
          layout: {
            "text-field": ["get", "nombre"],
            "text-font": styleTextFont,
            "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10.5, 14, 12.5],
            "text-transform": "uppercase",
            "text-letter-spacing": 0.08,
            "text-allow-overlap": false,
          },
          paint: {
            "text-color": baseStyle === "satellite" ? "#fef08a" : "#142334",
            "text-halo-color": baseStyle === "satellite" ? "#0f172a" : "#ffffff",
            "text-halo-width": 1.6,
            "text-opacity": 0.82,
          },
        });
      }

      // 1. Fuentes GeoJSON con viewport culling estricto + aislamiento de zona en foco
      const visibleVeg = filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds);
      if (!map.getSource(VEGETATION_SOURCE_ID)) {
        map.addSource(VEGETATION_SOURCE_ID, { type: "geojson", data: visibleVeg });
      } else {
        (map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource).setData(visibleVeg);
      }

      const visibleCommons = filterFeaturesInBounds(urbanCommonsGeoJson, bounds);
      if (!map.getSource(COMMONS_SOURCE_ID)) {
        map.addSource(COMMONS_SOURCE_ID, { type: "geojson", data: visibleCommons });
      } else {
        (map.getSource(COMMONS_SOURCE_ID) as GeoJSONSource).setData(visibleCommons);
      }

      const visibleZonas = fitManagedTerritory && !isolateSingleZone
        ? activeZonas
        : filterZonasForViewport(activeZonas, bounds, targetZonaId, isolateSingleZone);
      if (!map.getSource(ZONAS_SOURCE_ID)) {
        map.addSource(ZONAS_SOURCE_ID, {
          type: "geojson",
          data: visibleZonas,
          promoteId: "id_zona",
        });
      } else {
        (map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource).setData(visibleZonas);
      }

      const scopeSim = <G extends { type: string; coordinates: unknown }, P extends { id_zona: string }>(
        col: { type: "FeatureCollection"; features: Array<{ type: "Feature"; id?: string | number; properties: P; geometry: G }> },
      ) => {
        const scoped =
          isolateSingleZone && targetZonaId
            ? { ...col, features: col.features.filter((f) => f.properties.id_zona === targetZonaId) }
            : col;
        return filterFeaturesInBounds(scoped as Parameters<typeof filterFeaturesInBounds>[0], bounds);
      };

      const ensureGeoSource = (id: string, data: unknown) => {
        if (!map.getSource(id)) {
          map.addSource(id, { type: "geojson", data: data as GeoJSONSourceSpecification["data"] });
        } else {
          (map.getSource(id) as GeoJSONSource).setData(data as GeoJSONSourceSpecification["data"]);
        }
      };

      ensureGeoSource(
        SIM_BUILDINGS_SOURCE_ID,
        isOfflineFallback ? scopeSim(simScene.affectedBuildings) : EMPTY_FC,
      );
      ensureGeoSource(SIM_FLOOD_SOURCE_ID, scopeSim(simScene.floodPolygons));
      ensureGeoSource(SIM_FLOOD_RIPPLES_SOURCE_ID, scopeSim(simScene.floodRipples));
      ensureGeoSource(SIM_FIRE_SOURCE_ID, scopeSim(simScene.fireVolumes));
      ensureGeoSource(SIM_SLIDE_PITS_SOURCE_ID, scopeSim(simScene.landslidePits));
      ensureGeoSource(SIM_SLIDE_CRACKS_SOURCE_ID, scopeSim(simScene.landslideCracks));
      ensureGeoSource(SIM_FLOOD_HOTSPOTS_SOURCE_ID, scopeSim(simScene.floodHotspots));
      ensureGeoSource(SIM_FIRE_HOTSPOTS_SOURCE_ID, scopeSim(simScene.fireHotspots));
      ensureGeoSource(SIM_SLIDE_HOTSPOTS_SOURCE_ID, scopeSim(simScene.landslideHotspots));

      // 2. Capas de SUELO (renderizadas debajo de los edificios 3D para que las auras y grietas nazcan desde la calle y no floten sobre techos)
      if (!map.getLayer(LAYER_IDS.zonasFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.zonasFill,
            type: "fill",
            source: ZONAS_SOURCE_ID,
            filter: buildZonasFilter(filters, "zona"),
            paint: {
              "fill-color": [
                "match",
                ["get", "tipo_amenaza"],
                "inundacion",
                "#3b82f6",
                "incendio_forestal",
                "#ef4444",
                "deslizamiento",
                "#f97316",
                "#64748b",
              ],
              "fill-opacity": [
                "case",
                ["==", ["get", "id_zona"], targetZonaId ?? ""],
                0.1,
                0.04,
              ],
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.zonasOutline)) {
        map.addLayer(
          {
            id: LAYER_IDS.zonasOutline,
            type: "line",
            source: ZONAS_SOURCE_ID,
            filter: buildZonasFilter(filters, "zona"),
            paint: {
              "line-color": [
                "match",
                ["get", "tipo_amenaza"],
                "inundacion",
                "#1d4ed8",
                "incendio_forestal",
                "#dc2626",
                "deslizamiento",
                "#ea580c",
                "#475569",
              ],
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.9, 16, 2.0],
              "line-dasharray": [3, 2],
              "line-opacity": 0.55,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.vegetationParkFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationParkFill,
            type: "fill",
            source: VEGETATION_SOURCE_ID,
            minzoom: 11.5,
            filter: ["==", ["get", "capa"], "parque_base"],
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.42,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.vegetationCanopy2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationCanopy2d,
            type: "fill",
            source: VEGETATION_SOURCE_ID,
            minzoom: 12.0,
            filter: [
              "in",
              ["get", "capa"],
              ["literal", ["copa_baja", "copa_media", "copa_alta"]],
            ],
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.9,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.commons2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.commons2d,
            type: "fill",
            source: COMMONS_SOURCE_ID,
            minzoom: 12.6,
            paint: {
              "fill-color": ["get", "color"],
              "fill-outline-color": "#142334",
              "fill-opacity": 0.85,
            },
          },
          insertBeforeId,
        );
      }

      // Auras gaussianas GPU puras (type: "heatmap") SIN esferas sólidas ni bordes circulares duros
      if (!map.getLayer(LAYER_IDS.simFloodAura)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFloodAura,
            type: "heatmap",
            source: SIM_FLOOD_HOTSPOTS_SOURCE_ID,
            paint: {
              "heatmap-weight": [
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "intensidad"], 0.6],
                0,
                0.25,
                1,
                1,
              ],
              "heatmap-intensity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                0.65,
                15.5,
                1.05,
                18,
                1.3,
              ],
              "heatmap-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                14,
                14,
                24,
                15.8,
                38,
                18,
                56,
              ],
              "heatmap-opacity": 0.56,
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(14, 165, 233, 0)",
                0.22,
                "rgba(56, 189, 248, 0.20)",
                0.5,
                "rgba(14, 165, 233, 0.40)",
                0.78,
                "rgba(2, 132, 199, 0.58)",
                1,
                "rgba(3, 105, 161, 0.72)",
              ],
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simFireAura)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFireAura,
            type: "heatmap",
            source: SIM_FIRE_HOTSPOTS_SOURCE_ID,
            paint: {
              "heatmap-weight": [
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "intensidad"], 0.6],
                0,
                0.3,
                1,
                1,
              ],
              "heatmap-intensity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                0.7,
                15.5,
                1.1,
                18,
                1.35,
              ],
              "heatmap-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                14,
                14,
                24,
                15.8,
                36,
                18,
                54,
              ],
              "heatmap-opacity": 0.58,
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(220, 38, 38, 0)",
                0.22,
                "rgba(239, 68, 68, 0.20)",
                0.5,
                "rgba(249, 115, 22, 0.42)",
                0.8,
                "rgba(234, 88, 12, 0.60)",
                1,
                "rgba(245, 158, 11, 0.72)",
              ],
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simSlideAura)) {
        map.addLayer(
          {
            id: LAYER_IDS.simSlideAura,
            type: "heatmap",
            source: SIM_SLIDE_HOTSPOTS_SOURCE_ID,
            paint: {
              "heatmap-weight": [
                "interpolate",
                ["linear"],
                ["coalesce", ["get", "intensidad"], 0.6],
                0,
                0.25,
                1,
                1,
              ],
              "heatmap-intensity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                0.65,
                15.5,
                1.0,
                18,
                1.25,
              ],
              "heatmap-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                12,
                14,
                20,
                15.8,
                32,
                18,
                46,
              ],
              "heatmap-opacity": 0.5,
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(154, 52, 18, 0)",
                0.25,
                "rgba(180, 83, 9, 0.18)",
                0.55,
                "rgba(120, 53, 15, 0.38)",
                0.82,
                "rgba(68, 64, 60, 0.54)",
                1,
                "rgba(41, 37, 36, 0.68)",
              ],
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.simFloodRipples)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFloodRipples,
            type: "line",
            source: SIM_FLOOD_RIPPLES_SOURCE_ID,
            paint: {
              "line-color": "#7dd3fc",
              "line-width": 1.4,
              "line-dasharray": [2, 2],
              "line-opacity": 0.55,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simSlideCracks)) {
        map.addLayer(
          {
            id: LAYER_IDS.simSlideCracks,
            type: "line",
            source: SIM_SLIDE_CRACKS_SOURCE_ID,
            paint: {
              "line-color": "#292524",
              "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.3, 16, 2.6],
              "line-opacity": 0.85,
            },
          },
          insertBeforeId,
        );
      }

      // Áreas invisibles de hit-test para que al hacer clic en cualquier aura se abra su popup informativo
      for (const [hitId, srcId] of [
        [LAYER_IDS.simFloodHit, SIM_FLOOD_HOTSPOTS_SOURCE_ID],
        [LAYER_IDS.simFireHit, SIM_FIRE_HOTSPOTS_SOURCE_ID],
        [LAYER_IDS.simSlideHit, SIM_SLIDE_HOTSPOTS_SOURCE_ID],
      ] as const) {
        if (!map.getLayer(hitId)) {
          map.addLayer(
            {
              id: hitId,
              type: "circle",
              source: srcId,
              paint: {
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 8, 15.5, 18, 18, 26],
                "circle-color": "#000000",
                "circle-opacity": 0.005,
                "circle-stroke-opacity": 0,
              },
            },
            insertBeforeId,
          );
        }
      }

      // Huellas 2D de edificios OSM + huellas 2D coloreadas por gradiente de amenaza
      if (buildingSourceId && map.getSource(buildingSourceId)) {
        if (!map.getLayer(LAYER_IDS.contextBuildings2d)) {
          map.addLayer(
            {
              id: LAYER_IDS.contextBuildings2d,
              source: buildingSourceId,
              "source-layer": buildingSourceLayer,
              type: "fill",
              minzoom: 12.4,
              paint: {
                "fill-color": darkMode ? "#263447" : "#e8e2d8",
                "fill-outline-color": darkMode ? "#3b4a5e" : "#c9c1b5",
                "fill-opacity": 0.96,
              },
            },
            insertBeforeId,
          );
        }
      }
      if (!map.getLayer(LAYER_IDS.simBuildings2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simBuildings2d,
            type: "fill",
            source: SIM_BUILDINGS_SOURCE_ID,
            paint: {
              "fill-color": AFFECTED_BUILDING_COLOR_EXPR,
              "fill-outline-color": "#142334",
              "fill-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      // Capas auxiliares legacy (mantenidas ocultas salvo fallback)
      if (!map.getLayer(LAYER_IDS.simFlood2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFlood2d,
            type: "fill",
            source: SIM_FLOOD_SOURCE_ID,
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": ["case", ["==", ["get", "capa"], "agua_nucleo"], 0.62, 0.36],
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simSlidePits2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simSlidePits2d,
            type: "fill",
            source: SIM_SLIDE_PITS_SOURCE_ID,
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simFire2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFire2d,
            type: "fill",
            source: SIM_FIRE_SOURCE_ID,
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.88,
            },
          },
          insertBeforeId,
        );
      }

      // 3. Capas VOLUMÉTRICAS 2.5D (edificios OSM reales + coloreado directo por amenaza sobre cada vivienda real)
      if (buildingSourceId && map.getSource(buildingSourceId)) {
        if (!map.getLayer(LAYER_IDS.contextBuildings3d)) {
          map.addLayer(
            {
              id: LAYER_IDS.contextBuildings3d,
              source: buildingSourceId,
              "source-layer": buildingSourceLayer,
              type: "fill-extrusion",
              minzoom: 12.6,
              filter: ["!", ["has", "hide_3d"]],
              paint: {
                "fill-extrusion-color": darkMode
                  ? [
                      "interpolate",
                      ["linear"],
                      ["coalesce", ["get", "render_height"], 8],
                      0,
                      "#223044",
                      18,
                      "#2b3b50",
                      45,
                      "#34465c",
                      120,
                      "#3f5268",
                    ]
                  : [
                      "interpolate",
                      ["linear"],
                      ["coalesce", ["get", "render_height"], 8],
                      0,
                      "#efe9df",
                      10,
                      "#e6ded2",
                      22,
                      "#d9d2c6",
                      45,
                      "#cdd3d7",
                      90,
                      "#bcc7d1",
                      160,
                      "#a9b6c3",
                    ],
                "fill-extrusion-height": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  12.6,
                  0,
                  14.2,
                  ["max", 6, ["coalesce", ["get", "render_height"], 10]],
                ],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
                "fill-extrusion-vertical-gradient": true,
                "fill-extrusion-opacity": 0.98,
              },
            },
            insertBeforeId,
          );
        }

        if (!map.getLayer(LAYER_IDS.contextBuildingsOutline)) {
          map.addLayer(
            {
              id: LAYER_IDS.contextBuildingsOutline,
              source: buildingSourceId,
              "source-layer": buildingSourceLayer,
              type: "line",
              minzoom: 14.4,
              paint: {
                "line-color": darkMode ? "#4d5f75" : "#8f9aa6",
                "line-width": ["interpolate", ["linear"], ["zoom"], 14.4, 0.35, 18, 1.1],
                "line-opacity": 0.45,
              },
            },
            insertBeforeId,
          );
        }
      }

      if (!map.getLayer(LAYER_IDS.simBuildings3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simBuildings3d,
            type: "fill-extrusion",
            source: SIM_BUILDINGS_SOURCE_ID,
            paint: {
              "fill-extrusion-color": AFFECTED_BUILDING_COLOR_EXPR,
              "fill-extrusion-base": 0,
              "fill-extrusion-height": [
                "interpolate",
                ["linear"],
                ["zoom"],
                12.6,
                0,
                14.2,
                ["coalesce", ["get", "altura_m"], 10.22],
              ],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.98,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.vegetationTrees3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationTrees3d,
            type: "fill-extrusion",
            source: VEGETATION_SOURCE_ID,
            minzoom: 11.8,
            filter: [
              "in",
              ["get", "capa"],
              ["literal", ["tronco", "copa_baja", "copa_media", "copa_alta"]],
            ],
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 6],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.96,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.commons3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.commons3d,
            type: "fill-extrusion",
            source: COMMONS_SOURCE_ID,
            minzoom: 12.6,
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 0.4],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.94,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.simFlood3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFlood3d,
            type: "fill-extrusion",
            source: SIM_FLOOD_SOURCE_ID,
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": 0,
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 0.7],
              "fill-extrusion-opacity": 0.62,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simSlidePits3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simSlidePits3d,
            type: "fill-extrusion",
            source: SIM_SLIDE_PITS_SOURCE_ID,
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 0.45],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.96,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.simFire3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.simFire3d,
            type: "fill-extrusion",
            source: SIM_FIRE_SOURCE_ID,
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 4],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 8],
              "fill-extrusion-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.caucesLine)) {
        map.addLayer({
          id: LAYER_IDS.caucesLine,
          type: "line",
          source: ZONAS_SOURCE_ID,
          filter: buildZonasFilter(filters, "cauce"),
          paint: {
            "line-color": "#0284c7",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 16, 5],
            "line-dasharray": [2, 1.5],
            "line-opacity": 0.92,
          },
        });
      }

      // 4.5 Movilidad urbana viva (vehículos en vías reales + peatones en andenes, zoom >= 14.2)
      const initialMobility =
        showMobility && map.getZoom() >= MOBILITY_MIN_ZOOM
          ? buildMobilityState({
              bounds,
              renderedRoads: extractRenderedRoadPaths(map),
              zonas: activeZonas,
            })
          : { paths: [], vehicles: [], pedestrians: [] };
      mobilityStateRef.current = initialMobility;
      const initialMobFrame = stepMobilityState(initialMobility, 0);

      ensureGeoSource(MOBILITY_VEHICLES_SOURCE_ID, initialMobFrame.vehicles);
      ensureGeoSource(MOBILITY_PEDESTRIANS_SOURCE_ID, initialMobFrame.pedestrians);

      if (!map.getLayer(LAYER_IDS.mobilityVehicles2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.mobilityVehicles2d,
            type: "fill",
            source: MOBILITY_VEHICLES_SOURCE_ID,
            minzoom: MOBILITY_MIN_ZOOM,
            paint: {
              "fill-color": ["get", "color"],
              "fill-outline-color": "#ffffff",
              "fill-opacity": 0.94,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.mobilityVehicles3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.mobilityVehicles3d,
            type: "fill-extrusion",
            source: MOBILITY_VEHICLES_SOURCE_ID,
            minzoom: MOBILITY_MIN_ZOOM,
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": 0.2,
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 1.6],
              "fill-extrusion-opacity": 0.96,
            },
          },
          insertBeforeId,
        );
      }
      if (!map.getLayer(LAYER_IDS.mobilityPedestrians)) {
        map.addLayer(
          {
            id: LAYER_IDS.mobilityPedestrians,
            type: "circle",
            source: MOBILITY_PEDESTRIANS_SOURCE_ID,
            minzoom: MOBILITY_MIN_ZOOM,
            paint: {
              "circle-color": ["get", "color"],
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 14.2, 2.6, 17, 4.4],
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 1.2,
              "circle-opacity": 0.95,
            },
          },
          insertBeforeId,
        );
      }

      syncVisibilityForDimension(
        map,
        viewDimension,
        showVegetation,
        showCommons,
        showJurisdiction,
        showMobility,
      );
      idleBuildingSyncKeyRef.current = "";
      syncRealAffectedBuildings(map, targetZonaId);
    },
    [
      activeZonas,
      fitManagedTerritory,
      baseStyle,
      darkMode,
      filters,
      isOfflineFallback,
      isolateSingleZone,
      mode,
      resolveEffectiveIs3D,
      selectedZonaId,
      showCommons,
      showJurisdiction,
      showMobility,
      showTerrain,
      showVegetation,
      simScene,
      syncRealAffectedBuildings,
      syncVisibilityForDimension,
      terrainExaggeration,
      urbanCommonsGeoJson,
      viewDimension,
    ],
  );

  const applyDomainLayersRef = useRef(applyDomainLayers);
  applyDomainLayersRef.current = applyDomainLayers;

  /**
   * Capas oficiales de datos abiertos (arroyos y estaciones de bomberos).
   * Se cargan de forma perezosa, se sanean antes de `addSource` y se insertan
   * por debajo de labels/pines para no tapar la lectura del mapa.
   */
  const syncContextLayers = useCallback(
    (map: MapLibreMap) => {
      if (!map.getStyle()) return;

      const active = contextLayers ?? [];
      const requestId = ++openContextRequestRef.current;
      const desiredIds = active.map(
        (layer) => `${OPEN_LAYER_PREFIX}${layer.id}`,
      );

      for (const id of openLayerIdListRef.current) {
        if (!desiredIds.includes(id)) removeOpenLayerGroup(map, id);
      }
      openLayerIdListRef.current = desiredIds;

      // Los cauces sintéticos del modelo de amenaza se ocultan cuando la capa
      // oficial de arroyos está activa para no duplicar el mismo trazado.
      const hasOfficialArroyos = active.some(
        (layer) => layer.id === "arroyos_miciudad",
      );
      if (map.getLayer(LAYER_IDS.caucesLine)) {
        map.setLayoutProperty(
          LAYER_IDS.caucesLine,
          "visibility",
          hasOfficialArroyos ? "none" : "visible",
        );
      }

      if (active.length === 0) {
        setContextStatus({});
        return;
      }

      const initialBeforeId = findLabelInsertBeforeId(map);

      for (const layer of active) {
        const layerId = `${OPEN_LAYER_PREFIX}${layer.id}`;
        if (map.getLayer(layerId) || map.getLayer(`${layerId}-casing`)) {
          setContextStatus((prev) =>
            prev[layer.id]
              ? prev
              : { ...prev, [layer.id]: { state: "ready" } },
          );
          continue;
        }

        setContextStatus((prev) => ({
          ...prev,
          [layer.id]: { state: "loading" },
        }));

        void (async () => {
          try {
            const response = await fetch(layer.url);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const raw: unknown = await response.json();
            if (requestId !== openContextRequestRef.current) return;

            const cleaned = sanitizeContextGeoJson(raw);
            if (cleaned.drawable === 0) {
              throw new Error("el GeoJSON no tiene geometrías dibujables");
            }

            const beforeId =
              initialBeforeId && map.getLayer(initialBeforeId)
                ? initialBeforeId
                : undefined;

            if (!map.getSource(layerId)) {
              map.addSource(layerId, {
                type: "geojson",
                data: cleaned.data as unknown as GeoJSONSourceSpecification["data"],
                ...(layer.id.includes("arroyos")
                  ? { promoteId: "objectid" }
                  : {}),
              });
            }

            if (layer.type === "line" && layer.id.includes("arroyos")) {
              const casingId = `${layerId}-casing`;
              const channeledId = `${layerId}-channeled`;
              const closedId = `${layerId}-closed`;
              const labelsId = `${layerId}-labels`;

              // 1. Casing sutil SOLO en zoom cercano (>= 14.2) para no ensuciar la vista panorámica
              if (!map.getLayer(casingId)) {
                map.addLayer(
                  {
                    id: casingId,
                    type: "line",
                    source: layerId,
                    minzoom: 14.2,
                    filter: ["==", ["get", "es_critico"], true],
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": "rgba(3, 45, 66, 0.36)",
                      "line-width": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        14.2,
                        3.2,
                        18,
                        6.8,
                      ],
                      "line-blur": 0.9,
                      "line-opacity": 0.35,
                    },
                  },
                  beforeId,
                );
              }

              // 2. Cauces activos / no canalizados o viacanal (trazo fino y limpio desde z11 sin saturar Barranquilla)
              if (!map.getLayer(layerId)) {
                map.addLayer(
                  {
                    id: layerId,
                    type: "line",
                    source: layerId,
                    filter: ["==", ["get", "es_critico"], true],
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": "#0284c7",
                      "line-width": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        11,
                        0.95,
                        13.5,
                        1.65,
                        15.5,
                        2.8,
                        18,
                        4.4,
                      ],
                      "line-opacity": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        11,
                        0.52,
                        13.5,
                        0.72,
                        16,
                        0.88,
                      ],
                    },
                  },
                  beforeId,
                );
              }

              // 3. Arroyos ya canalizados abiertos / naturales (solo al acercarse z >= 13.8 en tono suave)
              if (!map.getLayer(channeledId)) {
                map.addLayer(
                  {
                    id: channeledId,
                    type: "line",
                    source: layerId,
                    minzoom: 13.8,
                    filter: [
                      "all",
                      ["!=", ["get", "es_critico"], true],
                      ["!=", ["get", "es_cerrado"], true],
                    ],
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": "#38bdf8",
                      "line-width": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        13.8,
                        0.9,
                        16,
                        1.8,
                        18,
                        2.5,
                      ],
                      "line-opacity": 0.42,
                    },
                  },
                  beforeId,
                );
              }

              // 4. Box-culvert subterráneos (Canalizado_cerrado, punteado discreto desde z >= 14)
              if (!map.getLayer(closedId)) {
                map.addLayer(
                  {
                    id: closedId,
                    type: "line",
                    source: layerId,
                    minzoom: 14.0,
                    filter: ["==", ["get", "es_cerrado"], true],
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": "#64748b",
                      "line-width": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        14,
                        1.0,
                        17,
                        1.8,
                      ],
                      "line-dasharray": [2.2, 2],
                      "line-opacity": 0.45,
                    },
                  },
                  beforeId,
                );
              }

              // 5. Los 83 nombres reales de arroyos sobre la línea (excluyendo vacíos y genérico "Viacanal")
              const fontStack = resolveStyleTextFont(map);
              if (fontStack && !map.getLayer(labelsId)) {
                map.addLayer({
                  id: labelsId,
                  type: "symbol",
                  source: layerId,
                  minzoom: 13.8,
                  filter: ["!=", ["get", "nombre_label"], ""],
                  layout: {
                    "symbol-placement": "line",
                    "symbol-spacing": 340,
                    "text-field": ["get", "nombre_label"],
                    "text-font": fontStack,
                    "text-size": [
                      "interpolate",
                      ["linear"],
                      ["zoom"],
                      13.8,
                      10,
                      16.5,
                      11.5,
                    ],
                    "text-max-angle": 35,
                  },
                  paint: {
                    "text-color":
                      baseStyleRef.current === "satellite" ? "#bae6fd" : "#0369a1",
                    "text-halo-color":
                      baseStyleRef.current === "satellite" ? "#0f172a" : "#ffffff",
                    "text-halo-width": 1.6,
                    "text-opacity": 0.92,
                  },
                });
              }
            } else if (layer.type === "line") {
              if (!map.getLayer(layerId)) {
                map.addLayer(
                  {
                    id: layerId,
                    type: "line",
                    source: layerId,
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                      "line-color": layer.color,
                      "line-width": [
                        "interpolate",
                        ["linear"],
                        ["zoom"],
                        10,
                        1.2,
                        14,
                        2.2,
                        18,
                        4.2,
                      ],
                      "line-opacity": 0.85,
                    },
                  },
                  beforeId,
                );
              }
            } else if (!map.getLayer(layerId)) {
              map.addLayer(
                {
                  id: layerId,
                  type: "circle",
                  source: layerId,
                  paint: {
                    "circle-color": layer.color,
                    "circle-radius": [
                      "interpolate",
                      ["linear"],
                      ["zoom"],
                      10,
                      4,
                      14,
                      6.5,
                      18,
                      10,
                    ],
                    "circle-stroke-color": "#ffffff",
                    "circle-stroke-width": 2,
                    "circle-opacity": 0.96,
                  },
                },
                beforeId,
              );
            }

            setContextStatus((prev) => ({
              ...prev,
              [layer.id]: {
                state: "ready",
                drawable: cleaned.drawable,
                total: cleaned.total,
              },
            }));
          } catch (error) {
            if (requestId !== openContextRequestRef.current) return;
            setContextStatus((prev) => ({
              ...prev,
              [layer.id]: {
                state: "error",
                error: error instanceof Error ? error.message : "Error de carga",
              },
            }));
          }
        })();
      }
    },
    [contextLayers, mode],
  );

  const syncContextLayersRef = useRef(syncContextLayers);
  syncContextLayersRef.current = syncContextLayers;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) {
      syncContextLayers(map);
    } else {
      const onIdle = () => syncContextLayers(map);
      map.once("idle", onIdle);
      return () => {
        map.off("idle", onIdle);
      };
    }
  }, [syncContextLayers]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const startOffline =
      typeof navigator !== "undefined" && navigator.onLine === false;

    const initialStyle = startOffline
      ? createOfflineBarranquillaStyle(darkMode)
      : baseStyle === "satellite"
        ? ESRI_SATELLITE_STYLE
        : OPENFREEMAP_LIBERTY_STYLE;

    let usingOfflineStyle = startOffline;
    if (usingOfflineStyle) setIsOfflineFallback(true);

    const map = new MapLibreMap({
      container,
      style: initialStyle,
      center: DEFAULT_CAMERA.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      minZoom: 11,
      maxZoom: baseStyle === "satellite" ? MAX_SATELLITE_ZOOM : MAX_VECTOR_ZOOM,
      maxBounds: fitManagedTerritory
        ? [[-75.04, 10.85], [-74.63, 11.11]]
        : BARRANQUILLA_MAX_BOUNDS,
      attributionControl: false,
      maxTileCacheSize: 80,
      refreshExpiredTiles: false,
      fadeDuration: 120,
      cancelPendingTileRequestsWhileZooming: true,
      canvasContextAttributes: { antialias: true },
    });

    mapRef.current = map;

    map.on("style.load", () => {
      setIsStyleLoading(false);
      if (managedTerritoryBounds && !fittedManagedTerritory.current && !selectedZonaId) {
        map.fitBounds(managedTerritoryBounds, { padding: 32, duration: 0, maxZoom: 13 });
        fittedManagedTerritory.current = true;
      }
      syncInmuebleLayersRef.current(map);
      applyDomainLayersRef.current(map);
      syncContextLayersRef.current(map);
    });

    const scheduleBuildingTileSync = (delayMs = 200) => {
      if (sourceDataTimerRef.current) clearTimeout(sourceDataTimerRef.current);
      sourceDataTimerRef.current = setTimeout(() => {
        if (!mapRef.current || !mapRef.current.getStyle()) return;
        if (isMovingRef.current) {
          scheduleBuildingTileSync(220);
          return;
        }
        syncRealAffectedBuildingsRef.current(mapRef.current);
      }, delayMs);
    };

    map.on("sourcedata", (ev) => {
      const bSourceId = buildingSourceMetaRef.current?.sourceId;
      if (
        (bSourceId && ev.sourceId !== bSourceId) ||
        ev.sourceId.startsWith("pulsobq-") ||
        ev.sourceDataType === "metadata"
      ) {
        return;
      }
      scheduleBuildingTileSync(180);
    });

    map.on("idle", () => {
      setIsStyleLoading(false);
      if (!map.getLayer(LAYER_IDS.zonasFill)) {
        applyDomainLayersRef.current(map);
        return;
      }
      const c = map.getCenter();
      const idleKey = `${baseStyleRef.current}|${map.getZoom().toFixed(2)}|${c.lng.toFixed(4)}|${c.lat.toFixed(4)}`;
      if (idleBuildingSyncKeyRef.current !== idleKey) {
        idleBuildingSyncKeyRef.current = idleKey;
        syncRealAffectedBuildingsRef.current(map);
      }
    });

    map.on("error", (ev) => {
      const errSrc = (ev as { sourceId?: string })?.sourceId;
      if (errSrc === TERRAIN_SOURCE_ID) {
        try {
          map.setTerrain(null);
        } catch {
          // Relieve ya desactivado
        }
        return;
      }
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      if (!usingOfflineStyle && (offline || (!errSrc && !map.getLayer(LAYER_IDS.zonasFill)))) {
        usingOfflineStyle = true;
        setIsOfflineFallback(true);
        setIsStyleLoading(false);
        map.setStyle(createOfflineBarranquillaStyle(darkMode));
      } else if (ev?.error) {
        console.debug("[MapLibre]", ev.error.message || ev.error);
      }
    });

    map.on("rotate", () => {
      if (compassNeedleRef.current) {
        compassNeedleRef.current.style.transform = `rotate(${-map.getBearing()}deg)`;
      }
    });

    const setPointerCursor = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const resetCursor = () => {
      map.getCanvas().style.cursor = "";
    };

    const simPriorityLayers = [
      LAYER_IDS.simBuildings3d,
      LAYER_IDS.simBuildings2d,
      LAYER_IDS.simFloodHit,
      LAYER_IDS.simFireHit,
      LAYER_IDS.simSlideHit,
      LAYER_IDS.simSlideCracks,
      LAYER_IDS.zonasFill,
    ];

    const handlePrioritizedDisasterClick = (e: MapLayerMouseEvent) => {
      const activeLayers = simPriorityLayers.filter((id) => Boolean(map.getLayer(id)));
      if (activeLayers.length === 0) return;
      // Si se hizo clic sobre un arroyo/bombero oficial, dejar que handleOpenDataClick responda
      const openLayers = openLayerIdListRef.current
        .flatMap((id) => [id, `${id}-casing`, `${id}-channeled`, `${id}-closed`])
        .filter((id) => Boolean(map.getLayer(id)));
      if (
        openLayers.length > 0 &&
        map.queryRenderedFeatures(e.point, { layers: openLayers }).length > 0
      ) {
        return;
      }

      let feature: ReturnType<MapLibreMap["queryRenderedFeatures"]>[number] | undefined;
      for (const lid of activeLayers) {
        const hit = map.queryRenderedFeatures(e.point, { layers: [lid] })[0];
        if (hit?.properties) {
          feature = hit;
          break;
        }
      }
      if (!feature?.properties) return;
      const props = feature.properties as Record<string, unknown>;
      const html = buildDisasterPopupHtml(props);
      popupRef.current?.remove();
      popupRef.current = new Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "320px",
        className: "pulsobq-popup",
      })
        .setLngLat(e.lngLat)
        .setHTML(html)
        .addTo(map);
      const zonaId = String(props.id_zona ?? props.zona_id ?? "");
      const rawThreat = String(props.tipo_amenaza ?? "inundacion");
      const tipoAmenaza: TipoAmenaza =
        rawThreat === "deslizamiento" || rawThreat === "incendio_forestal"
          ? rawThreat
          : "inundacion";
      const intensidad = Number(props.intensidad ?? 0.85);
      const score = Math.max(
        50,
        Math.min(100, Math.round(Number(props.puntaje_riesgo ?? 62 + intensidad * 36))),
      );
      const nivel =
        score >= 85
          ? "CRITICO"
          : score >= 65
            ? "ALTO"
            : score >= 40
              ? "MODERADO"
              : "BAJO";
      const featureId = String(
        props.id ??
          props.id_inmueble ??
          props.codigo ??
          `${zonaId || "EV"}-${e.lngLat.lng.toFixed(4)}-${e.lngLat.lat.toFixed(4)}`,
      );

      if (onSelectFeatureRef.current) {
        popupRef.current?.remove();
        popupRef.current = null;
        onSelectFeatureRef.current({
          kind: props.elemento === "zona" ? "zona" : "evento",
          id: featureId,
          zona_id: zonaId,
          titulo: String(
            props.nombre_zona ??
              props.barrio ??
              props.etiqueta ??
              `Evento ${zonaId || featureId}`,
          ),
          subtitulo: String(
            props.barrios ??
              props.barrio ??
              props.rango ??
              `Sector ${zonaId}`,
          ),
          tipo_amenaza: tipoAmenaza,
          score,
          amenaza_pct: Math.min(98, Math.round(score * 0.96)),
          vuln_fisica_pct: Math.min(95, Math.round(score * 0.9)),
          vuln_social_pct: Math.min(92, Math.round(score * 0.84)),
          nivel,
          recomendacion:
            nivel === "CRITICO"
              ? "REUBICAR"
              : nivel === "ALTO"
                ? "MITIGAR"
                : "VIGILAR",
          efecto: String(
            props.efecto ??
              props.descripcion ??
              "Afectación puntual registrada en el gemelo territorial.",
          ),
          detalle: props.umbral_mm_h
            ? `Umbral de lluvia: ${props.umbral_mm_h} mm/h · ${String(props.rango ?? "Severidad activa")}`
            : String(props.rango ?? "Monitoreo territorial activo"),
        });
      }

      if (onSelectZonaRef.current && zonaId) {
        onSelectZonaRef.current({
          ...props,
          id_zona: zonaId,
        } as unknown as ZonaAmenazaProperties);
      }
    };

    const handleInmuebleClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature?.properties) return;
      const inm = feature.properties as unknown as Inmueble25DProperties;
      if (onSelectFeatureRef.current) {
        onSelectFeatureRef.current({
          kind: "inmueble",
          id: inm.id_inmueble,
          zona_id: inm.id_zona,
          titulo: inm.barrio || inm.id_inmueble,
          subtitulo: `${inm.localidad || "Barranquilla"} · ${inm.num_personas} pers. · ${inm.personas_vulnerables ?? 0} vulnerables (Ley 1581)`,
          tipo_amenaza: inm.tipo_amenaza,
          score: inm.puntaje_riesgo,
          amenaza_pct: inm.score_amenaza == null ? undefined : Math.round(inm.score_amenaza * 100),
          vuln_fisica_pct: inm.vuln_fisica == null ? undefined : Math.round(inm.vuln_fisica * 100),
          vuln_social_pct: inm.vuln_social == null ? undefined : Math.round(inm.vuln_social * 100),
          nivel: inm.nivel_riesgo,
          recomendacion: inm.medida_recomendada,
          efecto: `Predio priorizado #${inm.posicion_priorizacion} (${inm.num_pisos} piso(s)).`,
          detalle: inm.construccion_nueva_2026
            ? "Construcción 2026 monitoreada bajo Ley 1523."
            : "Evaluación predial agregada Ley 1523 / 1581.",
        });
      }
      if (onSelectInmuebleRef.current) {
        onSelectInmuebleRef.current(inm);
      }
    };

    map.on("click", handlePrioritizedDisasterClick);
    for (const lid of simPriorityLayers) {
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }

    const handleMobilityClick =
      (kind: "vehicle" | "pedestrian") => (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature?.properties) return;
        const html = buildMobilityPopupHtml(
          kind,
          feature.properties as Record<string, unknown>,
        );
        popupRef.current?.remove();
        popupRef.current = new Popup({
          closeButton: true,
          closeOnClick: true,
          maxWidth: "300px",
          className: "pulsobq-popup",
        })
          .setLngLat(e.lngLat)
          .setHTML(html)
          .addTo(map);
      };

    for (const lid of [LAYER_IDS.mobilityVehicles3d, LAYER_IDS.mobilityVehicles2d]) {
      map.on("click", lid, handleMobilityClick("vehicle"));
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }
    map.on("click", LAYER_IDS.mobilityPedestrians, handleMobilityClick("pedestrian"));
    map.on("mouseenter", LAYER_IDS.mobilityPedestrians, setPointerCursor);
    map.on("mouseleave", LAYER_IDS.mobilityPedestrians, resetCursor);

    const handleCommonClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature?.properties) return;
      const props = feature.properties as Record<string, unknown>;
      const html = `
        <div class="pulsobq-popup-card">
          <p class="pulsobq-popup-kicker">Espacio comunitario · ${escapeHtml(props.id_zona ?? "BAQ")}</p>
          <p class="pulsobq-popup-title">${escapeHtml(props.nombre ?? "Zona común")}</p>
          <dl class="pulsobq-popup-grid">
            <dt>Detalle</dt><dd>${escapeHtml(props.resumen ?? "Equipamiento vecinal.")}</dd>
          </dl>
        </div>`;
      popupRef.current?.remove();
      popupRef.current = new Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "300px",
        className: "pulsobq-popup",
      })
        .setLngLat(e.lngLat)
        .setHTML(html)
        .addTo(map);
    };

    for (const lid of [LAYER_IDS.commons3d, LAYER_IDS.commons2d]) {
      map.on("click", lid, handleCommonClick);
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }
    for (const lid of [LAYER_IDS.inmueblesExtrusion, LAYER_IDS.inmuebles2d, LAYER_IDS.inmueblesOverview]) {
      map.on("click", lid, handleInmuebleClick);
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }

    const currentOpenLayers = () =>
      openLayerIdListRef.current
        .flatMap((id) => [
          id,
          `${id}-casing`,
          `${id}-channeled`,
          `${id}-closed`,
        ])
        .filter((id) => map.getLayer(id));

    const handleOpenDataClick = (e: MapLayerMouseEvent) => {
      const layers = currentOpenLayers();
      if (layers.length === 0) return;
      const feature = map.queryRenderedFeatures(e.point, { layers })[0];
      if (!feature) return;
      const html = buildContextPopupHtml(
        feature.layer.id,
        (feature.properties ?? {}) as Record<string, unknown>,
      );
      if (!html) return;
      popupRef.current?.remove();
      popupRef.current = new Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "320px",
        className: "pulsobq-popup",
      })
        .setLngLat(e.lngLat)
        .setHTML(html)
        .addTo(map);
    };

    const handleOpenDataMove = (e: MapLayerMouseEvent) => {
      const layers = currentOpenLayers();
      if (layers.length === 0) return;
      map.getCanvas().style.cursor = map.queryRenderedFeatures(e.point, {
        layers,
      }).length
        ? "pointer"
        : "";
    };

    map.on("click", handleOpenDataClick);
    map.on("mousemove", handleOpenDataMove);

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      if (sourceDataTimerRef.current) clearTimeout(sourceDataTimerRef.current);
      if (postMoveTimerRef.current) clearTimeout(postMoveTimerRef.current);
      resizeObserver.disconnect();
      popupRef.current?.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-culling estricto + detección de zona en foco y pausa de animación durante arrastre/zoom
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMoveStart = () => {
      isMovingRef.current = true;
    };

    const syncAutoDimensionState = (z: number, shouldTiltCamera: boolean) => {
      if (viewDimension !== "auto") return;
      const isSat = baseStyleRef.current === "satellite";
      const lod = isSat
        ? { is3DActive: false, pitch: 0, bearing: 0 }
        : computeF4MapCameraForZoom(z);

      setIsAuto3DActive((prev) => {
        if (prev !== lod.is3DActive) {
          applySafeTerrain(
            map,
            resolveTerrainSpec({
              viewDimension: lod.is3DActive ? "2.5d" : "2d",
              showTerrain,
              isOfflineFallback,
              exaggeration: terrainExaggeration,
            }),
            !isOfflineFallback,
          );
          if (map.getStyle()) {
            syncVisibilityForDimension(
              map,
              "auto",
              showVegetation,
              showCommons,
              showJurisdiction,
              showMobility,
            );
          }
        }
        return lod.is3DActive;
      });

      if (shouldTiltCamera && Math.abs(map.getPitch() - lod.pitch) >= 2.5) {
        map.easeTo({
          pitch: lod.pitch,
          bearing: lod.bearing,
          duration: 320,
        });
      }
    };

    const schedulePostMoveBuildingSync = () => {
      if (postMoveTimerRef.current) clearTimeout(postMoveTimerRef.current);
      postMoveTimerRef.current = setTimeout(() => {
        if (mapRef.current && mapRef.current.getStyle() && !isMovingRef.current) {
          syncRealAffectedBuildingsRef.current(mapRef.current);
        }
      }, 420);
    };

    const handleMoveEnd = () => {
      isMovingRef.current = false;
      const z = map.getZoom();
      setSatelliteZoomCapped(
        baseStyleRef.current === "satellite" && z >= MAX_SATELLITE_ZOOM - 0.15,
      );
      syncAutoDimensionState(z, false);
      if (map.getStyle()) {
        syncViewportSources(map);
        schedulePostMoveBuildingSync();
      }
    };

    const handleZoomEnd = () => {
      isMovingRef.current = false;
      const z = map.getZoom();
      setSatelliteZoomCapped(
        baseStyleRef.current === "satellite" && z >= MAX_SATELLITE_ZOOM - 0.15,
      );
      syncAutoDimensionState(z, true);
      if (map.getStyle()) {
        syncViewportSources(map);
        schedulePostMoveBuildingSync();
      }
    };

    map.on("movestart", handleMoveStart);
    map.on("moveend", handleMoveEnd);
    map.on("zoomend", handleZoomEnd);
    return () => {
      map.off("movestart", handleMoveStart);
      map.off("moveend", handleMoveEnd);
      map.off("zoomend", handleZoomEnd);
    };
  }, [
    isOfflineFallback,
    showCommons,
    showJurisdiction,
    showMobility,
    showTerrain,
    showVegetation,
    syncViewportSources,
    syncVisibilityForDimension,
    terrainExaggeration,
    viewDimension,
  ]);

  // Cambio entre Auto (F4map 2D->2.5D), 3D forzado y 2D plano
  const switchDimension = (next: ViewDimension) => {
    setViewDimension(next);
    const map = mapRef.current;
    if (!map) return;

    const effective3D = resolveEffectiveIs3D(next, map.getZoom());
    setIsAuto3DActive(effective3D);

    if (!effective3D) {
      applySafeTerrain(map, null, false);
      if (next === "2d") {
        map.setMaxPitch(0);
        map.dragRotate.disable();
        map.touchPitch.disable();
      } else {
        map.setMaxPitch(70);
        map.dragRotate.enable();
        map.touchPitch.enable();
      }
      map.easeTo({ pitch: 0, bearing: 0, duration: 380 });
    } else {
      map.setMaxPitch(70);
      map.dragRotate.enable();
      map.touchPitch.enable();
      applySafeTerrain(
        map,
        resolveTerrainSpec({
          viewDimension: "2.5d",
          showTerrain,
          isOfflineFallback,
          exaggeration: terrainExaggeration,
        }),
        !isOfflineFallback,
      );
      const lod = next === "auto" ? computeF4MapCameraForZoom(map.getZoom()) : null;
      map.easeTo({
        pitch: lod ? Math.max(42, lod.pitch) : 48,
        bearing: lod ? lod.bearing : -15,
        duration: 420,
      });
    }

    if (map.getStyle()) {
      syncVisibilityForDimension(
        map,
        next,
        showVegetation,
        showCommons,
        showJurisdiction,
        showMobility,
      );
    }
  };

  // Loop ultraligero (~8 FPS GPU-only) para pulso de anegamiento, brasas de incendio y movilidad opcional.
  // Cero llamadas a setData() cuando movilidad está apagada y 0% CPU en 2D panorámico o pestaña oculta.
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || (!simPlaying && !showMobility)) return;

    let raf = 0;
    let lastTick = 0;
    let lastMobTick = 0;
    const animate = (ts: number) => {
      raf = requestAnimationFrame(animate);
      if (typeof document !== "undefined" && document.hidden) return;
      if (isMovingRef.current) return;
      if (ts - lastTick < 125) return;
      lastTick = ts;
      const map = mapRef.current;
      if (!map || !map.getStyle()) return;

      const z = map.getZoom();
      if (simPlaying && z >= 12.2) {
        const pulse = 0.5 + 0.5 * Math.sin(ts * 0.0034);
        const fireFlicker = 0.55 + 0.45 * Math.sin(ts * 0.0078);

        if (map.getLayer(LAYER_IDS.simFloodAura)) {
          map.setPaintProperty(
            LAYER_IDS.simFloodAura,
            "heatmap-opacity",
            0.46 + 0.18 * pulse,
          );
        }
        if (map.getLayer(LAYER_IDS.simFireAura)) {
          map.setPaintProperty(
            LAYER_IDS.simFireAura,
            "heatmap-opacity",
            0.48 + 0.2 * fireFlicker,
          );
        }
      }

      if (
        showMobility &&
        baseStyleRef.current !== "satellite" &&
        z >= MOBILITY_MIN_ZOOM &&
        mobilityStateRef.current.paths.length > 0 &&
        ts - lastMobTick >= 240
      ) {
        const deltaSec = lastMobTick === 0 ? 0.24 : (ts - lastMobTick) / 1000;
        lastMobTick = ts;
        const nextFrame = stepMobilityState(mobilityStateRef.current, deltaSec);
        const vehSrc = map.getSource(MOBILITY_VEHICLES_SOURCE_ID) as GeoJSONSource | undefined;
        const pedSrc = map.getSource(MOBILITY_PEDESTRIANS_SOURCE_ID) as GeoJSONSource | undefined;
        if (vehSrc) vehSrc.setData(nextFrame.vehicles);
        if (pedSrc) pedSrc.setData(nextFrame.pedestrians);
      }
    };

    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [simPlaying, showMobility, viewDimension, isAuto3DActive]);

  // Cambio de estilo base (Vectorial OpenFreeMap vs Satelital Esri con tope seguro anti-pantalla blanca)
  const lastBaseStyle = useRef(defaultBaseStyle);
  useEffect(() => {
    if (lastBaseStyle.current === baseStyle) return;
    lastBaseStyle.current = baseStyle;
    const map = mapRef.current;
    if (!map) return;

    const targetMaxZoom = baseStyle === "satellite" ? MAX_SATELLITE_ZOOM : MAX_VECTOR_ZOOM;
    map.setMaxZoom(targetMaxZoom);
    if (baseStyle === "satellite" && map.getZoom() > MAX_SATELLITE_ZOOM) {
      map.easeTo({ zoom: MAX_SATELLITE_ZOOM, duration: 240 });
      setSatelliteZoomCapped(true);
    } else {
      setSatelliteZoomCapped(
        baseStyle === "satellite" && map.getZoom() >= MAX_SATELLITE_ZOOM - 0.15,
      );
    }

    setIsStyleLoading(true);
    setIsOfflineFallback(false);
    map.setStyle(
      baseStyle === "satellite" ? ESRI_SATELLITE_STYLE : OPENFREEMAP_LIBERTY_STYLE,
    );
  }, [baseStyle]);

  // Sincronización de filtros, modo 2D/2.5D, aislamiento y vegetación
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getStyle()) return;

    applyDomainLayers(map);

    const zonaFilter = buildZonasFilter(filters, "zona");
    if (map.getLayer(LAYER_IDS.zonasFill)) {
      map.setFilter(LAYER_IDS.zonasFill, zonaFilter);
    }
    if (map.getLayer(LAYER_IDS.zonasOutline)) {
      map.setFilter(LAYER_IDS.zonasOutline, zonaFilter);
    }
    if (map.getLayer(LAYER_IDS.caucesLine)) {
      map.setFilter(LAYER_IDS.caucesLine, buildZonasFilter(filters, "cauce"));
    }
    const inmFilter = buildInmueblesFilter(filters, mode) ?? null;
    if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
      map.setFilter(LAYER_IDS.inmueblesExtrusion, inmFilter);
    }
    if (map.getLayer(LAYER_IDS.inmuebles2d)) {
      map.setFilter(LAYER_IDS.inmuebles2d, inmFilter);
    }
    if (map.getLayer(LAYER_IDS.inmueblesOverview)) {
      map.setFilter(LAYER_IDS.inmueblesOverview, inmFilter);
    }
  }, [applyDomainLayers, filters, mode]);

  // Vuelo suave al seleccionar una zona desde tarjetas, alertas o panel explicativo (o volver al panorama)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!selectedZonaId) {
      if (prevSelectedZonaRef.current) {
        prevSelectedZonaRef.current = null;
        const keep3D =
          viewDimension === "2.5d" && baseStyleRef.current !== "satellite";
        map.flyTo({
          center: DEFAULT_CAMERA.center,
          zoom: DEFAULT_CAMERA.zoom,
          pitch: keep3D ? 52 : 0,
          bearing: keep3D ? -16 : 0,
          duration: 600,
        });
      }
      return;
    }

    prevSelectedZonaRef.current = selectedZonaId;
    setFocusedZonaId(selectedZonaId);
    const targetFeat = activeZonas.features.find(
      (f) =>
        f.properties.id_zona === selectedZonaId &&
        f.properties.elemento === "zona",
    );
    if (!targetFeat) return;
    const center = computeFeatureCenter(targetFeat.geometry.coordinates);
    if (!center) return;

    const flatView =
      viewDimension === "2d" || baseStyleRef.current === "satellite";
    map.flyTo({
      center,
      zoom: 15.45,
      pitch: flatView ? 0 : 56,
      bearing: flatView ? 0 : -18,
      padding: flatView
        ? { top: 20, bottom: 20, left: 20, right: 20 }
        : { top: 20, bottom: 100, left: 20, right: 20 },
      duration: 650,
    });
  }, [selectedZonaId, activeZonas, viewDimension]);

  // Sincronización en vivo vía feature-state (Simulador Antes vs. Después + Selección)
  const prevSimIdsRef = useRef<string[]>([]);
  const prevSelectedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === "consulta" || !map.getSource(INMUEBLES_SOURCE_ID)) return;

    prevSimIdsRef.current.forEach((id) => {
      map.removeFeatureState({ source: INMUEBLES_SOURCE_ID, id }, "puntaje_simulado");
      map.removeFeatureState({ source: INMUEBLES_SOURCE_ID, id }, "nivel_simulado");
    });

    const nextIds = simulationState ? Object.keys(simulationState) : [];
    nextIds.forEach((id) => {
      const override = simulationState?.[id];
      if (override) {
        map.setFeatureState(
          { source: INMUEBLES_SOURCE_ID, id },
          {
            puntaje_simulado: override.puntaje_simulado,
            nivel_simulado: override.nivel_simulado,
          },
        );
      }
    });
    prevSimIdsRef.current = nextIds;
  }, [simulationState, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === "consulta" || !map.getSource(INMUEBLES_SOURCE_ID)) return;

    if (prevSelectedIdRef.current) {
      map.setFeatureState(
        { source: INMUEBLES_SOURCE_ID, id: prevSelectedIdRef.current },
        { selected: false },
      );
    }
    if (selectedInmuebleId) {
      map.setFeatureState(
        { source: INMUEBLES_SOURCE_ID, id: selectedInmuebleId },
        { selected: true },
      );
    }
    prevSelectedIdRef.current = selectedInmuebleId ?? null;
  }, [selectedInmuebleId, mode]);

  const handleResetCamera = () => {
    mapRef.current?.easeTo({
      center: DEFAULT_CAMERA.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.pitch,
      bearing: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.bearing,
      duration: 500,
    });
  };

  const activeContextLayers = contextLayers ?? [];
  const contextLoading = activeContextLayers.some(
    (layer) => contextStatus[layer.id]?.state === "loading",
  );
  const contextErrors = activeContextLayers.filter(
    (layer) => contextStatus[layer.id]?.state === "error",
  );
  const contextReady = activeContextLayers
    .map((layer) => ({ layer, status: contextStatus[layer.id] }))
    .filter((entry) => entry.status?.state === "ready");

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-navy-100 bg-[#eef3eb] shadow-sm ${className}`}
      style={{ height }}
    >
      {isStyleLoading && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
          <md-linear-progress indeterminate />
        </div>
      )}

      {!hideTopControls && (
      <div className="pointer-events-auto absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-100 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-navy-600 shadow-sm backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-green-500" />
          {isolateSingleZone
            ? `Sector: ${focusedZonaId ?? "Foco"}`
            : "Todos los sectores (14)"}
        </span>
        <button
          type="button"
          onClick={() => setIsolateSingleZone((prev) => !prev)}
          className="rounded-full border border-navy-100 bg-navy-600 px-3 py-1.5 text-[11px] font-semibold text-yellow-400 shadow-sm transition hover:bg-navy-500 active:scale-95"
        >
          {isolateSingleZone ? "Ver entorno (14)" : "Solo sector en foco"}
        </button>
        <div className="hidden items-center gap-0.5 rounded-full border border-navy-100 bg-white/95 p-0.5 shadow-sm backdrop-blur-md sm:inline-flex">
          {(["moderado", "alerta", "critico"] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              aria-pressed={simIntensity === lvl}
              onClick={() => setSimIntensity(lvl)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold capitalize transition ${
                simIntensity === lvl
                  ? { moderado: "bg-yellow-100 text-yellow-900", alerta: "bg-orange-100 text-orange-900", critico: "bg-red-100 text-red-900" }[lvl]
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        {satelliteZoomCapped && baseStyle === "satellite" && (
          <span
            role="status"
            className="rounded-full border border-amber-300/80 bg-amber-50/95 px-2.5 py-1 text-[10px] font-semibold text-amber-800 shadow-sm backdrop-blur-md"
          >
            Zoom satelital máximo óptimo (z18.2)
          </span>
        )}
        {mitigatedZoneIds.size > 0 && (
          <span
            role="status"
            className="rounded-full border border-green-300/80 bg-green-50/95 px-2.5 py-1 text-[10px] font-bold text-green-800 shadow-sm backdrop-blur-md"
          >
            Mitigación Ley 1523 activa ({mitigatedZoneIds.size}{" "}
            {mitigatedZoneIds.size === 1 ? "zona" : "zonas"})
          </span>
        )}
      </div>

      )}

      <div ref={containerRef} className="h-full w-full" />

      {activeContextLayers.length > 0 && (
        <div className="pointer-events-none absolute bottom-14 left-3 z-20 max-w-[min(320px,80%)]">
          <div
            className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-medium shadow-md backdrop-blur-md ${
              contextErrors.length > 0
                ? "border-amber-300/70 bg-amber-50/95 text-amber-800"
                : "border-sky-200/70 bg-white/95 text-navy-600"
            }`}
            role="status"
            aria-live="polite"
          >
            {contextErrors.length > 0 ? (
              <span>
                No se pudo cargar{" "}
                {contextErrors.map((layer) => contextLayerLabel(layer.id)).join(", ")}
              </span>
            ) : contextLoading || contextReady.length === 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                Cargando capas oficiales…
              </span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {contextReady.map(({ layer, status }) => (
                  <span key={layer.id} className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                    {layer.id.includes("arroyos")
                      ? `Arroyos: ${status.drawable ?? 0} de ${status.total ?? 0}`
                      : `${contextLayerLabel(layer.id)}: ${status.drawable ?? 0}`}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Columna de controles derecha igual al mockup (+, −, 3D, 2D, Capas, Brújula) */}
      <aside className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-center gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            title="Acercar"
            aria-label="Acercar mapa"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            title="Alejar"
            aria-label="Alejar mapa"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center border-t border-navy-100 text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            −
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => switchDimension("auto")}
            aria-pressed={viewDimension === "auto"}
            title="Auto F4map: 2D fluido de lejos y 2.5D al acercarse (zoom >= 14.6)"
            aria-label="Activar modo automático 2D a 3D"
            className={`flex min-h-[38px] min-w-[42px] items-center justify-center text-[10px] font-bold transition sm:min-h-[32px] sm:min-w-[36px] ${
              viewDimension === "auto"
                ? "bg-green-600 text-white"
                : "text-navy-600 hover:bg-navy-50"
            }`}
          >
            Auto
          </button>
          <button
            type="button"
            onClick={() => switchDimension("2.5d")}
            aria-pressed={viewDimension === "2.5d"}
            title="Forzar vista volumétrica 2.5D / 3D"
            aria-label="Activar vista 3D"
            className={`flex min-h-[38px] min-w-[42px] items-center justify-center border-t border-navy-100 text-xs font-bold transition sm:min-h-[32px] sm:min-w-[36px] ${
              viewDimension === "2.5d"
                ? "bg-navy-600 text-yellow-400"
                : "text-navy-600 hover:bg-navy-50"
            }`}
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => switchDimension("2d")}
            aria-pressed={viewDimension === "2d"}
            title="Forzar vista plana ortogonal 2D (sin extrusiones)"
            aria-label="Activar vista 2D"
            className={`flex min-h-[38px] min-w-[42px] items-center justify-center border-t border-navy-100 text-xs font-bold transition sm:min-h-[32px] sm:min-w-[36px] ${
              viewDimension === "2d"
                ? "bg-navy-600 text-yellow-400"
                : "text-navy-600 hover:bg-navy-50"
            }`}
          >
            2D
          </button>
        </div>

        <button
          type="button"
          onClick={() => setLayersMenuOpen((prev) => !prev)}
          aria-expanded={layersMenuOpen}
          title="Capas, vegetación y mapa satelital"
          aria-label="Opciones de capas"
          className={`flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-navy-100 shadow-md backdrop-blur-md transition sm:min-h-[36px] sm:min-w-[36px] ${
            layersMenuOpen
              ? "bg-navy-600 text-yellow-400"
              : "bg-white/95 text-navy-600 hover:bg-navy-50"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="12 2 2 7 12 12 22 7 12 2" />
            <polyline points="2 17 12 22 22 17" />
            <polyline points="2 12 12 17 22 12" />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleResetCamera}
          title="Restablecer Norte y vista"
          aria-label="Restablecer Norte y vista"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-full border border-navy-100 bg-white/95 shadow-md backdrop-blur-md transition hover:bg-navy-50 sm:min-h-[36px] sm:min-w-[36px]"
        >
          <svg
            ref={compassNeedleRef}
            className="h-5 w-5 transition-transform duration-100"
            viewBox="0 0 24 24"
            fill="none"
          >
            <polygon points="12,3 15,12 12,10.5 9,12" fill="#ef4444" />
            <polygon points="12,21 15,12 12,13.5 9,12" fill="#142334" />
            <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
          </svg>
        </button>
      </aside>

      <MapLegend
        mode={mode}
        baseStyle={baseStyle}
        onChangeBaseStyle={setBaseStyle}
        showVegetation={showVegetation}
        onToggleVegetation={() => setShowVegetation((prev) => !prev)}
        showCommons={showCommons}
        onToggleCommons={() => setShowCommons((prev) => !prev)}
        showJurisdiction={showJurisdiction}
        onToggleJurisdiction={() => setShowJurisdiction((prev) => !prev)}
        showMobility={showMobility}
        onToggleMobility={() => setShowMobility((prev) => !prev)}
        showTerrain={showTerrain}
        onToggleTerrain={() => setShowTerrain((prev) => !prev)}
        terrainExaggeration={terrainExaggeration}
        onChangeTerrainExaggeration={setTerrainExaggeration}
        simIntensity={simIntensity}
        onChangeSimIntensity={setSimIntensity}
        simPlaying={simPlaying}
        onToggleSimPlaying={() => setSimPlaying((prev) => !prev)}
        isolateSingleZone={isolateSingleZone}
        onToggleIsolateZone={() => setIsolateSingleZone((prev) => !prev)}
        focusedZonaId={focusedZonaId}
        layersMenuOpen={layersMenuOpen}
        isOfflineFallback={isOfflineFallback}
        hideLegendButton={fitManagedTerritory}
      />
    </div>
  );
}
