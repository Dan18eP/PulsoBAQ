export type EstadoEstructural = 'Bueno' | 'Regular' | 'Malo';
export type NivelRiesgo = 'BAJO' | 'MODERADO' | 'ALTO' | 'CRITICO';
/** Proyección del DTO privado de HU-07. No se solicitan hogares ni contactos. */
export interface CampoInmueble {
  id_inmueble: string;
  direccion_aprox: string;
  barrio: string;
  localidad: string;
  id_zona: string;
  tipo_amenaza: string;
  anio_construccion_aprox: number | null;
  sin_visita_tecnica: boolean;
  estado_estructural: string;
  puntaje_riesgo: number;
  nivel_riesgo: NivelRiesgo;
  medida_recomendada: string;
  posicion_priorizacion: number;
}
export interface CampoQueue {
  items: CampoInmueble[];
  pendientes_2026_sin_visita: number;
}
export interface VisitaInput {
  id_inmueble: string;
  estado_estructural_reportado: EstadoEstructural;
  es_obra_nueva_2026: boolean;
  observaciones?: string;
  idempotency_key?: string;
}
export interface VisitaResult {
  visita: { id: number; id_inmueble: string; created_at: string };
  inmueble_actualizado: CampoInmueble;
  total_recalculados: number;
}
export interface VisionAnalyzeResponse {
  threat_type: string;
  confidence: number;
  exposure_count: { pedestrians: number; vehicles: number };
  sensor_hash: string;
  signals: string[];
  inference_ms: number;
  raw_media_discarded: boolean;
  source?: string;
}
export interface CampoTranscribeResponse {
  text: string;
  source?: string;
}
