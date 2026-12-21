import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import dotenv from "dotenv";
import { sql } from "drizzle-orm";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

import { createApp } from "../src/app.js";
import { db, pool } from "../src/infrastructure/db/index.js";
import { hogares } from "../src/infrastructure/db/schema.js";

test("E2E contra PostgreSQL poblado: 14 zonas, audit-quality, summary por zona/barrio y ficha exacta", async () => {
  const app = createApp();

  // 1. Verificar que PostgreSQL tenga datos sembrados por seed_postgres.py
  const [{ count: inmueblesCount }] = (
    await db.execute(sql`SELECT count(*)::int AS count FROM inmuebles`)
  ).rows as Array<{ count: number }>;
  assert.equal(inmueblesCount, 910);

  const signupRes = await app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(signupRes.status, 404);

  // 2. Obtener cookie real de sesion gestor_riesgo (seed-users)
  const email = process.env.SEED_GESTOR_EMAIL ?? "gestor@pulsobq.gov.co";
  const password = process.env.SEED_GESTOR_PASSWORD ?? "PulsoGestion2026!";

  const loginRes = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  const cookieHeader = loginRes.headers.get("set-cookie");
  assert.ok(cookieHeader, "Debe emitir cookie de sesion better-auth");
  const cookie = cookieHeader.split(";")[0];

  // 3. GET /api/gestion/zones/plan -> 14 zonas numeradas 1..14
  const planRes = await app.request("/api/gestion/zones/plan", {
    headers: { cookie },
  });
  assert.equal(planRes.status, 200);
  const planBody = (await planRes.json()) as {
    zones: Array<{ id_zona: string; orden_intervencion: number }>;
  };
  assert.equal(planBody.zones.length, 14);
  assert.deepEqual(
    planBody.zones.map((z) => z.orden_intervencion),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  );

  // 4. GET /api/gestion/audit-quality -> retorna el reporte cargado
  const auditRes = await app.request("/api/gestion/audit-quality", {
    headers: { cookie },
  });
  assert.equal(auditRes.status, 200);
  const auditBody = (await auditRes.json()) as {
    total_raw_inmuebles: number;
    clean_inmuebles: number;
  };
  assert.equal(auditBody.total_raw_inmuebles, 915);
  assert.equal(auditBody.clean_inmuebles, 910);

  // 5. GET /api/public/summary -> zonas y barrios agregados sin hogares ni coordenadas
  const summaryRes = await app.request("/api/public/summary");
  assert.equal(summaryRes.status, 200);
  const summaryBody = (await summaryRes.json()) as {
    totales: { zonas: number; barrios: number; inmuebles: number };
    zonas: Array<{ id_zona: string; total_inmuebles: number }>;
    barrios: Array<{ barrio: string; total_inmuebles: number }>;
  };
  assert.equal(summaryBody.totales.zonas, 14);
  assert.equal(summaryBody.totales.inmuebles, 910);
  assert.ok(summaryBody.barrios.length > 0);
  assert.equal(
    summaryBody.barrios.reduce((acc, b) => acc + b.total_inmuebles, 0),
    910,
  );
  const summaryText = JSON.stringify(summaryBody);
  assert.equal(summaryText.includes("latitud"), false);
  assert.equal(summaryText.includes("longitud"), false);
  assert.equal(summaryText.includes("ficha_codigo"), false);

  // 6. GET /api/public/ficha/:codigo con codigo real mixto (mayusculas + minusculas)
  const sampleHogares = await db
    .select({ fichaCodigo: hogares.fichaCodigo })
    .from(hogares)
    .limit(20);
  const mixed = sampleHogares.find(
    (h) =>
      h.fichaCodigo !== h.fichaCodigo.toUpperCase() &&
      h.fichaCodigo !== h.fichaCodigo.toLowerCase(),
  );
  assert.ok(mixed, "Debe existir ficha_codigo real con mayusculas y minusculas");

  const fichaOkRes = await app.request(
    `/api/public/ficha/${encodeURIComponent(mixed.fichaCodigo)}`,
  );
  assert.equal(fichaOkRes.status, 200);
  const fichaBody = (await fichaOkRes.json()) as Record<string, unknown>;
  assert.deepEqual(Object.keys(fichaBody).sort(), [
    "acepta_notificaciones",
    "canal_contacto_preferido",
    "que_hacer",
    "semaforo",
  ]);

  const fichaWrongCaseRes = await app.request(
    `/api/public/ficha/${encodeURIComponent(mixed.fichaCodigo.toUpperCase())}`,
  );
  assert.equal(fichaWrongCaseRes.status, 404);

  const preferencesPath = `/api/public/ficha/${encodeURIComponent(mixed.fichaCodigo)}/preferences`;
  const patchPreferences = (accepts: boolean, channel: string) =>
    app.request(preferencesPath, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        acepta_notificaciones: accepts,
        canal_contacto_preferido: channel,
      }),
    });
  const originalConsent = fichaBody.acepta_notificaciones === true;
  const originalChannel = String(fichaBody.canal_contacto_preferido);
  const newChannel = originalChannel === "SMS" ? "Llamada" : "SMS";
  assert.ok(["WhatsApp", "SMS", "Llamada", "Visita presencial"].includes(originalChannel));
  try {
    assert.equal((await patchPreferences(!originalConsent, newChannel)).status, 200);
    const reread = await app.request(`/api/public/ficha/${encodeURIComponent(mixed.fichaCodigo)}`);
    assert.equal(reread.status, 200);
    const updated = await reread.json();
    assert.equal(updated.acepta_notificaciones, !originalConsent);
    assert.equal(updated.canal_contacto_preferido, newChannel);
  } finally {
    assert.equal((await patchPreferences(originalConsent, originalChannel)).status, 200);
  }

  const alertsRes = await app.request("/api/public/alerts");
  assert.equal(alertsRes.status, 503);

  await pool.end();
});
