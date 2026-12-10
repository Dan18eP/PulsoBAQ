import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import {
  cosineSimilarity,
  loadTerritorialKnowledgeChunks,
  rankChunksByEmbedding,
  rankChunksLexical,
} from "../src/rag.js";
import { createQvacSdkRuntime, type LocalQvacRuntime } from "../src/sdk-runtime.js";
import { decodeSpeechAudio } from "../src/speech-audio.js";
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

test("Whisper recibe PCM en memoria y el chat espera antes de descargar su modelo", async () => {
  let startVoice!: () => void;
  let rejectVoice!: (error: Error) => void;
  const voiceStarted = new Promise<void>((resolve) => { startVoice = resolve; });
  const voiceFinished = new Promise<string>((_resolve, reject) => { rejectVoice = reject; });
  const events: string[] = [];
  const note = Uint8Array.of(1, 2, 3);
  const pcm = Buffer.from([0, 0, 127, 0]);
  const sdk = {
    WHISPER_SPANISH_TINY_Q8_0: "whisper",
    LLAMA_3_2_1B_INST_Q4_0: "llama",
    async loadModel({ modelSrc }: { modelSrc: string }) {
      events.push("load:" + modelSrc);
      return modelSrc;
    },
    async unloadModel({ modelId }: { modelId: string }) {
      events.push("unload:" + modelId);
    },
    async transcribe({ audioChunk }: { audioChunk: Buffer }) {
      assert.equal(audioChunk, pcm);
      events.push("voice");
      startVoice();
      return voiceFinished;
    },
    completion() {
      events.push("chat");
      return { final: Promise.resolve({ contentText: "Hola", toolCalls: Promise.resolve([]) }) };
    },
    async close() {
      events.push("close");
    },
  };
  const runtime = createQvacSdkRuntime({
    singleHeavyModel: true,
    loadSdk: async () => sdk as unknown as typeof import("@qvac/sdk"),
    decodeAudio: async (audio) => {
      assert.equal(audio, note);
      return pcm;
    },
  });

  const voice = runtime.transcribeBytes(note, "audio/ogg");
  const voiceRejected = assert.rejects(voice, /Whisper interrumpido/);
  const chat = runtime.complete([{ role: "user", content: "Hola" }]);
  await voiceStarted;
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ["load:whisper", "voice"]);

  // A failed operation must release the queue for the next request.
  rejectVoice(new Error("Whisper interrumpido"));
  await voiceRejected;
  assert.deepEqual(await chat, { content: "Hola", toolCalls: [] });
  await runtime.dispose();
  assert.deepEqual(events, [
    "load:whisper", "voice", "unload:whisper", "load:llama", "chat", "unload:llama", "close",
  ]);
});

const ffmpegAvailable = spawnSync("ffmpeg", ["-version"], { windowsHide: true }).status === 0;

test("FFmpeg decodifica WAV, Ogg/Opus y WebM/Opus a PCM por tuberías", {
  skip: !ffmpegAvailable && "FFmpeg no está en PATH",
}, async () => {
  const wav = encodePcmToWav(Array.from({ length: 1600 }, (_, i) => Math.sin(i / 20) * 0.5), 16000);
  const pcm = await decodeSpeechAudio(wav);
  assert.deepEqual(pcm, wav.subarray(44));
  for (const container of ["ogg", "webm"]) {
    const encoded = spawnSync("ffmpeg", [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
      "-c:a", "libopus", "-f", container, "pipe:1",
    ], { input: wav, windowsHide: true });
    assert.equal(encoded.status, 0, encoded.stderr.toString());
    const decoded = await decodeSpeechAudio(encoded.stdout);
    assert.equal(decoded.length, pcm.length, container);
    assert.ok(decoded.some((byte) => byte !== 0), container);
  }
  await assert.rejects(decodeSpeechAudio(Buffer.from("invalid")), /No se pudo decodificar/);
});
