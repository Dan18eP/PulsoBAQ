import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadTerritorialKnowledgeChunks,
  rankChunksByEmbedding,
  rankChunksLexical,
  type KnowledgeChunk,
  type RagHit,
} from "./rag.js";
import { encodePcmToWav } from "./wav.js";

export interface LocalRuntimeCapabilities {
  llm: boolean;
  embed: boolean;
  tts: boolean;
  stt: boolean;
  loadedModels: string[];
  hardwareProfile: string;
}

export interface LocalCompletionMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export interface LocalCompletionTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface LocalQvacRuntime {
  status(): LocalRuntimeCapabilities;
  complete(
    messages: readonly LocalCompletionMessage[],
    tools?: readonly LocalCompletionTool[],
  ): Promise<{
    content: string | null;
    toolCalls: Array<{
      id: string;
      type: "function";
      function: { name: string; arguments: string };
    }>;
  }>;
  synthesizeWav(text: string): Promise<Buffer>;
  transcribeBytes(audio: Uint8Array, mimeType?: string): Promise<string>;
  searchRag(query: string, topK?: number): Promise<RagHit[]>;
  dispose(): Promise<void>;
}

type RoleSlot = "llm" | "embed" | "tts" | "stt";

export function createQvacSdkRuntime(options: {
  repoRoot?: string;
  singleHeavyModel?: boolean;
} = {}): LocalQvacRuntime {
  const singleHeavyModel =
    options.singleHeavyModel ?? process.env.QVAC_LOCAL_SINGLE_HEAVY_MODEL !== "false";

  const loadedIds = new Map<RoleSlot, string>();
  let chunksCache: KnowledgeChunk[] | null = null;
  let chunkVectorsCache: number[][] | null = null;

  async function getSdk() {
    return import("@qvac/sdk");
  }

  async function ensureSlotLoaded(slot: RoleSlot): Promise<string> {
    const existing = loadedIds.get(slot);
    if (existing) return existing;

    const sdk = await getSdk();

    // En equipos de 20 GB RAM + GPU integrada (Vega 7), descargamos otro modelo pesado previo
    if (singleHeavyModel && slot !== "embed") {
      for (const other of ["llm", "tts", "stt"] as const) {
        if (other === slot) continue;
        const otherId = loadedIds.get(other);
        if (otherId) {
          await sdk.unloadModel({ modelId: otherId }).catch(() => {});
          loadedIds.delete(other);
        }
      }
    }

    let modelId: string;
    if (slot === "llm") {
      const customSrc = process.env.QVAC_LOCAL_LLM_SRC?.trim();
      modelId = customSrc
        ? await sdk.loadModel({
            modelSrc: customSrc,
            modelType: "llamacpp-completion",
            modelConfig: { ctxSize: 2048 },
          })
        : await sdk.loadModel({
            modelSrc: sdk.LLAMA_3_2_1B_INST_Q4_0,
            modelConfig: { ctxSize: 2048 },
          });
    } else if (slot === "embed") {
      const customSrc = process.env.QVAC_LOCAL_EMBED_SRC?.trim();
      modelId = customSrc
        ? await sdk.loadModel({
            modelSrc: customSrc,
            modelType: "llamacpp-embedding",
          })
        : await sdk.loadModel({
            modelSrc: sdk.EMBEDDINGGEMMA_300M_Q4_0,
          });
    } else if (slot === "tts") {
      const customSrc = process.env.QVAC_LOCAL_TTS_SRC?.trim();
      modelId = customSrc
        ? await sdk.loadModel({
            modelSrc: customSrc,
            modelType: "tts-ggml",
            modelConfig: { ttsEngine: "supertonic", language: "es" },
          })
        : await sdk.loadModel({
            modelSrc: sdk.TTS_MULTILINGUAL_SUPERTONIC3_Q4_0,
            modelConfig: { ttsEngine: "supertonic", language: "es" },
          });
    } else {
      const customSrc = process.env.QVAC_LOCAL_STT_SRC?.trim();
      modelId = customSrc
        ? await sdk.loadModel({
            modelSrc: customSrc,
            modelType: "whispercpp-transcription",
            modelConfig: { language: "es" },
          })
        : await sdk.loadModel({
            modelSrc: sdk.WHISPER_SPANISH_TINY_Q8_0,
            modelConfig: { language: "es" },
          });
    }

    loadedIds.set(slot, modelId);
    return modelId;
  }

  return {
    status(): LocalRuntimeCapabilities {
      return {
        llm: true,
        embed: true,
        tts: true,
        stt: true,
        loadedModels: Array.from(loadedIds.entries()).map(([k, v]) => `${k}:${v}`),
        hardwareProfile: "20gb-ram-vega7-lazy-q4",
      };
    },

    async complete(messages, tools = []) {
      const sdk = await getSdk();
      const modelId = await ensureSlotLoaded("llm");
      const history = messages.map((m) => ({
        role: m.role === "tool" ? ("user" as const) : m.role,
        content: m.content ?? "",
      }));

      const sdkTools = tools.map((t) => ({
        type: "function" as const,
        name: t.function.name,
        description: t.function.description,
        parameters: {
          type: "object" as const,
          properties:
            (t.function.parameters.properties as Record<string, Record<string, unknown>> | undefined) ??
            {},
          ...(Array.isArray(t.function.parameters.required)
            ? { required: t.function.parameters.required as string[] }
            : {}),
        },
      }));

      const run = sdk.completion({
        modelId,
        history,
        stream: false,
        ...(sdkTools.length ? { tools: sdkTools as unknown as Parameters<typeof sdk.completion>[0]["tools"] } : {}),
      });

      const final = await run.final;
      const calls = (await final.toolCalls).map(
        (tc: { id?: string; name: string; arguments: unknown }, index: number) => ({
          id: tc.id || `qvac-local-call-${index + 1}`,
          type: "function" as const,
          function: {
            name: tc.name,
            arguments:
              typeof tc.arguments === "string"
                ? tc.arguments
                : JSON.stringify(tc.arguments ?? {}),
          },
        }),
      );

      return {
        content: typeof final.contentText === "string" && final.contentText.length > 0
          ? final.contentText
          : null,
        toolCalls: calls,
      };
    },

    async synthesizeWav(text: string): Promise<Buffer> {
      const sdk = await getSdk();
      const modelId = await ensureSlotLoaded("tts");
      const tts = sdk.textToSpeech({
        modelId,
        text: text.trim().slice(0, 600),
        stream: false,
      });
      const [samples, sampleRate] = await Promise.all([tts.buffer, tts.sampleRate]);
      await tts.done;
      return encodePcmToWav(samples, sampleRate ?? 24000);
    },

    async transcribeBytes(audio: Uint8Array, mimeType = "audio/wav"): Promise<string> {
      const sdk = await getSdk();
      const modelId = await ensureSlotLoaded("stt");
      const ext = mimeType.includes("ogg")
        ? ".ogg"
        : mimeType.includes("webm")
          ? ".webm"
          : ".wav";
      const tempDir = await mkdtemp(join(tmpdir(), "pulso-qvac-stt-"));
      const tempFile = join(tempDir, `note${ext}`);
      try {
        await writeFile(tempFile, audio);
        const text = await sdk.transcribe({ modelId, audioChunk: tempFile });
        return typeof text === "string" ? text.trim() : "";
      } finally {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
    },

    async searchRag(query: string, topK = 3): Promise<RagHit[]> {
      if (!chunksCache) {
        chunksCache = await loadTerritorialKnowledgeChunks(options.repoRoot);
      }
      if (!chunksCache.length) return [];

      try {
        const sdk = await getSdk();
        const modelId = await ensureSlotLoaded("embed");
        let vectors = chunkVectorsCache;
        if (!vectors) {
          const batched = await sdk.embedBatch({
            modelId,
            inputs: chunksCache.map((c) => `${c.title}. ${c.text}`),
          });
          vectors = batched.embedding;
          chunkVectorsCache = vectors;
        }
        const qVec = await sdk.embed({ modelId, text: query });
        return rankChunksByEmbedding(chunksCache, vectors, qVec.embedding, topK);
      } catch {
        // Fallback léxico determinístico si los pesos de embedding aún no están descargados
        return rankChunksLexical(chunksCache, query, topK);
      }
    },

    async dispose(): Promise<void> {
      try {
        const sdk = await getSdk();
        for (const id of loadedIds.values()) {
          await sdk.unloadModel({ modelId: id }).catch(() => {});
        }
        loadedIds.clear();
        await sdk.close();
      } catch {
        // Ignora si el SDK no llegó a inicializar worker
      }
    },
  };
}
