import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../../infrastructure/db/index.js';
import { publicIncidents, vigiaReports } from '../../infrastructure/db/schema.js';
import type { PublicArea } from '../../infrastructure/db/public-incidents-schema.js';

export class PublicationError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) { super(message); }
}
export function parsePublication(value: unknown, now = new Date()) {
  const body = value as { area?: PublicArea; expires_at?: string } | null;
  const area = body?.area;
  if (!area || ![area.latitude, area.longitude, area.radius_m].every(n => typeof n === 'number' && Number.isFinite(n)) || Math.abs(area.latitude) > 90 || Math.abs(area.longitude) > 180 || area.radius_m < 25 || area.radius_m > 10000) throw new PublicationError(400, 'Define expresamente el centro y radio del área pública (25..10000 m).');
  const expiry = new Date(typeof body?.expires_at === 'string' ? body.expires_at : '');
  if (!Number.isFinite(expiry.getTime()) || expiry <= now || expiry.getTime() - now.getTime() > 86400_000) throw new PublicationError(400, 'La vigencia debe ser futura y de máximo 24 horas.');
  return { area: { latitude: area.latitude, longitude: area.longitude, radius_m: area.radius_m }, expiresAt: expiry };
}
const environment = () => process.env.VIGIA_ENVIRONMENT === 'demo' ? 'demo' : 'production';
const labels: Record<string, string> = { inundacion: 'inundación', deslizamiento: 'deslizamiento', incendio: 'incendio' };

export function projectIncident(row: { id: string; zoneId: string; threatType: string; environment: string; status: string; area: PublicArea; publishedAt: Date; expiresAt: Date; resolvedAt: Date | null }, now = new Date()) {
  if (row.status !== 'confirmed' || row.resolvedAt || row.publishedAt > now || row.expiresAt <= now || !labels[row.threatType] || !['demo', 'production'].includes(row.environment)) return null;
  try { parsePublication({ area: row.area, expires_at: row.expiresAt.toISOString() }, new Date(row.publishedAt)); } catch { return null; }
  return { id: row.id, zone_id: row.zoneId, threat_type: row.threatType,
    source: row.environment === 'demo' ? 'vigias-demo' : 'vigias-operacion', simulation: row.environment === 'demo',
    message: `${row.environment === 'demo' ? 'SIMULACIÓN · ' : ''}Reporte confirmado de ${labels[row.threatType]}. Evita el área publicada y sigue las indicaciones de las autoridades.`,
    area: { latitude: row.area.latitude, longitude: row.area.longitude, radius_m: row.area.radius_m },
    published_at: row.publishedAt.toISOString(), expires_at: row.expiresAt.toISOString() };
}

export const publicationService = {
  async get(reportId: string) {
    const [row] = await db.select({ id: publicIncidents.id, zoneId: vigiaReports.zoneId, threatType: vigiaReports.threatType,
      environment: vigiaReports.environment, status: vigiaReports.status, area: publicIncidents.area,
      publishedAt: publicIncidents.publishedAt, expiresAt: publicIncidents.expiresAt, resolvedAt: publicIncidents.resolvedAt })
      .from(publicIncidents).innerJoin(vigiaReports, eq(vigiaReports.id, publicIncidents.reportId))
      .where(and(eq(vigiaReports.id, reportId), eq(vigiaReports.environment, environment()))).limit(1);
    return { publication: row ? { id: row.id, area: row.area, expires_at: row.expiresAt.toISOString(), resolved_at: row.resolvedAt?.toISOString() ?? null, active: projectIncident(row) !== null } : null };
  },
  async publish(reportId: string, payload: unknown, actor: string) {
    const now = new Date(), parsed = parsePublication(payload, now);
    return db.transaction(async tx => {
      const [report] = await tx.select().from(vigiaReports).where(and(eq(vigiaReports.id, reportId), eq(vigiaReports.environment, environment()))).for('update');
      if (!report) throw new PublicationError(404, 'Reporte no encontrado.');
      if (report.status !== 'confirmed') throw new PublicationError(409, 'Confirma el reporte antes de publicarlo.');
      const [existing] = await tx.select().from(publicIncidents).where(eq(publicIncidents.reportId, reportId));
      if (existing) {
        if (existing.resolvedAt || existing.expiresAt <= now || existing.expiresAt.getTime() !== parsed.expiresAt.getTime() || existing.area.latitude !== parsed.area.latitude || existing.area.longitude !== parsed.area.longitude || existing.area.radius_m !== parsed.area.radius_m) throw new PublicationError(409, 'La publicación ya existe. No se modifica ni se reactiva implícitamente.');
        return { incident: projectIncident({ ...report, ...existing, zoneId: report.zoneId }, now), repeated: true };
      }
      const [entry] = await tx.insert(publicIncidents).values({ id: randomUUID(), reportId, ...parsed, publishedAt: now, publishedBy: actor }).returning();
      return { incident: projectIncident({ ...report, ...entry, zoneId: report.zoneId }, now), repeated: false };
    });
  },
  async resolve(reportId: string, actor: string) {
    const [report] = await db.select({ id: vigiaReports.id }).from(vigiaReports).where(and(eq(vigiaReports.id, reportId), eq(vigiaReports.environment, environment())));
    if (!report) throw new PublicationError(404, 'Reporte no encontrado.');
    const [entry] = await db.update(publicIncidents).set({ resolvedAt: new Date(), resolvedBy: actor }).where(and(eq(publicIncidents.reportId, reportId), isNull(publicIncidents.resolvedAt))).returning({ id: publicIncidents.id });
    if (!entry) {
      const [existing] = await db.select({ id: publicIncidents.id }).from(publicIncidents).where(eq(publicIncidents.reportId, reportId));
      if (!existing) throw new PublicationError(404, 'No hay publicación para resolver.');
    }
    return { resolved: true };
  },
  async feed() {
    const now = new Date();
    const rows = await db.select({ id: publicIncidents.id, zoneId: vigiaReports.zoneId, threatType: vigiaReports.threatType,
      environment: vigiaReports.environment, status: vigiaReports.status, area: publicIncidents.area,
      publishedAt: publicIncidents.publishedAt, expiresAt: publicIncidents.expiresAt, resolvedAt: publicIncidents.resolvedAt })
      .from(publicIncidents).innerJoin(vigiaReports, eq(vigiaReports.id, publicIncidents.reportId))
      .where(and(eq(vigiaReports.environment, environment()), eq(vigiaReports.status, 'confirmed'), isNull(publicIncidents.resolvedAt), gt(publicIncidents.expiresAt, now)))
      .orderBy(desc(publicIncidents.publishedAt)).limit(101);
    return { generated_at: now.toISOString(), status: 'ok', incidents: rows.slice(0, 100).map(row => projectIncident(row, now)).filter(Boolean), truncated: rows.length > 100 };
  },
};
