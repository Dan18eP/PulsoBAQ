import { env } from "../config/env.js";

export interface SmsSendRequest {
  to: string;
  body: string;
}

export interface SmsSendResult {
  ok: boolean;
  provider: "twilio" | "simulated";
  messageId: string;
  to: string;
  status: string;
  error?: string;
}

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  defaultTestRecipient: string;
}

export interface SmsAdapter {
  sendTestSms(req: SmsSendRequest): Promise<SmsSendResult>;
}

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

export function isRealTestPhoneNumber(phone: string | undefined): boolean {
  if (!phone) return false;
  const cleaned = phone.trim().replace(/\s+/g, "");
  if (cleaned.includes("*")) return false;
  return E164_REGEX.test(cleaned);
}

/**
 * Resuelve el número de prueba autorizado (Ley 1581: nunca teléfonos de terceros).
 * Prioriza el destinatario explícito si es E.164 real; si no, usa SMS_TEST_RECIPIENT.
 */
export function resolveTestRecipient(
  requestedTo?: string,
  fallbackEnvRecipient: string = env.smsTestRecipient,
): string {
  const reqClean = requestedTo?.trim();
  if (isRealTestPhoneNumber(reqClean)) {
    return reqClean!.replace(/\s+/g, "");
  }
  const envClean = fallbackEnvRecipient.trim();
  if (isRealTestPhoneNumber(envClean)) {
    return envClean.replace(/\s+/g, "");
  }
  return reqClean || envClean || "+57 300***0000 (Numero prueba equipo)";
}

export function maskPhoneForLog(phone: string): string {
  const cleaned = phone.trim();
  if (cleaned.includes("*")) return cleaned;
  if (cleaned.length <= 6) return "***";
  return `${cleaned.slice(0, 5)}***${cleaned.slice(-4)}`;
}

export function createTwilioSmsAdapter(
  config: TwilioConfig = {
    accountSid: env.twilioAccountSid,
    authToken: env.twilioAuthToken,
    fromNumber: env.twilioFromNumber,
    defaultTestRecipient: env.smsTestRecipient,
  },
  fetchImpl: typeof fetch = fetch,
): SmsAdapter {
  return {
    async sendTestSms(req: SmsSendRequest): Promise<SmsSendResult> {
      const target = resolveTestRecipient(req.to, config.defaultTestRecipient);
      const hasCredentials =
        config.accountSid.trim().length > 0 &&
        config.authToken.trim().length > 0 &&
        config.fromNumber.trim().length > 0;

      if (!hasCredentials || !isRealTestPhoneNumber(target)) {
        return {
          ok: true,
          provider: "simulated",
          messageId: `SIM-${Date.now().toString(36).toUpperCase()}`,
          to: maskPhoneForLog(target),
          status: "SIMULADO_AUDITADO",
        };
      }

      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid.trim())}/Messages.json`;
      const basicAuth = Buffer.from(
        `${config.accountSid.trim()}:${config.authToken.trim()}`,
      ).toString("base64");

      const form = new URLSearchParams({
        To: target,
        From: config.fromNumber.trim(),
        Body: req.body.slice(0, 1600),
      });

      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Basic ${basicAuth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        });

        const payload = (await res.json()) as {
          sid?: string;
          status?: string;
          message?: string;
        };

        if (!res.ok) {
          return {
            ok: false,
            provider: "twilio",
            messageId: `ERR-${Date.now().toString(36).toUpperCase()}`,
            to: maskPhoneForLog(target),
            status: "ERROR_TWILIO",
            error: payload.message ?? `HTTP ${res.status}`,
          };
        }

        return {
          ok: true,
          provider: "twilio",
          messageId: payload.sid ?? `TW-${Date.now().toString(36).toUpperCase()}`,
          to: maskPhoneForLog(target),
          status: payload.status ?? "queued",
        };
      } catch (err) {
        return {
          ok: false,
          provider: "twilio",
          messageId: `ERR-${Date.now().toString(36).toUpperCase()}`,
          to: maskPhoneForLog(target),
          status: "ERROR_RED_TWILIO",
          error: err instanceof Error ? err.message : "Error de red Twilio",
        };
      }
    },
  };
}

export const smsAdapter = createTwilioSmsAdapter();
