import assert from "node:assert/strict";
import test from "node:test";
import { createAlertsService, type AlertsRepository, type OutboxRecord } from "../src/application/alerts/alerts-service.js";
import type { CitizenChatEngine } from "../src/infrastructure/ai/citizenChatEngine.js";
import type { QvacLocalBridge } from "../src/infrastructure/ai/qvacLocalBridge.js";
import {
  createFzapAdapter,
  maskWhatsappTarget,
  verifyFzapWebhookSecret,
} from "../src/infrastructure/messaging/fzapAdapter.js";
import { createFzapWebhookRoutes } from "../src/interfaces/routes/webhooks-fzap.js";

test("verifyFzapWebhookSecret y maskWhatsappTarget cumplen seguridad y Ley 1581", () => {
  assert.equal(verifyFzapWebhookSecret("mi-secreto-seguro", "mi-secreto-seguro"), true);
  assert.equal(verifyFzapWebhookSecret("otro-secreto", "mi-secreto-seguro"), false);
  assert.equal(verifyFzapWebhookSecret(undefined, "mi-secreto-seguro"), false);
  assert.equal(verifyFzapWebhookSecret("abc", ""), false);

  assert.equal(maskWhatsappTarget("573001234567@s.whatsapp.net"), "***4567");
  assert.equal(maskWhatsappTarget("120363022222222222@g.us"), "Grupo comunitario WhatsApp");
});

test("POST /api/webhooks/fzap exige secreto, ignora fromMe/grupos y responde texto y audio", async () => {
  const unconfigured = createFzapWebhookRoutes({ webhookSecret: "" });
  const res503 = await unconfigured.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Hola" }),
  });
  assert.equal(res503.status, 503);

  const sentTexts: Array<{ to: string; text: string }> = [];
  const sentAudios: Array<{ to: string; len: number }> = [];
  const wav = Buffer.alloc(64);
  wav.write("RIFF", 0, "ascii");

  let downloadAudioCalls = 0;
  const fakeFzap = {
    isConfigured: () => true,
    sendText: async (to: string, text: string) => {
      sentTexts.push({ to, text });
      return { status: "accepted" as const, messageId: "wa-1" };
    },
    sendAudio: async (to: string, buf: Buffer) => {
      sentAudios.push({ to, len: buf.byteLength });
      return { status: "accepted" as const, messageId: "wa-aud-1" };
    },
    downloadMedia: async () => Buffer.from([1, 2, 3, 4]),
    downloadAudioMessage: async () => {
      downloadAudioCalls += 1;
      return Buffer.from([5, 6, 7, 8]);
    },
    sendTestAlert: async () => ({ status: "accepted" as const, messageId: "wa-t-1" }),
    sendCommunityGroupBroadcast: async () => ({ status: "not_configured" as const }),
  };

  const promptsObserved: Array<string | undefined> = [];
  const fakeEngine: CitizenChatEngine = {
    handleTextQuery: async (text, opts) => {
      promptsObserved.push(opts?.replyToPrompt);
      if (text.includes("Mi barrio")) {
        return {
          text: "¿Cómo se llama tu barrio? Escribe solo el nombre.",
          forceReplyKind: "barrio",
          source: "local",
        };
      }
      return {
        text: `Respuesta segura: ${text.slice(0, 25)}`,
        source: "qvac",
        usedRag: false,
      };
    },
    handleVoiceQuery: async () => ({
      transcript: "¿Qué hago si hay arroyo?",
      text: "Aléjate de los arroyos.",
      source: "qvac",
      audioWav: wav,
    }),
  };

  const app = createFzapWebhookRoutes({
    webhookSecret: "fzap-secret-test",
    fzap: fakeFzap,
    chatEngine: fakeEngine,
    awaitVoiceInWebhook: true,
  });

  const badSecret = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "wrong" },
    body: JSON.stringify({ text: "Hola" }),
  });
  assert.equal(badSecret.status, 401);

  const groupIgnored = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "fzap-secret-test" },
    body: JSON.stringify({
      event: {
        Info: { IsFromMe: false, Chat: "120363022@g.us" },
        Message: { conversation: "Mensaje en grupo" },
      },
    }),
  });
  assert.equal(groupIgnored.status, 200);
  assert.deepEqual(await groupIgnored.json(), { ok: true, ignored: true });

  const textRes = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "fzap-secret-test" },
    body: JSON.stringify({
      event: {
        Info: { ID: "msg-txt-1", IsFromMe: false, Chat: "573001112233@s.whatsapp.net" },
        Message: { conversation: "¿Mi barrio está en riesgo?" },
      },
    }),
  });
  assert.equal(textRes.status, 200);
  assert.equal(sentTexts.length, 1);
  assert.equal(sentTexts[0]?.to, "573001112233@s.whatsapp.net");

  const dupRes = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "fzap-secret-test" },
    body: JSON.stringify({
      event: {
        Info: { ID: "msg-txt-1", IsFromMe: false, Chat: "573001112233@s.whatsapp.net" },
        Message: { conversation: "¿Mi barrio está en riesgo?" },
      },
    }),
  });
  assert.equal(dupRes.status, 200);
  assert.deepEqual(await dupRes.json(), { ok: true, ignored: true, deduplicated: true });
  assert.equal(sentTexts.length, 1);

  await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "fzap-secret-test" },
    body: JSON.stringify({
      event: {
        Info: { ID: "msg-txt-2", IsFromMe: false, Chat: "573001112233@s.whatsapp.net" },
        Message: { conversation: "San Isidro" },
      },
    }),
  });
  assert.equal(promptsObserved[1]?.includes("¿Cómo se llama tu barrio?"), true);
  assert.equal(sentTexts.length, 2);

  const voiceRes = await app.request("/api/webhooks/fzap?secret=fzap-secret-test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "Message",
      event: {
        Info: { ID: "msg-aud-1", IsFromMe: false, Chat: "573001112233@s.whatsapp.net" },
        Message: {
          audioMessage: {
            url: "https://mmg.whatsapp.net/enc",
            mediaKey: "abc=",
            mimetype: "audio/ogg; codecs=opus",
          },
        },
      },
      mimeType: "audio/ogg; codecs=opus",
    }),
  });
  assert.equal(voiceRes.status, 200);
  assert.equal(downloadAudioCalls, 1);
  assert.equal(sentTexts.length, 3);
  assert.equal(sentAudios.length, 1);
  assert.equal(sentAudios[0]?.len, 64);

  const receiptIgnored = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-fzap-secret": "fzap-secret-test" },
    body: JSON.stringify({ type: "ReadReceipt", event: { Info: { Chat: "573001112233@s.whatsapp.net" } } }),
  });
  assert.equal(receiptIgnored.status, 200);
  assert.deepEqual(await receiptIgnored.json(), { ok: true, ignored: true });
});

