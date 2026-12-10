import { readFile } from "node:fs/promises";
import { and, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "../../infrastructure/db/index.js";
import {
  eventosHistoricos,
  inmuebles,
  vigiaReports,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";

const OPEN_DATA_DIR = new URL("../../../../../data/open_data/", import.meta.url);
const BARRANQUILLA_LAT = 10.9685;
const BARRANQUILLA_LON = -74.7813;
const FORECAST_TTL_MS = 5 * 60_000;
const FORECAST_TIMEOUT_MS = 3_000;
const EARTH_RADIUS_KM = 6371;

export type Reader = (name: string) => Promise<string>;
const diskReader: Reader = (name) => readFile(new URL(name, OPEN_DATA_DIR), "utf8");

export type BBox = [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]

export interface FireStationFeature {
  nombre: string;
  direccion: string | null;
  barrio: string | null;
  localidad: string | null;
  latitud: number;
  longitud: number;
}

export interface NearestStationSummary {
  nombre: string;
  distancia_km: number;
  latitud: number;
  longitud: number;
}

export interface CommunityPlanMatch {
  barrio: string;
  localidad: string | null;
  titulo: string | null;
  puntos_de_encuentro: string | null;
  rutas_de_evacuacion: string | null;
}

export interface OpenMeteoForecast6h {
  status: "available" | "unavailable";
  source: "Open-Meteo";
  max_probability_6h: number | null;
  max_mm_6h: number | null;
}

export interface CompromisedZoneDbZoneRow {
  idZona: string;
  nombreZona: string;
  tipoAmenaza: string;
  localidad: string;
  barrios: string[];
  umbralLluviaMmH: number | null;
}

export interface CompromisedZoneDbInmuebleAgg {
  idZona: string;
  totalInmuebles: number;
  criticalCount: number;
  highCount: number;
  avgLat: number | null;
  avgLon: number | null;
}

export interface CompromisedZoneDbBarrioAgg {
  barrio: string;
  totalInmuebles: number;
  criticalCount: number;
  highCount: number;
}

export interface CompromisedZoneDbEventAgg {
  idZona: string;
  eventCount: number;
  affectedHomes: number;
}

export interface CompromisedZoneDbVigiaAgg {
  zoneId: string;
  activeSignals: number;
  corroboratedSignals: number;
}

export interface CompromisedZonesDbData {
  zones: CompromisedZoneDbZoneRow[];
  inmueblesByZone: CompromisedZoneDbInmuebleAgg[];
  inmueblesByBarrio: CompromisedZoneDbBarrioAgg[];
  eventsByZone: CompromisedZoneDbEventAgg[];
  vigiaByZone: CompromisedZoneDbVigiaAgg[];
}

export interface CompromisedZonesDeps {
  read?: Reader;
  fetchImpl?: typeof fetch;
  now?: Date;
  queryDb?: () => Promise<CompromisedZonesDbData>;
}

export interface CompromisedBarrioResult {
  nombre: string;
  localidad: string | null;
  pieza_urbana: string | null;
  centroid: { latitude: number; longitude: number };
  bbox: BBox;
  compromise_score: number;
  compromise_level: "critico" | "alto" | "moderado" | "bajo";
  open_data_signals: {
    flood_polygons_total: number;
    flood_high_polygons: number;
    flood_medium_polygons: number;
    landslide_polygons_total: number;
    landslide_high_polygons: number;
    arroyos_count: number;
    arroyos_uncanalized_count: number;
  };
  sample_exposure: {
    total_inmuebles: number;
    critical_count: number;
    high_count: number;
  };
  community_plan: {
    has_plan: boolean;
    titulo: string | null;
    puntos_de_encuentro: string | null;
    rutas_de_evacuacion: string | null;
  };
  nearest_fire_station: NearestStationSummary | null;
  drivers: string[];
}

export interface CompromisedZoneResult {
  id_zona: string;
  nombre_zona: string;
  tipo_amenaza: string;
  localidad: string;
  umbral_lluvia_mm_h: number | null;
  compromise_score: number;
  compromise_level: "critico" | "alto" | "moderado" | "bajo";
  sample_exposure: {
    total_inmuebles: number;
    critical_count: number;
    high_count: number;
  };
  historical_events: {
    event_count: number;
    affected_homes: number;
  };
  vigia_signals: {
    active_24h: number;
    corroborated_24h: number;
  };
  open_data_context: {
    matched_barrios: string[];
    flood_high_polygons: number;
    landslide_high_polygons: number;
    arroyos_count: number;
    community_plans_count: number;
  };
  nearest_fire_station: NearestStationSummary | null;
  drivers: string[];
}

export interface CompromisedSourceCitation {
  id: string;
  title: string;
  origin: string;
  url: string | null;
  records: number | null;
  status: "available" | "unavailable";
}

export interface CompromisedZonesReport {
  generated_at: string;
  origin: "datos-abiertos+open-meteo";
  forecast_status: "available" | "unavailable";
  methodology: string;
  sources: CompromisedSourceCitation[];
  forecast: OpenMeteoForecast6h;
  zones: CompromisedZoneResult[];
  barrios: CompromisedBarrioResult[];
}

interface ParsedBarrio {
  nombre: string;
  normalized: string;
  localidad: string | null;
  piezaUrbana: string | null;
  bbox: BBox;
  centroid: { latitude: number; longitude: number };
}

interface IndexedPolygonLayerItem {
  bbox: BBox;
  level: "high" | "medium" | "low";
}

interface IndexedArroyo {
  bbox: BBox;
  uncanalized: boolean;
}

interface OpenDataSpatialCache {
  barrios: ParsedBarrio[];
  amenazasFlood: IndexedPolygonLayerItem[];
  amenazasLandslide: IndexedPolygonLayerItem[];
  arroyos: IndexedArroyo[];
  planesByBarrio: Map<string, CommunityPlanMatch>;
  stations: FireStationFeature[];
  sources: CompromisedSourceCitation[];
}

interface ForecastCacheEntry {
  fetchedAt: number;
  forecast: OpenMeteoForecast6h;
}

let defaultForecastCache: ForecastCacheEntry | undefined;
let defaultOpenDataCache: OpenDataSpatialCache | undefined;

export function resetCompromisedZonesCachesForTest() {
  defaultForecastCache = undefined;
  defaultOpenDataCache = undefined;
}

export function normalizePlaceName(raw: string | null | undefined): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\bBARRIO\b/g, " ")
    .replace(/\bURBANIZACION\b/g, " ")
    .replace(/\bCORREGIMIENTO\b/g, " ")
    .replace(/[-–—].*$/g, " ")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function findNearestStation(
  latitude: number,
  longitude: number,
  stations: readonly FireStationFeature[],
): NearestStationSummary | null {
  let best: NearestStationSummary | null = null;
  for (const station of stations) {
    const distancia_km = haversineKm(latitude, longitude, station.latitud, station.longitud);
    if (!best || distancia_km < best.distancia_km) {
      best = {
        nombre: station.nombre,
        distancia_km,
        latitud: station.latitud,
        longitud: station.longitud,
      };
    }
  }
  return best;
}

function collectCoords(node: unknown, out: Array<[number, number]>) {
  if (!Array.isArray(node)) return;
  if (
    node.length >= 2 &&
    typeof node[0] === "number" &&
    typeof node[1] === "number" &&
    Number.isFinite(node[0]) &&
    Number.isFinite(node[1])
  ) {
    out.push([node[0], node[1]]);
    return;
  }
  for (const child of node) {
    collectCoords(child, out);
  }
}

export function computeGeometryMetrics(geometry: unknown): {
  bbox: BBox;
  centroid: { latitude: number; longitude: number };
} | null {
  if (!geometry || typeof geometry !== "object") return null;
  const geom = geometry as { coordinates?: unknown };
  const coords: Array<[number, number]> = [];
  collectCoords(geom.coordinates, coords);
  if (coords.length === 0) return null;

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  let sumLon = 0;
  let sumLat = 0;

  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    sumLon += lon;
    sumLat += lat;
  }

  return {
    bbox: [minLon, minLat, maxLon, maxLat],
    centroid: {
      latitude: Number((sumLat / coords.length).toFixed(6)),
      longitude: Number((sumLon / coords.length).toFixed(6)),
    },
  };
}

