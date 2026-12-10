/**
 * Contratos tipados de Plan por Zona (14 zonas), Simulador Antes vs. Después,
 * KPIs Vulnerables, Costeo COP y Consola de Lluvia / SMS Habeas Data (HU-10).
 * Alineado con `docs/datos-contratos-y-flujo-demo.md` (§5.3) y `HU-06` / `HU-07`.
 */

import type { OfficialMeasure, RiskLevel, ThreatType } from "./types.ts";

export type MeasureCounts = Record<OfficialMeasure, number>;

export type SimulationMode =
  | "baseline"
  | "plan_completo"
  | "fase_48h"
  | "fase_estructural"
  | "zonas_seleccionadas";

export interface RiskLevelBreakdown {
  inmuebles: number;
  personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
}

export interface VulnerableKpisSummary {
  total_inmuebles: number;
  total_hogares: number;
  total_personas: number;
  por_nivel: Record<RiskLevel, RiskLevelBreakdown>;
}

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
    factorE: 0.0, // La reubicación lleva la exposición a 0.00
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

export interface ZonePreventionPlan {
  id_zona: string; // ZI-01..07, ZD-01..05, ZF-01..02
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  orden_intervencion: number; // 1..14
  priority_score: number;
  tipo_amenaza: ThreatType;
  medida_principal: OfficialMeasure;
  medidas_complementarias: OfficialMeasure[];
  intervenciones_por_medida?: MeasureCounts;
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
  costo_fase_48h_cop?: number;
  costo_fase_estructural_cop?: number;
  costo_plan_recomendado_cop: number;
  supuestos_costeo?: string[];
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
  modo: Exclude<SimulationMode, "baseline">;
  zonas_activas: string[];
  antes: SimulationSnapshot;
  despues: SimulationSnapshot;
  desglose_intervenciones?: MeasureCounts;
  inmuebles_criticos_bajan_nivel: number;
  personas_salen_de_critico: number;
  menores_5_protegidos: number;
  adultos_mayores_protegidos: number;
  discapacidad_protegidos: number;
  costo_total_plan_cop: number;
  costo_fase_48h_cop?: number;
  costo_fase_estructural_cop?: number;
  costo_mitigar_alternativo_cop: number;
  costo_reubicar_alternativo_cop: number;
  supuestos_costeo?: string[];
  limitaciones?: string[];
}

export interface ReferenceCostItem {
  intervencion: string;
  unidad: string;
  costo_referencia_cop: number;
}

export interface RainThresholdEvent {
  id_alerta: string;
  id_zona: string;
  nombre_zona: string;
  id_estacion: string;
  nombre_estacion: string;
  fecha_hora: string;
  lluvia_mm: number;
  umbral_lluvia_mm_h: number;
  exceso_mm: number;
  severidad: "ALERTA_ROJA" | "ALERTA_NARANJA";
  hogares_zona_total: number;
  hogares_habilitados_ley1581: number; // estrictamente acepta_notificaciones = True
}

export interface NotificationDispatchRequest {
  id_zona: string;
  canal: "SMS" | "TELEGRAM" | "MULTICANAL";
  mensaje: string;
}

export interface NotificationChannelOutcome {
  id_campana: string;
  canal: "SMS" | "TELEGRAM";
  estado: string;
  provider: string;
  provider_message_id?: string | null;
}

export interface NotificationAuditLogEntry {
  id_campana: string;
  id_registro?: number;
  timestamp: string;
  id_zona: string;
  nombre_zona: string;
  canal: "SMS" | "TELEGRAM" | "MULTICANAL";
  hogares_zona_total?: number;
  hogares_excluidos_habeas_data?: number;
  hogares_elegibles?: number;
  hogares_notificados?: number;
  sms_prueba_aceptados?: number;
  telegram_prueba_aceptados?: number;
  solo_acepta_notificaciones_true: true;
  destinatario_prueba: string;
  mensaje: string;
  estado:
    | "PENDIENTE"
    | "ACEPTADO"
    | "ENVIADO"
    | "ENTREGADO"
    | "FALLIDO"
    | "ENVIADO_API"
    | "SIMULADO_AUDITADO"
    | "ERROR_ENVIO"
    | string;
  idempotente?: boolean;
  resultados_canales?: NotificationChannelOutcome[];
  provider?: string;
  provider_message_id?: string;
  error?: string;
}
