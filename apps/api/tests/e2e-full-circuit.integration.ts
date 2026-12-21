import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";
import { pool } from "../src/infrastructure/db/index.js";

test("Circuito completo aislado: login -> inmuebles -> visita /campo -> recalculo -> alertas -> bitacora", async () => {
  const app = createApp();

  // 1. Verificar readiness real con PostgreSQL conectado
  const healthRes = await app.request("/api/health");
  assert.equal(healthRes.status, 200);
  const healthBody = (await healthRes.json()) as { ok: boolean; db: string };
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.db, "connected");

  // 2. Login funcionario_campo y gestor_riesgo via better-auth
  const gestorEmail = process.env.SEED_GESTOR_EMAIL ?? "gestor@pulsobq.gov.co";
  const gestorPassword = process.env.SEED_GESTOR_PASSWORD ?? "";
  const campoEmail = process.env.SEED_CAMPO_EMAIL ?? "campo@pulsobq.gov.co";
  const campoPassword = process.env.SEED_CAMPO_PASSWORD ?? "";

  assert.ok(gestorPassword.length >= 20, "SEED_GESTOR_PASSWORD requerida en entorno de prueba");
  assert.ok(campoPassword.length >= 20, "SEED_CAMPO_PASSWORD requerida en entorno de prueba");

  const loginGestor = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: gestorEmail, password: gestorPassword }),
  });
  assert.equal(loginGestor.status, 200);
  const gestorCookie = loginGestor.headers.get("set-cookie")?.split(";")[0] ?? "";
  assert.ok(gestorCookie);

  const loginCampo = await app.request("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: campoEmail, password: campoPassword }),
  });
  assert.equal(loginCampo.status, 200);
  const campoCookie = loginCampo.headers.get("set-cookie")?.split(";")[0] ?? "";
  assert.ok(campoCookie);

  // 3. Consultar cola de campo (30 obras 2026 sin visita)
  const queueRes = await app.request("/api/campo/visitas?solo_sin_visita=true&pageSize=50", {
    headers: { cookie: campoCookie },
  });
  assert.equal(queueRes.status, 200);
  const queueBody = (await queueRes.json()) as {
    items: Array<{ id_inmueble: string; puntaje_riesgo: number }>;
    pendientes_2026_sin_visita: number;
  };
  assert.equal(queueBody.pendientes_2026_sin_visita, 30);
  const targetId = queueBody.items[0].id_inmueble;

  // 4. Registrar visita tecnica desde /campo (debe recalcular 910 inmuebles en PostgreSQL)
  const visitRes = await app.request("/api/campo/visitas", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: campoCookie,
    },
    body: JSON.stringify({
      id_inmueble: targetId,
      estado_estructural_reportado: "Bueno",
      es_obra_nueva_2026: true,
      observaciones: "Inspeccion E2E aislada",
    }),
  });
  assert.equal(visitRes.status, 201);
  const visitBody = (await visitRes.json()) as {
    total_recalculados: number;
    inmueble_actualizado: { id_inmueble: string; sin_visita_tecnica: boolean; estado_estructural: string };
  };
  assert.equal(visitBody.total_recalculados, 910);
  assert.equal(visitBody.inmueble_actualizado.sin_visita_tecnica, false);
  assert.equal(visitBody.inmueble_actualizado.estado_estructural, "Bueno");

  // 5. Verificar en /api/gestion/inmuebles/:id y /api/gestion/zones/plan que reflejan la actualizacion
  const detailRes = await app.request(`/api/gestion/inmuebles/${encodeURIComponent(targetId)}`, {
    headers: { cookie: gestorCookie },
  });
  assert.equal(detailRes.status, 200);
  const detailBody = (await detailRes.json()) as {
    sin_visita_tecnica: boolean;
    estado_estructural: string;
  };
  assert.equal(detailBody.sin_visita_tecnica, false);
  assert.equal(detailBody.estado_estructural, "Bueno");

  const csvRes = await app.request("/api/gestion/export/prioritization.csv", {
    headers: { cookie: gestorCookie },
  });
  assert.equal(csvRes.status, 200);
  const csvLines = (await csvRes.text()).trim().split("\n");
  assert.equal(csvLines.length, 911); // header + 910 inmuebles

  // 6. Consultar alertas de lluvia historicas y despachar notificacion simulada (sin envios reales)
  const rainRes = await app.request("/api/gestion/alerts/rain", {
    headers: { cookie: gestorCookie },
  });
  assert.equal(rainRes.status, 200);
  const rainBody = (await rainRes.json()) as { alerts: Array<{ id_zona: string }> };
  assert.ok(rainBody.alerts.length > 0);

  const dispatchRes = await app.request("/api/gestion/alerts/dispatch", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      cookie: gestorCookie,
    },
    body: JSON.stringify({
      id_zona: rainBody.alerts[0].id_zona,
      canal: "SMS",
      mensaje: "Alerta de prueba E2E aislada",
    }),
  });
  assert.equal(dispatchRes.status, 201);
  const dispatchBody = (await dispatchRes.json()) as {
    estado: string;
    solo_acepta_notificaciones_true: boolean;
    hogares_elegibles: number;
  };
  assert.equal(dispatchBody.estado, "SIMULADO_AUDITADO");
  assert.equal(dispatchBody.solo_acepta_notificaciones_true, true);
  assert.ok(dispatchBody.hogares_elegibles > 0);

  const logRes = await app.request("/api/gestion/alerts/log", {
    headers: { cookie: gestorCookie },
  });
  assert.equal(logRes.status, 200);
  const logBody = (await logRes.json()) as { logs: Array<{ mensaje: string }> };
  assert.ok(logBody.logs.some((l) => l.mensaje === "Alerta de prueba E2E aislada"));

  await pool.end();
});
