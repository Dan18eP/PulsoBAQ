import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import {
  cosineSimilarity,
  loadTerritorialKnowledgeChunks,
  rankChunksByEmbedding,
  rankChunksLexical,
} from "../src/rag.js";
import type { LocalQvacRuntime } from "../src/sdk-runtime.js";
import { createQvacLocalServer } from "../src/server.js";
import { encodePcmToWav } from "../src/wav.js";

test("encodePcmToWav genera cabecera RIFF/WAVE válida sin FFmpeg", () => {
  const wav = encodePcmToWav([0, 0.5, -0.5, 0], 16000);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.toString("ascii", 36, 40), "data");
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(wav.readUInt32LE(40), 8);
  assert.equal(wav.length, 52);
});

test("RAG territorial carga guías reales y planes comunitarios de PulsoBQ", async () => {
  const chunks = await loadTerritorialKnowledgeChunks();
  assert.ok(chunks.length >= 10, "Debe cargar guías, planes comunitarios y zonas");
  assert.ok(chunks.some((c) => c.id.startsWith("guia:inundacion:")));
  assert.ok(chunks.some((c) => c.id.startsWith("plan:")));

  const lexicalHits = rankChunksLexical(chunks, "arroyo inundacion evacuacion", 3);
  assert.ok(lexicalHits.length > 0);
  assert.ok(lexicalHits[0].score > 0);

  const vecHits = rankChunksByEmbedding(
    chunks.slice(0, 2),
    [
      [1, 0],
      [0, 1],
    ],
    [0.9, 0.1],
    1,
  );
  assert.equal(vecHits.length, 1);
  assert.equal(vecHits[0].id, chunks[0].id);
  assert.ok(cosineSimilarity([1, 0], [1, 0]) > 0.99);
});

test("Servidor HTTP qvac-local enruta chat, TTS WAV, Whisper y RAG sin pesos reales", async () => {
  const mockRuntime: LocalQvacRuntime = {
    status: () => ({
      llm: true,
      embed: true,
      tts: true,
      stt: true,
      loadedModels: ["llm:mock"],
      hardwareProfile: "20gb-ram-vega7-lazy-q4",
    }),
    complete: async () => ({
      content: null,
      toolCalls: [
        {
          id: "call-local-1",
          type: "function",
          function: { name: "resumen_plan_zona", arguments: "{}" },
        },
      ],
    }),
    synthesizeWav: async () => encodePcmToWav([0, 1200, -1200, 0], 24000),
    transcribeBytes: async () => "¿Qué riesgo tiene San Isidro?",
    searchRag: async (query) => [
      {
        id: "guia:inundacion:durante",
        title: "Guía Inundación (Durante)",
        source: "data/clean/guia_ciudadana_amenazas.json",
        text: `Resultado para ${query}`,
        score: 0.95,
      },
    ],
    dispose: async () => {},
  };

  const server = createQvacLocalServer(mockRuntime);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);

    const chat = await fetch(`${base}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hola" }] }),
    });
    assert.equal(chat.status, 200);
    const chatBody = (await chat.json()) as {
      choices: Array<{ message: { tool_calls?: Array<{ id: string }> } }>;
    };
    assert.equal(chatBody.choices[0].message.tool_calls?.[0]?.id, "call-local-1");

    const tts = await fetch(`${base}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Evita cruzar arroyos." }),
    });
    assert.equal(tts.status, 200);
    assert.equal(tts.headers.get("content-type"), "audio/wav");
    const wavBuf = Buffer.from(await tts.arrayBuffer());
    assert.equal(wavBuf.toString("ascii", 0, 4), "RIFF");

    const stt = await fetch(`${base}/transcribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audio_base64: Buffer.from([1, 2, 3]).toString("base64"),
        mime_type: "audio/ogg",
      }),
    });
    assert.equal(stt.status, 200);
    assert.deepEqual(await stt.json(), { text: "¿Qué riesgo tiene San Isidro?" });

    const rag = await fetch(`${base}/rag/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "arroyo" }),
    });
    assert.equal(rag.status, 200);
    const ragBody = (await rag.json()) as { hits: Array<{ id: string }> };
    assert.equal(ragBody.hits[0].id, "guia:inundacion:durante");
  } finally {
    server.close();
    await mockRuntime.dispose();
  }
});
