import { eq } from "drizzle-orm";
import {
  sanitizePublicFicha,
  type PublicBarrioAggregate,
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

    const byBarrio = new Map<string, PublicBarrioAggregate>();

    const totales = {
      zonas: zonaRows.length,
      barrios: 0,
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

      const aggZona = byZona.get(row.idZona);
      if (aggZona) {
        aggZona.total_inmuebles += 1;
        aggZona.conteos_por_nivel[nivel] += 1;
      }

      const barrioKey = `${row.localidad}::${row.barrio}`;
      let aggBarrio = byBarrio.get(barrioKey);
      if (!aggBarrio) {
        aggBarrio = {
          barrio: row.barrio,
          localidad: row.localidad,
          zonas: [],
          total_inmuebles: 0,
          conteos_por_nivel: {
            CRITICO: 0,
            ALTO: 0,
            MODERADO: 0,
            BAJO: 0,
          },
        };
        byBarrio.set(barrioKey, aggBarrio);
      }
      if (!aggBarrio.zonas.includes(row.idZona)) {
        aggBarrio.zonas.push(row.idZona);
        aggBarrio.zonas.sort();
      }
      aggBarrio.total_inmuebles += 1;
      aggBarrio.conteos_por_nivel[nivel] += 1;
    }

    const barrios = Array.from(byBarrio.values()).sort((a, b) =>
      a.barrio.localeCompare(b.barrio),
    );
    totales.barrios = barrios.length;

    return {
      ley_1581:
        "Agregados territoriales anonimizados por zona y barrio sin hogares ni coordenadas prediales (Ley 1581 de 2012).",
      totales,
      zonas: Array.from(byZona.values()).sort((a, b) =>
        a.id_zona.localeCompare(b.id_zona),
      ),
      barrios,
    };
  },

  async getPublicFichaByCodigo(
    codigo: string,
  ): Promise<PublicFichaResponse | null> {
    const exactCode = codigo.trim();
    if (!exactCode) return null;

    const [row] = await db
      .select({
        canalContactoPreferido: hogares.canalContactoPreferido,
        aceptaNotificaciones: hogares.aceptaNotificaciones,
        tipoAmenaza: inmuebles.tipoAmenaza,
        nivelRiesgo: inmuebles.nivelRiesgo,
        medidaRecomendada: inmuebles.medidaRecomendada,
      })
      .from(hogares)
      .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
      .where(eq(hogares.fichaCodigo, exactCode))
      .limit(1);

    if (!row) return null;

    return sanitizePublicFicha({
      tipoAmenaza: row.tipoAmenaza,
      nivelRiesgo: row.nivelRiesgo as RiskLevel,
      medidaRecomendada: row.medidaRecomendada as OfficialMeasure,
      canalContactoPreferido: row.canalContactoPreferido,
      aceptaNotificaciones: row.aceptaNotificaciones,
    });
  },
};
