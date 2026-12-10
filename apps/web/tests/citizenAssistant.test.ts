import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseCitizenQuestion,
  queryBarrioRisk,
  queryOpenGuidance,
  queryPreventionGuide,
  queryZoneHistoricalAlerts,
  requestCitizenSpeechAudio,
  sanitizeTelegramBotUrl,
  sanitizeWhatsappUrl,
} from "../src/features/consulta/assistantApi.ts";

const BARRIOS = ["San Isidro", "La Esperanza", "Alto Bonito", "Loma Verde", "Villa Linda"];

test("parseCitizenQuestion protege Ley 1581 y redirige fichas/PII sin consultar API", () => {
  assert.deepEqual(
    parseCitizenQuestion("Mi ficha es FICHA-ZD01-DEMO", BARRIOS, "ZD-01"),
    { kind: "redirect_ficha", reason: "pii" },
  );
  assert.deepEqual(
    parseCitizenQuestion("Mi telefono es 3001234567", BARRIOS, "ZD-01"),
    { kind: "redirect_ficha", reason: "pii" },
  );
  assert.deepEqual(
    parseCitizenQuestion("¿Cómo está mi casa?", BARRIOS, "ZD-01"),
    { kind: "redirect_ficha", reason: "ficha" },
  );
});

test("parseCitizenQuestion enruta consultas ciudadanas a barrio, guía e historial de lluvias", () => {
  assert.deepEqual(
    parseCitizenQuestion("¿Qué riesgo tiene San Isidro?", BARRIOS, "ZI-01"),
    { kind: "barrio", barrio: "San Isidro" },
  );
  assert.deepEqual(
    parseCitizenQuestion("¿Qué hago si llueve fuerte?", BARRIOS, "ZI-01"),
    { kind: "guia", amenaza: "inundacion", fase: "durante" },
  );
  assert.deepEqual(
    parseCitizenQuestion("¿Qué hacer antes de un deslizamiento?", BARRIOS, "ZD-01"),
    { kind: "guia", amenaza: "deslizamiento", fase: "antes" },
  );
  assert.deepEqual(
    parseCitizenQuestion("Alertas registradas en ZI-02", BARRIOS, "ZI-01"),
    { kind: "alertas_zona", id_zona: "ZI-02" },
  );
});

test("sanitizeTelegramBotUrl valida enlaces t.me seguros", () => {
  assert.equal(sanitizeTelegramBotUrl("https://t.me/PulsoBAQBot"), "https://t.me/PulsoBAQBot");
  assert.equal(sanitizeTelegramBotUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeTelegramBotUrl(""), null);
});

test("sanitizeWhatsappUrl valida enlaces oficiales de WhatsApp Bot y Grupo", () => {
  assert.equal(sanitizeWhatsappUrl("https://wa.me/573001234567"), "https://wa.me/573001234567");
  assert.equal(sanitizeWhatsappUrl("https://chat.whatsapp.com/ABC123xyz"), "https://chat.whatsapp.com/ABC123xyz");
  assert.equal(sanitizeWhatsappUrl("http://wa.me/573001234567"), null);
  assert.equal(sanitizeWhatsappUrl("javascript:alert(1)"), null);
});

test("clientes de POST /api/public/assistant envían payload exacto y manejan errores 503", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: string }> = [];

  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: String(init?.body ?? "") });
    const parsed = JSON.parse(String(init?.body ?? "{}"));
    if (parsed.tool === "consultar_riesgo_barrio") {
      return Response.json({
        data: [
          {
            barrio: "San Isidro",
            localidad: "Localidad Suroriente",
            zonas: ["ZI-01"],
            total_inmuebles: 95,
            conteos_por_nivel: { CRITICO: 3, ALTO: 8, MODERADO: 42, BAJO: 42 },
          },
        ],
      });
    }
    if (parsed.tool === "consultar_alertas_zona") {
      return Response.json({ data: { historico: true, alertas: [] } });
    }
    if (parsed.tool === "buscar_orientacion_abierta") {
      return Response.json({
        data: ["Punto de encuentro: Cancha La Floresta."],
        summary_lines: ["Punto de encuentro: Cancha La Floresta.", "Ten a la mano tu maleta de 72 horas."],
        rag_source: "qvac_embed",
        assistant_source: "qvac",
      });
    }
    return Response.json({ data: ["Paso 1", "Paso 2"] });
  };

  try {
    const barrioRes = await queryBarrioRisk("San Isidro");
    assert.equal(barrioRes[0].barrio, "San Isidro");

    const alertsRes = await queryZoneHistoricalAlerts("ZI-01");
    assert.equal(alertsRes.historico, true);

    const guideRes = await queryPreventionGuide("inundacion", "durante");
    assert.deepEqual(guideRes, ["Paso 1", "Paso 2"]);

    const openRagRes = await queryOpenGuidance("punto de encuentro por arroyo");
    assert.equal(openRagRes.rag_source, "qvac_embed");
    assert.equal(openRagRes.lines.length, 2);

    assert.equal(calls.length, 4);
    assert.ok(calls.every((c) => c.url === "/api/public/assistant"));

    globalThis.fetch = async () =>
      Response.json({ error: "Servicio ocupado" }, { status: 503 });
    await assert.rejects(queryBarrioRisk("San Isidro"), /Servicio ocupado/);

    globalThis.fetch = async () =>
      new Response(new Uint8Array([82, 73, 70, 70]), {
        status: 200,
        headers: { "Content-Type": "audio/wav" },
      });
    const wav = await requestCitizenSpeechAudio("Evita cruzar arroyos.");
    assert.ok(wav instanceof Blob);
    assert.equal(wav.size, 4);

    globalThis.fetch = async () => Response.json({ error: "Off" }, { status: 503 });
    assert.equal(await requestCitizenSpeechAudio("Evita cruzar arroyos."), null);
  } finally {
    globalThis.fetch = original;
  }
});
