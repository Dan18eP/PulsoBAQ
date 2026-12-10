import { apiFetch } from "../../lib/api.ts";

export type CompromiseLevel = "CRITICO" | "ALTO" | "MODERADO" | "BAJO";

export interface CompromisedFireStation {
  nombre: string;
  distancia_km: number;
  latitud?: number;
  longitud?: number;
}

export interface PlanComunitarioPoint {
  barrio: string;
  localidad?: string;
  puntos_de_encuentro: string;
  rutas_de_evacuacion?: string;
  titulo_del_documento?: string;
}

export interface CompromisedSourceInfo {
  id: string;
  title: string;
  origin: string;
  url: string | null;
  records: number | null;
  status: "available" | "unavailable";
}

export interface CompromisedZoneItem {
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  tipo_amenaza: string;
  barrios: string[];
  compromise_score: number;
  level: CompromiseLevel;
  factors: string[];
  nearest_fire_station: CompromisedFireStation | null;
  planes_comunitarios: PlanComunitarioPoint[];
  umbral_lluvia_mm_h?: number | null;
  recent_incidents_count?: number;
  vigia_reports_count?: number;
  arroyos_count?: number;
  community_plans_count?: number;
}

export interface CompromisedBarrioItem {
  barrio: string;
  localidad: string;
  id_zona: string;
  pieza_urbana?: string | null;
  tipo_amenaza?: string;
  compromise_score: number;
  level: CompromiseLevel;
  factors: string[];
  nearest_fire_station: CompromisedFireStation | null;
  planes_comunitarios: PlanComunitarioPoint[];
  arroyos_count?: number;
}

export interface OpenMeteoHourPoint {
  time: string;
  precipitation_mm: number;
  precipitation_probability?: number | null;
}

export interface OpenMeteoProjection {
  status: "ok" | "unavailable";
  source: string;
  horizon_hours: number;
  max_precipitation_mm_h: number;
  total_precipitation_6h_mm: number;
  max_probability_pct: number | null;
  updated_at: string | null;
  hourly: OpenMeteoHourPoint[];
  error?: string | null;
}

export interface CompromisedZonesSummary {
  total_zones: number;
  critical_or_high_zones: number;
  total_barrios: number;
  planes_comunitarios_count: number;
}

export interface CompromisedZonesResponse {
  generated_at: string;
  methodology: string | null;
  sources: CompromisedSourceInfo[];
  weather: OpenMeteoProjection | null;
  summary: CompromisedZonesSummary;
  zones: CompromisedZoneItem[];
  barrios: CompromisedBarrioItem[];
}

function normalizeLevel(raw: unknown): CompromiseLevel {
  const s = String(raw ?? "MODERADO").toUpperCase();
  if (s === "CRITICO" || s === "CRITICA") return "CRITICO";
  if (s === "ALTO" || s === "ALTA") return "ALTO";
  if (s === "BAJO" || s === "BAJA") return "BAJO";
  return "MODERADO";
}

function normalizeFireStation(raw: unknown): CompromisedFireStation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.nombre !== "string") return null;
  return {
    nombre: r.nombre,
    distancia_km: Number(r.distancia_km ?? 0),
    latitud: typeof r.latitud === "number" ? r.latitud : undefined,
    longitud: typeof r.longitud === "number" ? r.longitud : undefined,
  };
}

function normalizePlanesComunitarios(
  rawList: unknown,
  singlePlan: unknown,
  fallbackBarrio: string,
  fallbackLocalidad?: string,
): PlanComunitarioPoint[] {
  const results: PlanComunitarioPoint[] = [];

  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const puntos = String(r.puntos_de_encuentro ?? r.punto_encuentro ?? "");
      const barrio = String(r.barrio ?? fallbackBarrio);
      if (!puntos && !barrio) continue;
      results.push({
        barrio,
        localidad:
          typeof r.localidad === "string" ? r.localidad : fallbackLocalidad,
        puntos_de_encuentro: puntos,
        rutas_de_evacuacion:
          typeof (r.rutas_de_evacuacion ?? r.rutas_de_evacuaci_n) === "string"
            ? String(r.rutas_de_evacuacion ?? r.rutas_de_evacuaci_n)
            : undefined,
        titulo_del_documento:
          typeof (r.titulo_del_documento ?? r.titulo) === "string"
            ? String(r.titulo_del_documento ?? r.titulo)
            : undefined,
      });
    }
  }

  if (singlePlan && typeof singlePlan === "object") {
    const p = singlePlan as Record<string, unknown>;
    const hasPlan = p.has_plan !== false;
    const puntos = typeof p.puntos_de_encuentro === "string" ? p.puntos_de_encuentro : "";
    if (hasPlan && puntos) {
      results.push({
        barrio: fallbackBarrio,
        localidad: fallbackLocalidad,
        puntos_de_encuentro: puntos,
        rutas_de_evacuacion:
          typeof p.rutas_de_evacuacion === "string"
            ? p.rutas_de_evacuacion
            : undefined,
        titulo_del_documento:
          typeof p.titulo === "string" ? p.titulo : undefined,
      });
    }
  }

  return results;
}

