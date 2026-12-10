import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { formatPrioritizationCsv } from "../../domain/risk/csv-exporter.js";
import {
  assessInmuebleRisk,
  computeAggregatedVulnerables,
  rankInmueblesByRisk,
} from "../../domain/risk/ley1523-engine.js";
import type {
  FactorExplicativo,
  InmuebleRiskInput,
  PrioritizedInmuebleExport,
  RiskLevel,
} from "../../domain/risk/types.js";
import { db } from "../../infrastructure/db/index.js";
import { inmuebles } from "../../infrastructure/db/schema.js";

export type InmuebleRow = typeof inmuebles.$inferSelect;

export interface ListInmueblesFilters {
  localidad?: string;
  barrio?: string;
  idZona?: string;
  tipoAmenaza?: string;
  nivelRiesgo?: string;
  solo2026SinVisita?: boolean;
  page?: number;
  pageSize?: number;
}

export interface InmueblePriorizadoDto {
  id_inmueble: string;
  codigo_predial: string | null;
  direccion_aprox: string;
  barrio: string;
  localidad: string;
  latitud: number;
  longitud: number;
  id_zona: string;
  tipo_amenaza: string;
  nivel_amenaza: string;
  tipo_ocupacion: string;
  material_predominante: string;
  estado_estructural: string;
  num_pisos: number;
  area_construida_m2: number;
  anio_construccion_aprox: number | null;
  construccion_nueva_2026: boolean;
  sin_visita_tecnica: boolean;
  num_hogares: number;
  num_personas: number;
  personas_vulnerables: number;
  score_amenaza: number;
  vuln_fisica: number;
  vuln_social: number;
  exposicion_factor: number;
  puntaje_riesgo: number;
  nivel_riesgo: RiskLevel;
  medida_recomendada: string;
  posicion_priorizacion: number;
  factores_explicativos: FactorExplicativo[];
  geometry_geojson: unknown;
}

export interface InmuebleDetalleDto extends InmueblePriorizadoDto {
  fuente_amenaza: string | null;
  distancia_cauce_m: number | null;
  distancia_vegetacion_m: number | null;
  pendiente_terreno_pct: number | null;
  tiene_alcantarillado: boolean;
  tiene_muro_contencion: boolean | null;
  eventos_previos: number;
  fecha_ultimo_evento: string | null;
  fecha_ultima_visita: string | null;
  imputaciones: Record<string, string>;
}

export interface ListInmueblesResult {
  items: InmueblePriorizadoDto[];
  total: number;
  page: number;
  pageSize: number;
}

function toRiskInput(row: InmuebleRow): InmuebleRiskInput {
  return {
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
  };
}

export function mapRowToPriorizadoDto(row: InmuebleRow): InmueblePriorizadoDto {
  const needsComputation =
    row.posicionPriorizacion === 0 ||
    row.factoresExplicativosJson.length === 0;

  const computed = needsComputation ? assessInmuebleRisk(toRiskInput(row)) : null;

  return {
    id_inmueble: row.idInmueble,
    codigo_predial: row.codigoPredial,
    direccion_aprox: row.direccionAprox,
    barrio: row.barrio,
    localidad: row.localidad,
    latitud: row.latitud,
    longitud: row.longitud,
    id_zona: row.idZona,
    tipo_amenaza: row.tipoAmenaza,
    nivel_amenaza: row.nivelAmenaza,
    tipo_ocupacion: row.tipoOcupacion,
    material_predominante: row.materialPredominante,
    estado_estructural: row.estadoEstructural,
    num_pisos: row.numPisos,
    area_construida_m2: row.areaConstruidaM2,
    anio_construccion_aprox: row.anioConstruccionAprox,
    construccion_nueva_2026: row.anioConstruccionAprox === 2026,
    sin_visita_tecnica: row.sinVisitaTecnica,
    num_hogares: row.numHogares,
    num_personas: row.numPersonas,
    personas_vulnerables: computeAggregatedVulnerables({
      numPersonas: row.numPersonas,
      menores5: row.menores5,
      adultosMayores: row.adultosMayores,
      personasDiscapacidad: row.personasDiscapacidad,
    }),
    score_amenaza: computed ? computed.scoreAmenaza : row.scoreAmenaza,
    vuln_fisica: computed ? computed.vulnFisica : row.vulnFisica,
    vuln_social: computed ? computed.vulnSocial : row.vulnSocial,
    exposicion_factor: computed
      ? computed.exposicionFactor
      : row.exposicionFactor,
    puntaje_riesgo: computed ? computed.puntajeRiesgo : row.puntajeRiesgo,
    nivel_riesgo: (computed
      ? computed.nivelRiesgo
      : row.nivelRiesgo) as RiskLevel,
    medida_recomendada: computed
      ? computed.medidaRecomendada
      : row.medidaRecomendada,
    posicion_priorizacion: row.posicionPriorizacion,
    factores_explicativos: computed
      ? computed.factoresExplicativos
      : (row.factoresExplicativosJson as FactorExplicativo[]),
    geometry_geojson: row.geometryGeojson,
  };
}

