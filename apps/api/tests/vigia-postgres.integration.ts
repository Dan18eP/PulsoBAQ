import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { auth } from "../src/infrastructure/auth/auth.js";
import { createApp } from "../src/app.js";
import { db, pool } from "../src/infrastructure/db/index.js";
import { user, zonasAmenaza } from "../src/infrastructure/db/schema.js";
import { eq } from "drizzle-orm";

const app = createApp();
const password = "local-qa-password-only-2026";
const origin = "http://localhost:5173";
const zoneId = "QA-" + randomUUID();
const call = (method: string, path: string, data?: object, cookie?: string) => app.request(origin + path, {
  method, headers: { origin, ...(cookie ? { cookie } : {}), ...(data ? { "content-type": "application/json" } : {}) },
  body: data ? JSON.stringify(data) : undefined,
});

async function login(email: string) {
  const res = await call("POST", "/api/auth/sign-in/email", { email, password });
  assert.equal(res.status, 200, "Inicio de sesión");
  const cookie = res.headers.getSetCookie()[0]?.split(";")[0];
  assert.ok(cookie);
  return cookie;
}

try {
  assert.equal(process.env.VIGIA_ENVIRONMENT, "demo");
  assert.equal(new URL(process.env.DATABASE_URL!).pathname, "/vigia_qa", "Usar solo la base desechable");
  await db.insert(zonasAmenaza).values({ idZona: zoneId, nombreZona: "Vigías QA", tipoAmenaza: "inundacion", localidad: "QA" });
  const managerEmail = randomUUID() + "@test.invalid";
  await auth.api.signUpEmail({ body: { email: managerEmail, password, name: "Gestión QA" } });
  await db.update(user).set({ role: "gestor_riesgo" }).where(eq(user.email, managerEmail));
  const manager = await login(managerEmail);
  const base = "/api/vigia";
  const manage = "/api/gestion/vigias";

  async function enroll() {
    const email = randomUUID() + "@test.invalid";
    assert.equal((await call("POST", base + "/solicitudes", { email, participation: "conductor" })).status, 202);
    const inbox = await call("GET", manage + "/solicitudes", undefined, manager);
    const item = (await inbox.json()).items.find((row: { email: string }) => row.email === email);
    const result = await call("PATCH", manage + "/solicitudes/" + item.id, { decision: "approved" }, manager);
    assert.equal(result.status, 200);
    const { token } = await result.json();
    const data = { token, name: "Colaborador QA", password };
    assert.equal((await call("POST", base + "/alta", data)).status, 201);
    assert.equal((await call("POST", base + "/alta", data)).status, 404);
    return login(email);
  }

  const owner = await enroll();
  const other = await enroll();
  assert.equal((await call("GET", manage + "/solicitudes", undefined, owner)).status, 403);
  const device = await call("POST", base + "/dispositivos", { name: "Cámara QA", zoneId }, owner);
  assert.equal(device.status, 201);
  const { code, device: { id } } = await device.json();
  const key = generateKeyPairSync("ed25519");
  const pairing = { code, publicKey: key.publicKey.export({ type: "spki", format: "der" }).toString("base64url") };
  assert.equal((await call("POST", base + "/dispositivos/vincular", pairing)).status, 200);
  assert.equal((await call("POST", base + "/dispositivos/vincular", pairing)).status, 404);
  assert.equal((await call("PATCH", base + "/dispositivos/" + id, { status: "revoked" }, other)).status, 404);

  const path = base + "/edge/eventos";
  const data = { eventId: randomUUID(), version: 1, threatType: "inundacion", occurredAt: new Date().toISOString(),
    latitude: 10.9685, longitude: -74.7813, confidence: 0.85, modelVersion: "qa", sensorHash: "a".repeat(64) };
  async function send(payload: object, signer = key.privateKey) {
    const body = JSON.stringify(payload);
    const stamp = String(Date.now());
    const signature = sign(null, Buffer.from(["POST", path, id, stamp, body].join("\n")), signer).toString("base64url");
    return app.request(origin + path, { method: "POST", body, headers: { "content-type": "application/json",
      "x-device-id": id, "x-device-timestamp": stamp, "x-device-signature": signature } });
  }
  assert.equal((await send(data, generateKeyPairSync("ed25519").privateKey)).status, 401);
  assert.equal((await send(data)).status, 201);
  assert.equal((await send(data)).status, 200);
  assert.equal((await send({ ...data, confidence: 0.91 })).status, 409);
  assert.equal((await call("PATCH", manage + "/reportes/" + data.eventId, { status: "confirmed" }, manager)).status, 200);
  const fieldEmail = randomUUID() + "@test.invalid";
  await auth.api.signUpEmail({ body: { email: fieldEmail, password, name: "Campo QA" } });
  const field = await login(fieldEmail);
  const [official] = await db.select({ id: user.id }).from(user).where(eq(user.email, fieldEmail));
  const operation = manage + "/reportes/" + data.eventId + "/operacion";
  assert.equal((await call("POST", operation, { action: "assign", officialId: official.id }, owner)).status, 403);
  assert.equal((await call("POST", operation, { action: "assign", officialId: official.id }, manager)).status, 200);
  const tasks = await call("GET", "/api/campo/vigias", undefined, field);
  assert.equal(tasks.status, 200);
  assert.ok((await tasks.json()).items.some((task: { reportId: string }) => task.reportId === data.eventId));
  const task = "/api/campo/vigias/" + data.eventId;
  assert.equal((await call("PATCH", task, { verification: "Arroyo verificado" }, field)).status, 200);
  assert.equal((await call("PATCH", task, { verification: "Intento duplicado" }, field)).status, 404);
  const dash = await call("GET", base + "/dashboard", undefined, owner);
  assert.equal(dash.status, 200);
  assert.equal((await dash.json()).streak, 1);
  assert.equal((await call("PATCH", base + "/dispositivos/" + id, { status: "revoked" }, owner)).status, 200);
  assert.equal((await send(data)).status, 401);
  console.log("Alta, login común, RBAC cruzado, firma, idempotencia, racha, asignación a Campo y revocación verificados en PostgreSQL.");
} finally {
  await pool.end();
}
