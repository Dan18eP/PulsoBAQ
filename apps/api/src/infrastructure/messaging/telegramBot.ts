import { Bot, InlineKeyboard, InputFile } from "grammy";
import "../config/env.js";
import { consultarAlertasZona, consultarRiesgoBarrio, guiaQueHacer } from "../ai/tools.js";
import { createCitizenAssistant } from "../ai/citizenAssistant.js";
import { createQvacLocalBridge, type QvacLocalBridge } from "../ai/qvacLocalBridge.js";

const askCitizen = createCitizenAssistant();
const fichaHelp = "Para ver la situación de tu hogar, abre PulsoBQ → Mi ficha. No compartas el código por Telegram.";
const barrioPrompt = "¿Cómo se llama tu barrio? Escribe solo el nombre.";
const zonaPrompt = "¿Cuál es tu zona? Escribe su código territorial, por ejemplo ZI-01. No envíes códigos de ficha.";

export function parseBarrioName(text: string): string | undefined {
  const name = text.trim();
  if (!/^[\p{L}\d][\p{L}\d\s'-]{0,79}$/u.test(name) ||
    !/\p{L}/u.test(name) || /\d{5}/.test(name)) return undefined;
  return name;
}

export function citizenIntent(text: string) {
  const value = text.trim().slice(0, 180);
  const normalized = value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (/\bficha\b|\bmi (casa|hogar|vivienda)\b|\bestado de mi familia\b/.test(normalized)) {
    return { kind: "ficha" as const };
  }
  if (/\b(lluvia|alerta|alertas|aguacero)\b/.test(normalized)) {
    const zona = value.match(/\bZ[IDF]-\d{2}\b/i)?.[0];
    return { kind: "lluvia" as const, zona };
  }
  const guide = /\bdeslizamiento\b/.test(normalized) ? "deslizamiento"
    : /\bincendio\b/.test(normalized) ? "incendio_forestal"
    : /\b(inundacion|inunda)\b/.test(normalized) ? "inundacion" : null;
  if (guide && /que (hago|hacer)|guia|ayud/.test(normalized)) {
    return { kind: "guia" as const, amenaza: guide };
  }
  if (/\bbarrio\b|\briesgo\b/.test(normalized)) {
    const barrio = /^mi barrio (esta|es|tiene)|^mi barrio[?!.]*$/.test(normalized.replace(/^¿/, ""))
      ? undefined
      : parseBarrioName(value.match(/\bbarrio\s+(?:se llama\s+)?([\p{L}\d][\p{L}\d\s'-]{0,79})[?.!]*$/iu)?.[1] ?? "");
    return { kind: "barrio" as const, barrio };
  }
  return { kind: "ayuda" as const };
}

async function barrioReply(barrio: string) {
  const matches = await consultarRiesgoBarrio(barrio);
  if (!matches.length) return "No encontré ese barrio en la muestra. Revisa cómo está escrito.";
  const facts = matches.map((match) =>
    `${match.barrio} (${match.localidad}): ${match.total_inmuebles} inmuebles evaluados; ${match.conteos_por_nivel.CRITICO} en crítico.`,
  );
  const reply = await askCitizen("riesgo_barrio", facts);
  return "Datos de muestra, no una evaluación de tu casa:\n" + reply.facts.join("\n");
}

async function lluviaReply(zona: string) {
  const { alertas } = await consultarAlertasZona(zona);
  if (!alertas.length) return "No encontré superaciones históricas para esa zona. Esto no confirma que no haya alertas ahora.";
  const facts = alertas.map((alerta) =>
    `${alerta.fecha_hora}: ${alerta.lluvia_mm} mm/h (umbral: ${alerta.umbral_lluvia_mm_h}).`,
  );
  const reply = await askCitizen("lluvia_historica", facts);
  return "Registros históricos, no alertas vigentes:\n" + reply.facts.join("\n");
}

async function guiaReply(amenaza: string) {
  const actions = await guiaQueHacer(amenaza);
  const reply = await askCitizen("guia_preventiva", actions);
  return "Qué hacer durante la emergencia:\n" + reply.facts.join("\n");
}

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
  const startedAt = Math.floor(Date.now() / 1000);

  async function resolveCitizenTextReply(
    text: string,
    replyToPrompt?: string,
  ): Promise<{ text: string; forceReply?: boolean }> {
    const intent = citizenIntent(text);
    if (intent.kind === "ficha") return { text: fichaHelp };
    if (replyToPrompt === barrioPrompt) {
      const barrio = parseBarrioName(text);
      return barrio
        ? { text: await barrioReply(barrio) }
        : { text: barrioPrompt, forceReply: true };
    }
    if (replyToPrompt === zonaPrompt && /^Z[IDF]-\d{2}$/i.test(text.trim())) {
      return { text: await lluviaReply(text.trim()) };
    }
    switch (intent.kind) {
      case "barrio":
        return intent.barrio
          ? { text: await barrioReply(intent.barrio) }
          : { text: barrioPrompt, forceReply: true };
      case "lluvia":
        return intent.zona
          ? { text: await lluviaReply(intent.zona) }
          : { text: zonaPrompt, forceReply: true };
      case "guia":
        return { text: await guiaReply(intent.amenaza) };
      default:
        return {
          text: "Puedo orientarte sobre riesgo por barrio, lluvia histórica o qué hacer ante una amenaza. Escribe /start para ver las opciones.",
        };
    }
  }
  bot.use(async (context, next) => {
    if (context.chat?.type !== "private") return;
    if (context.message && context.message.date < startedAt) return;
    await next();
  });
  bot.command("start", (context) => context.reply(
    "Hola, soy el asistente de PulsoBQ. Puedes preguntarme: «¿Hay alertas en ZI-01?», «¿Qué hago si se inunda?» o «¿Cómo consulto mi ficha?». No compartas tus datos personales.",
    { reply_markup: new InlineKeyboard()
      .text("Mi barrio", "barrio").text("Lluvia por zona", "lluvia").row()
      .text("Qué hacer", "guia").text("Mi ficha", "ficha") },
  ));
  bot.command("chatid", (context) => context.reply(
    `ID de este chat privado: ${context.chat.id}. Guárdalo en el entorno privado del servidor solo si autorizas recibir la prueba.`,
  ));
  bot.callbackQuery("barrio", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(barrioPrompt, { reply_markup: { force_reply: true } });
  });
  bot.callbackQuery("lluvia", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(zonaPrompt, { reply_markup: { force_reply: true } });
  });
  bot.callbackQuery("ficha", async (context) => {
    await context.answerCallbackQuery();
    await context.reply(fichaHelp);
  });
  bot.callbackQuery("guia", async (context) => {
    await context.answerCallbackQuery();
    await context.reply("Elige la amenaza:", { reply_markup: new InlineKeyboard()
      .text("Inundación", "guia:inundacion").row()
      .text("Deslizamiento", "guia:deslizamiento").row()
      .text("Incendio forestal", "guia:incendio_forestal") });
  });
  bot.callbackQuery(/^guia:(inundacion|deslizamiento|incendio_forestal)$/, async (context) => {
    await context.answerCallbackQuery();
    await context.reply(await guiaReply(context.match[1]));
  });
  bot.command("barrio", async (context) => {
    const barrio = parseBarrioName(context.match);
    if (!barrio) return context.reply("Escribe /barrio seguido del nombre de tu barrio.");
    await context.reply(await barrioReply(barrio));
  });
  bot.command("lluvia", async (context) => {
    const zona = context.match.trim();
    if (!/^Z[IDF]-\d{2}$/i.test(zona)) return context.reply("Escribe una zona válida. Ejemplo: /lluvia ZI-01.");
    await context.reply(await lluviaReply(zona));
  });
  bot.on("message:text", async (context) => {
    const original = context.message.reply_to_message;
    const prompt = original?.from?.id === context.me.id && "text" in original ? original.text : undefined;
    const resolved = await resolveCitizenTextReply(context.message.text, prompt);
    return context.reply(
      resolved.text,
      resolved.forceReply ? { reply_markup: { force_reply: true } } : undefined,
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
      return context.reply("El audio es demasiado largo. Intenta con un mensaje corto o escribe /start.");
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
      const transcript = await localBridge.transcribeAudio(
        audioBytes,
        voice.mime_type ?? "audio/ogg",
      );
      if (!transcript) {
        return context.reply("No pude entender el audio. Por favor escribe tu pregunta o usa /start.");
      }
      const resolved = await resolveCitizenTextReply(transcript);
      await context.reply(
        resolved.text,
        resolved.forceReply ? { reply_markup: { force_reply: true } } : undefined,
      );
      const speechWav = await localBridge.synthesizeSpeech(resolved.text);
      if (speechWav) {
        await context.replyWithVoice(new InputFile(speechWav, "respuesta.wav"));
      }
    } catch {
      return context.reply("No pude procesar el audio en este momento. Usa texto o /start.");
    }
  });
  bot.catch(() => console.error("[telegram] No se pudo procesar una consulta."));
  return bot;
}
