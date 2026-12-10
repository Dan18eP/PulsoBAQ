import type {
  OfficialMeasure,
  RiskLevel,
  ThreatType,
} from "../risk/types.js";

export type SimulationMode =
  | "plan_completo"
  | "fase_48h"
  | "fase_estructural"
  | "zonas_seleccionadas";

export interface ResidualFactorsSpec {
  horizon: "48h" | "estructural";
  factorA: number;
  factorVF: number;
  factorVS: number;
  factorE: number;
}

export const MEASURE_RESIDUAL_FACTORS: Record<
  OfficialMeasure,
  ResidualFactorsSpec
> = {
  MITIGAR: {
    horizon: "estructural",
    factorA: 0.55,
    factorVF: 0.65,
    factorVS: 0.9,
    factorE: 1.0,
  },
  REUBICAR: {
    horizon: "estructural",
    factorA: 1.0,
    factorVF: 1.0,
    factorVS: 1.0,
    factorE: 0.0,
  },
  VIGILAR: {
    horizon: "48h",
    factorA: 0.9,
    factorVF: 1.0,
    factorVS: 0.78,
    factorE: 0.8,
  },
  COMUNICAR: {
    horizon: "48h",
    factorA: 1.0,
    factorVF: 1.0,
    factorVS: 0.75,
    factorE: 0.88,
  },
};

export interface ZonaCatalogItem {
  idZona: string;
  nombreZona: string;
  tipoAmenaza: string;
  localidad: string;
  barrios: string[];
  umbralLluviaMmH: number | null;
}

export interface InmueblePlanItem {
  idInmueble: string;
  idZona: string;
  barrio: string;
  localidad: string;
  tipoAmenaza: string;
  nivelAmenaza: string;
  tipoOcupacion: string;
  estadoEstructural: string;
  anioConstruccionAprox: number | null;
  sinVisitaTecnica: boolean;
  numPersonas: number;
  menores5: number;
  adultosMayores: number;
  personasDiscapacidad: number;
  scoreAmenaza: number;
  vulnFisica: number;
  vulnSocial: number;
  exposicionFactor: number;
  puntajeRiesgo: number;
  nivelRiesgo: RiskLevel;
  medidaRecomendada: OfficialMeasure;
}

export interface HogarPlanItem {
  idHogar: string;
  idInmueble: string;
  aceptaNotificaciones: boolean;
}

export interface CostoReferenciaItem {
  intervencion: string;
  unidad: string;
  costoReferenciaCop: number;
}

export type MeasureCounts = Record<OfficialMeasure, number>;

export interface ZonePreventionPlan {
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  orden_intervencion: number;
  priority_score: number;
  tipo_amenaza: ThreatType;
  medida_principal: OfficialMeasure;
  medidas_complementarias: OfficialMeasure[];
  intervenciones_por_medida: MeasureCounts;
  porque_explicable: string[];
  acciones_concretas: string[];
  inmuebles_total: number;
  inmuebles_altos_antes: number;
  inmuebles_moderados_antes: number;
  inmuebles_bajos_antes: number;
  inmuebles_criticos_antes: number;
  inmuebles_criticos_despues: number;
  inmuebles_criticos_mitigados: number;
  personas_total: number;
  personas_critico_antes: number;
  menores_5_critico_antes: number;
  menores_5_critico_despues: number;
  adultos_mayores_critico_antes: number;
  adultos_mayores_critico_despues: number;
  discapacidad_critico_antes: number;
  discapacidad_critico_despues: number;
  obras_2026_sin_visita: number;
  hogares_total: number;
  hogares_acepta_notificaciones: number;
  costo_mitigar_cop: number;
  costo_reubicar_cop: number;
  costo_fase_48h_cop: number;
  costo_fase_estructural_cop: number;
  costo_plan_recomendado_cop: number;
  supuestos_costeo: string[];
  umbral_lluvia_mm_h: number | null;
}

export interface SimulationSnapshot {
  criticos: number;
  altos: number;
  moderados: number;
  bajos: number;
  personas_critico: number;
  menores_5_critico: number;
  adultos_mayores_critico: number;
  discapacidad_critico: number;
}

export interface MitigationSimulationResult {
  modo: SimulationMode;
  zonas_activas: string[];
  antes: SimulationSnapshot;
  despues: SimulationSnapshot;
  desglose_intervenciones: MeasureCounts;
  inmuebles_criticos_bajan_nivel: number;
  personas_salen_de_critico: number;
  menores_5_protegidos: number;
  adultos_mayores_protegidos: number;
  discapacidad_protegidos: number;
  costo_total_plan_cop: number;
  costo_fase_48h_cop: number;
  costo_fase_estructural_cop: number;
  costo_mitigar_alternativo_cop: number;
  costo_reubicar_alternativo_cop: number;
  supuestos_costeo: string[];
  limitaciones: string[];
}