test("dispatchZoneAlertCampaign soporta canal WHATSAPP con Ley 1581 y TTS opcional", async () => {
  const rows: OutboxRecord[] = [];
  let elegiblesCount = 0;
  const repo: AlertsRepository = {
    getRainDataset: async () => ({ zonas: [], estaciones: [], lecturas: [], hogares: [] }),
    getZoneConsentSummary: async (idZona) => ({
      zona: { idZona, nombreZona: "Arroyo Sur" },
      totalHogares: 10,
      elegiblesCount,
    }),
    findActiveByIdempotencyKey: async () => null,
    createPendingOutbox: async (input) => {
      const row: OutboxRecord = {
        id: rows.length + 1,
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
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      rows.push(row);
      return row;
    },
    updateOutboxResult: async (id, patch) => {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      rows[idx] = { ...rows[idx], ...patch, updatedAt: new Date() };
      return rows[idx];
    },
    findLogById: async (id) => rows.find((r) => r.id === id) ?? null,
    findLogByProviderMessageId: async () => null,
    listLogs: async () => rows,
  };

  const wav = Buffer.alloc(48);
  wav.write("RIFF", 0, "ascii");
  const bridge: QvacLocalBridge = {
    isEnabled: () => true,
    synthesizeSpeech: async () => wav,
    transcribeAudio: async () => null,
    searchRag: async () => [],
  };

  const calls: string[] = [];
  const fzap = createFzapAdapter(
    {
      apiUrl: "http://127.0.0.1:8085",
      apiKey: "fzap-key",
      testRecipient: "573001234567",
      communityGroupJid: "1203630999@g.us",
    },
    async (url) => {
      calls.push(String(url));
      return Response.json({ data: { id: `wa-${calls.length}` } });
    },
  );

  const service = createAlertsService(undefined, undefined, repo, () => Date.now(), fzap, bridge);

  const zeroRes = await service.dispatchZoneAlertCampaign({
    id_zona: "ZI-01",
    canal: "WHATSAPP",
    mensaje: "Lluvia fuerte",
    idempotency_key: "wa-zero-1",
  });
  assert.equal(zeroRes?.estado, "FALLIDO");
  assert.equal(calls.length, 0);

  elegiblesCount = 5;
  const okRes = await service.dispatchZoneAlertCampaign({
    id_zona: "ZI-01",
    canal: "WHATSAPP",
    mensaje: "Lluvia fuerte en sector norte",
    idempotency_key: "wa-ok-1",
  });
  assert.equal(okRes?.estado, "ACEPTADO");
  assert.equal(okRes?.whatsapp_prueba_aceptados, 1);
  assert.equal(okRes?.provider, "fzap");
  // Test recipient (text + audio) + Community group (text + audio) = 4 FZAP calls
  assert.equal(calls.length, 4);
});

test("fzapAdapter rechaza respuestas 200 sin ID verificable o con error explícito y webhook limita payload", async () => {
  const emptyBodyAdapter = createFzapAdapter(
    { apiUrl: "http://127.0.0.1:8085", apiKey: "k", testRecipient: "573001234567" },
    async () => new Response(JSON.stringify({}), { status: 200 }),
  );
  const emptyRes = await emptyBodyAdapter.sendText("573001234567", "Prueba sin ID");
  assert.equal(emptyRes.status, "failed");

  const okFalseAdapter = createFzapAdapter(
    { apiUrl: "http://127.0.0.1:8085", apiKey: "k", testRecipient: "573001234567" },
    async () => new Response(JSON.stringify({ ok: false, data: { id: "fake" }, error: "sesion caída" }), { status: 200 }),
  );
  const okFalseRes = await okFalseAdapter.sendText("573001234567", "Prueba ok:false");
  assert.equal(okFalseRes.status, "failed");

  const nonJsonAdapter = createFzapAdapter(
    { apiUrl: "http://127.0.0.1:8085", apiKey: "k", testRecipient: "573001234567" },
    async () => new Response("OK", { status: 200 }),
  );
  const nonJsonRes = await nonJsonAdapter.sendTestAlert("Prueba no JSON");
  assert.equal(nonJsonRes.status, "failed");

  const app = createFzapWebhookRoutes({ webhookSecret: "fzap-secret-test" });
  const oversized = await app.request("/api/webhooks/fzap", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-fzap-secret": "fzap-secret-test",
      "content-length": String(9 * 1024 * 1024),
    },
    body: JSON.stringify({ text: "hola" }),
  });
  assert.equal(oversized.status, 413);
});
