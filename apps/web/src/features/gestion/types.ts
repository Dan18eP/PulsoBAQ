/**
 * Contratos tipados y cliente API/fallback de `/gestion` (HU-09).
 * Alineado 1:1 con `apps/api/src/interfaces/routes/gestion-inmuebles.ts` (HU-05)
 * y `data/clean/data_quality_report.json` (HU-02).
 */

import { ApiError, apiFetch, isAuthError } from "../../lib/api.ts";

export type RiskLevel = "BAJO" | "MODERADO" | "ALTO" | "CRITICO";

export type OfficialMeasure = "MITIGAR" | "REUBICAR" | "VIGILAR" | "COMUNICAR";

export type ThreatType = "inundacion" | "deslizamiento" | "incendio_forestal";

export type RiskComponent =
  | "amenaza"
  | "vuln_fisica"
  | "vuln_social"
  | "exposicion";

export interface FactorExplicativo {
  factor: string;
  componente: RiskComponent;
  impacto: string;
}

export interface InmueblePriorizadoDto {
  id_inmueble: string;
  codigo_predial: string | null;
  direccion_aprox: string;
  barrio: string;
  localidad: string;
  latitud: number;
  longitud: number;
  id_zona: string;
  tipo_amenaza: string;
  nivel_amenaza: string;
  tipo_ocupacion: string;
  material_predominante: string;
  estado_estructural: string;
  num_pisos: number;
  area_construida_m2: number;
  anio_construccion_aprox: number | null;
  construccion_nueva_2026: boolean;
  sin_visita_tecnica: boolean;
  num_hogares: number;
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  score_amenaza: number;
  vuln_fisica: number;
  vuln_social: number;
  exposicion_factor: number;
  puntaje_riesgo: number;
  nivel_riesgo: RiskLevel;
  medida_recomendada: string;
  posicion_priorizacion: number;
  factores_explicativos: FactorExplicativo[];
  geometry_geojson: unknown;
}

export interface InmuebleDetalleDto extends InmueblePriorizadoDto {
  fuente_amenaza: string | null;
  distancia_cauce_m: number | null;
  distancia_vegetacion_m: number | null;
  pendiente_terreno_pct: number | null;
  tiene_alcantarillado: boolean;
  tiene_muro_contencion: boolean | null;
  eventos_previos: number;
  fecha_ultimo_evento: string | null;
  fecha_ultima_visita: string | null;
  imputaciones: Record<string, string>;
}

