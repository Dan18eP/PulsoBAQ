import assert from "node:assert/strict";
import test from "node:test";
import {
  VERIFIED_14_ZONE_PLANS,
  dispatchZoneAlertCampaign,
  fetchNotificationAuditLogs,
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
