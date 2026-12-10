/**
 * Cliente API y motor de respaldo calibrado 100 % con los números verificados
 * del sample oficial (`data/clean/validation_summary.json`, `costos_referencia.json`,
 * `lluvia_horaria_sep2026.json` y `hogares.json`) para HU-10.
 *
 * Conecta automáticamente con:
 * - `GET /api/gestion/zones/plan` (HU-06)
 * - `POST /api/gestion/plan/simulate` (HU-06)
 * - `GET /api/gestion/alerts/rain` (HU-07)
 * - `POST /api/gestion/alerts/dispatch` (HU-07)
 */

import { apiFetch, isAuthError } from "../../lib/api.ts";
import {
  MEASURE_RESIDUAL_FACTORS,
  type MeasureCounts,
  type MitigationSimulationResult,
  type NotificationAuditLogEntry,
  type NotificationChannelOutcome,
  type NotificationDispatchRequest,
  type RainThresholdEvent,
  type ReferenceCostItem,
  type SimulationMode,
  type SimulationSnapshot,
  type VulnerableKpisSummary,
  type ZonePreventionPlan,
} from "./planTypes.ts";
import type { InmueblePriorizadoDto, OfficialMeasure, RiskLevel } from "./types.ts";

export const VERIFIED_REFERENCE_COSTS: ReferenceCostItem[] = [
  {
    intervencion: "Reubicación de vivienda (VIP/VIS)",
    unidad: "vivienda",
    costo_referencia_cop: 135_000_000,
  },
  {
    intervencion: "Mejoramiento estructural de vivienda",
    unidad: "vivienda",
    costo_referencia_cop: 28_000_000,
  },
  {
    intervencion: "Obra de control de inundaciones (canalización de cauce)",
    unidad: "metro lineal",
    costo_referencia_cop: 18_000_000,
  },
  {
    intervencion: "Franja cortafuego y limpieza de vegetación",
    unidad: "hectárea",
    costo_referencia_cop: 4_500_000,
  },
  {
    intervencion: "Muro de contención en ladera",
    unidad: "metro lineal",
    costo_referencia_cop: 3_200_000,
  },
  {
    intervencion: "Drenaje y manejo de aguas en ladera",
    unidad: "metro lineal",
    costo_referencia_cop: 650_000,
  },
  {
    intervencion: "Visita técnica de evaluación",
    unidad: "visita",
    costo_referencia_cop: 350_000,
  },
  {
    intervencion: "Limpieza y mantenimiento de cauce",
    unidad: "metro lineal/año",
    costo_referencia_cop: 120_000,
  },
];

/**
 * Distribución global verificada en `data/clean/validation_summary.json` (HU-03 / HU-05):
 * 910 inmuebles, 1.220 hogares, 4.560 personas (21 CRITICO, 51 ALTO, 364 MODERADO, 474 BAJO).
 */
export const VERIFIED_BASELINE_KPIS: VulnerableKpisSummary = {
  total_inmuebles: 910,
  total_hogares: 1220,
  total_personas: 4560,
  por_nivel: {
    CRITICO: {
      inmuebles: 21,
      personas: 160,
      menores_5: 42,
      adultos_mayores: 20,
      personas_discapacidad: 4,
    },
    ALTO: {
      inmuebles: 51,
      personas: 341,
      menores_5: 67,
      adultos_mayores: 50,
      personas_discapacidad: 8,
    },
    MODERADO: {
      inmuebles: 364,
      personas: 1950,
      menores_5: 400,
      adultos_mayores: 184,
      personas_discapacidad: 40,
    },
    BAJO: {
      inmuebles: 474,
      personas: 2109,
      menores_5: 356,
      adultos_mayores: 177,
      personas_discapacidad: 33,
    },
  },
};

/**
 * Plan de las 14 zonas del sample oficial ordenado `#1..#14` según `validation_summary.json`
 * y costeado con `costos_referencia.csv`.
 */
