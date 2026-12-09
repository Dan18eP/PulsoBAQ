import type { OfficialMeasure, RiskLevel, TipoAmenaza } from "../../components/map/types.ts";

export type PublicSemaforo = "ROJO" | "NARANJA" | "AMARILLO" | "VERDE";

export type PreferredContactChannel =
  | "WhatsApp"
  | "SMS"
  | "Llamada"
  | "Visita presencial";

export interface PublicZoneAggregate {
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  tipo_amenaza: TipoAmenaza | string;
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

export interface PublicFichaResponse {
  ficha_codigo: string;
  ley_1581_sin_pii: true;
  barrio: string;
  localidad: string;
  id_zona: string;
  nombre_zona: string;
  tipo_amenaza: TipoAmenaza | string;
  semaforo: PublicSemaforo;
  nivel_riesgo: RiskLevel;
  puntaje_riesgo: number;
  medida_recomendada: OfficialMeasure;
  que_hacer: string[];
  canal_contacto_preferido: string;
  acepta_notificaciones: boolean;
}

export interface FichaPreferenceUpdate {
  acepta_notificaciones: boolean;
  canal_contacto_preferido: PreferredContactChannel;
}

export interface PublicOpenRainAlert {
  id_alerta: string;
  id_zona: string;
  nombre_zona: string;
  nombre_estacion: string;
  fecha_hora: string;
  lluvia_mm: number;
  umbral_lluvia_mm_h: number;
  severidad: "ALERTA_ROJA" | "ALERTA_NARANJA";
  recomendacion_publica: string;
}
