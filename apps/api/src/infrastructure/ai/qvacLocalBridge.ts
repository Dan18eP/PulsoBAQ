import { env } from "../config/env.js";

export interface RagSearchHit {
  id: string;
  title: string;
  source: string;
  text: string;
  score: number;
}

export interface QvacLocalBridge {
  isEnabled(): boolean;
  synthesizeSpeech(text: string, format?: "wav" | "ogg"): Promise<Buffer | null>;
  transcribeAudio(audio: Uint8Array, mimeType?: string): Promise<string | null>;
  searchRag(query: string, topK?: number): Promise<RagSearchHit[]>;
}

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_TTS_BYTES = 10 * 1024 * 1024;

function isLoopbackOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "localhost" ||
        parsed.hostname === "::1") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function createQvacLocalBridge(
  config = {
    enabled: env.qvacLocalEnabled,
    url: env.qvacLocalUrl,
  },
  fetchImpl: typeof fetch = fetch,
): QvacLocalBridge {
  const baseUrl = config.url.trim().replace(/\/+$/, "");
  const available = Boolean(config.enabled && baseUrl && isLoopbackOrigin(baseUrl));

  return {
    isEnabled() {
      return available;
    },

    async synthesizeSpeech(text: string, format: "wav" | "ogg" = "wav"): Promise<Buffer | null> {
      if (!available) return null;
      const clean = text.trim().slice(0, 600);
      if (!clean) return null;
      try {
        const res = await fetchImpl(`${baseUrl}/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: clean,
            ...(format === "ogg" ? { format: "ogg" } : {}),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 44 || buf.length > MAX_TTS_BYTES) return null;
        return buf;
      } catch {
        return null;
      }
    },

    async transcribeAudio(
      audio: Uint8Array,
      mimeType = "audio/ogg",
    ): Promise<string | null> {
      if (!available) return null;
      if (!audio.byteLength || audio.byteLength > MAX_AUDIO_BYTES) return null;
      try {
        const res = await fetchImpl(`${baseUrl}/transcribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio_base64: Buffer.from(audio).toString("base64"),
            mime_type: mimeType,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) return null;
        const payload = (await res.json().catch(() => null)) as
          | { text?: unknown }
          | null;
        if (typeof payload?.text !== "string") return null;
        const transcript = payload.text.trim();
        return transcript.length > 0 ? transcript : null;
      } catch {
        return null;
      }
    },

    async searchRag(query: string, topK = 3): Promise<RagSearchHit[]> {
      if (!available) return [];
      const clean = query.trim().slice(0, 240);
      if (!clean) return [];
      try {
        const res = await fetchImpl(`${baseUrl}/rag/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: clean, top_k: topK }),
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return [];
        const payload = (await res.json().catch(() => null)) as
          | { hits?: unknown }
          | null;
        if (!Array.isArray(payload?.hits)) return [];
        return payload.hits.filter(
          (item): item is RagSearchHit =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as RagSearchHit).id === "string" &&
            typeof (item as RagSearchHit).title === "string" &&
            typeof (item as RagSearchHit).source === "string" &&
            typeof (item as RagSearchHit).text === "string" &&
            typeof (item as RagSearchHit).score === "number",
        );
      } catch {
        return [];
      }
    },
  };
}
