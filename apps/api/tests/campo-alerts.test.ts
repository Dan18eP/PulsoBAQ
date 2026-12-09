import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";
import { evaluateRainAlerts } from "../src/application/alerts/alerts-service.js";
import {
  createAndroidGatewaySmsAdapter,
  createConfiguredSmsAdapter,
  createTwilioSmsAdapter,
  isRealTestPhoneNumber,
  maskPhoneForLog,
  resolveAndroidGatewayEndpoint,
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

test("resolveAndroidGatewayEndpoint soporta base URL local (/message) y URL completa (/messages)", () => {
  assert.equal(resolveAndroidGatewayEndpoint(""), null);
  assert.equal(resolveAndroidGatewayEndpoint("ftp://192.168.1.50:8080"), null);
  assert.equal(
    resolveAndroidGatewayEndpoint("http://192.168.1.50:8080"),
    "http://192.168.1.50:8080/message",
  );
  assert.equal(
    resolveAndroidGatewayEndpoint("http://192.168.1.50:8080/"),
    "http://192.168.1.50:8080/message",
  );
  assert.equal(
    resolveAndroidGatewayEndpoint("http://127.0.0.1:8080/message"),
    "http://127.0.0.1:8080/message",
  );
  assert.equal(
    resolveAndroidGatewayEndpoint("https://api.sms-gate.app/3rdparty/v1/messages"),
    "https://api.sms-gate.app/3rdparty/v1/messages",
  );
});

test("createAndroidGatewaySmsAdapter simula sin configuracion y envia JSON Basic Auth cuando esta completo", async () => {
  const simAdapter = createAndroidGatewaySmsAdapter({
    url: "",
    username: "",
    password: "",
    defaultTestRecipient: "",
  });
  const simRes = await simAdapter.sendTestSms({ body: "Prueba" });
  assert.equal(simRes.ok, true);
  assert.equal(simRes.provider, "simulated");
  assert.equal(simRes.status, "SIMULADO_AUDITADO");

  let capturedUrl = "";
  let capturedAuth = "";
  let capturedContentType = "";
  let capturedBody = "";

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization;
    capturedContentType = headers["Content-Type"];
    capturedBody = String(init?.body ?? "");
    return new Response(JSON.stringify({ id: "AGW-9988", state: "Pending" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };

  const gwAdapter = createAndroidGatewaySmsAdapter(
    {
      url: "http://192.168.1.50:8080",
      username: "pulso_user",
      password: "pulso_secret",
      defaultTestRecipient: "+573001234567",
      timeoutMs: 5000,
    },
    mockFetch,
  );

  const requestWithOverride = {
    to: "+573011112233",
    body: "Alerta roja en Arroyo Sur",
  };
  const res = await gwAdapter.sendTestSms(requestWithOverride);

  assert.equal(res.ok, true);
  assert.equal(res.provider, "android_gateway");
  assert.equal(res.messageId, "AGW-9988");
  assert.equal(res.status, "Pending");
  assert.equal(res.to, "+5730***4567");
  assert.equal(capturedUrl, "http://192.168.1.50:8080/message");
  assert.equal(
    capturedAuth,
    `Basic ${Buffer.from("pulso_user:pulso_secret").toString("base64")}`,
  );
  assert.equal(capturedContentType, "application/json");
  assert.deepEqual(JSON.parse(capturedBody), {
    textMessage: { text: "Alerta roja en Arroyo Sur" },
    phoneNumbers: ["+573001234567"],
  });
});

test("Android Gateway no acepta respuestas exitosas sin un ID válido", async () => {
  for (const responseBody of [
    null,
    "No es JSON",
    "{}",
    '{"id":42}',
    '{"id":" "}',
    '{"id":"../messages"}',
  ]) {
    const adapter = createAndroidGatewaySmsAdapter(
      {
        url: "http://127.0.0.1:8080/message",
        username: "u",
        password: "p",
        defaultTestRecipient: "+573001234567",
      },
      async () => new Response(responseBody, { status: 200 }),
    );
    const result = await adapter.sendTestSms({ body: "Prueba" });
    assert.equal(result.ok, false);
    assert.equal(result.status, "ERROR_SMS_GATEWAY_ID");
  }
});

test("createAndroidGatewaySmsAdapter reporta errores HTTP y de red sin lanzar excepcion", async () => {
  const httpFailAdapter = createAndroidGatewaySmsAdapter(
    {
      url: "http://127.0.0.1:8080/message",
      username: "u",
      password: "p",
      defaultTestRecipient: "+573001234567",
    },
    async () =>
      new Response(JSON.stringify({ message: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
  );
  const failRes = await httpFailAdapter.sendTestSms({ body: "Prueba" });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.provider, "android_gateway");
  assert.equal(failRes.status, "ERROR_SMS_GATEWAY");
  assert.equal(failRes.error, "Unauthorized");

  const netFailAdapter = createAndroidGatewaySmsAdapter(
    {
      url: "http://127.0.0.1:8080",
      username: "u",
      password: "p",
      defaultTestRecipient: "+573001234567",
    },
    async () => {
      throw new Error("connect ECONNREFUSED");
    },
  );
  const netRes = await netFailAdapter.sendTestSms({ body: "Prueba" });
  assert.equal(netRes.ok, false);
  assert.equal(netRes.provider, "android_gateway");
  assert.equal(netRes.status, "ERROR_RED_SMS_GATEWAY");
  assert.equal(netRes.error, "connect ECONNREFUSED");
});

test("createConfiguredSmsAdapter selecciona android_gateway por defecto y conserva twilio opcional", async () => {
  const defaultAdapter = createConfiguredSmsAdapter(
    {
      provider: "android_gateway",
      androidGateway: {
        url: "http://127.0.0.1:8080",
        username: "u",
        password: "p",
        defaultTestRecipient: "+573001234567",
      },
      twilio: {
        accountSid: "AC_IGNORED",
        authToken: "TOK",
        fromNumber: "+15005550006",
        defaultTestRecipient: "+573001234567",
      },
    },
    async () =>
      new Response(JSON.stringify({ id: "AGW-1", state: "Pending" }), {
        status: 201,
      }),
  );
  const gwRes = await defaultAdapter.sendTestSms({ body: "Hola" });
  assert.equal(gwRes.provider, "android_gateway");

  const twilioSelected = createConfiguredSmsAdapter(
    {
      provider: "twilio",
      androidGateway: {
        url: "",
        username: "",
        password: "",
        defaultTestRecipient: "+573001234567",
      },
      twilio: {
        accountSid: "AC_ACTIVE",
        authToken: "TOK",
        fromNumber: "+15005550006",
        defaultTestRecipient: "+573001234567",
      },
    },
    async () =>
      new Response(JSON.stringify({ sid: "SM_OPT", status: "queued" }), {
        status: 201,
      }),
  );
  const twRes = await twilioSelected.sendTestSms({ body: "Hola" });
  assert.equal(twRes.provider, "twilio");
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
