import assert from "node:assert/strict";
import test from "node:test";
import { createQvacClient } from "../src/infrastructure/ai/qvacClient.js";
import { citizenIntent, parseBarrioName, verifyTelegramBot } from "../src/infrastructure/messaging/telegramBot.js";
import { createCitizenAssistant } from "../src/infrastructure/ai/citizenAssistant.js";
import { createTelegramNotifier } from "../src/infrastructure/messaging/telegramNotify.js";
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
