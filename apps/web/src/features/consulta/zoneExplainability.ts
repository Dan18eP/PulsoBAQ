import type { OfficialMeasure, RiskLevel } from "../../components/map/types.ts";
import type { PublicZoneAggregate } from "./types.ts";

/**
 * Total agregado verificado de personas en riesgo CRÍTICO (`validation_summary.json`):
 * 160 personas (42 menores <5a, 20 adultos mayores, 4 con discapacidad) — 0 PII por Ley 1581.
 */
export const VERIFIED_PUBLIC_VULNERABLES_CRITICOS = 160;

export interface ZoneExplainabilityBreakdown {
  id_zona: string;
  indice_riesgo: number;
  nivel: RiskLevel;
  medida: OfficialMeasure;
  amenaza_pct: number;
  vuln_fisica_pct: number;
  vuln_social_pct: number;
  detalles_ley1523: [string, string, string];
  demo_ficha_codigo: string;
}

const ZONE_BASE_SCORES: Record<
  string,
  Omit<ZoneExplainabilityBreakdown, "id_zona">
> = {
  "ZD-01": {
    indice_riesgo: 96,
    nivel: "CRITICO",
    medida: "REUBICAR",
    amenaza_pct: 94,
    vuln_fisica_pct: 89,
    vuln_social_pct: 82,
    detalles_ley1523: [
      "Riesgo por remoción en masa sobre ladera sin muro de contención",
      "Prioridad #1 Distrital · Reubicación prioritaria + drenaje y muro",
      "Sector: Localidad Occidente · Alto Bonito (Umbral 35 mm/h)",
    ],
    demo_ficha_codigo: "FICHA-ZD01-DEMO",
  },
  "ZI-01": {
    indice_riesgo: 93,
    nivel: "CRITICO",
    medida: "MITIGAR",
    amenaza_pct: 92,
    vuln_fisica_pct: 86,
    vuln_social_pct: 79,
    detalles_ley1523: [
      "Riesgo de inundación por desbordamiento de arroyo urbano",
      "Prioridad #2 · Canalización focalizada y mitigación estructural",
      "Sector: Localidad Suroriente · San Isidro / La Esperanza (25 mm/h)",
    ],
    demo_ficha_codigo: "FICHA-ZI01-DEMO",
  },
  "ZD-02": {
    indice_riesgo: 89,
    nivel: "CRITICO",
    medida: "MITIGAR",
    amenaza_pct: 88,
    vuln_fisica_pct: 84,
    vuln_social_pct: 74,
    detalles_ley1523: [
      "Riesgo de deslizamiento en talud de pendiente media-alta",
      "Prioridad Muy Alta · Estabilización de talud y vigilancia continua",
      "Sector: Localidad Suroccidente · Loma Verde (Umbral 35 mm/h)",
    ],
    demo_ficha_codigo: "FICHA-ZD01-DEMO",
  },
  "ZI-02": {
    indice_riesgo: 87,
    nivel: "CRITICO",
    medida: "MITIGAR",
    amenaza_pct: 85,
    vuln_fisica_pct: 80,
    vuln_social_pct: 71,
    detalles_ley1523: [
      "Riesgo hídrico por arroyo pluvial en corredor céntrico",
      "Prioridad Alta · Limpieza anual de cauce y alertas tempranas",
      "Sector: Localidad Centro · El Carmen / El Centro (Umbral 30 mm/h)",
    ],
    demo_ficha_codigo: "FICHA-ZI01-DEMO",
  },
  "ZF-01": {
    indice_riesgo: 54,
    nivel: "MODERADO",
    medida: "COMUNICAR",
    amenaza_pct: 60,
    vuln_fisica_pct: 48,
    vuln_social_pct: 44,
    detalles_ley1523: [
      "Riesgo de incendio de cobertura vegetal en temporada seca",
      "Prioridad Preventiva · Franjas cortafuego y prevención comunitaria",
      "Sector: Localidad Suroccidente · Villa Linda (Monitoreo seco)",
    ],
    demo_ficha_codigo: "FICHA-ZF01-DEMO",
  },
};

function clampPct(n: number): number {
  return Math.max(12, Math.min(98, Math.round(n)));
}

/**
 * Construye el desglose agregable Ley 1523 por zona (sin exponer PII ni datos de hogares individuales).
 */
export function buildZoneExplainability(
  zone: PublicZoneAggregate,
): ZoneExplainabilityBreakdown {
  const preset = ZONE_BASE_SCORES[zone.id_zona];
  if (preset) {
    return { id_zona: zone.id_zona, ...preset };
  }

  const { CRITICO, ALTO, MODERADO } = zone.conteos_por_nivel;
  const total = Math.max(1, zone.total_inmuebles);
  const severityRatio = (CRITICO * 4 + ALTO * 2.2 + MODERADO) / total;

  const nivel: RiskLevel =
    CRITICO > 0
      ? "CRITICO"
      : ALTO >= 4
        ? "ALTO"
        : ALTO > 0 || MODERADO > total * 0.35
          ? "MODERADO"
          : "BAJO";

  const medida: OfficialMeasure =
    CRITICO >= 2
      ? "REUBICAR"
      : CRITICO > 0 || ALTO >= 3
        ? "MITIGAR"
        : ALTO > 0
          ? "VIGILAR"
          : "COMUNICAR";

  const indice_riesgo = clampPct(
    nivel === "CRITICO"
      ? 85 + Math.min(12, CRITICO * 3 + severityRatio * 4)
      : nivel === "ALTO"
        ? 70 + Math.min(14, ALTO * 2 + severityRatio * 3)
        : nivel === "MODERADO"
          ? 44 + Math.min(22, severityRatio * 14)
          : 26 + severityRatio * 10,
  );

  const threatLabel =
    zone.tipo_amenaza === "inundacion"
      ? "Inundación y desbordamiento de arroyo"
      : zone.tipo_amenaza === "deslizamiento"
        ? "Deslizamiento en ladera (remoción en masa)"
        : "Incendio de cobertura vegetal";

  const umbralText =
    zone.umbral_lluvia_mm_h !== null
      ? `Umbral ${zone.umbral_lluvia_mm_h} mm/h`
      : "Temporada seca";

  const demoFicha =
    zone.tipo_amenaza === "inundacion"
      ? "FICHA-ZI01-DEMO"
      : zone.tipo_amenaza === "deslizamiento"
        ? "FICHA-ZD01-DEMO"
        : "FICHA-ZF01-DEMO";

  return {
    id_zona: zone.id_zona,
    indice_riesgo,
    nivel,
    medida,
    amenaza_pct: clampPct(indice_riesgo + 2),
    vuln_fisica_pct: clampPct(indice_riesgo - 6),
    vuln_social_pct: clampPct(indice_riesgo - 14),
    detalles_ley1523: [
      `Amenaza: ${threatLabel}`,
      `Medida oficial: ${medida} (${CRITICO} críticos · ${ALTO} altos)`,
      `Sector: ${zone.localidad} · ${zone.barrios[0] ?? zone.nombre_zona} (${umbralText})`,
    ],
    demo_ficha_codigo: demoFicha,
  };
}
