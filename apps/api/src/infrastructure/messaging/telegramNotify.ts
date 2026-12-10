import { Api } from "grammy";
import "../config/env.js";

export type TelegramDispatchResult =
  | { status: "accepted"; messageId: string }
  | { status: "not_configured" }
  | { status: "failed" };

export interface TelegramNotifier {
  sendTestAlert(message: string): Promise<TelegramDispatchResult>;
}

export function createTelegramNotifier(
  token = process.env.TELEGRAM_BOT_TOKEN ?? "",
  chatId = process.env.TELEGRAM_ALERT_CHAT_ID ?? "",
  apiFactory: (secret: string) => Pick<Api, "sendMessage"> = (secret) => new Api(secret),
): TelegramNotifier {
  return {
    async sendTestAlert(message) {
      const secret = token.trim();
      const destination = chatId.trim();
      if (!/^\d+:[A-Za-z0-9_-]+$/.test(secret) || !/^[1-9]\d{0,15}$/.test(destination)) {
        return { status: "not_configured" };
      }
      try {
        const result = await apiFactory(secret).sendMessage(destination, message.slice(0, 4000));
        if (!Number.isSafeInteger(result.message_id) || result.message_id <= 0) {
          return { status: "failed" };
        }
        return { status: "accepted", messageId: String(result.message_id) };
      } catch {
        return { status: "failed" };
      }
    },
  };
}
