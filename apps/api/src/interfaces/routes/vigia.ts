import { createHash, createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";
import { and, desc, eq, gt, gte, isNull, ne, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import {
  buildTwoLayerIncentiveSummary,
  evaluateApplicantPriority,
  findNearestFireStation,
} from "../../application/vigia/eligibility.js";
import { env } from "../../infrastructure/config/env.js";
import { auth } from "../../infrastructure/auth/auth.js";
import { requireRole, type AppVariables } from "../../infrastructure/auth/middleware.js";
import { db } from "../../infrastructure/db/index.js";
import {
  user,
  account,
  zonasAmenaza,
  inmuebles,
  emergencyIncidents,
  vigiaApplications,
  vigiaDevices,
  vigiaReports,
} from "../../infrastructure/db/schema.js";
import { createFzapAdapter } from "../../infrastructure/messaging/fzapAdapter.js";
import { createTelegramNotifier } from "../../infrastructure/messaging/telegramNotify.js";

import { latestVigiaAlert } from "./vigia-operations.js";

export const vigiaEnvironment = process.env.VIGIA_ENVIRONMENT === "demo" ? "demo" : "production";
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type RequestContext = Context<{ Variables: AppVariables }>;
type Device = typeof vigiaDevices.$inferSelect;
type Report = typeof vigiaReports.$inferSelect;
const contributor = requireRole("colaborador_vigia");
const manager = requireRole("gestor_riesgo");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(24).toString("base64url");
const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });

function fail(status: 400 | 401 | 403 | 404 | 409, message: string): never {
  throw new HTTPException(status, { message });
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "JSON inválido.");
  return value as Record<string, unknown>;
}

function parse(raw: Buffer): Record<string, unknown> {
  try { return object(JSON.parse(raw.toString("utf8"))); }
  catch { return fail(400, "JSON inválido."); }
}

async function body(c: RequestContext) {
  return parse(Buffer.from(await c.req.arrayBuffer()));
}

function string(value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim() || value.length > max) fail(400, "Texto inválido.");
  return value.trim();
}

function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== "string" || !choices.includes(value as T)) fail(400, "Valor fuera del contrato.");
  return value as T;
}

function number(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) fail(400, "Número fuera del contrato.");
  return value;
}

function eventFields(input: Record<string, unknown>) {
  const id = string(input.eventId, 36).toLowerCase();
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) || input.version !== 1) fail(400, "ID o versión de evento inválidos.");
  const latitude = input.latitude === undefined ? null : number(input.latitude, -90, 90);
  const longitude = input.longitude === undefined ? null : number(input.longitude, -180, 180);
  if ((latitude === null) !== (longitude === null)) fail(400, "Envía ambas coordenadas.");
  return {
    id, version: 1,
    threatType: choice(input.threatType, ["inundacion", "deslizamiento", "incendio"] as const),
    latitude, longitude,
  };
}

async function resolveZone(zoneValue: unknown, latitude: number | null, longitude: number | null) {
  const zoneId = zoneValue === undefined ? null : string(zoneValue, 100);
  if (zoneId) {
    const [zone] = await db.select({ id: zonasAmenaza.idZona }).from(zonasAmenaza).where(eq(zonasAmenaza.idZona, zoneId));
    if (!zone) fail(400, "Zona desconocida.");
    return zone.id;
  }
  if (latitude === null || longitude === null) fail(400, "Selecciona una zona o un punto.");
  const nearest = await db.execute<{ id: string }>(sql`
    select z.id_zona as id from zonas_amenaza z
    join inmuebles i on i.id_zona = z.id_zona
    where abs(i.latitud - ${latitude}) < 0.01 and abs(i.longitud - ${longitude}) < 0.01
    order by (i.latitud - ${latitude})^2 + (i.longitud - ${longitude})^2, z.id_zona limit 1
  `);
  if (!nearest.rows[0]) fail(400, "El punto no tiene una zona cercana. Selecciona una zona.");
  return nearest.rows[0].id;
}