function normalizeWeather(
  raw: unknown,
  rootForecastStatus?: unknown,
): OpenMeteoProjection | null {
  if (!raw || typeof raw !== "object") return null;
  const w = raw as Record<string, unknown>;
  const hourlyRaw = Array.isArray(w.hourly) ? w.hourly : [];
  const hourly: OpenMeteoHourPoint[] = hourlyRaw
    .filter((h): h is Record<string, unknown> =>
      Boolean(h && typeof h === "object"),
    )
    .map((h) => ({
      time: String(h.time ?? h.hora ?? ""),
      precipitation_mm: Number(h.precipitation_mm ?? h.rain_mm ?? h.mm ?? 0),
      precipitation_probability:
        typeof h.precipitation_probability === "number"
          ? h.precipitation_probability
          : null,
    }));

  const maxHour = hourly.reduce(
    (acc, p) => Math.max(acc, p.precipitation_mm),
    0,
  );
  const sum6h = hourly.reduce((acc, p) => acc + p.precipitation_mm, 0);

  const rawStatus = String(w.status ?? rootForecastStatus ?? "available");
  const isUnavailable = rawStatus === "unavailable";

  const maxMm = Number(
    w.max_precipitation_mm_h ?? w.max_mm_6h ?? w.max_rain_mm_h ?? maxHour,
  );
  const totalMm = Number(
    w.total_precipitation_6h_mm ?? w.total_6h_mm ?? (sum6h || maxMm),
  );
  const maxProbRaw = w.max_probability_pct ?? w.max_probability_6h;

  return {
    status: isUnavailable ? "unavailable" : "ok",
    source: String(w.source ?? "Open-Meteo"),
    horizon_hours: Number(w.horizon_hours ?? (hourly.length || 6)),
    max_precipitation_mm_h: Number.isFinite(maxMm) ? maxMm : 0,
    total_precipitation_6h_mm: Number.isFinite(totalMm) ? totalMm : 0,
    max_probability_pct:
      typeof maxProbRaw === "number" ? maxProbRaw : null,
    updated_at: typeof w.updated_at === "string" ? w.updated_at : null,
    hourly,
    error: typeof w.error === "string" ? w.error : null,
  };
}

function normalizeSources(raw: unknown): CompromisedSourceInfo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx): CompromisedSourceInfo | null => {
      if (typeof item === "string") {
        return {
          id: `src-${idx}`,
          title: item,
          origin: item,
          url: null,
          records: null,
          status: "available",
        };
      }
      if (!item || typeof item !== "object") return null;
      const r = item as Record<string, unknown>;
      return {
        id: String(r.id ?? `src-${idx}`),
        title: String(r.title ?? r.name ?? r.id ?? "Fuente oficial"),
        origin: String(r.origin ?? ""),
        url: typeof r.url === "string" ? r.url : null,
        records: typeof r.records === "number" ? r.records : null,
        status: r.status === "unavailable" ? "unavailable" : "available",
      };
    })
    .filter((s): s is CompromisedSourceInfo => s !== null);
}

