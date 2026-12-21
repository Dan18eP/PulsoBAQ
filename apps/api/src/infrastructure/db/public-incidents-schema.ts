import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './schema.js';
import { vigiaReports } from './vigia-schema.js';
export interface PublicArea { latitude: number; longitude: number; radius_m: number }
export const publicIncidents = pgTable('public_incidents', {
  id: text('id').primaryKey(),
  reportId: text('report_id').notNull().unique().references(() => vigiaReports.id),
  area: jsonb('area').$type<PublicArea>().notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedBy: text('resolved_by').references(() => user.id),
  publishedBy: text('published_by').notNull().references(() => user.id),
}, t => [
  check('public_incidents_validity', sql`${t.expiresAt} > ${t.publishedAt} AND ${t.expiresAt} <= ${t.publishedAt} + interval '24 hours'`),
  index('public_incidents_active_idx').on(t.expiresAt).where(sql`${t.resolvedAt} IS NULL`),
]);