export interface ListInmueblesResult {
  items: InmueblePriorizadoDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GestionFiltersState {
  localidad: string;
  barrio: string;
  id_zona: string;
  tipo_amenaza: string;
  nivel_riesgo: string;
  solo_2026_sin_visita: boolean;
  search: string;
  page: number;
  pageSize: number;
}

export interface QualityAuditCambio {
  id_inmueble: string;
  campo: string;
  antes: unknown;
  despues: unknown;
  metodo?: string;
  grupo?: {
    id_zona: string;
    tipo_ocupacion: string;
  };
  donantes?: number;
  frecuencia?: number;
}

export interface DataQualityReportDto {
  total_raw_inmuebles: number;
  clean_inmuebles: number;
  duplicados_eliminados: string[];
  coordenadas_invertidas_corregidas: string[];
  barrios_normalizados: number;
  vacios_imputados: {
    material: number;
    estado_estructural: number;
  };
  construcciones_2026: number;
  construcciones_2026_sin_visita: number;
  inmuebles_por_amenaza?: Record<string, number>;
  cambios?: QualityAuditCambio[];
}

export interface OpenDataLayerOption {
  id: string;
  label: string;
  source: string;
  recordsHint: string;
  enabled: boolean;
}

/**
 * Reporte auditado real del ETL (`data/clean/data_quality_report.json` de HU-02)
 * usado como respaldo determinista cuando `/api/gestion/audit-quality` (HU-06) aún no responde.
 */
export const VERIFIED_ETL_QUALITY_REPORT: DataQualityReportDto = {
  total_raw_inmuebles: 915,
  clean_inmuebles: 910,
  duplicados_eliminados: [
    "INM-00033",
    "INM-00122",
    "INM-00210",
    "INM-00307",
    "INM-00739",
  ],
  coordenadas_invertidas_corregidas: ["INM-00067", "INM-00142", "INM-00259"],
  barrios_normalizados: 6,
  vacios_imputados: {
    material: 15,
    estado_estructural: 22,
  },
  construcciones_2026: 41,
  construcciones_2026_sin_visita: 30,
  inmuebles_por_amenaza: {
    inundacion: 480,
    deslizamiento: 340,
    incendio_forestal: 90,
  },
  cambios: [
    {
      id_inmueble: "INM-00067",
      campo: "coordenadas",
      antes: [-74.773531, 10.963104],
      despues: [10.963104, -74.773531],
    },
    {
      id_inmueble: "INM-00142",
      campo: "coordenadas",
      antes: [-74.779526, 10.983567],
      despues: [10.983567, -74.779526],
    },
    {
      id_inmueble: "INM-00259",
      campo: "coordenadas",
      antes: [-74.817184, 10.941408],
      despues: [10.941408, -74.817184],
    },
    {
      id_inmueble: "INM-00020",
      campo: "barrio",
      antes: "LA ESPERANZA",
      despues: "La Esperanza",
    },
    {
      id_inmueble: "INM-00045",
      campo: "barrio",
      antes: "VILLA DEL SOL",
      despues: "Villa Del Sol",
    },
    {
      id_inmueble: "INM-00296",
      campo: "barrio",
      antes: "VILLA PARAÍSO",
      despues: "Villa Paraíso",
    },
    {
      id_inmueble: "INM-00483",
      campo: "barrio",
      antes: "ALTO BONITO",
      despues: "Alto Bonito",
    },
    {
      id_inmueble: "INM-00590",
      campo: "barrio",
      antes: "LOMA VERDE",
      despues: "Loma Verde",
    },
    {
      id_inmueble: "INM-00028",
      campo: "material_predominante",
      antes: null,
      despues: "Materiales recuperados",
      metodo: "moda (ZI-01 · Informal)",
    },
  ],
};

/**
 * Muestra representativa tipada (cubre las 3 amenazas, los 4 niveles de riesgo y obras 2026)
 * para garantizar previsualización resiliente si el backend `:3001` no está levantado localmente.
 */
export const FALLBACK_INMUEBLES_SAMPLE: InmuebleDetalleDto[] = [
  {
    id_inmueble: "INM-00104",
    codigo_predial: null,
    direccion_aprox: "Carrera 14 # 84-19",
    barrio: "Loma Verde",
    localidad: "Localidad Suroccidente",
    latitud: 10.9558,
    longitud: -74.8194,
    id_zona: "ZD-02",
    tipo_amenaza: "deslizamiento",
    nivel_amenaza: "alta",
    tipo_ocupacion: "Informal",
    material_predominante: "Materiales recuperados",
    estado_estructural: "Malo",
    num_pisos: 1,
    area_construida_m2: 46,
    anio_construccion_aprox: 2026,
    construccion_nueva_2026: true,
    sin_visita_tecnica: true,
    num_hogares: 2,
    num_personas: 7,
    menores_5: 2,
    adultos_mayores: 1,
    personas_discapacidad: 1,
    score_amenaza: 0.96,
    vuln_fisica: 0.98,
    vuln_social: 0.94,
    exposicion_factor: 1.3,
    puntaje_riesgo: 96,
    nivel_riesgo: "CRITICO",
    medida_recomendada: "REUBICAR",
    posicion_priorizacion: 1,
    factores_explicativos: [
      {
        factor: "nivel_amenaza alto en zona",
        componente: "amenaza",
        impacto: "+22 pts",
      },
      {
        factor: "pendiente_terreno_pct >= 30% (38.4%)",
        componente: "amenaza",
        impacto: "+18 pts",
      },
      {
        factor: "estado_estructural Malo",
        componente: "vuln_fisica",
        impacto: "+18 pts",
      },
      {
        factor: "material_predominante vulnerable (Materiales recuperados)",
        componente: "vuln_fisica",
        impacto: "+16 pts",
      },
      {
        factor: "1 personas_discapacidad",
        componente: "vuln_social",
        impacto: "+15 pts",
      },
      {
        factor: "construccion_2026 sin visita tecnica",
        componente: "exposicion",
        impacto: "+11 pts",
      },
    ],
    geometry_geojson: null,
    fuente_amenaza: "Ladera inestable",
    distancia_cauce_m: null,
    distancia_vegetacion_m: null,
    pendiente_terreno_pct: 38.4,
    tiene_alcantarillado: false,
    tiene_muro_contencion: false,
    eventos_previos: 2,
    fecha_ultimo_evento: "2024-10-18",
    fecha_ultima_visita: null,
    imputaciones: {},
  },
  {
    id_inmueble: "INM-00067",
    codigo_predial: null,
    direccion_aprox: "Calle 47 # 21-10",
    barrio: "La Esperanza",
    localidad: "Localidad Suroriente",
    latitud: 10.963104,
    longitud: -74.773531,
    id_zona: "ZI-01",
    tipo_amenaza: "inundacion",
    nivel_amenaza: "alta",
    tipo_ocupacion: "Informal",
    material_predominante: "Madera",
    estado_estructural: "Malo",
    num_pisos: 1,
    area_construida_m2: 54,
    anio_construccion_aprox: 2026,
    construccion_nueva_2026: true,
    sin_visita_tecnica: true,
    num_hogares: 1,
    num_personas: 6,
    menores_5: 2,
    adultos_mayores: 1,
    personas_discapacidad: 0,
    score_amenaza: 0.96,
    vuln_fisica: 0.94,
    vuln_social: 0.84,
    exposicion_factor: 1.17,
    puntaje_riesgo: 91,
    nivel_riesgo: "CRITICO",
    medida_recomendada: "REUBICAR",
    posicion_priorizacion: 2,
    factores_explicativos: [
      {
        factor: "nivel_amenaza alto en zona",
        componente: "amenaza",
        impacto: "+22 pts",
      },
      {
        factor: "distancia_cauce_m <= 25 m (14 m)",
        componente: "amenaza",
        impacto: "+18 pts",
      },
      {
        factor: "estado_estructural Malo",
        componente: "vuln_fisica",
        impacto: "+18 pts",
      },
      {
        factor: "2 menores_5 en el hogar",
        componente: "vuln_social",
        impacto: "+16 pts",
      },
      {
        factor: "sin_alcantarillado",
        componente: "vuln_fisica",
        impacto: "+12 pts",
      },
    ],
    geometry_geojson: null,
    fuente_amenaza: "Desbordamiento de cauce",
    distancia_cauce_m: 14,
    distancia_vegetacion_m: null,
    pendiente_terreno_pct: 4.1,
    tiene_alcantarillado: false,
    tiene_muro_contencion: null,
    eventos_previos: 3,
    fecha_ultimo_evento: "2025-11-04",
    fecha_ultima_visita: null,
    imputaciones: { coordenadas: "lat/lon invertidas corregidas en ETL" },
  },
  {
    id_inmueble: "INM-00318",
    codigo_predial: "99999010812034110",
    direccion_aprox: "Carrera 9G # 110-22",
    barrio: "Alto Bonito",
    localidad: "Localidad Suroccidente",
    latitud: 10.9482,
    longitud: -74.8289,
    id_zona: "ZF-01",
    tipo_amenaza: "incendio_forestal",
    nivel_amenaza: "alta",
    tipo_ocupacion: "Formal",
    material_predominante: "Bahareque",
    estado_estructural: "Regular",
    num_pisos: 1,
    area_construida_m2: 68,
    anio_construccion_aprox: 2018,
    construccion_nueva_2026: false,
    sin_visita_tecnica: false,
    num_hogares: 1,
    num_personas: 5,
    menores_5: 1,
    adultos_mayores: 1,
    personas_discapacidad: 0,
    score_amenaza: 0.96,
    vuln_fisica: 0.69,
    vuln_social: 0.72,
    exposicion_factor: 0.97,
    puntaje_riesgo: 74,
    nivel_riesgo: "ALTO",
    medida_recomendada: "MITIGAR",
    posicion_priorizacion: 3,
    factores_explicativos: [
      {
        factor: "nivel_amenaza alto en zona",
        componente: "amenaza",
        impacto: "+22 pts",
      },
      {
        factor: "distancia_vegetacion_m <= 30 m (19 m)",
        componente: "amenaza",
        impacto: "+18 pts",
      },
      {
        factor: "material_predominante vulnerable (Bahareque)",
        componente: "vuln_fisica",
        impacto: "+16 pts",
      },
      {
        factor: "1 adultos_mayores en el hogar",
        componente: "vuln_social",
        impacto: "+12 pts",
      },
    ],
    geometry_geojson: null,
    fuente_amenaza: "Incendio de cobertura vegetal",
    distancia_cauce_m: null,
    distancia_vegetacion_m: 19,
    pendiente_terreno_pct: 12.5,
    tiene_alcantarillado: true,
    tiene_muro_contencion: null,
    eventos_previos: 1,
    fecha_ultimo_evento: "2024-03-11",
    fecha_ultima_visita: "2025-02-10",
    imputaciones: {},
  },
  {
    id_inmueble: "INM-00002",
    codigo_predial: "99999010748846924",
    direccion_aprox: "Calle 52 # 28-26",
    barrio: "La Esperanza",
    localidad: "Localidad Suroriente",
    latitud: 10.957504,
    longitud: -74.770722,
    id_zona: "ZI-01",
    tipo_amenaza: "inundacion",
    nivel_amenaza: "alta",
    tipo_ocupacion: "Formal",
    material_predominante: "Madera",
    estado_estructural: "Malo",
    num_pisos: 1,
    area_construida_m2: 139,
    anio_construccion_aprox: 2010,
    construccion_nueva_2026: false,
    sin_visita_tecnica: true,
    num_hogares: 1,
    num_personas: 4,
    menores_5: 0,
    adultos_mayores: 0,
    personas_discapacidad: 0,
    score_amenaza: 0.98,
    vuln_fisica: 0.82,
    vuln_social: 0.25,
    exposicion_factor: 0.92,
    puntaje_riesgo: 51,
    nivel_riesgo: "MODERADO",
    medida_recomendada: "VIGILAR",
    posicion_priorizacion: 4,
    factores_explicativos: [
      {
        factor: "nivel_amenaza alto en zona",
        componente: "amenaza",
        impacto: "+22 pts",
      },
      {
        factor: "estado_estructural Malo",
        componente: "vuln_fisica",
        impacto: "+18 pts",
      },
      {
        factor: "material_predominante vulnerable (Madera)",
        componente: "vuln_fisica",
        impacto: "+16 pts",
      },
      {
        factor: "cercania a cauce (52 m)",
        componente: "amenaza",
        impacto: "+10 pts",
      },
    ],
    geometry_geojson: null,
    fuente_amenaza: "Desbordamiento de cauce",
    distancia_cauce_m: 52,
    distancia_vegetacion_m: null,
    pendiente_terreno_pct: 3.4,
    tiene_alcantarillado: true,
    tiene_muro_contencion: null,
    eventos_previos: 2,
    fecha_ultimo_evento: "2022-02-23",
    fecha_ultima_visita: null,
    imputaciones: {},
  },
  {
    id_inmueble: "INM-00001",
    codigo_predial: "99999010137043472",
    direccion_aprox: "Calle 60 # 28-12",
    barrio: "San Isidro",
    localidad: "Localidad Suroriente",
    latitud: 10.967419,
    longitud: -74.781213,
    id_zona: "ZI-01",
    tipo_amenaza: "inundacion",
    nivel_amenaza: "media",
    tipo_ocupacion: "Formal",
    material_predominante: "Bloque/concreto",
    estado_estructural: "Regular",
    num_pisos: 1,
    area_construida_m2: 71,
    anio_construccion_aprox: 2022,
    construccion_nueva_2026: false,
    sin_visita_tecnica: false,
    num_hogares: 1,
    num_personas: 3,
    menores_5: 2,
    adultos_mayores: 0,
    personas_discapacidad: 0,
    score_amenaza: 0.56,
    vuln_fisica: 0.43,
    vuln_social: 0.68,
    exposicion_factor: 0.87,
    puntaje_riesgo: 26,
    nivel_riesgo: "BAJO",
    medida_recomendada: "COMUNICAR",
    posicion_priorizacion: 5,
    factores_explicativos: [
      {
        factor: "2 menores_5 en el hogar",
        componente: "vuln_social",
        impacto: "+16 pts",
      },
      {
        factor: "nivel_amenaza medio en zona",
        componente: "amenaza",
        impacto: "+12 pts",
      },
      {
        factor: "estado_estructural Regular",
        componente: "vuln_fisica",
        impacto: "+8 pts",
      },
    ],
    geometry_geojson: null,
    fuente_amenaza: "Desbordamiento de cauce",
    distancia_cauce_m: 165,
    distancia_vegetacion_m: null,
    pendiente_terreno_pct: 7.1,
    tiene_alcantarillado: true,
    tiene_muro_contencion: null,
    eventos_previos: 0,
    fecha_ultimo_evento: null,
    fecha_ultima_visita: "2024-06-19",
    imputaciones: {},
  },
];

function buildInmueblesQuery(filters: Partial<GestionFiltersState>): string {
  const params = new URLSearchParams();
  if (filters.localidad) params.set("localidad", filters.localidad);
  if (filters.barrio) params.set("barrio", filters.barrio);
  if (filters.id_zona) params.set("id_zona", filters.id_zona);
  if (filters.tipo_amenaza) params.set("tipo_amenaza", filters.tipo_amenaza);
  if (filters.nivel_riesgo) params.set("nivel_riesgo", filters.nivel_riesgo);
  if (filters.solo_2026_sin_visita) {
    params.set("solo_2026_sin_visita", "true");
  }
  params.set("page", String(filters.page ?? 1));
  params.set("pageSize", String(filters.pageSize ?? 100));
  return params.toString();
}

export async function fetchAllMapInmuebles(): Promise<{
  items: InmueblePriorizadoDto[];
  isFallback: boolean;
}> {
  try {
    const firstPage = await apiFetch<ListInmueblesResult>(
      "/api/gestion/inmuebles?page=1&pageSize=1000",
    );
    const items = [...firstPage.items];
    let page = 2;
    while (items.length < firstPage.total && firstPage.items.length > 0) {
      const nextPage = await apiFetch<ListInmueblesResult>(
        `/api/gestion/inmuebles?page=${page}&pageSize=1000`,
      );
      if (nextPage.items.length === 0) break;
      items.push(...nextPage.items);
      page += 1;
    }
    return { items, isFallback: false };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return { items: FALLBACK_INMUEBLES_SAMPLE, isFallback: true };
  }
}

export async function fetchPrioritizedInmuebles(
  filters: Partial<GestionFiltersState>,
): Promise<{ data: ListInmueblesResult; isFallback: boolean; reason?: string }> {
  try {
    const qs = buildInmueblesQuery(filters);
    const data = await apiFetch<ListInmueblesResult>(
      `/api/gestion/inmuebles?${qs}`,
    );
    return { data, isFallback: false };
  } catch (err) {
    if (isAuthError(err)) throw err;
    const filtered = FALLBACK_INMUEBLES_SAMPLE.filter((item) => {
      if (filters.localidad && item.localidad !== filters.localidad) {
        return false;
      }
      if (filters.barrio && item.barrio !== filters.barrio) {
        return false;
      }
      if (filters.id_zona && item.id_zona !== filters.id_zona) {
        return false;
      }
      if (filters.tipo_amenaza && item.tipo_amenaza !== filters.tipo_amenaza) {
        return false;
      }
      if (filters.nivel_riesgo && item.nivel_riesgo !== filters.nivel_riesgo) {
        return false;
      }
      if (
        filters.solo_2026_sin_visita &&
        !(item.construccion_nueva_2026 && item.sin_visita_tecnica)
      ) {
        return false;
      }
      return true;
    });

    return {
      data: {
        items: filtered,
        total: filtered.length,
        page: 1,
        pageSize: filters.pageSize ?? 100,
      },
      isFallback: true,
      reason: err instanceof Error ? err.message : "API /api/gestion no activa",
    };
  }
}

export async function fetchInmuebleDetail(
  idInmueble: string,
): Promise<{ detail: InmuebleDetalleDto | null; isFallback: boolean }> {
  try {
    const detail = await apiFetch<InmuebleDetalleDto>(
      `/api/gestion/inmuebles/${encodeURIComponent(idInmueble)}`,
    );
    return { detail, isFallback: false };
  } catch (err) {
    if (isAuthError(err)) throw err;
    const local =
      FALLBACK_INMUEBLES_SAMPLE.find((i) => i.id_inmueble === idInmueble) ??
      null;
    return { detail: local, isFallback: true };
  }
}

export async function fetchQualityAuditReport(): Promise<{
  report: DataQualityReportDto;
  isFallback: boolean;
}> {
  try {
    const report = await apiFetch<DataQualityReportDto>(
      "/api/gestion/audit-quality",
    );
    return { report, isFallback: false };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return { report: VERIFIED_ETL_QUALITY_REPORT, isFallback: true };
  }
}

export async function downloadOfficialPrioritizationCsv(): Promise<{
  source: "api";
}> {
  const res = await fetch("/api/gestion/export/prioritization.csv", {
    credentials: "include",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(
      res.status,
      body.error ??
        (res.status === 401 || res.status === 403
          ? "Sesión o rol gestor_riesgo requerido para descargar el CSV oficial."
          : `No se pudo exportar el CSV oficial (HTTP ${res.status}).`),
    );
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, "prioritization.csv");
  return { source: "api" };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function formatThreatLabel(tipoAmenaza: string): string {
  switch (tipoAmenaza) {
    case "inundacion":
      return "Inundación";
    case "deslizamiento":
      return "Deslizamiento";
    case "incendio_forestal":
      return "Incendio vegetal";
    default:
      return tipoAmenaza;
  }
}

export function getRiskBadgeClasses(nivel: RiskLevel): string {
  switch (nivel) {
    case "CRITICO":
      return "border-red-500/40 bg-red-500/15 text-red-300";
    case "ALTO":
      return "border-orange-500/40 bg-orange-500/15 text-orange-300";
    case "MODERADO":
      return "border-amber-500/40 bg-amber-500/15 text-amber-300";
    case "BAJO":
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
  }
}

export function getMeasureBadgeClasses(medida: string): string {
  switch (medida) {
    case "REUBICAR":
      return "border-rose-400/40 bg-rose-500/15 text-rose-200";
    case "MITIGAR":
      return "border-sky-400/40 bg-sky-500/15 text-sky-200";
    case "VIGILAR":
      return "border-amber-400/40 bg-amber-500/15 text-amber-200";
    default:
      return "border-emerald-400/40 bg-emerald-500/15 text-emerald-200";
  }
}
