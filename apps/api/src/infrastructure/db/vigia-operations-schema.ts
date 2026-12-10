import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./schema.js";
import { vigiaReports } from "./vigia-schema.js";

export const vigiaOperations = pgTable("vigia_operations", {
  reportId: text("report_id").primaryKey().references(() => vigiaReports.id),
  officialId: text("official_id").references(() => user.id),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  assignedBy: text("assigned_by").references(() => user.id),
  verification: text("verification"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  activatedAt: timestamp("activated_at", { withTimezone: true }),
  activatedBy: text("activated_by").references(() => user.id),
  rationale: jsonb("rationale"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  deliveryStatus: text("delivery_status"),
  providerMessageId: text("provider_message_id"),
  publishedBy: text("published_by").references(() => user.id),
});