function bboxesIntersect(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

function classifyThreatLevel(raw: unknown): "high" | "medium" | "low" {
  const val = normalizePlaceName(typeof raw === "string" ? raw : "");
  if (val.includes("MUY ALTA") || val.includes("ALTO") || val.includes("ALTA")) return "high";
  if (val.includes("MEDIO") || val.includes("MEDIA") || val.includes("LICUEFACCION")) return "medium";
  return "low";
}

function isUncanalizedArroyo(rawEstado: unknown): boolean {
  const val = String(rawEstado ?? "").toLowerCase();
  return val.includes("no_canalizado") || val.includes("viacanal") || val.includes("abierto") || val.includes("natural");
}

function toCompromiseLevel(score: number): "critico" | "alto" | "moderado" | "bajo" {
  if (score >= 70) return "critico";
  if (score >= 45) return "alto";
  if (score >= 22) return "moderado";
  return "bajo";
}

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function fetchOpenMeteoForecast(
  fetchImpl: typeof fetch,
  useCache: boolean,
  nowMs: number,
): Promise<OpenMeteoForecast6h> {
  if (useCache && defaultForecastCache && nowMs - defaultForecastCache.fetchedAt < FORECAST_TTL_MS) {
    return defaultForecastCache.forecast;
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(BARRANQUILLA_LAT),
    longitude: String(BARRANQUILLA_LON),
    hourly: "precipitation_probability,precipitation",
    forecast_hours: "6",
    timeformat: "unixtime",
  }).toString();

  const unavailable: OpenMeteoForecast6h = {
    status: "unavailable",
    source: "Open-Meteo",
    max_probability_6h: null,
    max_mm_6h: null,
  };

  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(FORECAST_TIMEOUT_MS) });
    if (!res.ok) return unavailable;
    const body = (await res.json()) as {
      hourly?: {
        time?: unknown;
        precipitation_probability?: unknown;
        precipitation?: unknown;
      };
    };

    const probs = body.hourly?.precipitation_probability;
    const precs = body.hourly?.precipitation;
    if (!Array.isArray(probs) || !Array.isArray(precs) || probs.length === 0) {
      return unavailable;
    }

    const validProbs = probs.filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100,
    );
    const validPrecs = precs.filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0,
    );
    if (validProbs.length === 0 && validPrecs.length === 0) {
      return unavailable;
    }

    const forecast: OpenMeteoForecast6h = {
      status: "available",
      source: "Open-Meteo",
      max_probability_6h: validProbs.length ? Math.round(Math.max(...validProbs)) : null,
      max_mm_6h: validPrecs.length ? Number(Math.max(...validPrecs).toFixed(2)) : null,
    };
    if (useCache) {
      defaultForecastCache = { fetchedAt: nowMs, forecast };
    }
    return forecast;
  } catch {
    return unavailable;
  }
}

