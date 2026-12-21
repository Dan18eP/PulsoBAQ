import { desc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { db } from '../../infrastructure/db/index.js';
import { inmuebles, visitasCampo, user } from '../../infrastructure/db/schema.js';
import { requireRole, type AppVariables } from '../../infrastructure/auth/middleware.js';

export async function readVisitHistory(id: string, page: number, size: number) {
  return db.transaction(async tx => {
  const [property] = await tx.select({ id: inmuebles.idInmueble, estado: inmuebles.estadoEstructural, fecha: inmuebles.fechaUltimaVisita }).from(inmuebles).where(eq(inmuebles.idInmueble, id)).limit(1);
  if (!property) return null;
  const [items, [count]] = await Promise.all([
    tx.select({ id: visitasCampo.id, created_at: visitasCampo.createdAt, estado_anterior: visitasCampo.estadoAnterior,
      estado_observado: visitasCampo.estadoEstructuralReportado, observaciones: visitasCampo.observaciones, autor: user.name })
      .from(visitasCampo).innerJoin(user, eq(user.id, visitasCampo.funcionarioUserId))
      .where(eq(visitasCampo.idInmueble, id)).orderBy(desc(visitasCampo.createdAt), desc(visitasCampo.id)).limit(size).offset((page - 1) * size),
    tx.select({ total: sql<number>`count(*)::int` }).from(visitasCampo).where(eq(visitasCampo.idInmueble, id)),
  ]);
  return { dataset_id: 'sample-oficial', inmueble: property, items, total: count?.total ?? 0, page, pageSize: size };
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

export function createVisitHistoryRoutes(read = readVisitHistory) {
  const app = new Hono<{ Variables: AppVariables }>();
  const field = '/api/campo/inmuebles/:id/visitas', management = '/api/gestion/inmuebles/:id/visitas';
  app.get(field, requireRole('funcionario_campo'), handler);
  app.get(management, requireRole('gestor_riesgo'), handler);
  async function handler(c: import('hono').Context<{ Variables: AppVariables }>) {
    c.header('Cache-Control', 'no-store');
    const id = c.req.param('id') ?? '';
    const page = Number(c.req.query('page') ?? '1'), size = Number(c.req.query('pageSize') ?? '10');
    if (!/^[\w-]{1,100}$/.test(id) || !Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(size) || size < 1 || size > 50) return c.json({ error: 'Consulta de historial inválida.' }, 400);
    const result = await read(id, page, size);
    if (!result) return c.json({ error: 'Inmueble no encontrado.' }, 404);
    return c.json(result);
  }
  return app;
}