export const VERIFIED_14_ZONE_PLANS: ZonePreventionPlan[] = [
  {
    id_zona: "ZD-01",
    nombre_zona: "Ladera Alto Bonito",
    localidad: "Localidad Occidente",
    barrios: ["Alto Bonito"],
    orden_intervencion: 1,
    priority_score: 96,
    tipo_amenaza: "deslizamiento",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "3 inmuebles críticos (27 personas; 9 menores <5a, 3 adultos 60+, 2 con discapacidad)",
      "9 inmuebles adicionales en riesgo ALTO sobre pendiente pronunciada sin muro",
      "37 ocupaciones informales, 4 obras 2026 sin visita y 10 eventos históricos",
    ],
    acciones_concretas: [
      "Muro de contención (120 ml) + drenaje en ladera (200 ml) + mejoramiento en 11 viviendas",
      "Reubicación VIP/VIS prioritaria de 1 hogar en talud extremo informal (factorE = 0)",
      "Inspección /campo inmediata de las 4 construcciones 2026 sin visita técnica",
    ],
    inmuebles_total: 70,
    inmuebles_criticos_antes: 3,
    inmuebles_altos_antes: 9,
    inmuebles_moderados_antes: 27,
    inmuebles_bajos_antes: 31,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 3,
    personas_total: 360,
    personas_critico_antes: 27,
    menores_5_critico_antes: 9,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 3,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 2,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 4,
    hogares_total: 94,
    hogares_acepta_notificaciones: 74,
    costo_mitigar_cop: 822_000_000,
    costo_reubicar_cop: 1_620_000_000,
    costo_plan_recomendado_cop: 958_400_000,
    umbral_lluvia_mm_h: 35,
  },
  {
    id_zona: "ZI-01",
    nombre_zona: "Inundación San Isidro - La Esperanza",
    localidad: "Localidad Suroriente",
    barrios: ["San Isidro", "La Esperanza", "Villa del Sol"],
    orden_intervencion: 2,
    priority_score: 93,
    tipo_amenaza: "inundacion",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "3 inmuebles críticos (24 personas; 7 menores <5a y 3 adultos 60+) a <= 25 m del cauce",
      "8 viviendas en riesgo ALTO y 11 eventos de desbordamiento registrados",
      "Estación EST-02 superó umbral de 25 mm/h con pico de 38.0 mm/h (sep 2026)",
    ],
    acciones_concretas: [
      "Canalización focalizada (65 ml) + limpieza anual (450 ml) + mejoramiento en 8 viviendas",
      "Reubicación VIP/VIS de 3 viviendas informales en ronda hídrica directa",
      "Alerta temprana automática a los 106 hogares con acepta_notificaciones = True",
    ],
    inmuebles_total: 95,
    inmuebles_criticos_antes: 3,
    inmuebles_altos_antes: 8,
    inmuebles_moderados_antes: 42,
    inmuebles_bajos_antes: 42,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 3,
    personas_total: 497,
    personas_critico_antes: 24,
    menores_5_critico_antes: 7,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 3,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 131,
    hogares_acepta_notificaciones: 106,
    costo_mitigar_cop: 1_448_000_000,
    costo_reubicar_cop: 1_485_000_000,
    costo_plan_recomendado_cop: 1_853_700_000,
    umbral_lluvia_mm_h: 25,
  },
  {
    id_zona: "ZI-02",
    nombre_zona: "Inundación El Carmen - El Centro",
    localidad: "Localidad Centro",
    barrios: ["El Carmen", "El Centro"],
    orden_intervencion: 3,
    priority_score: 90,
    tipo_amenaza: "inundacion",
    medida_principal: "REUBICAR",
    medidas_complementarias: ["MITIGAR", "COMUNICAR"],
    porque_explicable: [
      "3 inmuebles críticos informales en borde de cauce (17 personas; 6 <5a y 2 con discapacidad)",
      "Reubicar los 3 predios extremos + mejorar 2 altos cuesta menos que canalización pesada",
      "Estación EST-03 registró pico severo de 43.0 mm/h frente a umbral de 30 mm/h",
    ],
    acciones_concretas: [
      "Reubicación VIP/VIS de 3 viviendas críticas en ronda directa (lleva exposición a 0)",
      "Mejoramiento estructural de 2 viviendas altas + limpieza preventiva de 350 ml de cauce",
      "Notificación temprana a 54 hogares habilitados (Ley 1581)",
    ],
    inmuebles_total: 55,
    inmuebles_criticos_antes: 3,
    inmuebles_altos_antes: 2,
    inmuebles_moderados_antes: 19,
    inmuebles_bajos_antes: 31,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 3,
    personas_total: 254,
    personas_critico_antes: 17,
    menores_5_critico_antes: 6,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 2,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 68,
    hogares_acepta_notificaciones: 54,
    costo_mitigar_cop: 998_000_000,
    costo_reubicar_cop: 675_000_000,
    costo_plan_recomendado_cop: 503_700_000,
    umbral_lluvia_mm_h: 30,
  },
  {
    id_zona: "ZD-02",
    nombre_zona: "Ladera Loma Verde",
    localidad: "Localidad Suroccidente",
    barrios: ["Loma Verde"],
    orden_intervencion: 4,
    priority_score: 87,
    tipo_amenaza: "deslizamiento",
    medida_principal: "REUBICAR",
    medidas_complementarias: ["MITIGAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "3 viviendas críticas informales en estado Malo sobre pendiente >= 30% (17 personas; 3 60+)",
      "Alta informalidad (43 de 75 predios) y 4 construcciones 2026 sin visita técnica",
      "11 deslizamientos históricos registrados en la ladera",
    ],
    acciones_concretas: [
      "Reubicación definitiva VIP/VIS de 3 hogares sobre talud inestable sin viabilidad segura",
      "Drenaje de aguas lluvias (180 ml) + mejoramiento de 2 viviendas en nivel ALTO",
      "Control de ocupación /campo en 4 construcciones nuevas de 2026",
    ],
    inmuebles_total: 75,
    inmuebles_criticos_antes: 3,
    inmuebles_altos_antes: 2,
    inmuebles_moderados_antes: 25,
    inmuebles_bajos_antes: 45,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 3,
    personas_total: 342,
    personas_critico_antes: 17,
    menores_5_critico_antes: 2,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 3,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 4,
    hogares_total: 99,
    hogares_acepta_notificaciones: 79,
    costo_mitigar_cop: 685_000_000,
    costo_reubicar_cop: 675_000_000,
    costo_plan_recomendado_cop: 579_400_000,
    umbral_lluvia_mm_h: 35,
  },
  {
    id_zona: "ZI-07",
    nombre_zona: "Inundación ribereña Las Garzas",
    localidad: "Localidad Norte",
    barrios: ["Las Garzas"],
    orden_intervencion: 5,
    priority_score: 84,
    tipo_amenaza: "inundacion",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "Puntaje medio más alto del territorio (48.4 pts), 2 críticos (5 <5a, 4 60+) y 8 altos",
      "Desbordamiento ribereño con pico máximo de lluvia del sample: 47.0 mm/h en EST-04",
      "Mitigar 8 viviendas + control hidráulico ahorra 24 % frente a reubicar los 10 predios severos",
    ],
    acciones_concretas: [
      "Obra de protección ribereña (45 ml) + mejoramiento estructural en 8 viviendas altas",
      "Reubicación VIP/VIS de 2 viviendas críticas en cota directa de inundación",
      "Monitoreo horario de EST-04 (umbral 40 mm/h) y alerta a 66 hogares autorizados",
    ],
    inmuebles_total: 60,
    inmuebles_criticos_antes: 2,
    inmuebles_altos_antes: 8,
    inmuebles_moderados_antes: 27,
    inmuebles_bajos_antes: 23,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 2,
    personas_total: 284,
    personas_critico_antes: 20,
    menores_5_critico_antes: 5,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 4,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 76,
    hogares_acepta_notificaciones: 66,
    costo_mitigar_cop: 1_034_000_000,
    costo_reubicar_cop: 1_350_000_000,
    costo_plan_recomendado_cop: 1_304_700_000,
    umbral_lluvia_mm_h: 40,
  },
  {
    id_zona: "ZI-05",
    nombre_zona: "Inundación Villa Paraíso - El Porvenir",
    localidad: "Localidad Suroccidente",
    barrios: ["Villa Paraíso", "El Porvenir"],
    orden_intervencion: 6,
    priority_score: 81,
    tipo_amenaza: "inundacion",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "Zona con mayor recurrencia histórica del sample (15 eventos) y umbral bajo (20 mm/h)",
      "2 predios críticos (23 personas; 6 menores <5a, 2 adultos 60+) y 6 en nivel ALTO",
      "EST-01 superó 3 veces el umbral en sep 2026 (hasta 31.9 mm/h)",
    ],
    acciones_concretas: [
      "Canalización de tramo crítico (40 ml) + limpieza de 500 ml + mejoramiento de 6 viviendas",
      "Reubicación VIP/VIS de 2 viviendas críticas en borde de arroyo",
      "Alerta temprana SMS/Telegram a 101 hogares con consentimiento activo",
    ],
    inmuebles_total: 85,
    inmuebles_criticos_antes: 2,
    inmuebles_altos_antes: 6,
    inmuebles_moderados_antes: 37,
    inmuebles_bajos_antes: 40,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 2,
    personas_total: 493,
    personas_critico_antes: 23,
    menores_5_critico_antes: 6,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 2,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 125,
    hogares_acepta_notificaciones: 101,
    costo_mitigar_cop: 948_000_000,
    costo_reubicar_cop: 1_080_000_000,
    costo_plan_recomendado_cop: 1_218_700_000,
    umbral_lluvia_mm_h: 20,
  },
  {
    id_zona: "ZD-04",
    nombre_zona: "Ladera Nueva Vida - El Mirador",
    localidad: "Localidad Suroccidente",
    barrios: ["Nueva Vida", "El Mirador"],
    orden_intervencion: 7,
    priority_score: 78,
    tipo_amenaza: "deslizamiento",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "2 predios críticos (15 personas; 3 <5a, 2 60+), 5 altos y 12 eventos históricos",
      "41 ocupaciones informales y umbral de saturación por lluvia de 30 mm/h (superado por EST-01)",
    ],
    acciones_concretas: [
      "Muro de contención (90 ml) + drenaje (160 ml) + mejoramiento en 5 viviendas altas",
      "Reubicación VIP/VIS de 2 viviendas informales críticas en corona de talud",
      "Visitas técnicas /campo a 3 obras 2026 sin inspección",
    ],
    inmuebles_total: 70,
    inmuebles_criticos_antes: 2,
    inmuebles_altos_antes: 5,
    inmuebles_moderados_antes: 31,
    inmuebles_bajos_antes: 32,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 2,
    personas_total: 370,
    personas_critico_antes: 15,
    menores_5_critico_antes: 3,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 2,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 3,
    hogares_total: 96,
    hogares_acepta_notificaciones: 80,
    costo_mitigar_cop: 532_000_000,
    costo_reubicar_cop: 945_000_000,
    costo_plan_recomendado_cop: 803_050_000,
    umbral_lluvia_mm_h: 30,
  },
  {
    id_zona: "ZD-05",
    nombre_zona: "Ladera Las Palmas",
    localidad: "Localidad Suroccidente",
    barrios: ["Las Palmas"],
    orden_intervencion: 8,
    priority_score: 73,
    tipo_amenaza: "deslizamiento",
    medida_principal: "REUBICAR",
    medidas_complementarias: ["VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "2 viviendas críticas puntuales (14 personas; 2 <5a, 2 60+) y 0 en nivel ALTO",
      "Reubicar los 2 casos extremos cuesta $270M vs. $436M de obra civil lineal en toda la ladera",
    ],
    acciones_concretas: [
      "Reubicación VIP/VIS focalizada de los 2 hogares críticos informales",
      "Drenaje ligero + patrullaje /campo sobre 11 predios en vigilancia (2 obras 2026)",
    ],
    inmuebles_total: 45,
    inmuebles_criticos_antes: 2,
    inmuebles_altos_antes: 0,
    inmuebles_moderados_antes: 16,
    inmuebles_bajos_antes: 27,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 2,
    personas_total: 191,
    personas_critico_antes: 14,
    menores_5_critico_antes: 2,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 2,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 56,
    hogares_acepta_notificaciones: 41,
    costo_mitigar_cop: 436_000_000,
    costo_reubicar_cop: 270_000_000,
    costo_plan_recomendado_cop: 270_700_000,
    umbral_lluvia_mm_h: 35,
  },
  {
    id_zona: "ZD-03",
    nombre_zona: "Ladera Los Pinos - La Colina",
    localidad: "Localidad Suroccidente",
    barrios: ["Los Pinos", "La Colina"],
    orden_intervencion: 9,
    priority_score: 69,
    tipo_amenaza: "deslizamiento",
    medida_principal: "MITIGAR",
    medidas_complementarias: ["REUBICAR", "VIGILAR", "COMUNICAR"],
    porque_explicable: [
      "1 vivienda crítica (3 personas; 2 <5a, 1 60+), 3 altas y 45 ocupaciones informales",
      "26 viviendas en umbral de vigilancia sensible a lluvias >= 30 mm/h",
    ],
    acciones_concretas: [
      "Muro de contención puntual (60 ml) + drenaje (140 ml) + mejoramiento de 3 viviendas",
      "Reubicación VIP/VIS de 1 hogar crítico + visita técnica a 3 obras nuevas 2026",
    ],
    inmuebles_total: 80,
    inmuebles_criticos_antes: 1,
    inmuebles_altos_antes: 3,
    inmuebles_moderados_antes: 35,
    inmuebles_bajos_antes: 41,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 1,
    personas_total: 369,
    personas_critico_antes: 3,
    menores_5_critico_antes: 2,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 1,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 3,
    hogares_total: 108,
    hogares_acepta_notificaciones: 88,
    costo_mitigar_cop: 367_000_000,
    costo_reubicar_cop: 540_000_000,
    costo_plan_recomendado_cop: 503_050_000,
    umbral_lluvia_mm_h: 30,
  },
  {
    id_zona: "ZI-03",
    nombre_zona: "Inundación Santa Inés - San Rafael",
    localidad: "Localidad Centro",
    barrios: ["Santa Inés", "San Rafael"],
    orden_intervencion: 10,
    priority_score: 58,
    tipo_amenaza: "inundacion",
    medida_principal: "VIGILAR",
    medidas_complementarias: ["MITIGAR", "COMUNICAR"],
    porque_explicable: [
      "0 críticos actuales, pero 2 predios altos, 26 moderados y puntaje medio de 42.7 pts",
      "EST-03 superó el umbral de 30 mm/h dos veces a fin de mes (43.0 y 38.8 mm/h)",
    ],
    acciones_concretas: [
      "Limpieza preventiva de 400 ml de cauce + mejoramiento de 2 viviendas altas",
      "Inspección de 2 construcciones 2026 sin visita y alerta temprana a 52 hogares",
    ],
    inmuebles_total: 50,
    inmuebles_criticos_antes: 0,
    inmuebles_altos_antes: 2,
    inmuebles_moderados_antes: 26,
    inmuebles_bajos_antes: 22,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 265,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 68,
    hogares_acepta_notificaciones: 52,
    costo_mitigar_cop: 104_000_000,
    costo_reubicar_cop: 270_000_000,
    costo_plan_recomendado_cop: 104_700_000,
    umbral_lluvia_mm_h: 30,
  },
  {
    id_zona: "ZI-04",
    nombre_zona: "Inundación Los Almendros - Brisas del Sur",
    localidad: "Localidad Suroccidente",
    barrios: ["Los Almendros", "Brisas del Sur"],
    orden_intervencion: 11,
    priority_score: 55,
    tipo_amenaza: "inundacion",
    medida_principal: "VIGILAR",
    medidas_complementarias: ["MITIGAR", "COMUNICAR"],
    porque_explicable: [
      "0 críticos, 5 predios en riesgo ALTO, 462 habitantes y 11 eventos previos",
      "Umbral pluviométrico sensible (20 mm/h) superado 3 veces por EST-01 en sep 2026",
    ],
    acciones_concretas: [
      "Limpieza de 600 ml de cauce + mejoramiento estructural en 5 viviendas altas",
      "Control de ocupación en 2 obras 2026 y alertas por lluvia a 96 hogares autorizados",
    ],
    inmuebles_total: 90,
    inmuebles_criticos_antes: 0,
    inmuebles_altos_antes: 5,
    inmuebles_moderados_antes: 39,
    inmuebles_bajos_antes: 46,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 462,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 2,
    hogares_total: 122,
    hogares_acepta_notificaciones: 96,
    costo_mitigar_cop: 212_000_000,
    costo_reubicar_cop: 675_000_000,
    costo_plan_recomendado_cop: 212_700_000,
    umbral_lluvia_mm_h: 20,
  },
  {
    id_zona: "ZI-06",
    nombre_zona: "Inundación Puerto Nuevo",
    localidad: "Localidad Norte",
    barrios: ["Puerto Nuevo"],
    orden_intervencion: 12,
    priority_score: 48,
    tipo_amenaza: "inundacion",
    medida_principal: "VIGILAR",
    medidas_complementarias: ["COMUNICAR"],
    porque_explicable: [
      "0 críticos y solo 1 predio en nivel ALTO, pero EST-04 registró +22 mm sobre su umbral (47.0 vs 25 mm/h)",
      "Requiere vigilancia hidrometeorológica activa y protocolo comunitario rápido",
    ],
    acciones_concretas: [
      "Limpieza anual de cauce (350 ml) + mejoramiento puntual de 1 vivienda en nivel ALTO",
      "Alerta temprana comunitaria y mensajería a 52 hogares con acepta_notificaciones = True",
    ],
    inmuebles_total: 45,
    inmuebles_criticos_antes: 0,
    inmuebles_altos_antes: 1,
    inmuebles_moderados_antes: 19,
    inmuebles_bajos_antes: 25,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 243,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 0,
    hogares_total: 59,
    hogares_acepta_notificaciones: 52,
    costo_mitigar_cop: 70_000_000,
    costo_reubicar_cop: 135_000_000,
    costo_plan_recomendado_cop: 70_000_000,
    umbral_lluvia_mm_h: 25,
  },
  {
    id_zona: "ZF-01",
    nombre_zona: "Cobertura vegetal Villa Linda",
    localidad: "Localidad Suroccidente",
    barrios: ["Villa Linda"],
    orden_intervencion: 13,
    priority_score: 41,
    tipo_amenaza: "incendio_forestal",
    medida_principal: "COMUNICAR",
    medidas_complementarias: ["MITIGAR", "VIGILAR"],
    porque_explicable: [
      "0 críticos y 0 altos (11 moderados, 39 bajos), pero 14 conatos históricos de incendio vegetal",
      "Alta costo-efectividad con franja cortafuego perimetral y prevención vecinal",
    ],
    acciones_concretas: [
      "Franja cortafuego y limpieza de biomasa seca (6 ha = $27M) + inspección de 1 obra 2026",
      "Campaña preventiva anti-quemas y rutas libres de humo hacia 55 hogares autorizados",
    ],
    inmuebles_total: 50,
    inmuebles_criticos_antes: 0,
    inmuebles_altos_antes: 0,
    inmuebles_moderados_antes: 11,
    inmuebles_bajos_antes: 39,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 231,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 1,
    hogares_total: 67,
    hogares_acepta_notificaciones: 55,
    costo_mitigar_cop: 27_000_000,
    costo_reubicar_cop: 135_000_000,
    costo_plan_recomendado_cop: 27_350_000,
    umbral_lluvia_mm_h: null,
  },
  {
    id_zona: "ZF-02",
    nombre_zona: "Cobertura vegetal Humedal Norte",
    localidad: "Localidad Norte",
    barrios: ["Puerto Nuevo", "Las Garzas"],
    orden_intervencion: 14,
    priority_score: 36,
    tipo_amenaza: "incendio_forestal",
    medida_principal: "COMUNICAR",
    medidas_complementarias: ["VIGILAR"],
    porque_explicable: [
      "Riesgo basal bajo/moderado (30 bajos, 10 moderados; media 30.1 pts) y 5 eventos previos",
      "Prevención comunitaria y franja cortafuego ligera mantienen exposición controlada",
    ],
    acciones_concretas: [
      "Franja cortafuego preventiva (4 ha = $18M) + visita técnica a 1 construcción 2026",
      "Ficha familiar preventiva y avisos en temporada seca a 48 hogares habilitados",
    ],
    inmuebles_total: 40,
    inmuebles_criticos_antes: 0,
    inmuebles_altos_antes: 0,
    inmuebles_moderados_antes: 10,
    inmuebles_bajos_antes: 30,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 199,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    obras_2026_sin_visita: 1,
    hogares_total: 51,
    hogares_acepta_notificaciones: 48,
    costo_mitigar_cop: 18_000_000,
    costo_reubicar_cop: 135_000_000,
    costo_plan_recomendado_cop: 18_350_000,
    umbral_lluvia_mm_h: null,
  },
];

