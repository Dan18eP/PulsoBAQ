import type {
  PublicFichaResponse,
  PublicOpenRainAlert,
  PublicSummaryResponse,
  PublicZoneAggregate,
} from "./types.ts";

/**
 * Llaves estrictamente prohibidas en vistas públicas por Ley 1581 de 2012.
 */
export const FORBIDDEN_PII_KEYS = [
  "id_inmueble",
  "id_hogar",
  "telefono_enmascarado",
  "telefono",
  "grupo_sisben",
  "tenencia",
  "jefe_hogar_sexo",
  "jefe_hogar_rango_edad",
  "codigo_predial",
  "direccion_aprox",
  "latitud",
  "longitud",
] as const;

export function hasForbiddenPiiKeys(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  if (Array.isArray(payload)) {
    return payload.some((item) => hasForbiddenPiiKeys(item));
  }
  for (const [key, val] of Object.entries(payload)) {
    if ((FORBIDDEN_PII_KEYS as readonly string[]).includes(key)) {
      return true;
    }
    if (val && typeof val === "object" && hasForbiddenPiiKeys(val)) {
      return true;
    }
  }
  return false;
}

export const VERIFIED_PUBLIC_ZONES: PublicZoneAggregate[] = [
  {
    id_zona: "ZD-01",
    nombre_zona: "Ladera Alto Bonito",
    localidad: "Localidad Occidente",
    barrios: ["Alto Bonito"],
    tipo_amenaza: "deslizamiento",
    umbral_lluvia_mm_h: 35,
    total_inmuebles: 70,
    conteos_por_nivel: { CRITICO: 3, ALTO: 9, MODERADO: 27, BAJO: 31 },
  },
  {
    id_zona: "ZD-02",
    nombre_zona: "Ladera Loma Verde",
    localidad: "Localidad Suroccidente",
    barrios: ["Loma Verde"],
    tipo_amenaza: "deslizamiento",
    umbral_lluvia_mm_h: 35,
    total_inmuebles: 75,
    conteos_por_nivel: { CRITICO: 3, ALTO: 2, MODERADO: 25, BAJO: 45 },
  },
  {
    id_zona: "ZD-03",
    nombre_zona: "Ladera Los Pinos - La Colina",
    localidad: "Localidad Suroccidente",
    barrios: ["Los Pinos", "La Colina"],
    tipo_amenaza: "deslizamiento",
    umbral_lluvia_mm_h: 30,
    total_inmuebles: 80,
    conteos_por_nivel: { CRITICO: 1, ALTO: 3, MODERADO: 35, BAJO: 41 },
  },
  {
    id_zona: "ZD-04",
    nombre_zona: "Ladera Nueva Vida - El Mirador",
    localidad: "Localidad Suroccidente",
    barrios: ["Nueva Vida", "El Mirador"],
    tipo_amenaza: "deslizamiento",
    umbral_lluvia_mm_h: 30,
    total_inmuebles: 70,
    conteos_por_nivel: { CRITICO: 2, ALTO: 5, MODERADO: 31, BAJO: 32 },
  },
  {
    id_zona: "ZD-05",
    nombre_zona: "Ladera Las Palmas",
    localidad: "Localidad Suroccidente",
    barrios: ["Las Palmas"],
    tipo_amenaza: "deslizamiento",
    umbral_lluvia_mm_h: 35,
    total_inmuebles: 45,
    conteos_por_nivel: { CRITICO: 2, ALTO: 0, MODERADO: 16, BAJO: 27 },
  },
  {
    id_zona: "ZF-01",
    nombre_zona: "Cobertura vegetal Villa Linda",
    localidad: "Localidad Suroccidente",
    barrios: ["Villa Linda"],
    tipo_amenaza: "incendio_forestal",
    umbral_lluvia_mm_h: null,
    total_inmuebles: 50,
    conteos_por_nivel: { CRITICO: 0, ALTO: 0, MODERADO: 11, BAJO: 39 },
  },
  {
    id_zona: "ZF-02",
    nombre_zona: "Cobertura vegetal Humedal Norte",
    localidad: "Localidad Norte",
    barrios: ["Puerto Nuevo", "Las Garzas"],
    tipo_amenaza: "incendio_forestal",
    umbral_lluvia_mm_h: null,
    total_inmuebles: 40,
    conteos_por_nivel: { CRITICO: 0, ALTO: 0, MODERADO: 10, BAJO: 30 },
  },
  {
    id_zona: "ZI-01",
    nombre_zona: "Inundación San Isidro - La Esperanza",
    localidad: "Localidad Suroriente",
    barrios: ["San Isidro", "La Esperanza", "Villa del Sol"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 25,
    total_inmuebles: 95,
    conteos_por_nivel: { CRITICO: 3, ALTO: 8, MODERADO: 42, BAJO: 42 },
  },
  {
    id_zona: "ZI-02",
    nombre_zona: "Inundación El Carmen - El Centro",
    localidad: "Localidad Centro",
    barrios: ["El Carmen", "El Centro"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 30,
    total_inmuebles: 55,
    conteos_por_nivel: { CRITICO: 3, ALTO: 2, MODERADO: 19, BAJO: 31 },
  },
  {
    id_zona: "ZI-03",
    nombre_zona: "Inundación Santa Inés - San Rafael",
    localidad: "Localidad Centro",
    barrios: ["Santa Inés", "San Rafael"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 30,
    total_inmuebles: 50,
    conteos_por_nivel: { CRITICO: 0, ALTO: 2, MODERADO: 26, BAJO: 22 },
  },
  {
    id_zona: "ZI-04",
    nombre_zona: "Inundación Los Almendros - Brisas del Sur",
    localidad: "Localidad Suroccidente",
    barrios: ["Los Almendros", "Brisas del Sur"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 20,
    total_inmuebles: 90,
    conteos_por_nivel: { CRITICO: 0, ALTO: 5, MODERADO: 39, BAJO: 46 },
  },
  {
    id_zona: "ZI-05",
    nombre_zona: "Inundación Villa Paraíso - El Porvenir",
    localidad: "Localidad Suroccidente",
    barrios: ["Villa Paraíso", "El Porvenir"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 20,
    total_inmuebles: 85,
    conteos_por_nivel: { CRITICO: 2, ALTO: 6, MODERADO: 37, BAJO: 40 },
  },
  {
    id_zona: "ZI-06",
    nombre_zona: "Inundación Puerto Nuevo",
    localidad: "Localidad Norte",
    barrios: ["Puerto Nuevo"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 25,
    total_inmuebles: 45,
    conteos_por_nivel: { CRITICO: 0, ALTO: 1, MODERADO: 19, BAJO: 25 },
  },
  {
    id_zona: "ZI-07",
    nombre_zona: "Inundación ribereña Las Garzas",
    localidad: "Localidad Norte",
    barrios: ["Las Garzas"],
    tipo_amenaza: "inundacion",
    umbral_lluvia_mm_h: 40,
    total_inmuebles: 60,
    conteos_por_nivel: { CRITICO: 2, ALTO: 8, MODERADO: 27, BAJO: 23 },
  },
];

export const VERIFIED_PUBLIC_SUMMARY: PublicSummaryResponse = {
  ley_1581:
    "Agregados territoriales anonimizados sin PII ni coordenadas prediales (Ley 1581 de 2012).",
  totales: {
    zonas: 14,
    inmuebles: 910,
    criticos: 21,
    altos: 51,
    moderados: 364,
    bajos: 474,
  },
  zonas: VERIFIED_PUBLIC_ZONES,
};

export const VERIFIED_OPEN_RAIN_ALERTS: PublicOpenRainAlert[] = [
  {
    id_alerta: "RAIN-EST04-ZI06-0920",
    id_zona: "ZI-06",
    nombre_zona: "Inundación Puerto Nuevo",
    nombre_estacion: "Estación Norte (EST-04)",
    fecha_hora: "2026-09-20 13:00",
    lluvia_mm: 47.0,
    umbral_lluvia_mm_h: 25,
    severidad: "ALERTA_ROJA",
    recomendacion_publica:
      "Evita cruzar vías inundadas o cauces en Puerto Nuevo y mantente atento al comité barrial.",
  },
  {
    id_alerta: "RAIN-EST04-ZI07-0920",
    id_zona: "ZI-07",
    nombre_zona: "Inundación ribereña Las Garzas",
    nombre_estacion: "Estación Norte (EST-04)",
    fecha_hora: "2026-09-20 13:00",
    lluvia_mm: 47.0,
    umbral_lluvia_mm_h: 40,
    severidad: "ALERTA_ROJA",
    recomendacion_publica:
      "Alista documentos y ruta hacia zona alta en Las Garzas ante crecida ribereña.",
  },
  {
    id_alerta: "RAIN-EST02-ZI04-0914",
    id_zona: "ZI-04",
    nombre_zona: "Inundación Los Almendros - Brisas del Sur",
    nombre_estacion: "Estación Suroccidente (EST-02)",
    fecha_hora: "2026-09-14 16:00",
    lluvia_mm: 28.4,
    umbral_lluvia_mm_h: 20,
    severidad: "ALERTA_NARANJA",
    recomendacion_publica:
      "Despeja desagües domiciliarios y no transites cerca del arroyo durante lluvias intensas.",
  },
];

export const DEMO_PUBLIC_FICHAS: Record<string, PublicFichaResponse> = {
  "FICHA-ZD01-DEMO": {
    ficha_codigo: "FICHA-ZD01-DEMO",
    ley_1581_sin_pii: true,
    barrio: "Alto Bonito",
    localidad: "Localidad Occidente",
    id_zona: "ZD-01",
    nombre_zona: "Ladera Alto Bonito",
    tipo_amenaza: "deslizamiento",
    semaforo: "ROJO",
    nivel_riesgo: "CRITICO",
    puntaje_riesgo: 89,
    medida_recomendada: "REUBICAR",
    que_hacer: [
      "Mantén lista la mochila de emergencia familiar con documentos y medicamentos.",
      "Acude al punto de encuentro del barrio ante alerta roja o lluvia intensa (>35 mm/h).",
      "Observa señales en el talud (grietas nuevas, inclinación de postes o filtraciones de agua).",
    ],
    canal_contacto_preferido: "WhatsApp",
    acepta_notificaciones: true,
  },
  "FICHA-ZI01-DEMO": {
    ficha_codigo: "FICHA-ZI01-DEMO",
    ley_1581_sin_pii: true,
    barrio: "San Isidro",
    localidad: "Localidad Suroriente",
    id_zona: "ZI-01",
    nombre_zona: "Inundación San Isidro - La Esperanza",
    tipo_amenaza: "inundacion",
    semaforo: "NARANJA",
    nivel_riesgo: "ALTO",
    puntaje_riesgo: 76,
    medida_recomendada: "MITIGAR",
    que_hacer: [
      "Revisa desagües, cubiertas y sella entradas bajas antes de lluvias fuertes.",
      "No cruces arroyos ni calles inundadas durante precipitaciones (>25 mm/h).",
      "Ubica objetos esenciales y documentos por encima del nivel histórico de lámina de agua.",
    ],
    canal_contacto_preferido: "SMS",
    acepta_notificaciones: true,
  },
  "FICHA-ZF01-DEMO": {
    ficha_codigo: "FICHA-ZF01-DEMO",
    ley_1581_sin_pii: true,
    barrio: "Villa Linda",
    localidad: "Localidad Suroccidente",
    id_zona: "ZF-01",
    nombre_zona: "Cobertura vegetal Villa Linda",
    tipo_amenaza: "incendio_forestal",
    semaforo: "AMARILLO",
    nivel_riesgo: "MODERADO",
    puntaje_riesgo: 48,
    medida_recomendada: "COMUNICAR",
    que_hacer: [
      "Sigue las recomendaciones preventivas del comité barrial y canales oficiales.",
      "Evita quemas de residuos o vegetación seca y mantén despejado el perímetro de la vivienda.",
      "Reporta humo temprano a Bomberos (119) indicando el barrio Villa Linda.",
    ],
    canal_contacto_preferido: "Llamada",
    acepta_notificaciones: false,
  },
};

export function filterPublicZones(
  zones: readonly PublicZoneAggregate[],
  query: string,
  amenaza: string,
): PublicZoneAggregate[] {
  const normalizedQuery = query.trim().toLowerCase();
  return zones.filter((z) => {
    if (amenaza && amenaza !== "todas" && z.tipo_amenaza !== amenaza) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      z.id_zona,
      z.nombre_zona,
      z.localidad,
      ...z.barrios,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}
