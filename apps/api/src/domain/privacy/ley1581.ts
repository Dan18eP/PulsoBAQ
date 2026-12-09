import type { OfficialMeasure, RiskLevel } from "../risk/types.js";

export type PublicSemaforo = "ROJO" | "NARANJA" | "AMARILLO" | "VERDE";

export interface PublicZoneAggregate {
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  tipo_amenaza: string;
  umbral_lluvia_mm_h: number | null;
  total_inmuebles: number;
  conteos_por_nivel: Record<RiskLevel, number>;
}

export interface PublicSummaryResponse {
  ley_1581: string;
  totales: {
    zonas: number;
    inmuebles: number;
    criticos: number;
    altos: number;
    moderados: number;
    bajos: number;
  };
  zonas: PublicZoneAggregate[];
}

export interface PublicFichaInput {
  fichaCodigo: string;
  barrio: string;
  localidad: string;
  idZona: string;
  nombreZona: string;
  tipoAmenaza: string;
  nivelRiesgo: RiskLevel;
  puntajeRiesgo: number;
  medidaRecomendada: OfficialMeasure;
  canalContactoPreferido: string | null;
  aceptaNotificaciones: boolean;
}

export interface PublicFichaResponse {
  ficha_codigo: string;
  ley_1581_sin_pii: true;
  barrio: string;
  localidad: string;
  id_zona: string;
  nombre_zona: string;
  tipo_amenaza: string;
  semaforo: PublicSemaforo;
  nivel_riesgo: RiskLevel;
  puntaje_riesgo: number;
  medida_recomendada: OfficialMeasure;
  que_hacer: string[];
  canal_contacto_preferido: string;
  acepta_notificaciones: boolean;
}

export function mapRiskLevelToSemaforo(nivel: RiskLevel): PublicSemaforo {
  if (nivel === "CRITICO") return "ROJO";
  if (nivel === "ALTO") return "NARANJA";
  if (nivel === "MODERADO") return "AMARILLO";
  return "VERDE";
}

export function buildCitizenGuidance(
  tipoAmenaza: string,
  medida: OfficialMeasure,
  nivel: RiskLevel,
): string[] {
  const steps: string[] = [];

  if (nivel === "CRITICO" || medida === "REUBICAR") {
    steps.push(
      "Mantén lista la mochila de emergencia familiar con documentos y medicamentos.",
    );
    steps.push(
      "Acude al punto de encuentro del barrio ante alerta roja o lluvia intensa.",
    );
  } else if (nivel === "ALTO" || medida === "MITIGAR") {
    steps.push(
      "Revisa desagües, cubiertas o muros cercanos y reporta grietas al equipo de campo.",
    );
  } else {
    steps.push(
      "Sigue las recomendaciones preventivas del comité barrial y canales oficiales.",
    );
  }

  if (tipoAmenaza === "inundacion") {
    steps.push(
      "No cruces arroyos ni calles inundadas durante precipitaciones.",
    );
  } else if (tipoAmenaza === "deslizamiento") {
    steps.push(
      "Observa señales en el talud (grietas nuevas, inclinación de postes o humedad excesiva).",
    );
  } else {
    steps.push(
      "Evita quemas de residuos o vegetación seca y mantén despejado el perímetro de la vivienda.",
    );
  }

  return steps;
}

/**
 * Proyecta únicamente datos permitidos por Ley 1581 de 2012 (cero PII).
 */
export function sanitizePublicFicha(
  input: PublicFichaInput,
): PublicFichaResponse {
  return {
    ficha_codigo: input.fichaCodigo,
    ley_1581_sin_pii: true,
    barrio: input.barrio,
    localidad: input.localidad,
    id_zona: input.idZona,
    nombre_zona: input.nombreZona,
    tipo_amenaza: input.tipoAmenaza,
    semaforo: mapRiskLevelToSemaforo(input.nivelRiesgo),
    nivel_riesgo: input.nivelRiesgo,
    puntaje_riesgo: input.puntajeRiesgo,
    medida_recomendada: input.medidaRecomendada,
    que_hacer: buildCitizenGuidance(
      input.tipoAmenaza,
      input.medidaRecomendada,
      input.nivelRiesgo,
    ),
    canal_contacto_preferido: input.canalContactoPreferido ?? "Ninguno",
    acepta_notificaciones: input.aceptaNotificaciones,
  };
}