/**
 * Eventos reales verificados de superación de `umbral_lluvia_mm_h` en `lluvia_horaria_sep2026.csv`
 * cruzados con `estaciones_lluvia.csv` y conteos reales de `acepta_notificaciones = True` (`hogares.csv`).
 */
export const VERIFIED_RAIN_THRESHOLD_ALERTS: RainThresholdEvent[] = [
  {
    id_alerta: "RAIN-EST04-ZI06-0920",
    id_zona: "ZI-06",
    nombre_zona: "Inundación Puerto Nuevo",
    id_estacion: "EST-04",
    nombre_estacion: "Estación Norte",
    fecha_hora: "2026-09-20 13:00",
    lluvia_mm: 47.0,
    umbral_lluvia_mm_h: 25,
    exceso_mm: 22.0,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 59,
    hogares_habilitados_ley1581: 52,
  },
  {
    id_alerta: "RAIN-EST04-ZI07-0920",
    id_zona: "ZI-07",
    nombre_zona: "Inundación ribereña Las Garzas",
    id_estacion: "EST-04",
    nombre_estacion: "Estación Norte",
    fecha_hora: "2026-09-20 13:00",
    lluvia_mm: 47.0,
    umbral_lluvia_mm_h: 40,
    exceso_mm: 7.0,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 76,
    hogares_habilitados_ley1581: 66,
  },
  {
    id_alerta: "RAIN-EST03-ZI02-0929",
    id_zona: "ZI-02",
    nombre_zona: "Inundación El Carmen - El Centro",
    id_estacion: "EST-03",
    nombre_estacion: "Estación Centro",
    fecha_hora: "2026-09-29 18:00",
    lluvia_mm: 43.0,
    umbral_lluvia_mm_h: 30,
    exceso_mm: 13.0,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 68,
    hogares_habilitados_ley1581: 54,
  },
  {
    id_alerta: "RAIN-EST03-ZD01-0929",
    id_zona: "ZD-01",
    nombre_zona: "Ladera Alto Bonito",
    id_estacion: "EST-03",
    nombre_estacion: "Estación Centro",
    fecha_hora: "2026-09-29 18:00",
    lluvia_mm: 43.0,
    umbral_lluvia_mm_h: 35,
    exceso_mm: 8.0,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 94,
    hogares_habilitados_ley1581: 74,
  },
  {
    id_alerta: "RAIN-EST02-ZI01-0916",
    id_zona: "ZI-01",
    nombre_zona: "Inundación San Isidro - La Esperanza",
    id_estacion: "EST-02",
    nombre_estacion: "Estación Suroriente",
    fecha_hora: "2026-09-16 14:00",
    lluvia_mm: 38.0,
    umbral_lluvia_mm_h: 25,
    exceso_mm: 13.0,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 131,
    hogares_habilitados_ley1581: 106,
  },
  {
    id_alerta: "RAIN-EST01-ZI05-0912",
    id_zona: "ZI-05",
    nombre_zona: "Inundación Villa Paraíso - El Porvenir",
    id_estacion: "EST-01",
    nombre_estacion: "Estación Suroccidente",
    fecha_hora: "2026-09-12 13:00",
    lluvia_mm: 31.9,
    umbral_lluvia_mm_h: 20,
    exceso_mm: 11.9,
    severidad: "ALERTA_ROJA",
    hogares_zona_total: 125,
    hogares_habilitados_ley1581: 101,
  },
  {
    id_alerta: "RAIN-EST01-ZI04-0912",
    id_zona: "ZI-04",
    nombre_zona: "Inundación Los Almendros - Brisas del Sur",
    id_estacion: "EST-01",
    nombre_estacion: "Estación Suroccidente",
    fecha_hora: "2026-09-12 13:00",
    lluvia_mm: 31.9,
    umbral_lluvia_mm_h: 20,
    exceso_mm: 11.9,
    severidad: "ALERTA_NARANJA",
    hogares_zona_total: 122,
    hogares_habilitados_ley1581: 96,
  },
  {
    id_alerta: "RAIN-EST01-ZD04-0912",
    id_zona: "ZD-04",
    nombre_zona: "Ladera Nueva Vida - El Mirador",
    id_estacion: "EST-01",
    nombre_estacion: "Estación Suroccidente",
    fecha_hora: "2026-09-12 13:00",
    lluvia_mm: 31.9,
    umbral_lluvia_mm_h: 30,
    exceso_mm: 1.9,
    severidad: "ALERTA_NARANJA",
    hogares_zona_total: 96,
    hogares_habilitados_ley1581: 80,
  },
];

