import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Tablas core de better-auth (autenticación real + rol RBAC)
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("funcionario_campo"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ---------------------------------------------------------------------------
// Tablas del dominio territorial (sample oficial limpio + operación en campo)
// ---------------------------------------------------------------------------

export const zonasAmenaza = pgTable("zonas_amenaza", {
  idZona: text("id_zona").primaryKey(),
  nombreZona: text("nombre_zona").notNull(),
  tipoAmenaza: text("tipo_amenaza").notNull(),
  fuente: text("fuente"),
  localidad: text("localidad").notNull(),
  barriosJson: jsonb("barrios_json").$type<string[]>().notNull().default([]),
  umbralLluviaMmH: integer("umbral_lluvia_mm_h"),
  geojsonFeatures: jsonb("geojson_features").$type<unknown[]>().notNull().default([]),
});

export const inmuebles = pgTable("inmuebles", {
  idInmueble: text("id_inmueble").primaryKey(),
  codigoPredial: text("codigo_predial"),
  direccionAprox: text("direccion_aprox").notNull(),
  barrio: text("barrio").notNull(),
  localidad: text("localidad").notNull(),
  latitud: doublePrecision("latitud").notNull(),
  longitud: doublePrecision("longitud").notNull(),
  idZona: text("id_zona")
    .notNull()
    .references(() => zonasAmenaza.idZona),
  tipoAmenaza: text("tipo_amenaza").notNull(),
  fuenteAmenaza: text("fuente_amenaza"),
  nivelAmenaza: text("nivel_amenaza").notNull(),
  distanciaCauceM: integer("distancia_cauce_m"),
  distanciaVegetacionM: integer("distancia_vegetacion_m"),
  pendienteTerrenoPct: doublePrecision("pendiente_terreno_pct"),
  uso: text("uso").notNull(),
  estrato: integer("estrato"),
  tipoOcupacion: text("tipo_ocupacion").notNull(),
  materialPredominante: text("material_predominante").notNull(),
  numPisos: integer("num_pisos").notNull().default(1),
  anioConstruccionAprox: integer("anio_construccion_aprox"),
  estadoEstructural: text("estado_estructural").notNull(),
  areaConstruidaM2: integer("area_construida_m2").notNull().default(40),
  tieneAlcantarillado: boolean("tiene_alcantarillado").notNull().default(false),
  tieneMuroContencion: boolean("tiene_muro_contencion").notNull().default(false),
  eventosPrevios: integer("eventos_previos").notNull().default(0),
  fechaUltimoEvento: text("fecha_ultimo_evento"),
  numHogares: integer("num_hogares").notNull().default(1),
  numPersonas: integer("num_personas").notNull().default(0),
  menores5: integer("menores_5").notNull().default(0),
  adultosMayores: integer("adultos_mayores").notNull().default(0),
  personasDiscapacidad: integer("personas_discapacidad").notNull().default(0),
  avaluoCatastralCop: bigint("avaluo_catastral_cop", { mode: "number" }),
  fechaUltimaVisita: text("fecha_ultima_visita"),
  sinVisitaTecnica: boolean("sin_visita_tecnica").notNull().default(false),
  imputacionesJson: jsonb("imputaciones_json")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  scoreAmenaza: doublePrecision("score_amenaza").notNull().default(0),
  vulnFisica: doublePrecision("vuln_fisica").notNull().default(0),
  vulnSocial: doublePrecision("vuln_social").notNull().default(0),
  exposicionFactor: doublePrecision("exposicion_factor").notNull().default(1),
  puntajeRiesgo: integer("puntaje_riesgo").notNull().default(0),
  nivelRiesgo: text("nivel_riesgo").notNull().default("BAJO"),
  medidaRecomendada: text("medida_recomendada").notNull().default("COMUNICAR"),
  posicionPriorizacion: integer("posicion_priorizacion").notNull().default(0),
  factoresExplicativosJson: jsonb("factores_explicativos_json")
    .$type<Array<{ factor: string; componente: string; impacto: string }>>()
    .notNull()
    .default([]),
  geometryGeojson: jsonb("geometry_geojson").$type<unknown>(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const hogares = pgTable("hogares", {
  idHogar: text("id_hogar").primaryKey(),
  idInmueble: text("id_inmueble")
    .notNull()
    .references(() => inmuebles.idInmueble, { onDelete: "cascade" }),
  numPersonas: integer("num_personas").notNull().default(0),
  menores5: integer("menores_5").notNull().default(0),
  adultosMayores: integer("adultos_mayores").notNull().default(0),
  personasDiscapacidad: integer("personas_discapacidad").notNull().default(0),
  jefeHogarSexo: text("jefe_hogar_sexo"),
  jefeHogarRangoEdad: text("jefe_hogar_rango_edad"),
  grupoSisben: text("grupo_sisben"),
  tenencia: text("tenencia"),
  canalContactoPreferido: text("canal_contacto_preferido"),
  telefonoEnmascarado: text("telefono_enmascarado"),
  aceptaNotificaciones: boolean("acepta_notificaciones").notNull().default(false),
  fichaCodigo: text("ficha_codigo").notNull(),
});

export const eventosHistoricos = pgTable("eventos_historicos", {
  idEvento: text("id_evento").primaryKey(),
  fecha: text("fecha").notNull(),
  tipoEvento: text("tipo_evento").notNull(),
  idZona: text("id_zona").notNull(),
  barrio: text("barrio").notNull(),
  latitud: doublePrecision("latitud").notNull(),
  longitud: doublePrecision("longitud").notNull(),
  lluviaMm24h: doublePrecision("lluvia_mm_24h").notNull().default(0),
  viviendasAfectadas: integer("viviendas_afectadas").notNull().default(0),
  viviendasDestruidas: integer("viviendas_destruidas").notNull().default(0),
  personasAfectadas: integer("personas_afectadas").notNull().default(0),
  personasHeridas: integer("personas_heridas").notNull().default(0),
  atendidoPor: text("atendido_por"),
});

export const estacionesLluvia = pgTable("estaciones_lluvia", {
  idEstacion: text("id_estacion").primaryKey(),
  nombre: text("nombre").notNull(),
  latitud: doublePrecision("latitud").notNull(),
  longitud: doublePrecision("longitud").notNull(),
  zonasCubiertasJson: jsonb("zonas_cubiertas_json")
    .$type<string[]>()
    .notNull()
    .default([]),
});

export const lluviaHoraria = pgTable("lluvia_horaria", {
  id: serial("id").primaryKey(),
  idEstacion: text("id_estacion")
    .notNull()
    .references(() => estacionesLluvia.idEstacion),
  fechaHora: text("fecha_hora").notNull(),
  lluviaMm: doublePrecision("lluvia_mm").notNull(),
});

export const costosReferencia = pgTable("costos_referencia", {
  id: serial("id").primaryKey(),
  intervencion: text("intervencion").notNull(),
  unidad: text("unidad").notNull(),
  costoReferenciaCop: bigint("costo_referencia_cop", { mode: "number" }).notNull(),
});

export const visitasCampo = pgTable("visitas_campo", {
  id: serial("id").primaryKey(),
  idInmueble: text("id_inmueble")
    .notNull()
    .references(() => inmuebles.idInmueble, { onDelete: "cascade" }),
  funcionarioUserId: text("funcionario_user_id")
    .notNull()
    .references(() => user.id),
  estadoEstructuralReportado: text("estado_estructural_reportado").notNull(),
  estadoAnterior: text('estado_anterior'),
  esObraNueva2026: boolean("es_obra_nueva_2026").notNull().default(false),
  observaciones: text("observaciones"),
  latitudCampo: doublePrecision("latitud_campo"),
  longitudCampo: doublePrecision("longitud_campo"),
  idempotencyKey: text("idempotency_key"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notificacionesLog = pgTable("notificaciones_log", {
  id: serial("id").primaryKey(),
  idZona: text("id_zona").notNull(),
  idInmueble: text("id_inmueble"),
  idHogar: text("id_hogar"),
  canal: text("canal").notNull(),
  destinatarioPrueba: text("destinatario_prueba"),
  mensaje: text("mensaje").notNull(),
  estado: text("estado").notNull(),
  provider: text("provider"),
  providerMessageId: text("provider_message_id"),
  idempotencyKey: text("idempotency_key"),
  errorDetalle: text("error_detalle"),
  expiresAt: timestamp("expires_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const dataQualityReports = pgTable("data_quality_reports", {
  id: serial("id").primaryKey(),
  reportJson: jsonb("report_json").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export { vigiaApplications, vigiaDevices, vigiaReports } from "./vigia-schema.js";
export { vigiaOperations } from './vigia-operations-schema.js';
export { publicIncidents } from './public-incidents-schema.js';
export { familiaAccounts, emergencyIncidents } from "./familia-schema.js";