export function normalizeCompromisedZonesResponse(
  raw: unknown,
): CompromisedZonesResponse {
  const root = (raw ?? {}) as Record<string, unknown>;
  const zonesRaw = Array.isArray(root.zones) ? root.zones : [];
  const barriosRaw = Array.isArray(root.barrios) ? root.barrios : [];

  const barrios: CompromisedBarrioItem[] = barriosRaw
    .filter((b): b is Record<string, unknown> =>
      Boolean(b && typeof b === "object"),
    )
    .map((b) => {
      const barrioName = String(b.barrio ?? b.nombre ?? "");
      const localidad = String(b.localidad ?? "");
      const openDataSignals = (b.open_data_signals ?? null) as Record<
        string,
        unknown
      > | null;
      return {
        barrio: barrioName,
        localidad,
        id_zona: String(b.id_zona ?? ""),
        pieza_urbana:
          typeof b.pieza_urbana === "string" ? b.pieza_urbana : null,
        tipo_amenaza:
          typeof b.tipo_amenaza === "string" ? b.tipo_amenaza : undefined,
        compromise_score: Math.max(
          0,
          Math.min(100, Math.round(Number(b.compromise_score ?? 0))),
        ),
        level: normalizeLevel(b.level ?? b.compromise_level),
        factors: Array.isArray(b.factors ?? b.drivers)
          ? ((b.factors ?? b.drivers) as unknown[]).map(String)
          : [],
        nearest_fire_station: normalizeFireStation(b.nearest_fire_station),
        planes_comunitarios: normalizePlanesComunitarios(
          b.planes_comunitarios,
          b.community_plan,
          barrioName,
          localidad,
        ),
        arroyos_count:
          typeof openDataSignals?.arroyos_count === "number"
            ? openDataSignals.arroyos_count
            : undefined,
      };
    });

  const planByBarrioName = new Map<string, PlanComunitarioPoint[]>();
  for (const b of barrios) {
    if (b.planes_comunitarios.length > 0) {
      planByBarrioName.set(b.barrio.toLowerCase(), b.planes_comunitarios);
    }
  }

  const zones: CompromisedZoneItem[] = zonesRaw
    .filter((z): z is Record<string, unknown> =>
      Boolean(z && typeof z === "object"),
    )
    .map((z) => {
      const openDataCtx = (z.open_data_context ?? null) as Record<
        string,
        unknown
      > | null;
      const vigiaSig = (z.vigia_signals ?? null) as Record<
        string,
        unknown
      > | null;
      const histEvents = (z.historical_events ?? null) as Record<
        string,
        unknown
      > | null;

      const matchedBarrios = Array.isArray(z.barrios)
        ? z.barrios.map(String)
        : Array.isArray(openDataCtx?.matched_barrios)
          ? (openDataCtx.matched_barrios as unknown[]).map(String)
          : [];

      const explicitPlanes = normalizePlanesComunitarios(
        z.planes_comunitarios,
        z.community_plan,
        matchedBarrios[0] ?? String(z.nombre_zona ?? ""),
        String(z.localidad ?? ""),
      );

      const inferredPlanes =
        explicitPlanes.length > 0
          ? explicitPlanes
          : matchedBarrios.flatMap(
              (mb) => planByBarrioName.get(mb.toLowerCase()) ?? [],
            );

      return {
        id_zona: String(z.id_zona ?? ""),
        nombre_zona: String(z.nombre_zona ?? z.id_zona ?? ""),
        localidad: String(z.localidad ?? ""),
        tipo_amenaza: String(z.tipo_amenaza ?? ""),
        barrios: matchedBarrios,
        compromise_score: Math.max(
          0,
          Math.min(100, Math.round(Number(z.compromise_score ?? 0))),
        ),
        level: normalizeLevel(z.level ?? z.compromise_level),
        factors: Array.isArray(z.factors ?? z.drivers)
          ? ((z.factors ?? z.drivers) as unknown[]).map(String)
          : [],
        nearest_fire_station: normalizeFireStation(z.nearest_fire_station),
        planes_comunitarios: inferredPlanes,
        umbral_lluvia_mm_h:
          typeof z.umbral_lluvia_mm_h === "number"
            ? z.umbral_lluvia_mm_h
            : null,
        recent_incidents_count:
          typeof (z.recent_incidents_count ?? histEvents?.event_count) ===
          "number"
            ? Number(z.recent_incidents_count ?? histEvents?.event_count)
            : undefined,
        vigia_reports_count:
          typeof (z.vigia_reports_count ?? vigiaSig?.active_24h) === "number"
            ? Number(z.vigia_reports_count ?? vigiaSig?.active_24h)
            : undefined,
        arroyos_count:
          typeof openDataCtx?.arroyos_count === "number"
            ? openDataCtx.arroyos_count
            : undefined,
        community_plans_count:
          typeof openDataCtx?.community_plans_count === "number"
            ? openDataCtx.community_plans_count
            : inferredPlanes.length,
      };
    });

  const weather = normalizeWeather(
    root.weather ??
      root.forecast ??
      root.open_meteo ??
      root.rain_projection ??
      root.forecast_6h,
    root.forecast_status,
  );

  const summaryRaw = (root.summary ?? {}) as Record<string, unknown>;
  const planesCountFromBarrios = barrios.reduce(
    (acc, b) => acc + b.planes_comunitarios.length,
    0,
  );
  const planesCountFromZones = zones.reduce(
    (acc, z) =>
      acc + (z.community_plans_count ?? z.planes_comunitarios.length),
    0,
  );

  return {
    generated_at: String(root.generated_at ?? new Date().toISOString()),
    methodology:
      typeof root.methodology === "string" ? root.methodology : null,
    sources: normalizeSources(root.sources),
    weather,
    summary: {
      total_zones: Number(summaryRaw.total_zones ?? zones.length),
      critical_or_high_zones: Number(
        summaryRaw.critical_or_high_zones ??
          zones.filter((z) => z.level === "CRITICO" || z.level === "ALTO")
            .length,
      ),
      total_barrios: Number(summaryRaw.total_barrios ?? barrios.length),
      planes_comunitarios_count: Number(
        summaryRaw.planes_comunitarios_count ??
          (planesCountFromBarrios || planesCountFromZones),
      ),
    },
    zones,
    barrios,
  };
}

export async function fetchCompromisedZones(): Promise<CompromisedZonesResponse> {
  const data = await apiFetch<unknown>("/api/public/compromised-zones", {
    cache: "no-store",
  });
  return normalizeCompromisedZonesResponse(data);
}