const COSTO_REUBICACION_VIV = 135_000_000;
const COSTO_MEJORAMIENTO_VIV = 28_000_000;
const COSTO_VISITA_TECNICA = 350_000;

export const LOCAL_COSTING_ASSUMPTIONS: readonly string[] = [
  "Costeo unitario basado exclusivamente en cantidades observables por inmueble: viviendas en REUBICAR ($135M), viviendas en MITIGAR ($28M) y construcciones 2026 sin visita técnica ($350k).",
  "Obras lineales o de área (muros/ml, canalización/ml, drenaje/ml, cortafuego/ha) no se cuantifican por ausencia de longitudes/áreas en el sample.",
  "COMUNICAR no tiene rubro unitario en costos_referencia.csv y se asume cubierto con capacidad operativa institucional.",
];

export const LOCAL_COSTING_LIMITATIONS: readonly string[] = [
  "Los valores en COP son estimaciones unitarias sobre datos sintéticos y requieren presupuesto detallado de ingeniería para obras civiles lineales.",
  "fase_48h excluye reubicaciones y mejoramientos estructurales; fase_estructural excluye acciones operativas de 48h.",
];

function emptyMeasureCounts(): MeasureCounts {
  return {
    REUBICAR: 0,
    MITIGAR: 0,
    VIGILAR: 0,
    COMUNICAR: 0,
  };
}