async function loadOpenDataContext(read: Reader, useCache: boolean): Promise<OpenDataSpatialCache> {
  if (useCache && defaultOpenDataCache) {
    return defaultOpenDataCache;
  }

  const [manifestRaw, barriosRaw, planesRaw, arroyosRaw, a1Raw, a2Raw, bomberosRaw] = await Promise.all([
    read("manifest.json").catch(() => null),
    read("barrios_pot.geojson").catch(() => null),
    read("planes_comunitarios.json").catch(() => null),
    read("arroyos.geojson").catch(() => null),
    read("amenazas_1.geojson").catch(() => null),
    read("amenazas_2.geojson").catch(() => null),
    read("bomberos.geojson").catch(() => null),
  ]);

  const manifest = safeJsonParse<{
    fuentes?: Record<string, { cita_url?: string; registros?: number }>;
  }>(manifestRaw);

  const barriosGeo = safeJsonParse<{
    features?: Array<{ properties?: Record<string, unknown>; geometry?: unknown }>;
  }>(barriosRaw);
  const barrios: ParsedBarrio[] = [];
  for (const feat of barriosGeo?.features ?? []) {
    const rawName = typeof feat.properties?.nombre === "string" ? feat.properties.nombre.trim() : "";
    const normalized = normalizePlaceName(rawName);
    if (!rawName || !normalized) continue;
    const metrics = computeGeometryMetrics(feat.geometry);
    if (!metrics) continue;
    barrios.push({
      nombre: rawName,
      normalized,
      localidad: typeof feat.properties?.localidad === "string" ? feat.properties.localidad.trim() : null,
      piezaUrbana: typeof feat.properties?.pieza_urba === "string" ? feat.properties.pieza_urba.trim() : null,
      bbox: metrics.bbox,
      centroid: metrics.centroid,
    });
  }

  const planesList = safeJsonParse<Array<Record<string, unknown>>>(planesRaw) ?? [];
  const planesByBarrio = new Map<string, CommunityPlanMatch>();
  for (const row of planesList) {
    const barrioRaw = typeof row.barrio === "string" ? row.barrio.trim() : "";
    const norm = normalizePlaceName(barrioRaw);
    if (!norm) continue;
    planesByBarrio.set(norm, {
      barrio: barrioRaw,
      localidad: typeof row.localidad === "string" ? row.localidad.trim() : null,
      titulo: typeof row.titulo_del_documento === "string" ? row.titulo_del_documento.trim() : null,
      puntos_de_encuentro:
        typeof row.puntos_de_encuentro === "string" ? row.puntos_de_encuentro.trim() : null,
      rutas_de_evacuacion:
        typeof row.rutas_de_evacuaci_n === "string" ? row.rutas_de_evacuaci_n.trim() : null,
    });
  }

  const arroyosGeo = safeJsonParse<{
    features?: Array<{ properties?: Record<string, unknown>; geometry?: unknown }>;
  }>(arroyosRaw);
  const arroyos: IndexedArroyo[] = [];
  for (const feat of arroyosGeo?.features ?? []) {
    const metrics = computeGeometryMetrics(feat.geometry);
    if (!metrics) continue;
    arroyos.push({
      bbox: metrics.bbox,
      uncanalized: isUncanalizedArroyo(feat.properties?.estado),
    });
  }

  const indexPolygonLayer = (raw: string | null): { items: IndexedPolygonLayerItem[]; count: number } => {
    const parsed = safeJsonParse<{
      features?: Array<{ properties?: Record<string, unknown>; geometry?: unknown }>;
    }>(raw);
    const items: IndexedPolygonLayerItem[] = [];
    for (const feat of parsed?.features ?? []) {
      const metrics = computeGeometryMetrics(feat.geometry);
      if (!metrics) continue;
      items.push({
        bbox: metrics.bbox,
        level: classifyThreatLevel(feat.properties?.niveldeamenaza),
      });
    }
    return { items, count: parsed?.features?.length ?? 0 };
  };

  const a1 = indexPolygonLayer(a1Raw);
  const a2 = indexPolygonLayer(a2Raw);

  const bomberosGeo = safeJsonParse<{
    features?: Array<{ properties?: Record<string, unknown>; geometry?: { coordinates?: unknown } }>;
  }>(bomberosRaw);
  const stations: FireStationFeature[] = [];
  for (const feat of bomberosGeo?.features ?? []) {
    const coords = feat.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    stations.push({
      nombre: typeof feat.properties?.nombre === "string" ? feat.properties.nombre.trim() : "Estacion Bomberos",
      direccion: typeof feat.properties?.direccion === "string" ? feat.properties.direccion.trim() : null,
      barrio: typeof feat.properties?.nombre_barrio === "string" ? feat.properties.nombre_barrio.trim() : null,
      localidad: typeof feat.properties?.localidad === "string" ? feat.properties.localidad.trim() : null,
      latitud: lat,
      longitud: lon,
    });
  }

  const cite = (
    id: string,
    title: string,
    origin: string,
    fallbackUrl: string,
    parsedCount: number,
    hasRaw: boolean,
  ): CompromisedSourceCitation => {
    const entry = manifest?.fuentes?.[id];
    return {
      id,
      title,
      origin,
      url: entry?.cita_url ?? fallbackUrl,
      records: hasRaw ? (entry?.registros ?? parsedCount) : null,
      status: hasRaw ? "available" : "unavailable",
    };
  };

  const sources: CompromisedSourceCitation[] = [
    cite("barrios_pot", "Barrios de Barranquilla segun POT", "datos.gov.co", "https://www.datos.gov.co/d/qui6-qeux", barriosGeo?.features?.length ?? 0, Boolean(barriosGeo)),
    cite("planes_comunitarios", "Planes Comunitarios de Gestion del Riesgo", "datos.gov.co", "https://www.datos.gov.co/d/9hmq-wa9y", planesList.length, planesRaw !== null),
    cite("arroyos", "Red de Arroyos de Barranquilla", "miciudad.barranquilla.gov.co", "https://miciudad.barranquilla.gov.co/gis/rest/services/ambiente/hidrografia/MapServer/3", arroyosGeo?.features?.length ?? 0, Boolean(arroyosGeo)),
    cite("amenazas_1", "Amenaza por inundacion (Decreto 0212 de 2014)", "miciudad.barranquilla.gov.co", "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/amenazas/MapServer/1", a1.count, a1Raw !== null),
    cite("amenazas_2", "Amenaza por remocion en masa (Decreto 0212 de 2014)", "miciudad.barranquilla.gov.co", "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/amenazas/MapServer/2", a2.count, a2Raw !== null),
    cite("bomberos", "Estaciones de Bomberos de Barranquilla", "miciudad.barranquilla.gov.co", "https://miciudad.barranquilla.gov.co/gis/rest/services/riesgos/atencionemergencias/MapServer/1", bomberosGeo?.features?.length ?? 0, Boolean(bomberosGeo)),
  ];

  const spatial: OpenDataSpatialCache = {
    barrios,
    amenazasFlood: a1.items,
    amenazasLandslide: a2.items,
    arroyos,
    planesByBarrio,
    stations,
    sources,
  };

  if (useCache) {
    defaultOpenDataCache = spatial;
  }
  return spatial;
}