function deviceView(device: Device) {
  const { codeHash, expiresAt, publicKey, ownerId, ...view } = device;
  return view;
}

function reportView(report: Report) {
  const { requestHash, ownerId, reviewedBy, environment, ledgerState, ledgerRetryAt, ...view } = report;
  return { ...view, eventId: report.id };
}

function publicKey(value: string) {
  try {
    const bytes = Buffer.from(value, "base64url");
    if (bytes.toString("base64url") !== value) fail(400, "Clave pública inválida.");
    const key = createPublicKey({ key: bytes, format: "der", type: "spki" });
    if (key.asymmetricKeyType === "ed25519") return key;
  } catch {
    fail(400, "Clave pública inválida.");
  }
  return fail(400, "Se requiere Ed25519.");
}

async function signedDevice(c: RequestContext, work: (tx: Transaction, device: Device, input: Record<string, unknown>) => Promise<Response>) {
  const raw = Buffer.from(await c.req.arrayBuffer());
  const id = c.req.header("X-Device-Id") ?? "";
  const timestamp = c.req.header("X-Device-Timestamp") ?? "";
  const signature = c.req.header("X-Device-Signature") ?? "";
  const stampedAt = Number(timestamp);
  if (id.length !== 36 || !/^\d{13}$/.test(timestamp) || Math.abs(Date.now() - stampedAt) > 300_000 || !/^[\w-]{86}$/.test(signature)) fail(401, "Firma o fecha inválida.");
  return db.transaction(async (tx) => {
    const [device] = await tx.select().from(vigiaDevices).where(and(
      eq(vigiaDevices.id, id), eq(vigiaDevices.environment, vigiaEnvironment),
    )).for("update");
    if (!device?.publicKey || device.status !== "active") fail(401, "Dispositivo inactivo o desconocido.");
    const prefix = Buffer.from(`POST\n${c.req.path}\n${id}\n${timestamp}\n`);
    if (!verify(null, Buffer.concat([prefix, raw]), publicKey(device.publicKey), Buffer.from(signature, "base64url"))) fail(401, "Firma inválida.");
    if (!device.lastSeenAt || device.lastSeenAt.getTime() < stampedAt) {
      await tx.update(vigiaDevices).set({ lastSeenAt: new Date(stampedAt) }).where(eq(vigiaDevices.id, id));
    }
    return work(tx, device, parse(raw));
  });
}

async function insertReportRecord(connection: Transaction | typeof db, data: typeof vigiaReports.$inferInsert) {
  const [inserted] = await connection.insert(vigiaReports).values(data).onConflictDoNothing().returning();
  if (inserted) return { status: 201 as const, report: inserted, created: true };
  const [existing] = await connection.select().from(vigiaReports).where(eq(vigiaReports.id, data.id));
  if (!existing || existing.environment !== data.environment || existing.ownerId !== data.ownerId ||
      existing.deviceId !== (data.deviceId ?? null) || existing.requestHash !== data.requestHash) fail(409, "ID de evento en uso.");
  return { status: 200 as const, report: existing, created: false };
}

