import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";
import { evaluateRainAlerts } from "../src/application/alerts/alerts-service.js";
import {
  createTwilioSmsAdapter,
  isRealTestPhoneNumber,
  maskPhoneForLog,
  resolveTestRecipient,
} from "../src/infrastructure/messaging/smsAdapter.js";

test("resolveTestRecipient y isRealTestPhoneNumber validan E.164 y descartan mascaras", () => {
  assert.equal(isRealTestPhoneNumber("+573001234567"), true);
  assert.equal(isRealTestPhoneNumber("+57 300***0000"), false);
  assert.equal(
    resolveTestRecipient("+57 300***0000"),
    null,
  );
  assert.equal(
    resolveTestRecipient("+57 300 9876543"),
    "+573009876543",
  );
  assert.equal(maskPhoneForLog("+573011112233"), "+5730***2233");
});

test("createTwilioSmsAdapter simula cuando faltan credenciales y envia por Twilio API cuando estan completas", async () => {
  const simAdapter = createTwilioSmsAdapter({
    accountSid: "",
    authToken: "",
    fromNumber: "",
    defaultTestRecipient: "",
  });
  const simRes = await simAdapter.sendTestSms({
    body: "Prueba",
  });
  assert.equal(simRes.ok, true);
  assert.equal(simRes.provider, "simulated");
  assert.equal(simRes.status, "SIMULADO_AUDITADO");

  let capturedUrl = "";
  let capturedAuth = "";
  let capturedBody = "";

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization;
    capturedBody = String(init?.body ?? "");
    return new Response(JSON.stringify({ sid: "SM123456", status: "queued" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };

  const twilioAdapter = createTwilioSmsAdapter(
    {
      accountSid: "AC_TEST_SID",
      authToken: "AUTH_SECRET",
      fromNumber: "+15005550006",
      defaultTestRecipient: "+573001234567",
    },
    mockFetch,
  );

  const request = {
    to: "+573011112233",
    body: "Alerta roja en Arroyo Sur",
  };
  const res = await twilioAdapter.sendTestSms(request);

  assert.equal(res.ok, true);
  assert.equal(res.provider, "twilio");
  assert.equal(res.messageId, "SM123456");
  assert.equal(res.status, "queued");
  assert.ok(capturedUrl.includes("/Accounts/AC_TEST_SID/Messages.json"));
  assert.ok(capturedAuth.startsWith("Basic "));
  assert.ok(capturedBody.includes("To=%2B573001234567"));
  assert.ok(!capturedBody.includes("To=%2B573011112233"));
  assert.ok(capturedBody.includes("From=%2B15005550006"));
});

test("evaluateRainAlerts cruza lluvia horaria vs umbral_lluvia_mm_h y filtra superaciones", () => {
  const stats = new Map([
    ["ZI-01", { total: 94, habilitados: 74 }],
    ["ZD-01", { total: 80, habilitados: 65 }],
  ]);

  const alerts = evaluateRainAlerts(
    [
      { idZona: "ZI-01", nombreZona: "Arroyo Sur", umbralLluviaMmH: 25 },
      { idZona: "ZD-01", nombreZona: "Ladera Alta", umbralLluviaMmH: 35 },
    ],
    [
      {
        idEstacion: "EST-01",
        nombre: "Estacion Centro",
        zonasCubiertas: ["ZI-01", "ZD-01"],
      },
    ],
    [
      { id: 1, idEstacion: "EST-01", fechaHora: "2026-09-10T14:00", lluviaMm: 22 },
      { id: 2, idEstacion: "EST-01", fechaHora: "2026-09-10T15:00", lluviaMm: 38.5 },
    ],
    stats,
  );

  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].id_zona, "ZI-01");
  assert.equal(alerts[0].severidad, "ALERTA_ROJA");
  assert.equal(alerts[0].exceso_mm, 13.5);
  assert.equal(alerts[0].hogares_habilitados_ley1581, 74);

  assert.equal(alerts[1].id_zona, "ZD-01");
  assert.equal(alerts[1].severidad, "ALERTA_NARANJA");
  assert.equal(alerts[1].exceso_mm, 3.5);
});

test("Endpoints /api/campo/visitas y /api/gestion/alerts/* exigen autenticacion RBAC", async () => {
  const app = createApp();
  const r1 = await app.request("/api/campo/visitas");
  const r2 = await app.request("/api/campo/visitas", { method: "POST" });
  const r3 = await app.request("/api/gestion/alerts/rain");
  const r4 = await app.request("/api/gestion/alerts/dispatch", { method: "POST" });
  const r5 = await app.request("/api/gestion/alerts/log");

  assert.equal(r1.status, 401);
  assert.equal(r2.status, 401);
  assert.equal(r3.status, 401);
  assert.equal(r4.status, 401);
  assert.equal(r5.status, 401);
});
