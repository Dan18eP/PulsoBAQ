import { env } from "../config/env.js";

const QVAC_ENDPOINT = "https://64.226.114.64/v1/chat/completions";

export interface QvacToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type QvacMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: QvacToolCall[] }
  | { role: "tool"; content: string; tool_call_id: string };

export interface QvacTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

function isToolCall(value: unknown): value is QvacToolCall {
  if (!value || typeof value !== "object") return false;
  const call = value as Partial<QvacToolCall>;
  return typeof call.id === "string" && call.type === "function"
    && typeof call.function?.name === "string"
    && typeof call.function.arguments === "string";
}

export function createQvacClient(
  config = { url: env.qvacApiUrl, token: env.qvacApiToken, model: env.qvacModel },
  fetchImpl: typeof fetch = fetch,
) {
  return {
    async complete(messages: readonly QvacMessage[], tools: readonly QvacTool[] = []) {
      const url = config.url.trim();
      const token = config.token.trim();
      if (url !== QVAC_ENDPOINT || !token) {
        throw new Error("Configura el endpoint oficial y el token privado de QVAC.");
      }
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: config.model, messages, temperature: 0,
            ...(tools.length ? { tools, tool_choice: "auto" } : {}),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        throw new Error("No se pudo conectar con QVAC.");
      }
      if (!response.ok) throw new Error(`QVAC respondió HTTP ${response.status}.`);
      const payload = await response.json().catch(() => null);
      const message = payload?.choices?.[0]?.message;
      const content = typeof message?.content === "string" ? message.content : null;
      const calls: unknown = message?.tool_calls ?? [];
      if (!Array.isArray(calls) || !calls.every(isToolCall) || (!content && !calls.length)) {
        throw new Error("QVAC no devolvió una respuesta válida.");
      }
      return { content, toolCalls: calls };
    },
  };
}
