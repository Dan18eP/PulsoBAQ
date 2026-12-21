export type RiskLevel = "BAJO" | "MODERADO" | "ALTO" | "CRITICO";

export type OfficialMeasure = "MITIGAR" | "REUBICAR" | "VIGILAR" | "COMUNICAR";

export type ThreatType =
  | "inundacion"
  | "deslizamiento"
  | "incendio_forestal";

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

export interface InmuebleRiskInput {
  idInmueble: string;
  idZona: string;
  tipoAmenaza: string;
  nivelAmenaza: string;
  distanciaCauceM?: number | null;
  distanciaVegetacionM?: number | null;
  pendienteTerrenoPct?: number | null;
  tipoOcupacion: string;
  materialPredominante: string;
  estadoEstructural: string;
  tieneAlcantarillado: boolean;
  tieneMuroContencion?: boolean | null;
  eventosPrevios: number;
  anioConstruccionAprox?: number | null;
  sinVisitaTecnica: boolean;
  numHogares: number;
  numPersonas: number;
  menores5: number;
  adultosMayores: number;
  personasDiscapacidad: number;
  /** Si el predio ya fue marcado como reubicado en simulaciones/operación */
  reubicado?: boolean;
}

export interface InmuebleRiskAssessment {
  scoreAmenaza: number;
  vulnFisica: number;
  vulnSocial: number;
  exposicionFactor: number;
  puntajeRiesgo: number;
  nivelRiesgo: RiskLevel;
  medidaRecomendada: OfficialMeasure;
  factoresExplicativos: FactorExplicativo[];
}

export interface RankedInmuebleItem<T> {
  item: T;
  puntajeRiesgo: number;
  vulnerableCount: number;
  idInmueble: string;
  posicionPriorizacion: number;
}

export interface PrioritizedInmuebleExport {
  id_inmueble: string;
  puntaje: number;
  nivel: RiskLevel;
  posicion_priorizacion: number;
}