async function defaultQueryDb(): Promise<CompromisedZonesDbData> {
  const vigiaEnv = process.env.VIGIA_ENVIRONMENT === "demo" ? "demo" : "production";
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60_000);

  const [zoneRows, inmueblesByZone, inmueblesByBarrio, eventsByZone, vigiaByZone] = await Promise.all([
    db.select({
      idZona: zonasAmenaza.idZona,
      nombreZona: zonasAmenaza.nombreZona,
      tipoAmenaza: zonasAmenaza.tipoAmenaza,
      localidad: zonasAmenaza.localidad,
      barrios: zonasAmenaza.barriosJson,
      umbralLluviaMmH: zonasAmenaza.umbralLluviaMmH,
    }).from(zonasAmenaza),
    db.select({
      idZona: inmuebles.idZona,
      totalInmuebles: sql<number>`count(*)::int`,
      criticalCount: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'CRITICO')::int`,
      highCount: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'ALTO')::int`,
      avgLat: sql<number | null>`avg(${inmuebles.latitud})`,
      avgLon: sql<number | null>`avg(${inmuebles.longitud})`,
    }).from(inmuebles).groupBy(inmuebles.idZona),
    db.select({
      barrio: inmuebles.barrio,
      totalInmuebles: sql<number>`count(*)::int`,
      criticalCount: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'CRITICO')::int`,
      highCount: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'ALTO')::int`,
    }).from(inmuebles).groupBy(inmuebles.barrio),
    db.select({
      idZona: eventosHistoricos.idZona,
      eventCount: sql<number>`count(*)::int`,
      affectedHomes: sql<number>`coalesce(sum(${eventosHistoricos.viviendasAfectadas}), 0)::int`,
    }).from(eventosHistoricos).groupBy(eventosHistoricos.idZona),
    db.select({
      zoneId: vigiaReports.zoneId,
      activeSignals: sql<number>`count(*)::int`,
      corroboratedSignals: sql<number>`count(*) filter (where ${vigiaReports.status} = 'confirmed')::int`,
    }).from(vigiaReports).where(and(
      eq(vigiaReports.environment, vigiaEnv),
      ne(vigiaReports.status, "dismissed"),
      gte(vigiaReports.occurredAt, cutoff24h),
    )).groupBy(vigiaReports.zoneId),
  ]);

  return {
    zones: zoneRows,
    inmueblesByZone,
    inmueblesByBarrio,
    eventsByZone,
    vigiaByZone,
  };
}

