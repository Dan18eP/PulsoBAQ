import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "../../infrastructure/db/index.js";
import { inmuebles, visitasCampo } from "../../infrastructure/db/schema.js";
import {
  inmueblesRiskService,
  mapRowToPriorizadoDto,
  type InmueblePriorizadoDto,
} from "../risk/inmuebles-service.js";

export type EstadoEstructural = "Bueno" | "Regular" | "Malo";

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
}

export const VALID_ESTADOS_ESTRUCTURALES = new Set<EstadoEstructural>([
  "Bueno",
  "Regular",
  "Malo",
]);

export interface CampoVisitasService {
  listPriorityCampoInmuebles(
    filters: ListCampoVisitasFilters,
  ): Promise<ListCampoVisitasResult>;
  registerCampoVisita(
    input: RegisterVisitaInput,
    funcionarioUserId: string,
  ): Promise<RegisterVisitaResult | null>;
}

export const campoVisitasService: CampoVisitasService = {
  async listPriorityCampoInmuebles(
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

  async registerCampoVisita(
    input: RegisterVisitaInput,
    funcionarioUserId: string,
  ): Promise<RegisterVisitaResult | null> {
    const [existing] = await db
      .select()
      .from(inmuebles)
      .where(eq(inmuebles.idInmueble, input.id_inmueble))
      .limit(1);

    if (!existing) return null;

    const todayIso = new Date().toISOString().slice(0, 10);
    const esObraNueva2026 = Boolean(input.es_obra_nueva_2026);

    const inserted = await db.transaction(async (tx) => {
      const [visitaRow] = await tx
        .insert(visitasCampo)
        .values({
          idInmueble: input.id_inmueble,
          funcionarioUserId,
          estadoEstructuralReportado: input.estado_estructural_reportado,
          esObraNueva2026,
          observaciones: input.observaciones?.trim() || null,
          latitudCampo: input.latitud_campo ?? null,
          longitudCampo: input.longitud_campo ?? null,
        })
        .returning();

      await tx
        .update(inmuebles)
        .set({
          estadoEstructural: input.estado_estructural_reportado,
          fechaUltimaVisita: todayIso,
          sinVisitaTecnica: false,
          anioConstruccionAprox: esObraNueva2026
            ? 2026
            : existing.anioConstruccionAprox,
          updatedAt: new Date(),
        })
        .where(eq(inmuebles.idInmueble, input.id_inmueble));

      return visitaRow;
    });

    const totalRecalculados =
      await inmueblesRiskService.recalculateAllInmueblesRisk();

    const [updatedRow] = await db
      .select()
      .from(inmuebles)
      .where(eq(inmuebles.idInmueble, input.id_inmueble))
      .limit(1);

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
    };
  },
};