function classifyScore(puntaje: number): RiskLevel {
  if (puntaje >= 85) return "CRITICO";
  if (puntaje >= 70) return "ALTO";
  if (puntaje >= 40) return "MODERADO";
  return "BAJO";
}

function normalizeMeasure(raw: string): OfficialMeasure {
  return (
    ["MITIGAR", "REUBICAR", "VIGILAR", "COMUNICAR"].includes(raw)
      ? raw
      : "COMUNICAR"
  ) as OfficialMeasure;
}

export function resolveAppliedMeasureForItem(
  item: Pick<
    InmueblePriorizadoDto,
    "medida_recomendada" | "anio_construccion_aprox" | "sin_visita_tecnica"
  >,
  mode: Exclude<SimulationMode, "baseline">,
): OfficialMeasure | null {
  const recommended = normalizeMeasure(item.medida_recomendada);
  const horizon = MEASURE_RESIDUAL_FACTORS[recommended].horizon;

  if (mode === "fase_48h") {
    if (
      recommended === "VIGILAR" ||
      (item.anio_construccion_aprox === 2026 && item.sin_visita_tecnica)
    ) {
      return "VIGILAR";
    }
    return "COMUNICAR";
  }

  if (mode === "fase_estructural") {
    return horizon === "estructural" ? recommended : null;
  }

  return recommended;
}

