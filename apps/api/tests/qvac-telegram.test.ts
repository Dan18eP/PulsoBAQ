import assert from "node:assert/strict";
import test from "node:test";
import { createQvacClient } from "../src/infrastructure/ai/qvacClient.js";
import { verifyTelegramBot } from "../src/infrastructure/messaging/telegramBot.js";
import { createTelegramNotifier } from "../src/infrastructure/messaging/telegramNotify.js";
import type { Api } from "grammy";

const config = {
  url: "https://64.226.114.64/v1/chat/completions",
  token: "fake-qvac-token",
  model: "Qwen3.8-27B-Q4_K_M",
};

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
