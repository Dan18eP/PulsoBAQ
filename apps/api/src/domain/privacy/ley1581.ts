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

export interface PublicBarrioAggregate {
  barrio: string;
  localidad: string;
  zonas: string[];
  total_inmuebles: number;
  conteos_por_nivel: Record<RiskLevel, number>;
}

export interface PublicSummaryResponse {
  ley_1581: string;
  totales: {
    zonas: number;
    barrios: number;
    inmuebles: number;
    criticos: number;
    altos: number;
    moderados: number;
    bajos: number;
  };
  zonas: PublicZoneAggregate[];
  barrios: PublicBarrioAggregate[];
}

export interface PublicFichaInput {
  tipoAmenaza: string;
  nivelRiesgo: RiskLevel;
  medidaRecomendada: OfficialMeasure;
  canalContactoPreferido: string | null;
  aceptaNotificaciones: boolean;
}

export interface PublicFichaResponse {
  semaforo: PublicSemaforo;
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
 * Proyecta únicamente semáforo, instrucciones y preferencia de notificación (Ley 1581 de 2012).
 */
export function sanitizePublicFicha(
  input: PublicFichaInput,
): PublicFichaResponse {
  return {
    semaforo: mapRiskLevelToSemaforo(input.nivelRiesgo),
    que_hacer: buildCitizenGuidance(
      input.tipoAmenaza,
      input.medidaRecomendada,
      input.nivelRiesgo,
    ),
    canal_contacto_preferido: input.canalContactoPreferido ?? "Ninguno",
    acepta_notificaciones: input.aceptaNotificaciones,
  };
}