function applyResidualMeasureToItem(
  item: InmueblePriorizadoDto,
  applied: OfficialMeasure,
): {
  scoreAmenaza: number;
  vulnFisica: number;
  vulnSocial: number;
  exposicionFactor: number;
  puntaje: number;
  nivel: RiskLevel;
} {
  const factors = MEASURE_RESIDUAL_FACTORS[applied];
  const nextA = item.score_amenaza * factors.factorA;
  const nextVF = item.vuln_fisica * factors.factorVF;
  const nextVS = item.vuln_social * factors.factorVS;
  const nextE = item.exposicion_factor * factors.factorE;

  const raw = nextA * (0.55 * nextVF + 0.45 * nextVS) * nextE;
  const nextScore = Math.max(0, Math.min(100, Math.round(raw * 100)));
  return {
    scoreAmenaza: Number(nextA.toFixed(2)),
    vulnFisica: Number(nextVF.toFixed(2)),
    vulnSocial: Number(nextVS.toFixed(2)),
    exposicionFactor: Number(nextE.toFixed(2)),
    puntaje: nextScore,
    nivel: classifyScore(nextScore),
  };
}

/**
 * Recalcula dinámicamente un inmueble individual bajo el modo de simulación activo
 * replicando 1:1 `simulateMitigationPlan` de `HU-06` (`zone-planner.ts`), donde
 * `REUBICAR` aplica `factorE = 0.00` únicamente a predios cuya intervención aplicada es `REUBICAR`.
 */
export function applySimulationToInmuebles(
  items: InmueblePriorizadoDto[],
  mode: SimulationMode,
  activeZoneIds: Set<string>,
  _zones?: readonly ZonePreventionPlan[],
): InmueblePriorizadoDto[] {
  if (mode === "baseline") return items;

  return items.map((item) => {
    if (!activeZoneIds.has(item.id_zona)) {
      return item;
    }

    const applied = resolveAppliedMeasureForItem(item, mode);
    if (!applied) return item;

    const next = applyResidualMeasureToItem(item, applied);
    return {
      ...item,
      score_amenaza: next.scoreAmenaza,
      vuln_fisica: next.vulnFisica,
      vuln_social: next.vulnSocial,
      exposicion_factor: next.exposicionFactor,
      puntaje_riesgo: next.puntaje,
      nivel_riesgo: next.nivel,
    };
  });
}

export function deriveBaselineKpisFromInmuebles(
  items: readonly InmueblePriorizadoDto[],
  totalHogaresOverride?: number,
): VulnerableKpisSummary {
  const summary: VulnerableKpisSummary = {
    total_inmuebles: items.length,
    total_hogares:
      totalHogaresOverride ??
      items.reduce((acc, item) => acc + item.num_hogares, 0),
    total_personas: items.reduce((acc, item) => acc + item.num_personas, 0),
    por_nivel: {
      CRITICO: {
        inmuebles: 0,
        personas: 0,
        menores_5: 0,
        adultos_mayores: 0,
        personas_discapacidad: 0,
      },
      ALTO: {
        inmuebles: 0,
        personas: 0,
        menores_5: 0,
        adultos_mayores: 0,
        personas_discapacidad: 0,
      },
      MODERADO: {
        inmuebles: 0,
        personas: 0,
        menores_5: 0,
        adultos_mayores: 0,
        personas_discapacidad: 0,
      },
      BAJO: {
        inmuebles: 0,
        personas: 0,
        menores_5: 0,
        adultos_mayores: 0,
        personas_discapacidad: 0,
      },
    },
  };

  for (const item of items) {
    const bucket = summary.por_nivel[item.nivel_riesgo];
    bucket.inmuebles += 1;
    bucket.personas += item.num_personas;
    bucket.menores_5 += item.menores_5;
    bucket.adultos_mayores += item.adultos_mayores;
    bucket.personas_discapacidad += item.personas_discapacidad;
  }

  return summary;
}

function buildSimulationSnapshot(
  items: readonly InmueblePriorizadoDto[],
  levelsOverride?: ReadonlyMap<string, RiskLevel>,
): SimulationSnapshot {
  const snap: SimulationSnapshot = {
    criticos: 0,
    altos: 0,
    moderados: 0,
    bajos: 0,
    personas_critico: 0,
    menores_5_critico: 0,
    adultos_mayores_critico: 0,
    discapacidad_critico: 0,
  };

  for (const item of items) {
    const nivel = levelsOverride?.get(item.id_inmueble) ?? item.nivel_riesgo;
    if (nivel === "CRITICO") {
      snap.criticos += 1;
      snap.personas_critico += item.num_personas;
      snap.menores_5_critico += item.menores_5;
      snap.adultos_mayores_critico += item.adultos_mayores;
      snap.discapacidad_critico += item.personas_discapacidad;
    } else if (nivel === "ALTO") {
      snap.altos += 1;
    } else if (nivel === "MODERADO") {
      snap.moderados += 1;
    } else {
      snap.bajos += 1;
    }
  }

  return snap;
}

/**
 * Calcula el resultado Antes vs. Después directamente sobre los inmuebles disponibles
 * usando exactamente las mismas reglas por inmueble y horizonte que el backend (`zone-planner.ts`).
 * Si el conjunto de inmuebles está vacío, devuelve conteos y costos en cero (nunca línea base ficticia).
 */
