import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "../../infrastructure/db/index.js";
import { inmuebles, visitasCampo } from "../../infrastructure/db/schema.js";
import {
  inmueblesRiskService,
  mapRowToPriorizadoDto,
  type InmueblePriorizadoDto,
  type InmuebleRow,
} from "../risk/inmuebles-service.js";

export type EstadoEstructural = "Bueno" | "Regular" | "Malo";
export class VisitConflictError extends Error {}

export interface ListCampoVisitasFilters {
  idZona?: string;
  soloSinVisita?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ListCampoVisitasResult {
  items: InmueblePriorizadoDto[];
  total: number;
  pendientes_2026_sin_visita: number;
  page: number;
  pageSize: number;
}

export interface RegisterVisitaInput {
  id_inmueble: string;
  estado_estructural_reportado: EstadoEstructural;
  es_obra_nueva_2026?: boolean;
  observaciones?: string;
  latitud_campo?: number;
  longitud_campo?: number;
  idempotency_key?: string;
}

export interface VisitaRecord {
  id: number;
  idInmueble: string;
  funcionarioUserId: string;
  estadoEstructuralReportado: string;
  estadoAnterior?: string | null;
  esObraNueva2026: boolean;
  observaciones: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
}

export interface RegisterVisitaResult {
  visita: {
    id: number;
    id_inmueble: string;
    funcionario_user_id: string;
    estado_estructural_reportado: string;
    es_obra_nueva_2026: boolean;
    observaciones: string | null;
    created_at: string;
  };
  inmueble_actualizado: InmueblePriorizadoDto;
  total_recalculados: number;
  deduplicado?: boolean;
}

export const VALID_ESTADOS_ESTRUCTURALES = new Set<EstadoEstructural>([
  "Bueno",
  "Regular",
  "Malo",
]);

export function formatBogotaDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export interface CampoVisitTxOps {
  findExistingByIdempotencyKey(
    idInmueble: string,
    idempotencyKey: string,
  ): Promise<VisitaRecord | null>;
  findInmueble(idInmueble: string): Promise<InmuebleRow | null>;
  countInmuebles(): Promise<number>;
  insertVisita(data: {
    idInmueble: string;
    funcionarioUserId: string;
    estadoEstructuralReportado: EstadoEstructural;
    estadoAnterior?: string;
    esObraNueva2026: boolean;
    observaciones: string | null;
    latitudCampo: number | null;
    longitudCampo: number | null;
    idempotencyKey: string | null;
  }): Promise<VisitaRecord>;
  updateInmuebleAfterVisit(
    idInmueble: string,
    patch: {
      estadoEstructural: EstadoEstructural;
      fechaUltimaVisita: string;
      anioConstruccionAprox: number | null;
      updatedAt: Date;
    },
  ): Promise<void>;
  recalculateAllRisk(): Promise<number>;
}

export interface CampoVisitasRepository {
  listPriority(filters: ListCampoVisitasFilters): Promise<ListCampoVisitasResult>;
  runVisitTransaction<T>(fn: (tx: CampoVisitTxOps) => Promise<T>): Promise<T>;
}

const drizzleCampoVisitasRepository: CampoVisitasRepository = {
  async listPriority(
    filters: ListCampoVisitasFilters,
  ): Promise<ListCampoVisitasResult> {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 50));
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (filters.idZona) {
      conditions.push(eq(inmuebles.idZona, filters.idZona));
    }
    if (filters.soloSinVisita) {
      conditions.push(eq(inmuebles.sinVisitaTecnica, true));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes, pending2026Res, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(inmuebles)
        .where(whereClause),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(inmuebles)
        .where(
          and(
            eq(inmuebles.anioConstruccionAprox, 2026),
            eq(inmuebles.sinVisitaTecnica, true),
          ),
        ),
      db
        .select()
        .from(inmuebles)
        .where(whereClause)
        .orderBy(
          desc(
            sql<number>`CASE WHEN ${inmuebles.anioConstruccionAprox} = 2026 AND ${inmuebles.sinVisitaTecnica} = true THEN 1 ELSE 0 END`,
          ),
          desc(inmuebles.sinVisitaTecnica),
          asc(inmuebles.posicionPriorizacion),
          desc(inmuebles.puntajeRiesgo),
          asc(inmuebles.idInmueble),
        )
        .limit(pageSize)
        .offset(offset),
    ]);

    return {
      items: rows.map(mapRowToPriorizadoDto),
      total: countRes[0]?.count ?? 0,
      pendientes_2026_sin_visita: pending2026Res[0]?.count ?? 0,
      page,
      pageSize,
    };
  },

  async runVisitTransaction<T>(fn: (txOps: CampoVisitTxOps) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      // A visit recalculates the complete ranking. Serialize writers before any
      // property row lock so visits to different properties cannot deadlock.
      await tx.execute(sql`select pg_advisory_xact_lock(7260311)`);
      const txOps: CampoVisitTxOps = {
        async findExistingByIdempotencyKey(idInmueble, idempotencyKey) {
          const [row] = await tx
            .select()
            .from(visitasCampo)
            .where(
              and(
                eq(visitasCampo.idInmueble, idInmueble),
                eq(visitasCampo.idempotencyKey, idempotencyKey),
              ),
            )
            .orderBy(desc(visitasCampo.id))
            .limit(1);
          return row ?? null;
        },
        async findInmueble(idInmueble) {
          const [row] = await tx
            .select()
            .from(inmuebles)
            .where(eq(inmuebles.idInmueble, idInmueble))
            .limit(1).for('update');
          return row ?? null;
        },
        async countInmuebles() {
          const [res] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(inmuebles);
          return res?.count ?? 0;
        },
        async insertVisita(data) {
          const [row] = await tx
            .insert(visitasCampo)
            .values(data)
            .returning();
          return row;
        },
        async updateInmuebleAfterVisit(idInmueble, patch) {
          await tx
            .update(inmuebles)
            .set({
              estadoEstructural: patch.estadoEstructural,
              fechaUltimaVisita: patch.fechaUltimaVisita,
              sinVisitaTecnica: false,
              anioConstruccionAprox: patch.anioConstruccionAprox,
              updatedAt: patch.updatedAt,
            })
            .where(eq(inmuebles.idInmueble, idInmueble));
        },
        async recalculateAllRisk() {
          return inmueblesRiskService.recalculateAllInmueblesRisk(tx);
        },
      };
      return fn(txOps);
    });
  },
};

