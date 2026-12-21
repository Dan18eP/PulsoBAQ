import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

export type FzapSendResult =
  | { status: "accepted"; messageId: string }
  | { status: "not_configured" }
  | { status: "failed"; error?: string };

export interface FzapConfig {
  apiUrl: string;
  apiKey: string;
  instanceId: string;
  testRecipient: string;
  communityGroupJid: string;
}

export interface FzapAdapter {
  isConfigured(): boolean;
  sendText(to: string, text: string): Promise<FzapSendResult>;
  sendAudio(to: string, audioBuffer: Buffer, mimeType?: string): Promise<FzapSendResult>;
  downloadMedia(urlOrId: string): Promise<Buffer | null>;
  downloadAudioMessage(audioMeta: Record<string, unknown>): Promise<Buffer | null>;
  sendTestAlert(message: string, audioWav?: Buffer | null): Promise<FzapSendResult>;
  sendCommunityGroupBroadcast(
    message: string,
    audioWav?: Buffer | null,
  ): Promise<FzapSendResult>;
}

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

export function parseSafeFzapOrigin(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === "https:") {
      return parsed.toString().replace(/\/+$/, "");
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "localhost" ||
        parsed.hostname === "::1")
    ) {
      return parsed.toString().replace(/\/+$/, "");
    }
    return null;
  } catch {
    return null;
  }
}

export function maskWhatsappTarget(target: string): string {
  const clean = target.trim();
  if (!clean) return "WhatsApp no configurado";
  if (clean.endsWith("@g.us")) {
    return "Grupo comunitario WhatsApp";
  }
  const digits = clean.replace(/@s\.whatsapp\.net$/i, "").replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

export function verifyFzapWebhookSecret(
  provided: string | undefined,
  expected: string,
): boolean {
  const cleanExpected = expected.trim();
  const cleanProvided = typeof provided === "string" ? provided.trim() : "";
  if (!cleanExpected || !cleanProvided) return false;
  const a = createHash("sha256").update(cleanProvided, "utf8").digest();
  const b = createHash("sha256").update(cleanExpected, "utf8").digest();
  return timingSafeEqual(a, b);
}

function normalizeRecipientTarget(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed;
  return trimmed.replace(/\D/g, "");
}

function extractMessageId(body: unknown): string | null {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    const data = (rec.data && typeof rec.data === "object" ? rec.data : rec) as Record<
      string,
      unknown
    >;
    for (const key of ["Id", "id", "messageId", "MessageID"]) {
      const val = data[key];
      if (typeof val === "string" && val.trim()) return val.trim();
      if (typeof val === "number" && Number.isFinite(val)) return String(val);
    }
  }
  return null;
}

function extractProviderFailure(body: unknown): string | null {
  if (!body || typeof body !== "object") {
    return "FZAP devolvió respuesta vacía o inválida";
  }
  const rec = body as Record<string, unknown>;
  const data = (rec.data && typeof rec.data === "object" ? rec.data : rec) as Record<
    string,
    unknown
  >;
  if (rec.success === false || rec.ok === false || data.success === false || data.ok === false) {
    return typeof rec.error === "string" && rec.error.trim()
      ? rec.error.trim()
      : "FZAP rechazó el envío";
  }
  const statusVal = String(data.status ?? rec.status ?? "").trim().toLowerCase();
  if (statusVal === "failed" || statusVal === "error") {
    return typeof rec.error === "string" && rec.error.trim()
      ? rec.error.trim()
      : "FZAP reportó error en el envío";
  }
  if (typeof rec.error === "string" && rec.error.trim()) {
    return rec.error.trim();
  }
  return null;
}