export function computeLocalSimulationResult(
  items: readonly InmueblePriorizadoDto[],
  zones: readonly ZonePreventionPlan[],
  mode: Exclude<SimulationMode, "baseline">,
  selectedZones: readonly string[],
): MitigationSimulationResult {
  const knownZoneIds = new Set([
    ...zones.map((z) => z.id_zona),
    ...items.map((i) => i.id_zona),
  ]);
  const activeZones =
    mode === "zonas_seleccionadas"
      ? Array.from(new Set(selectedZones)).filter((id) => knownZoneIds.has(id))
      : Array.from(knownZoneIds);
  const activeSet = new Set(activeZones);

  const antes = buildSimulationSnapshot(items);
  const afterLevels = new Map<string, RiskLevel>();
  const desglose = emptyMeasureCounts();

  let criticosBajan = 0;
  let personasSalen = 0;
  let m5Protegidos = 0;
  let amProtegidos = 0;
  let discProtegidos = 0;
  let visitas2026Activas = 0;
  let structuralCount = 0;

  for (const item of items) {
    if (!activeSet.has(item.id_zona)) {
      afterLevels.set(item.id_inmueble, item.nivel_riesgo);
      continue;
    }

    if (item.anio_construccion_aprox === 2026 && item.sin_visita_tecnica) {
      visitas2026Activas += 1;
    }
    const baseMeasure = normalizeMeasure(item.medida_recomendada);
    if (baseMeasure === "REUBICAR" || baseMeasure === "MITIGAR") {
      structuralCount += 1;
    }

    const applied = resolveAppliedMeasureForItem(item, mode);
    if (!applied) {
      afterLevels.set(item.id_inmueble, item.nivel_riesgo);
      continue;
    }

    desglose[applied] += 1;
    const afterNivel = applyResidualMeasureToItem(item, applied).nivel;
    afterLevels.set(item.id_inmueble, afterNivel);

    if (item.nivel_riesgo === "CRITICO" && afterNivel !== "CRITICO") {
      criticosBajan += 1;
      personasSalen += item.num_personas;
      m5Protegidos += item.menores_5;
      amProtegidos += item.adultos_mayores;
      discProtegidos += item.personas_discapacidad;
    }
  }

  const despues = buildSimulationSnapshot(items, afterLevels);
  const costoFase48hCop =
    mode === "fase_estructural" ? 0 : visitas2026Activas * COSTO_VISITA_TECNICA;
  const costoFaseEstructuralCop =
    mode === "fase_48h"
      ? 0
      : desglose.REUBICAR * COSTO_REUBICACION_VIV +
        desglose.MITIGAR * COSTO_MEJORAMIENTO_VIV;
  const costoTotalPlanCop = costoFase48hCop + costoFaseEstructuralCop;
  const costoMitigarAltCop =
    mode === "fase_48h"
      ? costoFase48hCop
      : structuralCount * COSTO_MEJORAMIENTO_VIV + costoFase48hCop;
  const costoReubicarAltCop =
    mode === "fase_48h" ? 0 : structuralCount * COSTO_REUBICACION_VIV;

  return {
    modo: mode,
    zonas_activas: activeZones,
    antes,
    despues,
    desglose_intervenciones: desglose,
    inmuebles_criticos_bajan_nivel: criticosBajan,
    personas_salen_de_critico: personasSalen,
    menores_5_protegidos: m5Protegidos,
    adultos_mayores_protegidos: amProtegidos,
    discapacidad_protegidos: discProtegidos,
    costo_total_plan_cop: costoTotalPlanCop,
    costo_fase_48h_cop: costoFase48hCop,
    costo_fase_estructural_cop: costoFaseEstructuralCop,
    costo_mitigar_alternativo_cop: costoMitigarAltCop,
    costo_reubicar_alternativo_cop: costoReubicarAltCop,
    supuestos_costeo: [...LOCAL_COSTING_ASSUMPTIONS],
    limitaciones: [...LOCAL_COSTING_LIMITATIONS],
  };
}

export async function fetchZonesPreventionPlan(): Promise<{
  zones: ZonePreventionPlan[];
  isFallback: boolean;
}> {
  try {
    const res = await apiFetch<
      ZonePreventionPlan[] | { zones: ZonePreventionPlan[] }
    >("/api/gestion/zones/plan");
    const list = Array.isArray(res) ? res : res.zones;
    if (Array.isArray(list)) {
      return { zones: list, isFallback: false };
    }
    return { zones: VERIFIED_14_ZONE_PLANS, isFallback: true };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return { zones: VERIFIED_14_ZONE_PLANS, isFallback: true };
  }
}

export async function simulatePreventionPlan(
  zones: ZonePreventionPlan[],
  modo: Exclude<SimulationMode, "baseline">,
  zonasSeleccionadas: string[],
  fallbackItems: readonly InmueblePriorizadoDto[] = [],
): Promise<{ result: MitigationSimulationResult; isFallback: boolean }> {
  try {
    const apiRes = await apiFetch<MitigationSimulationResult>(
      "/api/gestion/plan/simulate",
      {
        method: "POST",
        body: JSON.stringify({
          modo,
          zonas_activas:
            modo === "zonas_seleccionadas"
              ? zonasSeleccionadas
              : zones.map((z) => z.id_zona),
        }),
      },
    );
    return { result: apiRes, isFallback: false };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return {
      result: computeLocalSimulationResult(
        fallbackItems,
        zones,
        modo,
        zonasSeleccionadas,
      ),
      isFallback: true,
    };
  }
}

export async function fetchRainThresholdAlerts(): Promise<{
  alerts: RainThresholdEvent[];
  isFallback: boolean;
}> {
  try {
    const res = await apiFetch<
      RainThresholdEvent[] | { alerts: RainThresholdEvent[] }
    >("/api/gestion/alerts/rain");
    const list = Array.isArray(res) ? res : res.alerts;
    if (Array.isArray(list)) {
      return { alerts: list, isFallback: false };
    }
    return { alerts: VERIFIED_RAIN_THRESHOLD_ALERTS, isFallback: true };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return { alerts: VERIFIED_RAIN_THRESHOLD_ALERTS, isFallback: true };
  }
}

