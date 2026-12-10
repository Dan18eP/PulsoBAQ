import { Hono } from "hono";
import {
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
  fromMe: boolean;
  chatJid: string;
  senderJid: string;
  text: string;
  audioBase64: string;
  audioUrl: string;
  mimeType: string;
}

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
    fromMe,
    chatJid,
    senderJid,
    text,
    audioBase64,
    audioUrl,
    mimeType,
  };
}

export function createFzapWebhookRoutes(deps?: {
  webhookSecret?: string;
  fzap?: FzapAdapter;
  chatEngine?: CitizenChatEngine;
}) {
  const router = new Hono();
  const webhookSecret = (deps?.webhookSecret ?? env.fzapWebhookSecret).trim();
  const fzap = deps?.fzap ?? createFzapAdapter();
  const chatEngine = deps?.chatEngine ?? createCitizenChatEngine();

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

    const body = await c.req.json().catch(() => null);
    const msg = normalizeWebhookPayload(body);
    if (!msg) {
      return c.json({ ok: true, ignored: true });
    }

    const replyTo = msg.chatJid || msg.senderJid;
    if (msg.fromMe || !replyTo || replyTo.endsWith("@g.us")) {
      return c.json({ ok: true, ignored: true });
    }

    if (msg.audioBase64 || msg.audioUrl) {
      let audioBytes: Buffer | null = null;
      if (msg.audioBase64) {
        const clean = msg.audioBase64.includes(",")
          ? (msg.audioBase64.split(",")[1] ?? "")
          : msg.audioBase64;
        if (clean.length > 0 && clean.length <= 7_000_000) {
          audioBytes = Buffer.from(clean, "base64");
        }
      } else if (msg.audioUrl) {
        audioBytes = await fzap.downloadMedia(msg.audioUrl);
      }

      if (!audioBytes || audioBytes.byteLength === 0) {
        await fzap.sendText(
          replyTo,
          "No pudimos descargar tu nota de voz. Escríbeme el nombre de tu barrio o zona.",
        );
        return c.json({ ok: true, replied: true, mode: "voice_fallback" });
      }

      const voiceReply = await chatEngine.handleVoiceQuery(
        audioBytes,
        msg.mimeType,
      );
      await fzap.sendText(replyTo, voiceReply.text);
      if (voiceReply.audioWav) {
        await fzap.sendAudio(replyTo, voiceReply.audioWav, "audio/wav");
      }
      return c.json({ ok: true, replied: true, mode: "voice" });
    }

    if (msg.text) {
      const textReply = await chatEngine.handleTextQuery(msg.text);
      await fzap.sendText(replyTo, textReply.text);
      return c.json({ ok: true, replied: true, mode: "text" });
    }

    return c.json({ ok: true, ignored: true });
  });

  return router;
}
