import { pool } from "../db/index.js";
import { createTelegramBot } from "./telegramBot.js";

const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
try {
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error();
  const bot = createTelegramBot(token);
  const webhook = await bot.api.getWebhookInfo();
  if (webhook.url) {
    console.error("[telegram] Existe un webhook activo; no se modificó.");
    process.exitCode = 1;
  } else {
    process.once("SIGINT", () => void bot.stop());
    process.once("SIGTERM", () => void bot.stop());
    await bot.start({
      allowed_updates: ["message", "callback_query"],
      onStart: () => console.log("[telegram] Bot activo en long polling."),
    });
  }
} catch {
  console.error("[telegram] No se pudo iniciar el bot.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
