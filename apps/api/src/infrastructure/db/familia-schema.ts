import { boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { hogares } from "./schema.js";

export interface HouseholdEmergencySnapshot {
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida: number;
  requiere_apoyo_medico: boolean;
  mascotas: number;
  notas_rescate: string | null;
}

export interface NearestFireStation {
  nombre: string;
  distancia_km: number;
  latitud: number;
  longitud: number;
}

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const familiaAccounts = pgTable("familia_accounts", {
  fichaCodigo: text("ficha_codigo").primaryKey(),
  idHogar: text("id_hogar")
    .notNull()
    .unique()
    .references(() => hogares.idHogar, { onDelete: "cascade" }),
  pinHash: text("pin_hash").notNull(),
  habeasDataAcceptedAt: ts("habeas_data_accepted_at").notNull(),
  movilidadReducida: integer("movilidad_reducida").notNull().default(0),
  requiereApoyoMedico: boolean("requiere_apoyo_medico").notNull().default(false),
  mascotas: integer("mascotas").notNull().default(0),
  contactoEmergenciaEnmascarado: text("contacto_emergencia_enmascarado"),
  notasRescate: text("notas_rescate"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const emergencyIncidents = pgTable(
  "emergency_incidents",
  {
    id: text("id").primaryKey(),
    threatType: text("threat_type").notNull(),
    source: text("source").notNull(),
    fichaCodigo: text("ficha_codigo"),
    idInmueble: text("id_inmueble"),
    idZona: text("id_zona").notNull(),
    barrio: text("barrio"),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    priorityScore: integer("priority_score").notNull(),
    priorityLevel: text("priority_level").notNull(),
    priorityFactorsJson: jsonb("priority_factors_json").$type<string[]>().notNull(),
    householdSnapshotJson: jsonb("household_snapshot_json").$type<HouseholdEmergencySnapshot | null>(),
    nearestFireStationJson: jsonb("nearest_fire_station_json").$type<NearestFireStation | null>(),
    corroborated: boolean("corroborated").notNull().default(false),
    status: text("status").notNull().default("open"),
    dispatchChannel: text("dispatch_channel"),
    dispatchMessageId: text("dispatch_message_id"),
    dispatchedBy: text("dispatched_by"),
    dispatchedAt: ts("dispatched_at"),
    resolvedBy: text("resolved_by"),
    resolvedAt: ts("resolved_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("emergency_incidents_status_priority_idx").on(t.status, t.priorityScore, t.createdAt),
    index("emergency_incidents_zone_idx").on(t.idZona, t.createdAt),
  ],
);
