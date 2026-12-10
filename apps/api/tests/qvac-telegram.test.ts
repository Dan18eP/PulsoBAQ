import assert from "node:assert/strict";
import test from "node:test";
import { createQvacClient, isAllowedQvacEndpoint } from "../src/infrastructure/ai/qvacClient.js";
import { createQvacLocalBridge } from "../src/infrastructure/ai/qvacLocalBridge.js";
import { citizenIntent, parseBarrioName, verifyTelegramBot } from "../src/infrastructure/messaging/telegramBot.js";
import { createCitizenAssistant } from "../src/infrastructure/ai/citizenAssistant.js";
import { createTelegramNotifier } from "../src/infrastructure/messaging/telegramNotify.js";
import { resumenPlanZona, type ResumenPlanZonaItem } from "../src/infrastructure/ai/tools.js";
import { createAssistantRoutes, validateGestionBriefFidelity } from "../src/interfaces/routes/assistant.js";
import { createCampoRoutes } from "../src/interfaces/routes/campo.js";
import type { Api } from "grammy";

const config = {
  url: "https://64.226.114.64/v1/chat/completions",
  token: "fake-qvac-token",
  model: "Qwen3.8-27B-Q4_K_M",
};

test("el chat distingue preguntas cotidianas y no procesa la ficha con el modelo", () => {
  assert.deepEqual(citizenIntent("¿Cuál es el estado de mi casa?"), { kind: "ficha" });
  assert.deepEqual(citizenIntent("¿Hay alertas en ZI-01?"), { kind: "lluvia", zona: "ZI-01" });
  assert.deepEqual(citizenIntent("¿Qué hago si se inunda?"), { kind: "guia", amenaza: "inundacion" });
  assert.deepEqual(citizenIntent("¿Mi barrio está en riesgo?"), { kind: "barrio", barrio: undefined });
});

test("el chat admite barrios con números sin aceptar campos que parezcan teléfonos o códigos", () => {
  assert.equal(parseBarrioName("Ciudadela 20 de Julio"), "Ciudadela 20 de Julio");
  assert.equal(parseBarrioName("7 de Abril"), "7 de Abril");
  assert.equal(parseBarrioName("Barrio 1234567890"), undefined);
  assert.equal(parseBarrioName("123456"), undefined);
  assert.deepEqual(citizenIntent("¿Cómo está el barrio Ciudadela 20 de Julio?"),
    { kind: "barrio", barrio: "Ciudadela 20 de Julio" });
});

test("Qwen solo ordena hechos aprobados y se descarta cualquier salida distinta", async () => {
  const observed: unknown[] = [];
  const facts = ["Barrios del sample: 1", "Inmuebles evaluados del sample: 10"];
  const answer = createCitizenAssistant({
    async complete(messages) {
      const tool = messages.find((message) => message.role === "tool");
      if (tool) {
        observed.push(JSON.parse(tool.content));
        return { content: '{"orden":[1,0]}', toolCalls: [] };
      }
      return {
        content: null,
        toolCalls: [{ id: "test", type: "function", function: { name: "consultar_riesgo_barrio", arguments: "{}" } }],
      };
    },
  });
  assert.deepEqual(await answer("riesgo_barrio", facts), { facts: [facts[1], facts[0]], source: "qvac" });
  assert.deepEqual(observed, [facts]);
  const fallback = createCitizenAssistant({
    async complete(messages) {
      return messages.some((message) => message.role === "tool")
        ? { content: '{"orden":[1,99]}', toolCalls: [] }
        : { content: null, toolCalls: [{ id: "test", type: "function", function: { name: "consultar_riesgo_barrio", arguments: "{}" } }] };
    },
  });
  assert.deepEqual(await fallback("riesgo_barrio", facts), { facts, source: "local" });
});

test("QVAC devuelve tool_calls y envía la credencial solo al endpoint oficial", async () => {
  const call = { id: "call-1", type: "function", function: { name: "consultar_riesgo_barrio", arguments: "{}" } };
  let calls = 0;
  const fetchMock: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, config.url);
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fake-qvac-token");
    assert.equal(JSON.parse(String(init?.body)).tool_choice, "auto");
    return Response.json({ choices: [{ message: { content: null, tool_calls: [call] } }] });
  };
  await assert.rejects(createQvacClient({ ...config, url: "https://example.com/" }, fetchMock).complete([]));
  assert.equal(calls, 0);
  const result = await createQvacClient(config, fetchMock).complete([], [{
    type: "function",
    function: { name: "consultar_riesgo_barrio", description: "Consulta agregada", parameters: {} },
  }]);
  assert.deepEqual(result.toolCalls, [call]);
});

