import { Hono } from "hono";
import {
  BARRIO_PROMPT,
  ZONA_PROMPT,
  createCitizenChatEngine,
  type CitizenChatEngine,
} from "../../infrastructure/ai/citizenChatEngine.js";
import { env } from "../../infrastructure/config/env.js";
import {
  createFzapAdapter,
  verifyFzapWebhookSecret,
  type FzapAdapter,
} from "../../infrastructure/messaging/fzapAdapter.js";

interface NormalizedWebhookMessage {
  messageId: string;
  fromMe: boolean;
  chatJid: string;
  senderJid: string;
  text: string;
  audioBase64: string;
  audioUrl: string;
  audioMeta: Record<string, unknown> | null;
  mimeType: string;
}

const DEDUPE_TTL_MS = 10 * 60 * 1000;
const PENDING_PROMPT_TTL_MS = 5 * 60 * 1000;
const MAX_WEBHOOK_BODY_BYTES = 8 * 1024 * 1024;
const MAX_DECODED_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_CACHE_ENTRIES = 2000;

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function normalizeWebhookPayload(raw: unknown): NormalizedWebhookMessage | null {
  const root = asRecord(raw);
  if (!root) return null;

  const rootType = typeof root.type === "string" ? root.type.trim() : "";
  if (rootType && rootType !== "Message") {
    return null;
  }

  const event = asRecord(root.event) ?? root;
  const info = asRecord(event.Info) ?? asRecord(event.info);
  const message = asRecord(event.Message) ?? asRecord(event.message);
  const audioMsg = asRecord(message?.audioMessage);
  const extText = asRecord(message?.extendedTextMessage);

  const fromMe = Boolean(info?.IsFromMe ?? root.fromMe ?? false);
  const messageId = String(info?.ID ?? info?.Id ?? root.messageId ?? "").trim();
  const chatJid = String(info?.Chat ?? root.chatJid ?? root.from ?? "").trim();
  const senderJid = String(info?.Sender ?? root.senderJid ?? chatJid).trim();

  const text = String(
    message?.conversation ?? extText?.text ?? root.text ?? "",
  ).trim();

  const rawMime = String(
    root.mimeType ?? audioMsg?.mimetype ?? "",
  ).trim();
  const isAudioEvent = Boolean(audioMsg) || rawMime.toLowerCase().startsWith("audio/");

  const audioBase64 = String(
    root.audioBase64 ??
      (isAudioEvent ? root.base64 : undefined) ??
      audioMsg?.base64 ??
      "",
  ).trim();

  const audioUrl = String(
    root.audioUrl ??
      (isAudioEvent ? root.downloadURL : undefined) ??
      audioMsg?.url ??
      audioMsg?.URL ??
      "",
  ).trim();

  const mimeType = rawMime || "audio/ogg";

  return {
    messageId,
    fromMe,
    chatJid,
    senderJid,
    text,
    audioBase64,
    audioUrl,
    audioMeta: audioMsg,
    mimeType,
  };
}

