import { Bot, InlineKeyboard, InputFile } from "grammy";
import "../config/env.js";
import {
  BARRIO_PROMPT,
  citizenIntent,
  createCitizenChatEngine,
  FICHA_HELP,
  parseBarrioName,
  ZONA_PROMPT,
} from "../ai/citizenChatEngine.js";
import { createQvacLocalBridge, type QvacLocalBridge } from "../ai/qvacLocalBridge.js";

export { citizenIntent, parseBarrioName };

export async function verifyTelegramBot(
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const secret = token.trim();
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(secret)) return false;
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${secret}/getMe`, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.ok === true && payload?.result?.is_bot === true;
  } catch {
    return false;
  }
}

export interface TelegramBotDeps {
  localBridge?: QvacLocalBridge;
  fetchImpl?: typeof fetch;
}

export function createTelegramBot(token: string, deps: TelegramBotDeps = {}) {
  const bot = new Bot(token);
  const localBridge = deps.localBridge ?? createQvacLocalBridge();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const engine = createCitizenChatEngine({ localBridge });
  const startedAt = Math.floor(Date.now() / 1000);

  bot.use(async (context, next) => {
    if (context.chat?.type !== "private") return;
    if (context.message && context.message.date < startedAt) return;
    await next();
  });

  bot.command("start", (context) =>
    context.reply(
      "Hola, soy el asistente de PulsoBQ. Puedes preguntarme: «¿Hay alertas en ZI-01?», «¿Qué hago si se inunda?» o «¿Cómo consulto mi ficha?». No compartas tus datos personales.",
      {
        reply_markup: new InlineKeyboard()
          .text("Mi barrio", "barrio")
          .text("Lluvia por zona", "lluvia")
          .row()
          .text("Qué hacer", "guia")
          .text("Mi ficha", "ficha"),
      },
    ),
  );

  bot.command("chatid", (context) =>
    context.reply(
      `ID de este chat privado: ${context.chat.id}. Guárdalo en el entorno privado del servidor solo si autorizas recibir la prueba.`,
    ),
  );

  bot.callbackQuery("barrio", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(BARRIO_PROMPT, { reply_markup: { force_reply: true } });
  });

  bot.callbackQuery("lluvia", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(ZONA_PROMPT, { reply_markup: { force_reply: true } });
  });

  bot.callbackQuery("ficha", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(FICHA_HELP);
  });

  bot.callbackQuery("guia", async (context) => {
    await context.answerCallbackQuery();
    await context.reply("Elige la amenaza:", {
      reply_markup: new InlineKeyboard()
        .text("Inundación", "guia:inundacion")
        .row()
        .text("Deslizamiento", "guia:deslizamiento")
        .row()
        .text("Incendio forestal", "guia:incendio_forestal"),
    });
  });

  bot.callbackQuery(
    /^guia:(inundacion|deslizamiento|incendio_forestal)$/,
    async (context) => {
      await context.answerCallbackQuery();
      const res = await engine.replyGuia(context.match[1]);
      await context.reply(res.text);
    },
  );

  bot.command("barrio", async (context) => {
    const barrio = parseBarrioName(context.match);
    if (!barrio) {
      return context.reply("Escribe /barrio seguido del nombre de tu barrio.");
    }
    const res = await engine.replyBarrio(barrio);
    await context.reply(res.text);
  });

  bot.command("lluvia", async (context) => {
    const zona = context.match.trim();
    if (!/^Z[IDF]-\d{2}$/i.test(zona)) {
      return context.reply("Escribe una zona válida. Ejemplo: /lluvia ZI-01.");
    }
    const res = await engine.replyLluvia(zona);
    await context.reply(res.text);
  });

  bot.on("message:text", async (context) => {
    const original = context.message.reply_to_message;
    const prompt =
      original?.from?.id === context.me.id && "text" in original
        ? original.text
        : undefined;
    const resolved = await engine.handleTextQuery(context.message.text, {
      replyToPrompt: prompt,
    });
    return context.reply(
      resolved.text,
      resolved.forceReplyKind ? { reply_markup: { force_reply: true } } : undefined,
    );
  });

  bot.on("message:voice", async (context) => {
    if (!localBridge.isEnabled()) {
      return context.reply(
        "Por ahora atiendo mensajes de texto o botones. Escribe /start para ver las opciones.",
      );
    }
    const voice = context.message.voice;
    if (!voice || (voice.file_size && voice.file_size > 4 * 1024 * 1024)) {
      return context.reply(
        "El audio es demasiado largo. Intenta con un mensaje corto o escribe /start.",
      );
    }
    try {
      const file = await context.getFile();
      if (!file.file_path) throw new Error("missing_path");
      const fileRes = await fetchImpl(
        `https://api.telegram.org/file/bot${token}/${file.file_path}`,
        { redirect: "error", signal: AbortSignal.timeout(15_000) },
      );
      if (!fileRes.ok) throw new Error("download_failed");
      const audioBytes = new Uint8Array(await fileRes.arrayBuffer());
      const voiceRes = await engine.handleVoiceQuery(
        audioBytes,
        voice.mime_type ?? "audio/ogg",
      );
      await context.reply(voiceRes.text);
      if (voiceRes.audioWav) {
        await context.replyWithVoice(
          new InputFile(voiceRes.audioWav, "respuesta.wav"),
        );
      }
    } catch {
      return context.reply(
        "No pude procesar el audio en este momento. Usa texto o /start.",
      );
    }
  });

  bot.catch(() => console.error("[telegram] No se pudo procesar una consulta."));
  return bot;
}
