import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("vigías: alta por Gestión, login único, propiedad, firma, revisión y racha", {
  skip: !process.env.VIGIA_QA_DATABASE_URL,
}, async (t) => {
  process.env.DATABASE_URL = process.env.VIGIA_QA_DATABASE_URL;
  process.env.VIGIA_ENVIRONMENT = "demo";
  process.env.BETTER_AUTH_URL = "http://localhost:3001";
  const { createApp } = await import("../src/app.js");
  const { auth } = await import("../src/infrastructure/auth/auth.js");
  const { db, pool } = await import("../src/infrastructure/db/index.js");
  const { account, user, zonasAmenaza } = await import("../src/infrastructure/db/schema.js");
  t.after(() => pool.end());
  const app = createApp();
  const run = randomUUID();
  const managerId = randomUUID();
  const zoneId = "QA-" + run;
  const password = "qa-" + randomUUID();
  const managerEmail = `manager-${run}@example.test`;
  await db.insert(zonasAmenaza).values({ idZona: zoneId, nombreZona: "QA", tipoAmenaza: "inundacion", localidad: "QA" });
  await db.insert(user).values({ id: managerId, email: managerEmail, name: "QA Gestión", role: "gestor_riesgo" });
  await db.insert(account).values({
    id: randomUUID(), accountId: managerId, userId: managerId, providerId: "credential",
    password: await (await auth.$context).password.hash(password),
  });
  const origin = "http://localhost:3001";
  function call(path: string, method = "GET", data?: unknown, cookie?: string) {
    return app.request(origin + path, {
      method,
      headers: { "Content-Type": "application/json", Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function login(email: string) {
    const response = await call("/api/auth/sign-in/email", "POST", { email, password });
    assert.equal(response.status, 200, await response.clone().text());
    const cookie = response.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);
    return cookie;
  }
  const manager = await login(managerEmail);
  async function enroll(index: number) {
    const email = `vigia-${run}-${index}@example.test`;
    assert.equal((await call("/api/vigia/solicitudes", "POST", { email, participation: "conductor" })).status, 202);
    assert.equal((await call("/api/gestion/vigias/solicitudes")).status, 401);
    const queue = await call("/api/gestion/vigias/solicitudes", "GET", undefined, manager);
    assert.equal(queue.status, 200);
    const { items } = await queue.json() as { items: { email: string; id: string }[] };
    const application = items.find((row) => row.email === email);
    assert.ok(application);
    const decision = await call("/api/gestion/vigias/solicitudes/" + application.id, "PATCH", { decision: "approved" }, manager);
    assert.equal(decision.status, 200);
    const { token } = await decision.json() as { token: string };
    const registration = { token, name: "QA Vigía", password, role: "gestor_riesgo" };
    const created = await call("/api/vigia/alta", "POST", registration);
    assert.equal(created.status, 201, await created.clone().text());
    assert.equal((await call("/api/vigia/alta", "POST", registration)).status, 404);
    return login(email);
  }
  const ledgerDir = await mkdtemp(join(tmpdir(), "pulsobq-vigia-qa-"));
  t.after(() => rm(ledgerDir, { recursive: true, force: true }));
  process.env.PULSO_WDK_VIGIA_LEDGER_PATH = join(ledgerDir, "ledger.json");
  process.env.PULSO_WDK_VIGIA_DEMO = "1";
  process.env.PULSO_WDK_REWARD_USDT = "0.15";
  process.env.PULSO_WDK_MIN_CONFIDENCE = "0.8";
  const owner = await enroll(1);
  const other = await enroll(2);
  assert.equal((await call("/api/gestion/vigias/solicitudes", "GET", undefined, owner)).status, 403);
  const pairing = await call("/api/vigia/dispositivos", "POST", { name: "Cámara QA", zoneId }, owner);
  assert.equal(pairing.status, 201);
  const { code } = await pairing.json() as { code: string };
  const keys = generateKeyPairSync("ed25519");
  const publicKey = keys.publicKey.export({ type: "spki", format: "der" }).toString("base64url");
  const paired = await call("/api/vigia/dispositivos/vincular", "POST", { code, publicKey });
  assert.equal(paired.status, 200);
  const { deviceId } = await paired.json() as { deviceId: string };
  assert.equal((await call("/api/vigia/dispositivos/vincular", "POST", { code, publicKey })).status, 404);
  assert.equal((await call(`/api/vigia/dispositivos/${deviceId}`, "PATCH", { status: "paused" }, other)).status, 404);
  const occurredAt = new Date().toISOString();
  const event = {
    eventId: randomUUID(), version: 1, occurredAt, threatType: "inundacion",
    confidence: 0.9, modelVersion: "qa", sensorHash: "a".repeat(64),
    latitude: 10.96, longitude: -74.78,
  };
  function signedEvent(data: unknown, signedAs = deviceId, actualId = deviceId, signer = keys.privateKey) {
    const path = "/api/vigia/edge/eventos";
    const raw = JSON.stringify(data);
    const timestamp = Date.now().toString();
    const signature = sign(null, Buffer.from(`POST\n${path}\n${signedAs}\n${timestamp}\n${raw}`), signer).toString("base64url");
    return app.request(origin + path, { method: "POST", body: raw, headers: {
      "Content-Type": "application/json", "X-Device-Id": actualId,
      "X-Device-Timestamp": timestamp, "X-Device-Signature": signature,
    } });
  }
  assert.equal((await signedEvent(event, randomUUID())).status, 401);
  const received = await signedEvent(event);
  assert.equal(received.status, 201, await received.clone().text());
  assert.equal((await signedEvent(event)).status, 200);
  assert.equal((await signedEvent({ ...event, confidence: 0.95 })).status, 409);
  const manual = { version: 1, eventId: randomUUID(), threatType: "inundacion", zoneId };
  assert.equal((await call("/api/vigia/reportes", "POST", manual, owner)).status, 201);
  for (const id of [event.eventId, manual.eventId]) {
    assert.equal((await call(`/api/gestion/vigias/reportes/${id}`, "PATCH", { status: "confirmed" }, manager)).status, 200);
  }
  const secondPairing = await call("/api/vigia/dispositivos", "POST", { name: "Segunda perspectiva QA", zoneId }, other);
  const keys2 = generateKeyPairSync("ed25519");
  const secondPaired = await call("/api/vigia/dispositivos/vincular", "POST", {
    code: (await secondPairing.json() as { code: string }).code,
    publicKey: keys2.publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
  });
  const secondId = (await secondPaired.json() as { deviceId: string }).deviceId;
  const secondEvent = { ...event, eventId: randomUUID(), sensorHash: "b".repeat(64) };
  assert.equal((await signedEvent(secondEvent, secondId, secondId, keys2.privateKey)).status, 201);
  process.env.VIGIA_DEMO_WALLETS = JSON.stringify({
    [deviceId]: "0x0000000000000000000000000000000000000021",
    [secondId]: "0x0000000000000000000000000000000000000022",
  });
  const { drainVigiaWdk } = await import("../src/application/vigia/wdk-outbox.js");
  assert.equal(await drainVigiaWdk(), 2);
  assert.equal(await drainVigiaWdk(), 0);
  const dashboard = await call("/api/vigia/dashboard", "GET", undefined, owner);
  assert.equal(dashboard.status, 200, await dashboard.clone().text());
  const view = await dashboard.json() as { reports: unknown[]; streak: number; activeCameras: number; rewards: { pending: number; paid: number } };
  assert.equal(view.reports.length, 2);
  assert.equal(view.streak, 1);
  assert.equal(view.activeCameras, 1);
  assert.equal(view.rewards.pending, 0.15);
  assert.equal(view.rewards.paid, 0);
  const otherDashboard = await call("/api/vigia/dashboard", "GET", undefined, other);
  assert.equal(otherDashboard.status, 200);
  assert.equal((await otherDashboard.json() as { reports: unknown[] }).reports.length, 1);
  assert.equal((await call(`/api/vigia/dispositivos/${deviceId}`, "PATCH", { status: "revoked" }, owner)).status, 200);
  assert.equal((await signedEvent({ ...event, eventId: randomUUID() })).status, 401);
});
