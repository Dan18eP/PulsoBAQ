import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import {
  createQvacSdkRuntime,
  transcodeWavToOggOpus,
  type LocalCompletionMessage,
  type LocalCompletionTool,
  type LocalQvacRuntime,
} from "./sdk-runtime.js";

const MAX_BODY_BYTES = 8 * 1024 * 1024;

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error("payload_too_large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : null);
      } catch {
        resolve(null);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

export function createQvacLocalServer(runtime: LocalQvacRuntime) {
  return createServer(async (req, res) => {
    const url = req.url?.split("?")[0] ?? "/";
    try {
      if (req.method === "GET" && url === "/health") {
        return sendJson(res, 200, { ok: true, ...runtime.status() });
      }

      if (req.method === "POST" && url === "/v1/chat/completions") {
        const body = await readJsonBody(req);
        if (!body || !Array.isArray(body.messages)) {
          return sendJson(res, 400, { error: "messages requerido" });
        }
        const messages = body.messages as LocalCompletionMessage[];
        const tools = Array.isArray(body.tools)
          ? (body.tools as LocalCompletionTool[])
          : [];
        const result = await runtime.complete(messages, tools);
        return sendJson(res, 200, {
          choices: [
            {
              index: 0,
              finish_reason: result.toolCalls.length ? "tool_calls" : "stop",
              message: {
                role: "assistant",
                content: result.content,
                ...(result.toolCalls.length ? { tool_calls: result.toolCalls } : {}),
              },
            },
          ],
          model: typeof body.model === "string" ? body.model : "qvac-local",
        });
      }

      if (req.method === "POST" && url === "/tts") {
        const body = await readJsonBody(req);
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        const format = body?.format === "ogg" ? "ogg" : "wav";
        if (!text || text.length > 600) {
          return sendJson(res, 400, { error: "text inválido (1..600 chars)" });
        }
        const wav = await runtime.synthesizeWav(text);
        if (format === "ogg") {
          const ogg = await transcodeWavToOggOpus(wav);
          if (ogg) {
            res.writeHead(200, {
              "Content-Type": "audio/ogg; codecs=opus",
              "Cache-Control": "no-store",
              "Content-Length": String(ogg.length),
            });
            res.end(ogg);
            return;
          }
        }
        res.writeHead(200, {
          "Content-Type": "audio/wav",
          "Cache-Control": "no-store",
          "Content-Length": String(wav.length),
        });
        res.end(wav);
        return;
      }

      if (req.method === "POST" && url === "/transcribe") {
        const body = await readJsonBody(req);
        const b64 = typeof body?.audio_base64 === "string" ? body.audio_base64 : "";
        const mimeType =
          typeof body?.mime_type === "string" ? body.mime_type : "audio/wav";
        if (!b64) return sendJson(res, 400, { error: "audio_base64 requerido" });
        const bytes = Buffer.from(b64, "base64");
        const text = await runtime.transcribeBytes(bytes, mimeType);
        return sendJson(res, 200, { text });
      }

      if (req.method === "POST" && url === "/rag/search") {
        const body = await readJsonBody(req);
        const query = typeof body?.query === "string" ? body.query.trim() : "";
        const topK = typeof body?.top_k === "number" ? body.top_k : 3;
        if (!query) return sendJson(res, 400, { error: "query requerido" });
        const hits = await runtime.searchRag(query, topK);
        return sendJson(res, 200, { hits });
      }

      return sendJson(res, 404, { error: "Ruta no encontrada" });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "error_interno";
      return sendJson(res, msg === "payload_too_large" ? 413 : 500, { error: msg });
    }
  });
}

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase();

if (isMain) {
  const port = Number(process.env.QVAC_LOCAL_PORT ?? 3010);
  const runtime = createQvacSdkRuntime();
  const server = createQvacLocalServer(runtime);

  server.listen(port, "127.0.0.1", () => {
    console.log(`[qvac-local] Worker escuchando solo en http://127.0.0.1:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await runtime.dispose();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}