function findCommunityPlan(
  normalizedBarrio: string,
  planesByBarrio: Map<string, CommunityPlanMatch>,
): CommunityPlanMatch | null {
  const direct = planesByBarrio.get(normalizedBarrio);
  if (direct) return direct;
  for (const [planNorm, plan] of planesByBarrio.entries()) {
    if (planNorm.length >= 4 && (normalizedBarrio.includes(planNorm) || planNorm.includes(normalizedBarrio))) {
      return plan;
    }
  }
  return null;
}

export async function analyzeCompromisedZones(
  deps: CompromisedZonesDeps = {},
): Promise<CompromisedZonesReport> {
  const now = deps.now ?? new Date();
  const read = deps.read ?? diskReader;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const queryDb = deps.queryDb ?? defaultQueryDb;

  const [spatial, forecast, dbData] = await Promise.all([
    loadOpenDataContext(read, deps.read === undefined),
    fetchOpenMeteoForecast(fetchImpl, deps.fetchImpl === undefined, now.getTime()),
    queryDb().catch((): CompromisedZonesDbData => ({
      zones: [],
      inmueblesByZone: [],
      inmueblesByBarrio: [],
      eventsByZone: [],
      vigiaByZone: [],
    })),
  ]);

  const rainProbability = forecast.max_probability_6h ?? 0;
  const rainMm = forecast.max_mm_6h ?? 0;
  const rainRiskFactor =
    forecast.status === "available"
      ? rainProbability >= 70 || rainMm >= 8
        ? 15
        : rainProbability >= 45 || rainMm >= 2
          ? 8
          : 2
      : 0;

  const sampleBarrioMap = new Map<string, CompromisedZoneDbBarrioAgg>();
  for (const row of dbData.inmueblesByBarrio) {
    const norm = normalizePlaceName(row.barrio);
    if (!norm) continue;
    const prev = sampleBarrioMap.get(norm);
    if (!prev) {
      sampleBarrioMap.set(norm, { ...row });
    } else {
      prev.totalInmuebles += row.totalInmuebles;
      prev.criticalCount += row.criticalCount;
      prev.highCount += row.highCount;
    }
  }

  const scoredBarrios: CompromisedBarrioResult[] = spatial.barrios.map((barrio) => {
    let floodTotal = 0;
    let floodHigh = 0;
    let floodMedium = 0;
    for (const poly of spatial.amenazasFlood) {
      if (!bboxesIntersect(barrio.bbox, poly.bbox)) continue;
      floodTotal++;
      if (poly.level === "high") floodHigh++;
      else if (poly.level === "medium") floodMedium++;
    }

    let landslideTotal = 0;
    let landslideHigh = 0;
    for (const poly of spatial.amenazasLandslide) {
      if (!bboxesIntersect(barrio.bbox, poly.bbox)) continue;
      landslideTotal++;
      if (poly.level === "high") landslideHigh++;
    }

    let arroyosCount = 0;
    let arroyosUncanalized = 0;
    for (const arroyo of spatial.arroyos) {
      if (!bboxesIntersect(barrio.bbox, arroyo.bbox)) continue;
      arroyosCount++;
      if (arroyo.uncanalized) arroyosUncanalized++;
    }

    const sampleMatch = sampleBarrioMap.get(barrio.normalized);
    const plan = findCommunityPlan(barrio.normalized, spatial.planesByBarrio);
    const nearestStation = findNearestStation(
      barrio.centroid.latitude,
      barrio.centroid.longitude,
      spatial.stations,
    );

    const floodScore = Math.min(28, floodHigh * 1.4 + floodMedium * 0.5);
    const landslideScore = Math.min(24, landslideHigh * 0.6 + (landslideTotal - landslideHigh) * 0.15);
    const arroyoScore = Math.min(18, arroyosUncanalized * 4 + (arroyosCount - arroyosUncanalized) * 1.5);
    const sampleScore = sampleMatch
      ? Math.min(15, sampleMatch.criticalCount * 2.5 + sampleMatch.highCount * 1.0)
      : 0;
    const weatherBoost = floodTotal > 0 || arroyosCount > 0 ? rainRiskFactor : Math.round(rainRiskFactor * 0.4);
    const compromiseScore = Math.min(
      100,
      Math.round(floodScore + landslideScore + arroyoScore + sampleScore + weatherBoost),
    );

    const drivers: string[] = [];
    if (floodHigh > 0) drivers.push(`${floodHigh} poligonos de amenaza inundacion alta`);
    if (landslideHigh > 0) drivers.push(`${landslideHigh} poligonos de remocion en masa alta/muy alta`);
    if (arroyosUncanalized > 0) drivers.push(`${arroyosUncanalized} arroyos no canalizados o abiertos`);
    else if (arroyosCount > 0) drivers.push(`${arroyosCount} tramos de arroyo`);
    if (sampleMatch && (sampleMatch.criticalCount > 0 || sampleMatch.highCount > 0)) {
      drivers.push(`${sampleMatch.criticalCount} criticos y ${sampleMatch.highCount} altos en muestra`);
    }
    if (plan) drivers.push("Cuenta con plan comunitario oficial (datos.gov.co)");
    if (forecast.status === "available" && rainRiskFactor >= 8) {
      drivers.push(`Pronostico Open-Meteo 6h: ${rainProbability}% prob. lluvia`);
    }

    return {
      nombre: barrio.nombre,
      localidad: barrio.localidad,
      pieza_urbana: barrio.piezaUrbana,
      centroid: barrio.centroid,
      bbox: barrio.bbox,
      compromise_score: compromiseScore,
      compromise_level: toCompromiseLevel(compromiseScore),
      open_data_signals: {
        flood_polygons_total: floodTotal,
        flood_high_polygons: floodHigh,
        flood_medium_polygons: floodMedium,
        landslide_polygons_total: landslideTotal,
        landslide_high_polygons: landslideHigh,
        arroyos_count: arroyosCount,
        arroyos_uncanalized_count: arroyosUncanalized,
      },
      sample_exposure: {
        total_inmuebles: sampleMatch?.totalInmuebles ?? 0,
        critical_count: sampleMatch?.criticalCount ?? 0,
        high_count: sampleMatch?.highCount ?? 0,
      },
      community_plan: {
        has_plan: Boolean(plan),
        titulo: plan?.titulo ?? null,
        puntos_de_encuentro: plan?.puntos_de_encuentro ?? null,
        rutas_de_evacuacion: plan?.rutas_de_evacuacion ?? null,
      },
      nearest_fire_station: nearestStation,
      drivers,
    };
  });

  scoredBarrios.sort((a, b) => b.compromise_score - a.compromise_score || a.nombre.localeCompare(b.nombre));
  const barrioByNorm = new Map(scoredBarrios.map((b) => [normalizePlaceName(b.nombre), b]));

  const inmuebleZoneMap = new Map(dbData.inmueblesByZone.map((z) => [z.idZona, z]));
  const eventZoneMap = new Map(dbData.eventsByZone.map((e) => [e.idZona, e]));
  const vigiaZoneMap = new Map(dbData.vigiaByZone.map((v) => [v.zoneId, v]));

  const zones: CompromisedZoneResult[] = dbData.zones.map((zone) => {
    const imm = inmuebleZoneMap.get(zone.idZona);
    const ev = eventZoneMap.get(zone.idZona);
    const vigia = vigiaZoneMap.get(zone.idZona);

    const matchedBarrios: CompromisedBarrioResult[] = [];
    for (const rawBarrio of zone.barrios) {
      const norm = normalizePlaceName(rawBarrio);
      const exact = barrioByNorm.get(norm);
      if (exact) {
        matchedBarrios.push(exact);
      } else if (norm.length >= 4) {
        const fuzzy = scoredBarrios.find((b) => {
          const bn = normalizePlaceName(b.nombre);
          return bn.includes(norm) || norm.includes(bn);
        });
        if (fuzzy) matchedBarrios.push(fuzzy);
      }
    }

    const floodHigh = matchedBarrios.reduce((sum, b) => sum + b.open_data_signals.flood_high_polygons, 0);
    const landslideHigh = matchedBarrios.reduce((sum, b) => sum + b.open_data_signals.landslide_high_polygons, 0);
    const arroyosCount = matchedBarrios.reduce((sum, b) => sum + b.open_data_signals.arroyos_count, 0);
    const communityPlansCount = matchedBarrios.filter((b) => b.community_plan.has_plan).length;

    const criticalCount = imm?.criticalCount ?? 0;
    const highCount = imm?.highCount ?? 0;
    const totalInmuebles = imm?.totalInmuebles ?? 0;
    const eventCount = ev?.eventCount ?? 0;
    const affectedHomes = ev?.affectedHomes ?? 0;
    const activeSignals = vigia?.activeSignals ?? 0;
    const corroboratedSignals = vigia?.corroboratedSignals ?? 0;

    const centroidLat = imm?.avgLat ?? matchedBarrios[0]?.centroid.latitude ?? null;
    const centroidLon = imm?.avgLon ?? matchedBarrios[0]?.centroid.longitude ?? null;
    const nearestStation =
      centroidLat !== null && centroidLon !== null
        ? findNearestStation(centroidLat, centroidLon, spatial.stations)
        : null;

    const exposurePts = Math.min(35, criticalCount * 1.5 + highCount * 0.6);
    const historyPts = Math.min(20, eventCount * 3 + Math.min(10, affectedHomes * 0.1));
    const vigiaPts = Math.min(20, activeSignals * 6 + corroboratedSignals * 8);
    const openDataPts = Math.min(15, floodHigh * 0.4 + landslideHigh * 0.2 + arroyosCount * 1.5);
    const thresholdBoost =
      forecast.status === "available" && zone.umbralLluviaMmH !== null && rainMm >= zone.umbralLluviaMmH
        ? 15
        : forecast.status === "available" && (zone.tipoAmenaza === "inundacion" || zone.tipoAmenaza === "deslizamiento")
          ? Math.round(rainRiskFactor * 0.8)
          : 0;

    const compromiseScore = Math.min(
      100,
      Math.round(exposurePts + historyPts + vigiaPts + openDataPts + thresholdBoost),
    );

    const drivers: string[] = [];
    if (criticalCount > 0 || highCount > 0) {
      drivers.push(`${criticalCount} inmuebles criticos y ${highCount} altos`);
    }
    if (eventCount > 0) drivers.push(`${eventCount} eventos historicos (${affectedHomes} viviendas afectadas)`);
    if (activeSignals > 0) drivers.push(`${activeSignals} senales activas de vigias en las ultimas 24h`);
    if (floodHigh > 0 || landslideHigh > 0) {
      drivers.push(`Capas abiertas: ${floodHigh} inundacion alta, ${landslideHigh} remocion alta`);
    }
    if (forecast.status === "available" && thresholdBoost >= 8) {
      drivers.push(`Riesgo pluvial Open-Meteo 6h (${rainProbability}%, ${rainMm} mm)`);
    }

    return {
      id_zona: zone.idZona,
      nombre_zona: zone.nombreZona,
      tipo_amenaza: zone.tipoAmenaza,
      localidad: zone.localidad,
      umbral_lluvia_mm_h: zone.umbralLluviaMmH,
      compromise_score: compromiseScore,
      compromise_level: toCompromiseLevel(compromiseScore),
      sample_exposure: {
        total_inmuebles: totalInmuebles,
        critical_count: criticalCount,
        high_count: highCount,
      },
      historical_events: {
        event_count: eventCount,
        affected_homes: affectedHomes,
      },
      vigia_signals: {
        active_24h: activeSignals,
        corroborated_24h: corroboratedSignals,
      },
      open_data_context: {
        matched_barrios: matchedBarrios.map((b) => b.nombre),
        flood_high_polygons: floodHigh,
        landslide_high_polygons: landslideHigh,
        arroyos_count: arroyosCount,
        community_plans_count: communityPlansCount,
      },
      nearest_fire_station: nearestStation,
      drivers,
    };
  });

  zones.sort((a, b) => b.compromise_score - a.compromise_score || a.id_zona.localeCompare(b.id_zona));

  return {
    generated_at: now.toISOString(),
    origin: "datos-abiertos+open-meteo",
    forecast_status: forecast.status,
    methodology:
      "Cruce espacial deterministico entre barrios POT (datos.gov.co), planes comunitarios (datos.gov.co), arroyos y amenazas MiCiudad, agregados zonales sin PII de PostgreSQL, senales activas de vigias (24h) y pronostico pluvial a 6 horas de Open-Meteo. No altera los puntajes Ley 1523.",
    sources: [
      ...spatial.sources,
      {
        id: "open_meteo_6h",
        title: "Pronostico horario de precipitacion a 6 horas (Barranquilla centro)",
        origin: "Open-Meteo",
        url: "https://api.open-meteo.com/v1/forecast",
        records: forecast.status === "available" ? 6 : null,
        status: forecast.status,
      },
    ],
    forecast,
    zones,
    barrios: scoredBarrios.slice(0, 30),
  };
}
