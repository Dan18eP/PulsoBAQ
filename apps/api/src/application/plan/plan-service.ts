import { desc } from "drizzle-orm";
import {
  buildZonePreventionPlans,
  simulateMitigationPlan,
} from "../../domain/plan/zone-planner.js";
import type {
  CostoReferenciaItem,
  HogarPlanItem,
  InmueblePlanItem,
  MitigationSimulationResult,
  SimulationMode,
  ZonaCatalogItem,
  ZonePreventionPlan,
} from "../../domain/plan/types.js";
import { assessInmuebleRisk } from "../../domain/risk/ley1523-engine.js";
import type { OfficialMeasure, RiskLevel } from "../../domain/risk/types.js";
import { db } from "../../infrastructure/db/index.js";
import {
  costosReferencia,
  dataQualityReports,
  hogares,
  inmuebles,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";

function mapInmuebleRow(
  row: typeof inmuebles.$inferSelect,
): InmueblePlanItem {
  const needsEval = row.posicionPriorizacion === 0;
  const assessed = needsEval
    ? assessInmuebleRisk({
        idInmueble: row.idInmueble,
        idZona: row.idZona,
        tipoAmenaza: row.tipoAmenaza,
        nivelAmenaza: row.nivelAmenaza,
        distanciaCauceM: row.distanciaCauceM,
        distanciaVegetacionM: row.distanciaVegetacionM,
        pendienteTerrenoPct: row.pendienteTerrenoPct,
        tipoOcupacion: row.tipoOcupacion,
        materialPredominante: row.materialPredominante,
        estadoEstructural: row.estadoEstructural,
        tieneAlcantarillado: row.tieneAlcantarillado,
        tieneMuroContencion: row.tieneMuroContencion,
        eventosPrevios: row.eventosPrevios,
        anioConstruccionAprox: row.anioConstruccionAprox,
        sinVisitaTecnica: row.sinVisitaTecnica,
        numHogares: row.numHogares,
        numPersonas: row.numPersonas,
        menores5: row.menores5,
        adultosMayores: row.adultosMayores,
        personasDiscapacidad: row.personasDiscapacidad,
      })
    : null;

  return {
    idInmueble: row.idInmueble,
    idZona: row.idZona,
    barrio: row.barrio,
    localidad: row.localidad,
    tipoAmenaza: row.tipoAmenaza,
    nivelAmenaza: row.nivelAmenaza,
    tipoOcupacion: row.tipoOcupacion,
    estadoEstructural: row.estadoEstructural,
    anioConstruccionAprox: row.anioConstruccionAprox,
    sinVisitaTecnica: row.sinVisitaTecnica,
    numPersonas: row.numPersonas,
    menores5: row.menores5,
    adultosMayores: row.adultosMayores,
    personasDiscapacidad: row.personasDiscapacidad,
    scoreAmenaza: assessed ? assessed.scoreAmenaza : row.scoreAmenaza,
    vulnFisica: assessed ? assessed.vulnFisica : row.vulnFisica,
    vulnSocial: assessed ? assessed.vulnSocial : row.vulnSocial,
    exposicionFactor: assessed
      ? assessed.exposicionFactor
      : row.exposicionFactor,
    puntajeRiesgo: assessed ? assessed.puntajeRiesgo : row.puntajeRiesgo,
    nivelRiesgo: (assessed
      ? assessed.nivelRiesgo
      : row.nivelRiesgo) as RiskLevel,
    medidaRecomendada: (assessed
      ? assessed.medidaRecomendada
      : row.medidaRecomendada) as OfficialMeasure,
  };
}

async function loadPlanDataset() {
  const [zonaRows, inmuebleRows, hogarRows, costoRows] = await Promise.all([
    db.select().from(zonasAmenaza),
    db.select().from(inmuebles),
    db.select().from(hogares),
    db.select().from(costosReferencia),
  ]);

  const zonas: ZonaCatalogItem[] = zonaRows.map((z) => ({
    idZona: z.idZona,
    nombreZona: z.nombreZona,
    tipoAmenaza: z.tipoAmenaza,
    localidad: z.localidad,
    barrios: z.barriosJson,
    umbralLluviaMmH: z.umbralLluviaMmH,
  }));

  const mappedInmuebles = inmuebleRows.map(mapInmuebleRow);
  const mappedHogares: HogarPlanItem[] = hogarRows.map((h) => ({
    idHogar: h.idHogar,
    idInmueble: h.idInmueble,
    aceptaNotificaciones: h.aceptaNotificaciones,
  }));
  const mappedCostos: CostoReferenciaItem[] = costoRows.map((c) => ({
    intervencion: c.intervencion,
    unidad: c.unidad,
    costoReferenciaCop: c.costoReferenciaCop,
  }));

  return {
    zonas,
    inmuebles: mappedInmuebles,
    hogares: mappedHogares,
    costos: mappedCostos,
  };
}

export interface GestionPlanService {
  getZonesPlan(): Promise<{ zones: ZonePreventionPlan[] }>;
  simulatePlan(
    modo: SimulationMode,
    zonasActivas: string[],
  ): Promise<MitigationSimulationResult>;
  getAuditQualityReport(): Promise<Record<string, unknown> | null>;
}

export const gestionPlanService: GestionPlanService = {
  async getZonesPlan(): Promise<{ zones: ZonePreventionPlan[] }> {
    const { zonas, inmuebles: inm, hogares: hog, costos } =
      await loadPlanDataset();
    const zones = buildZonePreventionPlans(inm, zonas, hog, costos);
    return { zones };
  },

  async simulatePlan(
    modo: SimulationMode,
    zonasActivas: string[],
  ): Promise<MitigationSimulationResult> {
    const { zonas, inmuebles: inm, hogares: hog, costos } =
      await loadPlanDataset();
    const plans = buildZonePreventionPlans(inm, zonas, hog, costos);
    return simulateMitigationPlan(inm, plans, modo, zonasActivas);
  },

  async getAuditQualityReport(): Promise<Record<string, unknown> | null> {
    const [latest] = await db
      .select()
      .from(dataQualityReports)
      .orderBy(desc(dataQualityReports.id))
      .limit(1);

    return latest ? latest.reportJson : null;
  },
};