test("getMe verifica el bot sin enviar mensajes ni propagar errores con el token", async () => {
  const token = "123:fake-telegram-token";
  assert.equal(await verifyTelegramBot(token, async (url, init) => {
    assert.equal(String(url).split("/").at(-1), "getMe");
    assert.equal(init?.redirect, "error");
    return Response.json({ ok: true, result: { is_bot: true } });
  }), true);
  assert.equal(await verifyTelegramBot(token, async () => {
    throw new Error(token);
  }), false);
});

test("el envío de prueba usa exclusivamente el chat privado configurado", async () => {
  const messages: Array<[string | number, string]> = [];
  const factory = () => ({
    sendMessage: async (chat: string | number, content: string) => {
      messages.push([chat, content]);
      return { message_id: 42 } as Awaited<ReturnType<Api["sendMessage"]>>;
    },
  });
  const token = "123:fake-telegram-token";
  assert.deepEqual(await createTelegramNotifier(token, "", factory).sendTestAlert("Prueba"), { status: "not_configured" });
  assert.deepEqual(await createTelegramNotifier(token, "-123", factory).sendTestAlert("Prueba"), { status: "not_configured" });
  assert.deepEqual(messages, []);
  assert.deepEqual(await createTelegramNotifier(token, "123", factory).sendTestAlert("Prueba"), { status: "accepted", messageId: "42" });
  assert.deepEqual(messages, [["123", "Prueba"]]);
});

test("resumenPlanZona entrega indicadores vulnerables completos y validateGestionBriefFidelity descarta cifras no sustentadas con residual distinto de cero", async () => {
  const mockedZones = [
    {
      id_zona: "ZD-01",
      nombre_zona: "Ladera Alto Bonito",
      localidad: "Localidad Occidente",
      barrios: ["Alto Bonito"],
      orden_intervencion: 1,
      priority_score: 96,
      tipo_amenaza: "deslizamiento" as const,
      medida_principal: "MITIGAR" as const,
      medidas_complementarias: ["REUBICAR" as const],
      intervenciones_por_medida: { REUBICAR: 1, MITIGAR: 2, VIGILAR: 0, COMUNICAR: 0 },
      porque_explicable: ["3 críticos"],
      acciones_concretas: ["Muro y mejoramiento"],
      inmuebles_total: 70,
      inmuebles_altos_antes: 9,
      inmuebles_moderados_antes: 27,
      inmuebles_bajos_antes: 31,
      inmuebles_criticos_antes: 3,
      inmuebles_criticos_despues: 1,
      inmuebles_criticos_mitigados: 2,
      personas_total: 360,
      personas_critico_antes: 27,
      menores_5_critico_antes: 9,
      menores_5_critico_despues: 2,
      adultos_mayores_critico_antes: 3,
      adultos_mayores_critico_despues: 1,
      discapacidad_critico_antes: 2,
      discapacidad_critico_despues: 1,
      obras_2026_sin_visita: 4,
      hogares_total: 94,
      hogares_acepta_notificaciones: 74,
      costo_mitigar_cop: 336_000_000,
      costo_reubicar_cop: 1_620_000_000,
      costo_fase_48h_cop: 1_400_000,
      costo_fase_estructural_cop: 191_000_000,
      costo_plan_recomendado_cop: 192_400_000,
      supuestos_costeo: ["Unitarios"],
      umbral_lluvia_mm_h: 35,
    },
  ];

  const plan: ResumenPlanZonaItem[] = await resumenPlanZona("ZD-01", async () => ({
    zones: mockedZones,
  }));

  assert.equal(plan.length, 1);
  assert.equal(plan[0].inmuebles_criticos_despues, 1);
  assert.equal(plan[0].menores_5_critico_despues, 2);
  assert.equal(plan[0].adultos_mayores_critico_despues, 1);
  assert.equal(plan[0].discapacidad_critico_despues, 1);
  assert.equal(plan[0].vulnerables_critico_despues, 4);
  assert.equal(plan[0].costo_plan_recomendado_cop, 192_400_000);

  // Rechaza afirmar 0 vulnerables cuando quedan 4 vulnerables residuales
  const badZeroVuln = validateGestionBriefFidelity(
    "En ZD-01 quedan 0 personas vulnerables en condición crítica.",
    plan,
  );
  assert.equal(badZeroVuln.valid, false);

  // Rechaza cifras inventadas no presentes en el plan
  const badHallucinatedNumber = validateGestionBriefFidelity(
    "En ZD-01 se benefician 999 viviendas con datos sintéticos.",
    plan,
  );
  assert.equal(badHallucinatedNumber.valid, false);

  // Acepta resumen fiel con población vulnerable residual != 0
  const goodSummary = validateGestionBriefFidelity(
    "Datos sintéticos: en ZD-01 los críticos pasan de 3 a 1 (2 mitigados), permaneciendo 4 vulnerables residuales (2 menores <5a, 1 adultos 60+, 1 discapacidad) con plan recomendado de 192 M COP.",
    plan,
  );
  assert.equal(goodSummary.valid, true, goodSummary.reason);
});