async function maybeEscalateVigiaReport(report: Report) {
  try {
    const windowStart = new Date(report.occurredAt.getTime() - 15 * 60_000);
    const [[zoneStats], peers] = await Promise.all([
      db.select({
        criticalCount: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'CRITICO')::int`,
        avgLat: sql<number | null>`avg(${inmuebles.latitud})`,
        avgLon: sql<number | null>`avg(${inmuebles.longitud})`,
        barrio: sql<string | null>`min(${inmuebles.barrio})`,
      }).from(inmuebles).where(eq(inmuebles.idZona, report.zoneId)),
      db.select({
        id: vigiaReports.id,
        origin: vigiaReports.origin,
        threatType: vigiaReports.threatType,
      }).from(vigiaReports).where(and(
        eq(vigiaReports.zoneId, report.zoneId),
        eq(vigiaReports.environment, report.environment),
        ne(vigiaReports.status, "dismissed"),
        ne(vigiaReports.ownerId, report.ownerId),
        gte(vigiaReports.occurredAt, windowStart),
      )).limit(10),
    ]);

    const criticalCount = zoneStats?.criticalCount ?? 0;
    const isEdge = report.origin === "edge";
    const hasEdgePeer = peers.some((peer) => peer.origin === "edge");
    const corroborated = isEdge ? peers.length > 0 : hasEdgePeer;
    const shouldEscalate = isEdge
      ? report.threatType === "incendio" || (criticalCount > 0 && corroborated)
      : hasEdgePeer && (report.threatType === "incendio" || criticalCount > 0);
    if (!shouldEscalate) return;

    const latitude = report.latitude ?? zoneStats?.avgLat ?? 10.9685;
    const longitude = report.longitude ?? zoneStats?.avgLon ?? -74.7813;
    const nearestStation = await findNearestFireStation(latitude, longitude);

    let priorityScore = report.threatType === "incendio" ? 80 : 70;
    if (corroborated) priorityScore += 12;
    if (criticalCount > 0) priorityScore += Math.min(10, criticalCount * 2);
    priorityScore = Math.min(100, priorityScore);
    const priorityLevel = priorityScore >= 80 ? "CRITICO" : "ALTO";

    const priorityFactors: string[] = [
      isEdge ? "Deteccion comercio/edge" : "Corroboracion de reporte comercio/edge",
    ];
    if (report.threatType === "incendio") priorityFactors.push("Alerta de incendio con atencion prioritaria");
    if (corroborated) priorityFactors.push("Corroborado por multiples titulares en ventana de 15 min");
    if (criticalCount > 0) priorityFactors.push(`Zona con ${criticalCount} inmuebles en riesgo critico`);

    const alertMessage =
      `PulsoBQ Alerta Vigia: ${report.threatType} en zona ${report.zoneId}` +
      `${corroborated ? " (corroborado)" : ""}.` +
      `${nearestStation ? ` Bomberos cercanos: ${nearestStation.nombre} (${nearestStation.distancia_km} km).` : ""}`;

    const [fzapRes, tgRes] = await Promise.allSettled([
      createFzapAdapter().sendTestAlert(alertMessage),
      createTelegramNotifier().sendTestAlert(alertMessage),
    ]);

    let dispatchChannel: string | null = null;
    let dispatchMessageId: string | null = null;
    if (fzapRes.status === "fulfilled" && fzapRes.value.status === "accepted") {
      dispatchChannel = "whatsapp";
      dispatchMessageId = fzapRes.value.messageId;
    } else if (tgRes.status === "fulfilled" && tgRes.value.status === "accepted") {
      dispatchChannel = "telegram";
      dispatchMessageId = tgRes.value.messageId;
    }

    await db.insert(emergencyIncidents).values({
      id: `vigia-${report.id}`,
      threatType: report.threatType,
      source: "comercio_edge",
      fichaCodigo: null,
      idInmueble: null,
      idZona: report.zoneId,
      barrio: zoneStats?.barrio ?? null,
      latitude,
      longitude,
      priorityScore,
      priorityLevel,
      priorityFactorsJson: priorityFactors,
      householdSnapshotJson: null,
      nearestFireStationJson: nearestStation,
      corroborated,
      status: "open",
      dispatchChannel,
      dispatchMessageId,
    }).onConflictDoNothing();
  } catch (error) {
    console.warn("[vigia] Escalamiento automatico omitido:", (error as Error).name);
  }
}

export function createVigiaRoutes() {
  const app = new Hono<{ Variables: AppVariables }>();
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error("[vigia]", error.name);
    return c.json({ error: "No se pudo completar la operación." }, 500);
  });
  const rejectForeignOrigin = async (c: RequestContext, next: () => Promise<void>) => {
    const origin = c.req.header("origin");
    if (origin && c.req.method !== "GET" && !env.trustedOrigins.includes(origin)) {
      return c.json({ error: "Origen no autorizado." }, 403);
    }
    await next();
  };
  app.use("/api/vigia/*", bodyLimit({ maxSize: 8_192 }), rejectForeignOrigin);
  app.use("/api/gestion/vigias/*", bodyLimit({ maxSize: 8_192 }), rejectForeignOrigin);


  app.post("/api/vigia/solicitudes", async (c) => {
    const input = await body(c);
    const email = string(input.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Correo inválido.");
    const participation = choice(input.participation, ["ciudadano", "conductor", "comercio_cctv"] as const);

    let zoneId: string | null = null;
    if (input.zoneId !== undefined && input.zoneId !== null && !(typeof input.zoneId === "string" && !input.zoneId.trim())) {
      zoneId = string(input.zoneId, 100);
      const [zone] = await db.select({ id: zonasAmenaza.idZona }).from(zonasAmenaza).where(eq(zonasAmenaza.idZona, zoneId));
      if (!zone) fail(400, "Zona desconocida.");
    }

    let canCollaborate24h = false;
    if (input.canCollaborate24h !== undefined) {
      if (typeof input.canCollaborate24h !== "boolean") fail(400, "Disponibilidad 24h inválida.");
      canCollaborate24h = input.canCollaborate24h;
    }

    let zoneCriticalCount = 0;
    let zoneHighCount = 0;
    if (zoneId) {
      const [counts] = await db.select({
        critical: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'CRITICO')::int`,
        high: sql<number>`count(*) filter (where ${inmuebles.nivelRiesgo} = 'ALTO')::int`,
      }).from(inmuebles).where(eq(inmuebles.idZona, zoneId));
      zoneCriticalCount = counts?.critical ?? 0;
      zoneHighCount = counts?.high ?? 0;
    }

    const priority = evaluateApplicantPriority({
      participation,
      zoneId,
      zoneCriticalCount,
      zoneHighCount,
      canCollaborate24h,
    });

    await db.insert(vigiaApplications).values({
      id: randomUUID(),
      email,
      participation,
      zoneId,
      canCollaborate24h,
      priorityScore: priority.priorityScore,
      priorityTier: priority.priorityTier,
      priorityRationale: priority.priorityRationale,
    }).onConflictDoNothing();
    return c.json({
      status: "received",
      priorityScore: priority.priorityScore,
      priorityTier: priority.priorityTier,
    }, 202);
  });

  app.get("/api/gestion/vigias/solicitudes", manager, async (c) => {
    const rows = await db
      .select()
      .from(vigiaApplications)
      .orderBy(desc(vigiaApplications.priorityScore), desc(vigiaApplications.createdAt))
      .limit(100);
    return c.json({ items: rows.map(({ tokenHash, userId, ...row }) => ({ ...row, enrolled: userId !== null })) });
  });

  app.patch("/api/gestion/vigias/solicitudes/:id", manager, async (c) => {
    const decision = choice((await body(c)).decision, ["approved", "rejected"] as const);
    const token = decision === "approved" ? secret() : null;
    const expiresAt = token ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;
    const [request] = await db.update(vigiaApplications)
      .set({ status: decision, tokenHash: token ? hash(token) : null, expiresAt, decidedAt: new Date(), decidedBy: c.get("user").id })
      .where(and(eq(vigiaApplications.id, string(c.req.param("id"), 36)), isNull(vigiaApplications.userId))).returning({ id: vigiaApplications.id });
    if (!request) fail(404, "Solicitud pendiente de alta no encontrada.");
    c.header("Cache-Control", "no-store");
    return c.json({ id: request.id, status: decision, token, expiresAt });
  });

  app.post("/api/vigia/alta", async (c) => {
    const input = await body(c);
    const tokenHash = hash(string(input.token, 64));
    const name = string(input.name, 100);
    const password = input.password;
    if (typeof password !== "string" || password.length < 12 || password.length > 128) fail(400, "Usa entre 12 y 128 caracteres para la contraseña.");
    const available = and(eq(vigiaApplications.tokenHash, tokenHash), eq(vigiaApplications.status, "approved"), gt(vigiaApplications.expiresAt, new Date()), isNull(vigiaApplications.userId));
    const [application] = await db.select({ id: vigiaApplications.id }).from(vigiaApplications).where(available);
    if (!application) fail(404, "Enlace inválido o vencido.");
    const passwordHash = await (await auth.$context).password.hash(password);
    await db.transaction(async (tx) => {
      const [approved] = await tx.select().from(vigiaApplications).where(and(available, gt(vigiaApplications.expiresAt, new Date()))).for("update");
      if (!approved) fail(404, "Enlace inválido o vencido.");
      if ((await tx.select({ id: user.id }).from(user).where(sql`lower(${user.email}) = ${approved.email}`).limit(1)).length) fail(409, "El correo ya tiene una cuenta.");
      const id = randomUUID();
      const [created] = await tx.insert(user).values({ id, email: approved.email, name, role: "colaborador_vigia" }).onConflictDoNothing().returning({ id: user.id });
      if (!created) fail(409, "El correo ya tiene una cuenta.");
      await tx.insert(account).values({ id: randomUUID(), userId: id, accountId: id, providerId: "credential", password: passwordHash });
      await tx.update(vigiaApplications).set({ userId: id, tokenHash: null, expiresAt: null }).where(eq(vigiaApplications.id, approved.id));
    });
    return c.json({ status: "registered" }, 201);
  });

  const ownedDevices = (owner: string) => and(eq(vigiaDevices.ownerId, owner), eq(vigiaDevices.environment, vigiaEnvironment));
  const ownedReports = (owner: string) => and(eq(vigiaReports.ownerId, owner), eq(vigiaReports.environment, vigiaEnvironment));
  const listDevices = (owner: string) => db.select().from(vigiaDevices).where(ownedDevices(owner)).orderBy(vigiaDevices.name);
  const listReports = (owner: string) => db.select().from(vigiaReports).where(ownedReports(owner)).orderBy(desc(vigiaReports.createdAt)).limit(100);

  app.get("/api/vigia/dispositivos", contributor, async (c) => c.json({ items: (await listDevices(c.get("user").id)).map(deviceView) }));
  app.get("/api/vigia/reportes", contributor, async (c) => c.json({ items: (await listReports(c.get("user").id)).map(reportView) }));
  app.post("/api/vigia/dispositivos", contributor, async (c) => {
    const input = await body(c);
    const code = secret();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const [device] = await db.insert(vigiaDevices).values({
      id: randomUUID(), ownerId: c.get("user").id, environment: vigiaEnvironment,
      name: string(input.name, 80), zoneId: await resolveZone(input.zoneId, null, null), codeHash: hash(code), expiresAt,
    }).returning();
    c.header("Cache-Control", "no-store");
    return c.json({ device: deviceView(device), code, expiresAt }, 201);
  });

  app.post("/api/vigia/dispositivos/vincular", async (c) => {
    const input = await body(c);
    const key = string(input.publicKey, 80);
    publicKey(key);
    const [device] = await db.update(vigiaDevices)
      .set({ publicKey: key, codeHash: null, expiresAt: null, status: "active" })
      .where(and(eq(vigiaDevices.environment, vigiaEnvironment), eq(vigiaDevices.codeHash, hash(string(input.code, 64))),
        eq(vigiaDevices.status, "pending"), gt(vigiaDevices.expiresAt, new Date()),
        sql`not exists (select 1 from vigia_devices d where d.public_key = ${key})`))
      .returning({ id: vigiaDevices.id })
      .catch((error: unknown) => {
        if ((error as { cause?: { code?: string } }).cause?.code === "23505") fail(409, "Clave ya vinculada.");
        throw error;
      });
    if (!device) fail(404, "Código vencido, inválido o clave ya vinculada.");
    return c.json({ deviceId: device.id });
  });

  app.post("/api/vigia/dispositivos/:id/codigo", contributor, async (c) => {
    const code = secret();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const [device] = await db.update(vigiaDevices).set({
      codeHash: hash(code), expiresAt, status: "pending", publicKey: null, lastSeenAt: null,
    }).where(and(ownedDevices(c.get("user").id), eq(vigiaDevices.id, string(c.req.param("id"), 36)), sql`${vigiaDevices.status} <> 'revoked'`)).returning();
    if (!device) fail(404, "Dispositivo no disponible.");
    c.header("Cache-Control", "no-store");
    return c.json({ device: deviceView(device), code, expiresAt });
  });

  app.patch("/api/vigia/dispositivos/:id", contributor, async (c) => {
    const status = choice((await body(c)).status, ["active", "paused", "revoked"] as const);
    const [device] = await db.update(vigiaDevices).set({
      status,
      ...(status === "revoked" ? { publicKey: null, codeHash: null, expiresAt: null } : {}),
    }).where(and(ownedDevices(c.get("user").id), eq(vigiaDevices.id, string(c.req.param("id"), 36)),
      sql`${vigiaDevices.status} <> 'revoked'`, status === "revoked" ? undefined : sql`${vigiaDevices.publicKey} is not null`)).returning();
    if (!device) fail(404, "Dispositivo no disponible.");
    return c.json({ device: deviceView(device) });
  });

  app.post("/api/vigia/reportes", contributor, async (c) => {
    const input = await body(c);
    const fields = eventFields(input);
    const zoneId = await resolveZone(input.zoneId, fields.latitude, fields.longitude);
    const description = input.description === undefined ? null : string(input.description, 500);
    const outcome = await insertReportRecord(db, {
      ...fields, description, zoneId, origin: "manual", occurredAt: new Date(),
      ownerId: c.get("user").id, environment: vigiaEnvironment, requestHash: hash(JSON.stringify({ ...fields, description, zoneId })),
    });
    if (outcome.created) {
      await maybeEscalateVigiaReport(outcome.report);
    }
    return c.json({ report: reportView(outcome.report) }, outcome.status);
  });

  app.post("/api/vigia/edge/heartbeat", (c) => signedDevice(c, async () => c.json({ ok: true })));
  app.post("/api/vigia/edge/eventos", async (c) => {
    let createdEdgeReport: Report | null = null;
    const response = await signedDevice(c, async (tx, device, input) => {
      const fields = eventFields(input);
      const occurredAt = new Date(string(input.occurredAt, 40));
      if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 300_000) fail(400, "Fecha de captura inválida.");
      const confidence = number(input.confidence, 0, 1);
      const modelVersion = string(input.modelVersion, 120);
      const sensorHash = string(input.sensorHash, 64).toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sensorHash)) fail(400, "Hash de captura inválido.");
      let exposureCount = null;
      if (input.exposureCount !== undefined) {
        const counts = object(input.exposureCount);
        exposureCount = { pedestrians: number(counts.pedestrians, 0, 1e6), vehicles: number(counts.vehicles, 0, 1e6) };
        if (!Object.values(exposureCount).every(Number.isInteger)) fail(400, "Conteos inválidos.");
      }
      const payload = { ...fields, occurredAt, confidence, modelVersion, sensorHash, exposureCount };
      const outcome = await insertReportRecord(tx, {
        ...payload, zoneId: device.zoneId, origin: "edge", deviceId: device.id,
        ownerId: device.ownerId, environment: vigiaEnvironment,
        ledgerState: vigiaEnvironment === "demo" ? "queued" : "ineligible", requestHash: hash(JSON.stringify(payload)),
      });
      if (outcome.created) {
        createdEdgeReport = outcome.report;
        if (!device.lastDetectionAt || occurredAt > device.lastDetectionAt) {
          await tx.update(vigiaDevices).set({ lastDetectionAt: occurredAt }).where(eq(vigiaDevices.id, device.id));
        }
      }
      return c.json({ report: reportView(outcome.report) }, outcome.status);
    });
    if (createdEdgeReport) {
      await maybeEscalateVigiaReport(createdEdgeReport);
    }
    return response;
  });

  app.get("/api/gestion/vigias/reportes", manager, async (c) => {
    const rows = await db.select().from(vigiaReports).where(eq(vigiaReports.environment, vigiaEnvironment)).orderBy(desc(vigiaReports.createdAt)).limit(100);
    return c.json({ items: rows.map(reportView) });
  });

  app.patch("/api/gestion/vigias/reportes/:id", manager, async (c) => {
    const status = choice((await body(c)).status, ["confirmed", "dismissed"] as const);
    const [report] = await db.update(vigiaReports).set({ status, reviewedBy: c.get("user").id, reviewedAt: new Date() })
      .where(and(eq(vigiaReports.id, string(c.req.param("id"), 36)), eq(vigiaReports.environment, vigiaEnvironment), eq(vigiaReports.status, "pending"))).returning();
    if (!report) fail(409, "El reporte ya se revisó o no está disponible.");
    return c.json({ report: reportView(report) });
  });

  app.get("/api/vigia/dashboard", contributor, async (c) => {
    const owner = c.get("user").id;
    const day = sql<string>`to_char(${vigiaReports.occurredAt} at time zone 'America/Bogota', 'YYYY-MM-DD')`;
    const [devices, reports, days] = await Promise.all([
      listDevices(owner),
      listReports(owner),
      db.selectDistinct({ day }).from(vigiaReports).where(and(ownedReports(owner), eq(vigiaReports.status, "confirmed"))).orderBy(desc(day)),
    ]);
    const contributionDays = days.map((row) => row.day);
    const contributed = new Set(contributionDays);
    const parts = Object.fromEntries(dateFormat.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    let cursor = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
    if (!contributed.has(new Date(cursor).toISOString().slice(0, 10))) cursor -= 86_400_000;
    let streak = 0;
    while (contributed.has(new Date(cursor).toISOString().slice(0, 10))) {
      streak++;
      cursor -= 86_400_000;
    }
    let demoRewards;
    if (vigiaEnvironment === "demo" && process.env.PULSO_WDK_VIGIA_DEMO === "1" && devices.length) {
      try {
        const { demoIncentives } = await import("../../infrastructure/wdk/vigia.js");
        demoRewards = await demoIncentives(devices.map(({ id }) => id));
      } catch (error) {
        console.warn("[vigia] Consulta de incentivos no disponible:", (error as Error).name);
      }
    }
    const activeDevicesCount = devices.filter((device) => device.status === "active").length;
    const corroboratedReportsCount = reports.filter((report) => report.status === "confirmed").length;
    const incentiveModel = buildTwoLayerIncentiveSummary({
      activeDevicesCount,
      streakDays: streak,
      contributionDaysCount: contributionDays.length,
      corroboratedReportsCount,
    });
    c.header("Cache-Control", "no-store");
    return c.json({
      devices: devices.map(deviceView), reports: reports.map(reportView), contributionDays, streak,
      activeCameras: devices.filter((device) => device.status === "active" && device.lastSeenAt && Date.now() - device.lastSeenAt.getTime() < 300_000).length,
      lastAlert: await latestVigiaAlert([...new Set([...devices, ...reports].map(({ zoneId }) => zoneId))]),
      incentiveModel,
      rewards: demoRewards ? {
        network: demoRewards.network, pending: demoRewards.pending, paid: demoRewards.paid,
        receipts: demoRewards.receipts.map((receipt) => ({
          batchId: receipt.batch_id, amount: String(receipt.amount), txHash: receipt.tx_hash,
        })),
      } : { pending: 0, paid: 0, receipts: [] },
    });
  });
  return app;
}