export function createFzapWebhookRoutes(deps?: {
  webhookSecret?: string;
  fzap?: FzapAdapter;
  chatEngine?: CitizenChatEngine;
  awaitVoiceInWebhook?: boolean;
}) {
  const router = new Hono();
  const webhookSecret = (deps?.webhookSecret ?? env.fzapWebhookSecret).trim();
  const fzap = deps?.fzap ?? createFzapAdapter();
  const chatEngine = deps?.chatEngine ?? createCitizenChatEngine();
  const awaitVoiceInWebhook = deps?.awaitVoiceInWebhook ?? false;
  const seenMessageIds = new Map<string, number>();
  const pendingPromptByChat = new Map<string, { kind: "barrio" | "zona"; expiresAt: number }>();

  function pruneExpiredState(nowMs: number) {
    if (seenMessageIds.size > 500) {
      for (const [id, exp] of seenMessageIds.entries()) {
        if (exp <= nowMs) seenMessageIds.delete(id);
      }
      while (seenMessageIds.size > MAX_CACHE_ENTRIES) {
        const oldestKey = seenMessageIds.keys().next().value;
        if (oldestKey === undefined) break;
        seenMessageIds.delete(oldestKey);
      }
    }
    if (pendingPromptByChat.size > 500) {
      for (const [jid, item] of pendingPromptByChat.entries()) {
        if (item.expiresAt <= nowMs) pendingPromptByChat.delete(jid);
      }
      while (pendingPromptByChat.size > MAX_CACHE_ENTRIES) {
        const oldestKey = pendingPromptByChat.keys().next().value;
        if (oldestKey === undefined) break;
        pendingPromptByChat.delete(oldestKey);
      }
    }
  }

  async function processVoiceMessage(
    replyTo: string,
    msg: NormalizedWebhookMessage,
  ): Promise<"voice" | "voice_fallback"> {
    let audioBytes: Buffer | null = null;
    if (msg.audioBase64) {
      const clean = msg.audioBase64.includes(",")
        ? (msg.audioBase64.split(",")[1] ?? "")
        : msg.audioBase64;
      if (clean.length > 0 && clean.length <= 7_000_000) {
        const candidate = Buffer.from(clean, "base64");
        if (candidate.byteLength > 0 && candidate.byteLength <= MAX_DECODED_AUDIO_BYTES) {
          audioBytes = candidate;
        }
      }
    }
    if ((!audioBytes || audioBytes.byteLength === 0) && msg.audioMeta) {
      audioBytes = await fzap.downloadAudioMessage(msg.audioMeta);
    }
    if ((!audioBytes || audioBytes.byteLength === 0) && msg.audioUrl) {
      audioBytes = await fzap.downloadMedia(msg.audioUrl);
    }

    if (!audioBytes || audioBytes.byteLength === 0) {
      await fzap.sendText(
        replyTo,
        "No pudimos descargar tu nota de voz. Escríbeme el nombre de tu barrio o zona.",
      );
      return "voice_fallback";
    }

    const voiceReply = await chatEngine.handleVoiceQuery(
      audioBytes,
      msg.mimeType,
      { outputFormat: "ogg" },
    );
    await fzap.sendText(replyTo, voiceReply.text);
    if (voiceReply.audioWav) {
      await fzap.sendAudio(
        replyTo,
        voiceReply.audioWav,
        voiceReply.audioMimeType ?? "audio/wav",
      );
    }
    return "voice";
  }

  router.post("/api/webhooks/fzap", async (c) => {
    if (!webhookSecret) {
      return c.json({ error: "Webhook FZAP no configurado." }, 503);
    }

    const providedSecret =
      c.req.header("x-fzap-secret") ??
      c.req.header("x-webhook-secret") ??
      c.req.query("secret");
    if (!verifyFzapWebhookSecret(providedSecret, webhookSecret)) {
      return c.json({ error: "Firma de webhook FZAP inválida." }, 401);
    }

    const contentLength = Number(c.req.header("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
      return c.json({ error: "Payload excede el límite permitido (8 MB)." }, 413);
    }

    const body = await c.req.json().catch(() => null);
    const msg = normalizeWebhookPayload(body);
    if (!msg) {
      return c.json({ ok: true, ignored: true });
    }

    const replyTo = msg.chatJid || msg.senderJid;
    if (
      msg.fromMe ||
      !replyTo ||
      replyTo.endsWith("@g.us") ||
      replyTo.endsWith("@broadcast")
    ) {
      return c.json({ ok: true, ignored: true });
    }

    const nowMs = Date.now();
    pruneExpiredState(nowMs);
    if (msg.messageId) {
      const seenUntil = seenMessageIds.get(msg.messageId);
      if (seenUntil && seenUntil > nowMs) {
        return c.json({ ok: true, ignored: true, deduplicated: true });
      }
      seenMessageIds.set(msg.messageId, nowMs + DEDUPE_TTL_MS);
    }

    if (msg.audioBase64 || msg.audioMeta || msg.audioUrl) {
      if (awaitVoiceInWebhook) {
        const mode = await processVoiceMessage(replyTo, msg);
        return c.json({ ok: true, replied: true, mode });
      }
      void processVoiceMessage(replyTo, msg).catch(() => {});
      return c.json({ ok: true, accepted: true, mode: "voice_async" });
    }

    if (msg.text) {
      const pending = pendingPromptByChat.get(replyTo);
      const replyToPrompt =
        pending && pending.expiresAt > nowMs
          ? pending.kind === "barrio"
            ? BARRIO_PROMPT
            : ZONA_PROMPT
          : undefined;
      pendingPromptByChat.delete(replyTo);

      const textReply = await chatEngine.handleTextQuery(msg.text, {
        ...(replyToPrompt ? { replyToPrompt } : {}),
      });
      if (textReply.forceReplyKind) {
        pendingPromptByChat.set(replyTo, {
          kind: textReply.forceReplyKind,
          expiresAt: Date.now() + PENDING_PROMPT_TTL_MS,
        });
      }
      await fzap.sendText(replyTo, textReply.text);
      return c.json({ ok: true, replied: true, mode: "text" });
    }

    return c.json({ ok: true, ignored: true });
  });

  return router;
}