async function readBoundedResponseBytes(res: Response, maxBytes: number): Promise<Buffer | null> {
  const headerLen = Number(res.headers.get("content-length"));
  if (Number.isFinite(headerLen) && headerLen > maxBytes) {
    return null;
  }
  if (!res.body) {
    const arr = new Uint8Array(await res.arrayBuffer());
    return arr.byteLength > 0 && arr.byteLength <= maxBytes ? Buffer.from(arr) : null;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  return total > 0 ? Buffer.concat(chunks) : null;
}

export function createFzapAdapter(
  config: Partial<FzapConfig> = {},
  fetchImpl: typeof fetch = fetch,
): FzapAdapter {
  const resolved: FzapConfig = {
    apiUrl: config.apiUrl ?? env.fzapApiUrl,
    apiKey: config.apiKey ?? env.fzapApiKey,
    instanceId: config.instanceId ?? env.fzapInstanceId,
    testRecipient: config.testRecipient ?? env.whatsappTestRecipient,
    communityGroupJid: config.communityGroupJid ?? env.fzapCommunityGroupJid,
  };

  const baseUrl = parseSafeFzapOrigin(resolved.apiUrl);
  const apiKey = resolved.apiKey.trim();
  const configured = Boolean(baseUrl && apiKey);

  const authHeaders = () => ({
    "Content-Type": "application/json",
    token: apiKey,
    Authorization: `Bearer ${apiKey}`,
    "x-instance-id": resolved.instanceId,
  });

  async function postJson(path: string, payload: Record<string, unknown>): Promise<FzapSendResult> {
    if (!configured || !baseUrl) {
      return { status: "not_configured" };
    }
    try {
      const res = await fetchImpl(`${baseUrl}${path}`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return { status: "failed", error: `HTTP ${res.status}` };
      }
      const data = await res.json().catch(() => null);
      const failure = extractProviderFailure(data);
      if (failure) {
        return { status: "failed", error: failure };
      }
      const messageId = extractMessageId(data);
      if (!messageId) {
        return {
          status: "failed",
          error: "FZAP no devolvió identificador de mensaje verificable",
        };
      }
      return { status: "accepted", messageId };
    } catch {
      return { status: "failed", error: "FZAP unreachable" };
    }
  }

  const adapter: FzapAdapter = {
    isConfigured() {
      return configured;
    },

    async sendText(to, text) {
      const target = normalizeRecipientTarget(to);
      const cleanText = text.trim().slice(0, 4000);
      if (!target || !cleanText) {
        return { status: "failed", error: "Destino o mensaje vacío" };
      }
      return postJson("/chat/send/text", { Phone: target, Body: cleanText });
    },

    async sendAudio(to, audioBuffer, mimeType = "audio/wav") {
      const target = normalizeRecipientTarget(to);
      if (!target || audioBuffer.byteLength === 0 || audioBuffer.byteLength > MAX_MEDIA_BYTES) {
        return { status: "failed", error: "Audio inválido para WhatsApp" };
      }
      const isOgg =
        audioBuffer.byteLength >= 4 &&
        audioBuffer.toString("ascii", 0, 4) === "OggS";
      const safeMime = isOgg
        ? "audio/ogg"
        : mimeType.split(";")[0]?.trim() || "audio/wav";
      const dataUri = `data:${safeMime};base64,${audioBuffer.toString("base64")}`;
      return postJson("/chat/send/audio", { Phone: target, Audio: dataUri });
    },

    async downloadAudioMessage(audioMeta) {
      if (!configured || !baseUrl) return null;
      const url = String(audioMeta.url ?? audioMeta.URL ?? "").trim();
      const directPath = String(audioMeta.directPath ?? audioMeta.DirectPath ?? "").trim();
      const mediaKey = String(audioMeta.mediaKey ?? audioMeta.MediaKey ?? "").trim();
      const fileEncSha256 = String(
        audioMeta.fileEncSha256 ?? audioMeta.fileEncSHA256 ?? audioMeta.FileEncSHA256 ?? "",
      ).trim();
      const fileSha256 = String(
        audioMeta.fileSha256 ?? audioMeta.fileSHA256 ?? audioMeta.FileSHA256 ?? "",
      ).trim();
      const fileLengthRaw = Number(audioMeta.fileLength ?? audioMeta.FileLength ?? 0);
      const mimeType = String(audioMeta.mimetype ?? audioMeta.mimeType ?? "audio/ogg").trim();

      if (!mediaKey || (!url && !directPath)) {
        return null;
      }

      try {
        const res = await fetchImpl(`${baseUrl}/chat/downloadaudio`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            ...(url ? { url } : {}),
            ...(directPath ? { directPath } : {}),
            mediaKey,
            ...(fileEncSha256 ? { fileEncSha256 } : {}),
            ...(fileSha256 ? { fileSha256 } : {}),
            ...(Number.isFinite(fileLengthRaw) && fileLengthRaw > 0 ? { fileLength: fileLengthRaw } : {}),
            mimeType,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) return null;
        const json = (await res.json().catch(() => null)) as
          | { data?: { data?: unknown } | string }
          | null;
        const rawData =
          typeof json?.data === "string"
            ? json.data
            : json?.data && typeof json.data === "object" && typeof json.data.data === "string"
              ? json.data.data
              : "";
        if (!rawData) return null;
        const b64 = rawData.includes(",") ? (rawData.split(",")[1] ?? "") : rawData;
        const buf = Buffer.from(b64.trim(), "base64");
        return buf.byteLength > 0 && buf.byteLength <= MAX_MEDIA_BYTES ? buf : null;
      } catch {
        return null;
      }
    },

    async downloadMedia(urlOrId) {
      const trimmed = urlOrId.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith("data:")) {
        const commaIdx = trimmed.indexOf(",");
        if (commaIdx <= 0) return null;
        const buf = Buffer.from(trimmed.slice(commaIdx + 1), "base64");
        return buf.byteLength > 0 && buf.byteLength <= MAX_MEDIA_BYTES ? buf : null;
      }
      if (!configured || !baseUrl) return null;
      try {
        const expectedOrigin = new URL(baseUrl).origin;
        const candidateUrl = trimmed.startsWith("/")
          ? new URL(trimmed, baseUrl)
          : new URL(trimmed);
        if (candidateUrl.origin !== expectedOrigin) {
          return null;
        }
        const res = await fetchImpl(candidateUrl.toString(), {
          method: "GET",
          headers: { token: apiKey, Authorization: `Bearer ${apiKey}` },
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return null;
        return await readBoundedResponseBytes(res, MAX_MEDIA_BYTES);
      } catch {
        return null;
      }
    },

    async sendTestAlert(message, audioWav) {
      const recipient = normalizeRecipientTarget(resolved.testRecipient);
      if (!configured || !recipient) {
        return { status: "not_configured" };
      }
      const textRes = await adapter.sendText(recipient, message);
      if (textRes.status === "accepted" && audioWav && audioWav.byteLength > 0) {
        await adapter.sendAudio(recipient, audioWav, "audio/wav").catch(() => null);
      }
      return textRes;
    },

    async sendCommunityGroupBroadcast(message, audioWav) {
      const groupJid = resolved.communityGroupJid.trim();
      if (!configured || !groupJid.endsWith("@g.us")) {
        return { status: "not_configured" };
      }
      const textRes = await adapter.sendText(groupJid, message);
      if (textRes.status === "accepted" && audioWav && audioWav.byteLength > 0) {
        await adapter.sendAudio(groupJid, audioWav, "audio/wav").catch(() => null);
      }
      return textRes;
    },
  };

  return adapter;
}