export interface CampoVisitasService {
  listPriorityCampoInmuebles(
    filters: ListCampoVisitasFilters,
  ): Promise<ListCampoVisitasResult>;
  registerCampoVisita(
    input: RegisterVisitaInput,
    funcionarioUserId: string,
  ): Promise<RegisterVisitaResult | null>;
}

export function createCampoVisitasService(
  repo: CampoVisitasRepository = drizzleCampoVisitasRepository,
  clock: () => Date = () => new Date(),
): CampoVisitasService {
  return {
    async listPriorityCampoInmuebles(
      filters: ListCampoVisitasFilters,
    ): Promise<ListCampoVisitasResult> {
      return repo.listPriority(filters);
    },

    async registerCampoVisita(
      input: RegisterVisitaInput,
      funcionarioUserId: string,
    ): Promise<RegisterVisitaResult | null> {
      const cleanIdempotencyKey = input.idempotency_key?.trim() || null;

      return repo.runVisitTransaction(async (txOps) => {
        const existing = await txOps.findInmueble(input.id_inmueble);
        if (!existing) return null;

        if (cleanIdempotencyKey) {
          const previousVisita = await txOps.findExistingByIdempotencyKey(
            input.id_inmueble,
            cleanIdempotencyKey,
          );
          if (previousVisita) {
            if (previousVisita.funcionarioUserId !== funcionarioUserId ||
                previousVisita.estadoEstructuralReportado !== input.estado_estructural_reportado ||
                previousVisita.esObraNueva2026 !== Boolean(input.es_obra_nueva_2026) ||
                previousVisita.observaciones !== (input.observaciones?.trim() || null)) {
              throw new VisitConflictError('La clave ya corresponde a otra visita.');
            }
            const totalCount = await txOps.countInmuebles();
            return {
              visita: {
                id: previousVisita.id,
                id_inmueble: previousVisita.idInmueble,
                funcionario_user_id: previousVisita.funcionarioUserId,
                estado_estructural_reportado:
                  previousVisita.estadoEstructuralReportado,
                es_obra_nueva_2026: previousVisita.esObraNueva2026,
                observaciones: previousVisita.observaciones,
                created_at: previousVisita.createdAt.toISOString(),
              },
              inmueble_actualizado: mapRowToPriorizadoDto(existing),
              total_recalculados: totalCount,
              deduplicado: true,
            };
          }
        }

        const now = clock();
        const bogotaDate = formatBogotaDate(now);
        const esObraNueva2026 = Boolean(input.es_obra_nueva_2026);

        const inserted = await txOps.insertVisita({
          idInmueble: input.id_inmueble,
          funcionarioUserId,
          estadoEstructuralReportado: input.estado_estructural_reportado,
          estadoAnterior: existing.estadoEstructural,
          esObraNueva2026,
          observaciones: input.observaciones?.trim() || null,
          latitudCampo: input.latitud_campo ?? null,
          longitudCampo: input.longitud_campo ?? null,
          idempotencyKey: cleanIdempotencyKey,
        });

        await txOps.updateInmuebleAfterVisit(input.id_inmueble, {
          estadoEstructural: input.estado_estructural_reportado,
          fechaUltimaVisita: bogotaDate,
          anioConstruccionAprox: esObraNueva2026
            ? 2026
            : existing.anioConstruccionAprox,
          updatedAt: now,
        });

        // Recálculo dentro de la misma transacción: si falla, toda la visita se revierte
        const totalRecalculados = await txOps.recalculateAllRisk();
        const updatedRow = await txOps.findInmueble(input.id_inmueble);

        return {
          visita: {
            id: inserted.id,
            id_inmueble: inserted.idInmueble,
            funcionario_user_id: inserted.funcionarioUserId,
            estado_estructural_reportado: inserted.estadoEstructuralReportado,
            es_obra_nueva_2026: inserted.esObraNueva2026,
            observaciones: inserted.observaciones,
            created_at: inserted.createdAt.toISOString(),
          },
          inmueble_actualizado: mapRowToPriorizadoDto(updatedRow ?? existing),
          total_recalculados: totalRecalculados,
          deduplicado: false,
        };
      });
    },
  };
}

export const campoVisitasService = createCampoVisitasService();