function buildWhereClause(filters: ListInmueblesFilters): SQL | undefined {
  const conditions: SQL[] = [];

  if (filters.localidad) {
    conditions.push(eq(inmuebles.localidad, filters.localidad));
  }
  if (filters.barrio) {
    conditions.push(eq(inmuebles.barrio, filters.barrio));
  }
  if (filters.idZona) {
    conditions.push(eq(inmuebles.idZona, filters.idZona));
  }
  if (filters.tipoAmenaza) {
    conditions.push(eq(inmuebles.tipoAmenaza, filters.tipoAmenaza));
  }
  if (filters.nivelRiesgo) {
    conditions.push(eq(inmuebles.nivelRiesgo, filters.nivelRiesgo));
  }
  if (filters.solo2026SinVisita) {
    conditions.push(eq(inmuebles.anioConstruccionAprox, 2026));
    conditions.push(eq(inmuebles.sinVisitaTecnica, true));
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

export type DbExecutor = Pick<typeof db, "select" | "update">;

export async function recalculateInmueblesRiskWithExecutor(
  executor: DbExecutor,
): Promise<number> {
  const rows = await executor.select().from(inmuebles);
  if (rows.length === 0) return 0;

  const assessed = rows.map((row) => {
    const assessment = assessInmuebleRisk(toRiskInput(row));
    return {
      row,
      assessment,
      idInmueble: row.idInmueble,
      puntajeRiesgo: assessment.puntajeRiesgo,
      menores5: row.menores5,
      adultosMayores: row.adultosMayores,
      personasDiscapacidad: row.personasDiscapacidad,
    };
  });

  const ranked = rankInmueblesByRisk(assessed);

  for (const entry of ranked) {
    const { assessment } = entry.item;
    await executor
      .update(inmuebles)
      .set({
        scoreAmenaza: assessment.scoreAmenaza,
        vulnFisica: assessment.vulnFisica,
        vulnSocial: assessment.vulnSocial,
        exposicionFactor: assessment.exposicionFactor,
        puntajeRiesgo: assessment.puntajeRiesgo,
        nivelRiesgo: assessment.nivelRiesgo,
        medidaRecomendada: assessment.medidaRecomendada,
        posicionPriorizacion: entry.posicionPriorizacion,
        factoresExplicativosJson: assessment.factoresExplicativos,
        updatedAt: new Date(),
      })
      .where(eq(inmuebles.idInmueble, entry.idInmueble));
  }

  return ranked.length;
}

export interface InmueblesRiskService {
  listPrioritizedInmuebles(
    filters: ListInmueblesFilters,
  ): Promise<ListInmueblesResult>;
  getInmuebleById(idInmueble: string): Promise<InmuebleDetalleDto | null>;
  exportPrioritizationCsv(): Promise<string>;
  recalculateAllInmueblesRisk(executor?: DbExecutor): Promise<number>;
}

export const inmueblesRiskService: InmueblesRiskService = {
  async listPrioritizedInmuebles(
    filters: ListInmueblesFilters,
  ): Promise<ListInmueblesResult> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(1000, Math.max(1, filters.pageSize ?? 50));
    const offset = (page - 1) * pageSize;
    const whereClause = buildWhereClause(filters);

    const [countResult, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(inmuebles)
        .where(whereClause),
      db
        .select()
        .from(inmuebles)
        .where(whereClause)
        .orderBy(
          asc(inmuebles.posicionPriorizacion),
          desc(inmuebles.puntajeRiesgo),
          asc(inmuebles.idInmueble),
        )
        .limit(pageSize)
        .offset(offset),
    ]);

    return {
      items: rows.map(mapRowToPriorizadoDto),
      total: countResult[0]?.count ?? 0,
      page,
      pageSize,
    };
  },

  async getInmuebleById(
    idInmueble: string,
  ): Promise<InmuebleDetalleDto | null> {
    const [row] = await db
      .select()
      .from(inmuebles)
      .where(eq(inmuebles.idInmueble, idInmueble))
      .limit(1);

    if (!row) return null;

    const base = mapRowToPriorizadoDto(row);
    return {
      ...base,
      fuente_amenaza: row.fuenteAmenaza,
      distancia_cauce_m: row.distanciaCauceM,
      distancia_vegetacion_m: row.distanciaVegetacionM,
      pendiente_terreno_pct: row.pendienteTerrenoPct,
      tiene_alcantarillado: row.tieneAlcantarillado,
      tiene_muro_contencion: row.tieneMuroContencion,
      eventos_previos: row.eventosPrevios,
      fecha_ultimo_evento: row.fechaUltimoEvento,
      fecha_ultima_visita: row.fechaUltimaVisita,
      imputaciones: row.imputacionesJson,
    };
  },

  async exportPrioritizationCsv(): Promise<string> {
    const rows = await db
      .select()
      .from(inmuebles)
      .orderBy(
        asc(inmuebles.posicionPriorizacion),
        desc(inmuebles.puntajeRiesgo),
        asc(inmuebles.idInmueble),
      );

    const hasMissingRanking = rows.some((r) => r.posicionPriorizacion <= 0);
    if (!hasMissingRanking) {
      const exportRows: PrioritizedInmuebleExport[] = rows.map((r) => ({
        id_inmueble: r.idInmueble,
        puntaje: r.puntajeRiesgo,
        nivel: r.nivelRiesgo as RiskLevel,
        posicion_priorizacion: r.posicionPriorizacion,
      }));
      return formatPrioritizationCsv(exportRows);
    }

    const assessed = rows.map((row) => {
      const assessment = assessInmuebleRisk(toRiskInput(row));
      return {
        idInmueble: row.idInmueble,
        puntajeRiesgo: assessment.puntajeRiesgo,
        nivelRiesgo: assessment.nivelRiesgo,
        menores5: row.menores5,
        adultosMayores: row.adultosMayores,
        personasDiscapacidad: row.personasDiscapacidad,
      };
    });

    const ranked = rankInmueblesByRisk(assessed);
    const exportRows: PrioritizedInmuebleExport[] = ranked.map((entry) => ({
      id_inmueble: entry.idInmueble,
      puntaje: entry.puntajeRiesgo,
      nivel: entry.item.nivelRiesgo,
      posicion_priorizacion: entry.posicionPriorizacion,
    }));

    return formatPrioritizationCsv(exportRows);
  },

  async recalculateAllInmueblesRisk(executor?: DbExecutor): Promise<number> {
    if (executor) {
      return recalculateInmueblesRiskWithExecutor(executor);
    }
    return db.transaction(async (tx) => recalculateInmueblesRiskWithExecutor(tx));
  },
};
