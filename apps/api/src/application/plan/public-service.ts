import { eq } from "drizzle-orm";
import {
  sanitizePublicFicha,
  type PublicFichaResponse,
  type PublicSummaryResponse,
  type PublicZoneAggregate,
} from "../../domain/privacy/ley1581.js";
import { assessInmuebleRisk } from "../../domain/risk/ley1523-engine.js";
import type { OfficialMeasure, RiskLevel } from "../../domain/risk/types.js";
import { db } from "../../infrastructure/db/index.js";
import {
  hogares,
  inmuebles,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";

export interface PublicPortalService {
  getPublicSummary(): Promise<PublicSummaryResponse>;
  getPublicFichaByCodigo(codigo: string): Promise<PublicFichaResponse | null>;
}

export const publicPortalService: PublicPortalService = {
  async getPublicSummary(): Promise<PublicSummaryResponse> {
    const [zonaRows, inmuebleRows] = await Promise.all([
      db.select().from(zonasAmenaza),
      db.select().from(inmuebles),
    ]);

    const byZona = new Map<string, PublicZoneAggregate>();
    for (const z of zonaRows) {
      byZona.set(z.idZona, {
        id_zona: z.idZona,
        nombre_zona: z.nombreZona,
        localidad: z.localidad,
        barrios: z.barriosJson,
        tipo_amenaza: z.tipoAmenaza,
        umbral_lluvia_mm_h: z.umbralLluviaMmH,
        total_inmuebles: 0,
        conteos_por_nivel: {
          CRITICO: 0,
          ALTO: 0,
          MODERADO: 0,
          BAJO: 0,
        },
      });
    }

    const totales = {
      zonas: zonaRows.length,
      inmuebles: 0,
      criticos: 0,
      altos: 0,
      moderados: 0,
      bajos: 0,
    };

    for (const row of inmuebleRows) {
      const nivel = (
        row.posicionPriorizacion === 0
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
            }).nivelRiesgo
          : row.nivelRiesgo
      ) as RiskLevel;

      totales.inmuebles += 1;
      if (nivel === "CRITICO") totales.criticos += 1;
      else if (nivel === "ALTO") totales.altos += 1;
      else if (nivel === "MODERADO") totales.moderados += 1;
      else totales.bajos += 1;

      const agg = byZona.get(row.idZona);
      if (agg) {
        agg.total_inmuebles += 1;
        agg.conteos_por_nivel[nivel] += 1;
      }
    }

    return {
      ley_1581:
        "Agregados territoriales anonimizados sin PII ni coordenadas prediales (Ley 1581 de 2012).",
      totales,
      zonas: Array.from(byZona.values()).sort((a, b) =>
        a.id_zona.localeCompare(b.id_zona),
      ),
    };
  },

  async getPublicFichaByCodigo(
    codigo: string,
  ): Promise<PublicFichaResponse | null> {
    const normalized = codigo.trim().toUpperCase();
    if (!normalized) return null;

    const [row] = await db
      .select({
        fichaCodigo: hogares.fichaCodigo,
        canalContactoPreferido: hogares.canalContactoPreferido,
        aceptaNotificaciones: hogares.aceptaNotificaciones,
        barrio: inmuebles.barrio,
        localidad: inmuebles.localidad,
        idZona: inmuebles.idZona,
        tipoAmenaza: inmuebles.tipoAmenaza,
        nivelRiesgo: inmuebles.nivelRiesgo,
        puntajeRiesgo: inmuebles.puntajeRiesgo,
        medidaRecomendada: inmuebles.medidaRecomendada,
        nombreZona: zonasAmenaza.nombreZona,
      })
      .from(hogares)
      .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
      .innerJoin(zonasAmenaza, eq(inmuebles.idZona, zonasAmenaza.idZona))
      .where(eq(hogares.fichaCodigo, normalized))
      .limit(1);

    if (!row) return null;

    return sanitizePublicFicha({
      fichaCodigo: row.fichaCodigo,
      barrio: row.barrio,
      localidad: row.localidad,
      idZona: row.idZona,
      nombreZona: row.nombreZona,
      tipoAmenaza: row.tipoAmenaza,
      nivelRiesgo: row.nivelRiesgo as RiskLevel,
      puntajeRiesgo: row.puntajeRiesgo,
      medidaRecomendada: row.medidaRecomendada as OfficialMeasure,
      canalContactoPreferido: row.canalContactoPreferido,
      aceptaNotificaciones: row.aceptaNotificaciones,
    });
  },
};
