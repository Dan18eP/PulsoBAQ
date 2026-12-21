import assert from "node:assert/strict";
import test from "node:test";
import {
  VERIFIED_14_ZONE_PLANS,
  dispatchZoneAlertCampaign,
  fetchNotificationAuditLogs,
  refreshCampaignSmsDelivery,
} from "../src/features/gestion/planApi.ts";

test("despacho muestra elegibilidad, aceptación y notificados por separado sin inventar campañas", async (context) => {
  const request = { id_zona: "ZI-01", canal: "SMS", mensaje: "Prueba" } as const;
  const mockedFetch = context.mock.method(globalThis, "fetch", async (_path, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)), request);
    return Response.json({
      id_campana: "CMP-1", id_zona: "ZI-01", timestamp: "2026-12-09T12:00:00Z",
      estado: "ENVIADO_API", hogares_elegibles: 12, hogares_notificados: 0,
      sms_prueba_aceptados: 1, destinatario_prueba: "Enmascarado",
    });
  });
  const sent = await dispatchZoneAlertCampaign(request, undefined);
  assert.equal(sent.hogares_elegibles, 12);
  assert.equal(sent.hogares_notificados, 0);
  assert.equal(sent.sms_prueba_aceptados, 1);

  mockedFetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(dispatchZoneAlertCampaign(request, undefined), /503/);
  mockedFetch.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(dispatchZoneAlertCampaign(request, undefined), /campaña verificable/);
});

test("bitácora no atribuye conteos actuales a una campaña histórica", async (context) => {
  context.mock.method(globalThis, "fetch", async () => Response.json({ logs: [{
    id: 1, id_zona: "ZI-01", canal: "SMS", created_at: "2026-12-09T12:00:00Z",
    estado: "SIMULADO_AUDITADO", mensaje: "Prueba", destinatario_prueba: "Enmascarado",
  }] }));
  const result = await fetchNotificationAuditLogs(VERIFIED_14_ZONE_PLANS);
  assert.equal(result.logs[0].estado, "SIMULADO_AUDITADO");
  assert.equal(result.logs[0].hogares_elegibles, undefined);
  assert.equal(result.logs[0].sms_prueba_aceptados, undefined);
});

test("la consola despacha Telegram sin un ID de chat en el request", async (context) => {
  const request = { id_zona: "ZI-01", canal: "TELEGRAM", mensaje: "Prueba" } as const;
  context.mock.method(globalThis, "fetch", async (_path, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)), request);
    return Response.json({
      id_campana: "CMP-2", id_zona: "ZI-01", timestamp: "2026-12-09T12:00:00Z",
      estado: "ENVIADO_API", hogares_elegibles: 12, hogares_notificados: 0,
      sms_prueba_aceptados: 0, telegram_prueba_aceptados: 1,
      destinatario_prueba: "Chat Telegram de prueba",
    });
  });
  const result = await dispatchZoneAlertCampaign(request, undefined);
  assert.equal(result.telegram_prueba_aceptados, 1);
  assert.equal(result.sms_prueba_aceptados, 0);
  assert.equal(result.hogares_notificados, 0);
});

test("una campaña deduplicada verifica solo su registro SMS y conserva el estado de Telegram", async (context) => {
  const request = { id_zona: "ZI-01", canal: "MULTICANAL", mensaje: "Prueba" } as const;
  const sentChannels = [
    { id_campana: "CMP-21", canal: "TELEGRAM", estado: "FALLIDO", provider: "telegram" },
    { id_campana: "CMP-22", canal: "SMS", estado: "ACEPTADO", provider: "android_gateway", provider_message_id: "sms-id" },
  ];
  context.mock.method(globalThis, "fetch", async (path) => {
    if (String(path).endsWith("/dispatch")) {
      return Response.json({
        id_campana: "CMP-21", id_zona: "ZI-01", timestamp: "2026-12-09T12:00:00Z",
        estado: "FALLIDO", destinatario_prueba: "Enmascarado",
        deduplicado: true, resultados_canales: sentChannels,
      });
    }
    assert.ok(String(path).endsWith("/alerts/22/refresh-status"));
    return Response.json({ estado: "ENTREGADO" });
  });
  const campaign = await dispatchZoneAlertCampaign(request, undefined);
  assert.equal(campaign.idempotente, true);
  const refreshed = await refreshCampaignSmsDelivery(campaign);
  assert.equal(refreshed.estado, "FALLIDO");
  assert.deepEqual(refreshed.resultados_canales, [
    sentChannels[0],
    { ...sentChannels[1], estado: "ENTREGADO" },
  ]);
});
