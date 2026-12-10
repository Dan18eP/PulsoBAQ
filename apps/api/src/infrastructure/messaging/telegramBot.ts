import { Bot, InlineKeyboard } from "grammy";
import "../config/env.js";
import { consultarAlertasZona, consultarRiesgoBarrio, guiaQueHacer } from "../ai/tools.js";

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

export function createTelegramBot(token: string) {
  const bot = new Bot(token);
  const startedAt = Math.floor(Date.now() / 1000);
  bot.use(async (context, next) => {
    if (context.chat?.type !== "private") return;
    if (context.message && context.message.date < startedAt) return;
    await next();
  });
  bot.command("start", (context) => context.reply(
    "Hola. Soy PulsoBQ. Puedo ayudarte a consultar datos de riesgo y guías de prevención. No envíes códigos de ficha ni datos personales.",
    { reply_markup: new InlineKeyboard()
      .text("Mi barrio", "barrio").text("Lluvia por zona", "lluvia").row()
      .text("Qué hacer", "guia") },
  ));
  bot.command("chatid", (context) => context.reply(
    `ID de este chat privado: ${context.chat.id}. Guárdalo en el entorno privado del servidor solo si autorizas recibir la prueba.`,
  ));
  bot.callbackQuery("barrio", async (context) => {
    await context.answerCallbackQuery();
    await context.reply("Escribe /barrio seguido del nombre de tu barrio.");
  });
  bot.callbackQuery("lluvia", async (context) => {
    await context.answerCallbackQuery();
    await context.reply("Escribe /lluvia seguido de la zona. Ejemplo: /lluvia ZI-01. Son registros históricos, no alertas actuales.");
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
    const actions = await guiaQueHacer(context.match[1]);
    await context.reply("Qué hacer durante la emergencia:\n" + actions.join("\n"));
  });
  bot.command("barrio", async (context) => {
    const barrio = context.match.trim();
    if (!barrio || barrio.length > 80) return context.reply("Escribe /barrio seguido del nombre de tu barrio.");
    const matches = await consultarRiesgoBarrio(barrio);
    if (!matches.length) return context.reply("No encontré ese barrio en la muestra. Revisa cómo está escrito.");
    await context.reply("Datos de muestra, no una evaluación de tu casa:\n" + matches.map((match) =>
      `${match.barrio} (${match.localidad}): ${match.total_inmuebles} inmuebles evaluados; ${match.conteos_por_nivel.CRITICO} en crítico.`,
    ).join("\n"));
  });
  bot.command("lluvia", async (context) => {
    const zona = context.match.trim();
    if (!/^Z[IDF]-\d{2}$/i.test(zona)) return context.reply("Escribe una zona válida. Ejemplo: /lluvia ZI-01.");
    const { alertas } = await consultarAlertasZona(zona);
    await context.reply(alertas.length
      ? "Registros históricos, no alertas vigentes:\n" + alertas.map((alerta) =>
        `${alerta.fecha_hora}: ${alerta.lluvia_mm} mm/h (umbral: ${alerta.umbral_lluvia_mm_h}).`,
      ).join("\n")
      : "No encontré superaciones históricas del umbral para esa zona.");
  });
  bot.catch(() => console.error("[telegram] No se pudo procesar una consulta."));
  return bot;
}
