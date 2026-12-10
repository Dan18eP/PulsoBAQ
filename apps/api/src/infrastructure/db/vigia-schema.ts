import { boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user, zonasAmenaza } from "./schema.js";

const date = (name: string) => timestamp(name, { withTimezone: true });

export const vigiaApplications = pgTable("vigia_applications", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  participation: text("participation").notNull(),
  zoneId: text("zone_id"),
  canCollaborate24h: boolean("can_collaborate_24h").notNull().default(false),
  priorityScore: integer("priority_score").notNull().default(0),
  priorityTier: text("priority_tier").notNull().default("estandar"),
  priorityRationale: text("priority_rationale"),
  status: text("status").notNull().default("pending"),
  tokenHash: text("token_hash").unique(),
  expiresAt: date("expires_at"),
  createdAt: date("created_at").notNull().defaultNow(),
  decidedAt: date("decided_at"),
  decidedBy: text("decided_by").references(() => user.id),
  userId: text("user_id").unique().references(() => user.id),
});

export const vigiaDevices = pgTable("vigia_devices", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => user.id),
  zoneId: text("zone_id").notNull().references(() => zonasAmenaza.idZona),
  environment: text("environment").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("pending"),
  codeHash: text("code_hash").unique(),
  expiresAt: date("expires_at"),
  publicKey: text("public_key").unique(),
  lastSeenAt: date("last_seen_at"),
  lastDetectionAt: date("last_detection_at"),
}, (t) => [index("vigia_devices_owner_idx").on(t.ownerId, t.environment)]);

export const vigiaReports = pgTable("vigia_reports", {
  id: text("id").primaryKey(),
  version: integer("version").notNull(),
  origin: text("origin").notNull(),
  ownerId: text("owner_id").notNull().references(() => user.id),
  deviceId: text("device_id").references(() => vigiaDevices.id),
  environment: text("environment").notNull(),
  zoneId: text("zone_id").notNull().references(() => zonasAmenaza.idZona),
  threatType: text("threat_type").notNull(),
  occurredAt: date("occurred_at").notNull(),
  createdAt: date("created_at").notNull().defaultNow(),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  description: text("description"),
  confidence: doublePrecision("confidence"),
  modelVersion: text("model_version"),
  sensorHash: text("sensor_hash"),
  exposureCount: jsonb("exposure_count").$type<{ pedestrians: number; vehicles: number }>(),
  requestHash: text("request_hash").notNull(),
  status: text("status").notNull().default("pending"),
  reviewedBy: text("reviewed_by").references(() => user.id),
  reviewedAt: date("reviewed_at"),
  ledgerState: text("ledger_state").notNull().default("ineligible"),
  ledgerRetryAt: date("ledger_retry_at").notNull().defaultNow(),
}, (t) => [
  index("vigia_reports_owner_idx").on(t.ownerId, t.environment, t.createdAt),
  index("vigia_reports_queue_idx").on(t.environment, t.createdAt),
]);
