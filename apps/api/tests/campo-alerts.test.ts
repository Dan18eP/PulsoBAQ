import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import { createApp } from "../src/app.js";
import {
  CampaignExpiredError,
  createAlertsService,
  evaluateRainAlerts,
  type AlertsRepository,
  type OutboxRecord,
} from "../src/application/alerts/alerts-service.js";
import {
  createAndroidGatewaySmsAdapter,
  createConfiguredSmsAdapter,
  createTwilioSmsAdapter,
  isRealTestPhoneNumber,
  maskPhoneForLog,
  resolveAndroidGatewayEndpoint,
  resolveTestRecipient,
} from "../src/infrastructure/messaging/smsAdapter.js";
import { createAlertsRoutes } from "../src/interfaces/routes/alerts.js";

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

function createInMemoryAlertsRepo(
  options: { failInsert?: boolean; elegiblesCount?: number } = {},
): { repo: AlertsRepository; records: OutboxRecord[]; events: string[] } {
  const records: OutboxRecord[] = [];
  const events: string[] = [];
  let seq = 1;

  const repo: AlertsRepository = {
    async getRainDataset() {
      return { zonas: [], estaciones: [], lecturas: [], hogares: [] };
    },
    async getZoneConsentSummary(idZona: string) {
      if (idZona !== "ZI-01") {
        return { zona: null, totalHogares: 0, elegiblesCount: 0 };
      }
      return {
        zona: { idZona: "ZI-01", nombreZona: "San Isidro - La Esperanza" },
        totalHogares: 131,
        elegiblesCount: options.elegiblesCount ?? 106,
      };
    },
    async findActiveByIdempotencyKey(key: string) {
      return (
        records.find(
          (r) => r.idempotencyKey === key && r.estado !== "FALLIDO",
        ) ?? null
      );
    },
    async createPendingOutbox(input) {
      events.push(`db:insert_pending:${input.canal}`);
      if (options.failInsert) {
        throw new Error("DB connection lost");
      }
      const now = new Date();
      const row: OutboxRecord = {
        id: seq++,
        idZona: input.idZona,
        canal: input.canal,
        destinatarioPrueba: input.destinatarioPrueba,
        mensaje: input.mensaje,
        estado: "PENDIENTE",
        provider: null,
        providerMessageId: null,
        idempotencyKey: input.idempotencyKey,
        errorDetalle: null,
        expiresAt: input.expiresAt,
        createdAt: now,
        updatedAt: now,
      };
      records.push(row);
      return row;
    },
    async updateOutboxResult(id, patch) {
      events.push(`db:update:${id}:${patch.estado}`);
      const row = records.find((r) => r.id === id);
      if (!row) return null;
      row.estado = patch.estado;
      row.provider = patch.provider;
      row.providerMessageId = patch.providerMessageId;
      row.destinatarioPrueba = patch.destinatarioPrueba;
      row.errorDetalle = patch.errorDetalle ?? null;
      row.updatedAt = new Date();
      return row;
    },
    async findLogById(id) {
      return records.find((r) => r.id === id) ?? null;
    },
    async findLogByProviderMessageId(providerMessageId) {
      return records.find((r) => r.providerMessageId === providerMessageId) ?? null;
    },
    async listLogs(limit) {
      return [...records].reverse().slice(0, limit);
    },
  };

  return { repo, records, events };
}

test("Outbox durable registra PENDIENTE antes del envio y aborta si falla BD sin llamar proveedores", async () => {
  const { repo } = createInMemoryAlertsRepo({ failInsert: true });
  let smsCalled = false;
  let tgCalled = false;

  const service = createAlertsService(
    {
      async sendTestSms() {
        smsCalled = true;
        return {
          ok: true,
          provider: "android_gateway",
          messageId: "MSG-1",
          to: "+5730***0000",
          status: "Pending",
          deliveryState: "ACEPTADO",
        };
      },
    },
    {
      async sendTestAlert() {
        tgCalled = true;
        return { status: "accepted", messageId: "TG-1" };
      },
    },
    repo,
  );

  await assert.rejects(
    service.dispatchZoneAlertCampaign({
      id_zona: "ZI-01",
      canal: "MULTICANAL",
      mensaje: "Alerta prueba",
    }),
    /DB connection lost/,
  );
  assert.equal(smsCalled, false);
  assert.equal(tgCalled, false);
});