export async function fetchNotificationAuditLogs(
  zones: readonly ZonePreventionPlan[],
): Promise<{ logs: NotificationAuditLogEntry[]; isLiveApi: boolean }> {
  try {
    const res = await apiFetch<{
      logs: Array<{
        id: number;
        id_zona: string;
        canal: "SMS" | "TELEGRAM" | "MULTICANAL";
        destinatario_prueba: string | null;
        mensaje: string;
        estado: string;
        provider: string | null;
        provider_message_id: string | null;
        created_at: string;
      }>;
    }>("/api/gestion/alerts/log");

    const zoneMap = new Map(zones.map((z) => [z.id_zona, z]));
    const mapped: NotificationAuditLogEntry[] = (res.logs ?? []).map((r) => {
      const z = zoneMap.get(r.id_zona);
      return {
        id_campana: `CMP-${r.id}`,
        id_registro: r.id,
        timestamp: new Date(r.created_at).toLocaleTimeString("es-CO", {
          hour12: false,
        }),
        id_zona: r.id_zona,
        nombre_zona: z?.nombre_zona ?? r.id_zona,
        canal: r.canal,
        solo_acepta_notificaciones_true: true,
        destinatario_prueba: r.destinatario_prueba ?? "+57 300***0000",
        mensaje: r.mensaje,
        estado: r.estado,
        provider: r.provider ?? undefined,
        provider_message_id: r.provider_message_id ?? undefined,
      };
    });

    return { logs: mapped, isLiveApi: true };
  } catch (err) {
    if (isAuthError(err)) throw err;
    return { logs: [], isLiveApi: false };
  }
}

export async function dispatchZoneAlertCampaign(
  req: NotificationDispatchRequest,
  zone: ZonePreventionPlan | undefined,
): Promise<NotificationAuditLogEntry> {
    const apiRes = await apiFetch<{
      id_campana: string;
      timestamp: string;
      id_zona: string;
      nombre_zona?: string;
      hogares_zona_total?: number;
      hogares_elegibles?: number;
      hogares_notificados?: number;
      hogares_excluidos?: number;
      sms_prueba_aceptados?: number;
      telegram_prueba_aceptados?: number;
      destinatario_prueba: string;
      estado: string;
      deduplicado?: boolean;
      resultados_canales?: NotificationChannelOutcome[];
      id?: number;
      provider?: string;
      provider_message_id?: string;
      error?: string;
    }>("/api/gestion/alerts/dispatch", {
      method: "POST",
      body: JSON.stringify(req),
    });

    if (!apiRes.id_campana || !apiRes.estado) {
      throw new Error("El servidor no devolvió una campaña verificable.");
    }
    const parsedId =
      typeof apiRes.id === "number"
        ? apiRes.id
        : Number(String(apiRes.id_campana).replace(/^\D+/, "")) || undefined;
    return {
      id_campana: apiRes.id_campana,
      id_registro: parsedId,
      timestamp: new Date(apiRes.timestamp).toLocaleTimeString("es-CO", { hour12: false }),
      id_zona: apiRes.id_zona,
      nombre_zona: apiRes.nombre_zona ?? zone?.nombre_zona ?? req.id_zona,
      canal: req.canal,
      hogares_zona_total: apiRes.hogares_zona_total,
      hogares_excluidos_habeas_data: apiRes.hogares_excluidos,
      hogares_elegibles: apiRes.hogares_elegibles,
      hogares_notificados: apiRes.hogares_notificados,
      sms_prueba_aceptados: apiRes.sms_prueba_aceptados,
      telegram_prueba_aceptados: apiRes.telegram_prueba_aceptados,
      solo_acepta_notificaciones_true: true,
      destinatario_prueba: apiRes.destinatario_prueba,
      mensaje: req.mensaje,
      estado: apiRes.estado,
      idempotente: apiRes.deduplicado,
      resultados_canales: apiRes.resultados_canales,
      provider: apiRes.provider,
      provider_message_id: apiRes.provider_message_id,
      error: apiRes.error ? "El proveedor reportó un error de envío." : undefined,
    };
}

/**
 * Consulta el estado real de entrega en SMSGate Cloud/local vía
 * `POST /api/gestion/alerts/:id/refresh-status` (PR #67).
 */
export function getRefreshableSms(
  entry: NotificationAuditLogEntry,
): { id_campana: string; estado: string } | undefined {
  const sms = entry.canal === "MULTICANAL"
    ? entry.resultados_canales?.find((channel) => channel.canal === "SMS")
    : entry.canal === "SMS" ? entry : undefined;
  if (sms?.provider !== "android_gateway" || !sms.provider_message_id ||
      ["ENTREGADO", "SIMULADO_AUDITADO"].includes(sms.estado.toUpperCase())) {
    return undefined;
  }
  return sms;
}

export async function refreshCampaignSmsDelivery(
  entry: NotificationAuditLogEntry,
): Promise<NotificationAuditLogEntry> {
  const sms = getRefreshableSms(entry);
  if (!sms) return entry;

  const updated = await refreshNotificationDeliveryStatus(sms.id_campana);
  if (entry.canal === "MULTICANAL") {
    return {
      ...entry,
      resultados_canales: entry.resultados_canales?.map((channel) =>
        channel.canal === "SMS"
          ? { ...channel, estado: updated.estado, provider_message_id: updated.provider_message_id ?? channel.provider_message_id }
          : channel,
      ),
    };
  }
  return {
    ...entry,
    estado: updated.estado,
    provider_message_id: updated.provider_message_id ?? entry.provider_message_id,
    error: updated.error,
  };
}

export async function refreshNotificationDeliveryStatus(
  idOrCampana: number | string,
): Promise<{ estado: string; provider_message_id?: string; error?: string }> {
  const numericId = typeof idOrCampana === "number"
    ? idOrCampana
    : Number(/^CMP-(\d+)$/.exec(idOrCampana)?.[1]);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("Identificador de notificación inválido para consultar estado.");
  }

  const res = await apiFetch<{
    estado?: string;
    log?: { estado?: string; provider_message_id?: string | null };
    provider_message_id?: string | null;
    error?: string;
  }>(`/api/gestion/alerts/${numericId}/refresh-status`, {
    method: "POST",
  });

  const estado = res.estado ?? res.log?.estado;
  if (!estado) {
    throw new Error("El servidor no devolvió un estado de entrega actualizado.");
  }
  return {
    estado,
    provider_message_id:
      res.provider_message_id ?? res.log?.provider_message_id ?? undefined,
    error: res.error,
  };
}

export function formatCopCurrency(amountCop: number): string {
  if (amountCop >= 1_000_000_000) {
    return `$${(amountCop / 1_000_000_000).toFixed(2)} mil M COP`;
  }
  if (amountCop >= 1_000_000) {
    return `$${Math.round(amountCop / 1_000_000).toLocaleString("es-CO")} M COP`;
  }
  return `$${amountCop.toLocaleString("es-CO")} COP`;
}