test("qvacClient admite localhost/127.0.0.1 y rechaza nubes externas", async () => {
  assert.equal(isAllowedQvacEndpoint("https://64.226.114.64/v1/chat/completions"), true);
  assert.equal(isAllowedQvacEndpoint("http://127.0.0.1:3010/v1/chat/completions"), true);
  assert.equal(isAllowedQvacEndpoint("http://localhost:3010/v1/chat/completions"), true);
  assert.equal(isAllowedQvacEndpoint("https://api.openai.com/v1/chat/completions"), false);

  const localRes = await createQvacClient(
    { url: "http://127.0.0.1:3010/v1/chat/completions", token: "", model: "qvac-local" },
    async (url) => {
      assert.equal(url, "http://127.0.0.1:3010/v1/chat/completions");
      return Response.json({ choices: [{ message: { content: "OK local", tool_calls: [] } }] });
    },
  ).complete([{ role: "user", content: "Hola" }]);
  assert.equal(localRes.content, "OK local");
});

test("POST /api/public/assistant pasa por citizenAssistant y /tts respeta Ley 1581 y fallback", async () => {
  const bridgeDisabled = createQvacLocalBridge({ enabled: false, url: "http://127.0.0.1:3010" });
  const app = createAssistantRoutes({
    citizenAssistant: async (_topic, facts) => ({
      facts: [...facts].reverse(),
      source: "qvac",
    }),
    localBridge: bridgeDisabled,
  });

  const guideRes = await app.request("/api/public/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool: "guia_que_hacer", amenaza: "inundacion", fase: "durante" }),
  });
  assert.equal(guideRes.status, 200);
  const guideJson = (await guideRes.json()) as {
    data: string[];
    summary_lines: string[];
    assistant_source: string;
  };
  assert.equal(guideJson.assistant_source, "qvac");
  assert.equal(guideJson.summary_lines.length, guideJson.data.length);

  const openRes = await app.request("/api/public/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool: "buscar_orientacion_abierta", query: "SIAPE" }),
  });
  assert.equal(openRes.status, 200);
  const openJson = (await openRes.json()) as {
    data: string[];
    rag_source: string;
    assistant_source: string;
  };
  assert.equal(openJson.rag_source, "lexical");
  assert.equal(openJson.assistant_source, "qvac");
  assert.ok(openJson.data.some((line) =>
    line.includes("Plan comunitario SIAPE") &&
    line.includes("Cancha de futbol") &&
    !line.includes("ruta por confirmar"),
  ));

  const ttsDisabledRes = await app.request("/api/public/assistant/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Evita cruzar arroyos." }),
  });
  assert.equal(ttsDisabledRes.status, 503);

  const ttsPiiBlocked = await app.request("/api/public/assistant/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Mi ficha es FICHA-ZD01-DEMO" }),
  });
  assert.equal(ttsPiiBlocked.status, 400);

  const fakeWav = Buffer.alloc(60);
  fakeWav.write("RIFF", 0, "ascii");
  const bridgeEnabled = createQvacLocalBridge(
    { enabled: true, url: "http://127.0.0.1:3010" },
    async () =>
      new Response(fakeWav, {
        status: 200,
        headers: { "Content-Type": "audio/wav" },
      }),
  );
  const appWithTts = createAssistantRoutes({ localBridge: bridgeEnabled });
  const ttsOkRes = await appWithTts.request("/api/public/assistant/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Evita cruzar arroyos." }),
  });
  assert.equal(ttsOkRes.status, 200);
  assert.equal(ttsOkRes.headers.get("content-type"), "audio/wav");

  const campoApp = createCampoRoutes(undefined, bridgeDisabled);
  const unauthTranscribe = await campoApp.request("/api/campo/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio_base64: Buffer.from([1, 2, 3]).toString("base64") }),
  });
  assert.equal(unauthTranscribe.status, 401);
});