test("MULTICANAL ejecuta SMS y Telegram por separado, evita duplicados por idempotencia y valida vigencia", async () => {
  const { repo, records, events } = createInMemoryAlertsRepo();
  let smsCalls = 0;
  let tgCalls = 0;

  const service = createAlertsService(
    {
      async sendTestSms() {
        smsCalls += 1;
        events.push("provider:sms");
        return {
          ok: true,
          provider: "android_gateway",
          messageId: `AGW-${smsCalls}`,
          to: "+5730***4567",
          status: "Pending",
          deliveryState: "ACEPTADO",
        };
      },
      async getSmsStatus(id) {
        return {
          ok: true,
          provider: "android_gateway",
          messageId: id,
          rawState: "Delivered",
          deliveryState: "ENTREGADO",
        };
      },
    },
    {
      async sendTestAlert() {
        tgCalls += 1;
        events.push("provider:telegram");
        return { status: "accepted", messageId: `TG-${tgCalls}` };
      },
    },
    repo,
    () => Date.parse("2026-12-10T06:00:00Z"),
  );

  // Alerta vencida rechazada antes de enviar ni guardar
  await assert.rejects(
    service.dispatchZoneAlertCampaign({
      id_zona: "ZI-01",
      canal: "SMS",
      mensaje: "Alerta vieja",
      expires_at: "2026-12-10T05:59:00Z",
    }),
    CampaignExpiredError,
  );
  assert.equal(smsCalls, 0);
  assert.equal(records.length, 0);

  // Campaña MULTICANAL ejecuta SMS y Telegram por separado después de insertar PENDIENTE
  const first = await service.dispatchZoneAlertCampaign({
    id_zona: "ZI-01",
    canal: "MULTICANAL",
    mensaje: "Lluvia sobre umbral en ZI-01",
    idempotency_key: "cmp-zi01-01",
  });

  assert.ok(first);
  assert.equal(smsCalls, 1);
  assert.equal(tgCalls, 1);
  assert.equal(records.length, 2);
  assert.equal(first.resultados_canales.length, 2);
  assert.equal(first.sms_prueba_aceptados, 1);
  assert.equal(first.telegram_prueba_aceptados, 1);
  assert.equal(first.estado, "ACEPTADO"); // Aceptado por gateway != Entregado
  assert.equal(first.deduplicado, false);
  // Orden causal: PENDIENTE -> provider -> update para cada canal
  assert.ok(
    events.indexOf("db:insert_pending:SMS") < events.indexOf("provider:sms"),
  );
  assert.ok(
    events.indexOf("db:insert_pending:TELEGRAM") <
      events.indexOf("provider:telegram"),
  );

  // Reintento idempotente NO reenvía ni SMS ni Telegram
  const replay = await service.dispatchZoneAlertCampaign({
    id_zona: "ZI-01",
    canal: "MULTICANAL",
    mensaje: "Lluvia sobre umbral en ZI-01",
    idempotency_key: "cmp-zi01-01",
  });
  assert.ok(replay);
  assert.equal(replay.deduplicado, true);
  assert.equal(smsCalls, 1);
  assert.equal(tgCalls, 1);

  // Consulta de estado actualiza a ENTREGADO solo con confirmación real del proveedor
  const refreshed = await service.refreshNotificationStatus(records[0].id);
  assert.equal(refreshed?.estado, "ENTREGADO");
});

test("Android Gateway Cloud getSmsStatus mapea estados reales y webhook HMAC actualiza entrega", async () => {
  let queriedUrl = "";
  const adapter = createAndroidGatewaySmsAdapter(
    {
      url: "https://api.sms-gate.app/3rdparty/v1/messages",
      username: "cloud_u",
      password: "cloud_p",
      defaultTestRecipient: "+573001234567",
    },
    async (input) => {
      queriedUrl = String(input);
      return Response.json({
        id: "MSG-CLOUD-9",
        state: "Processed",
        recipients: [{ state: "Delivered" }],
      });
    },
  );

  const status = await adapter.getSmsStatus?.("MSG-CLOUD-9");
  assert.equal(
    queriedUrl,
    "https://api.sms-gate.app/3rdparty/v1/messages/MSG-CLOUD-9",
  );
  assert.equal(status?.deliveryState, "ENTREGADO");

  const { repo, records } = createInMemoryAlertsRepo();
  const service = createAlertsService(adapter, undefined, repo);
  const pending = await repo.createPendingOutbox({
    idZona: "ZI-01",
    canal: "SMS",
    destinatarioPrueba: "+5730***4567",
    mensaje: "Prueba",
    idempotencyKey: "wh-key-1",
    expiresAt: new Date(Date.now() + 60_000),
  });
  await repo.updateOutboxResult(pending.id, {
    estado: "ACEPTADO",
    provider: "android_gateway",
    providerMessageId: "MSG-WH-77",
    destinatarioPrueba: "+5730***4567",
  });

  const secret = "webhook-secret-test";
  const app = new Hono();
  app.route("/", createAlertsRoutes(service, () => secret));

  const body = JSON.stringify({
    event: "sms:delivered",
    payload: { id: "MSG-WH-77", state: "Delivered" },
  });
  const badRes = await app.request("/api/webhooks/smsgate", {
    method: "POST",
    headers: { "x-signature": "sha256=" + "0".repeat(64) },
    body,
  });
  assert.equal(badRes.status, 401);
  assert.equal(records[0].estado, "ACEPTADO");

  const validSig = createHmac("sha256", secret).update(body, "utf8").digest("hex");
  const okRes = await app.request("/api/webhooks/smsgate", {
    method: "POST",
    headers: { "x-signature": `sha256=${validSig}` },
    body,
  });
  assert.equal(okRes.status, 200);
  assert.equal(records[0].estado, "ENTREGADO");
});
