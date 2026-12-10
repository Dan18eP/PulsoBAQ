import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";

export type SmsProviderType = "android_gateway" | "twilio" | "simulated";

export type DeliveryLifecycleState =
  | "PENDIENTE"
  | "ACEPTADO"
  | "ENVIADO"
  | "ENTREGADO"
  | "FALLIDO"
  | "SIMULADO_AUDITADO";

export interface SmsSendRequest {
  body: string;
}

export interface SmsSendResult {
  ok: boolean;
  provider: SmsProviderType;
  messageId: string;
  to: string;
  status: string;
  deliveryState: DeliveryLifecycleState;
  error?: string;
}

export interface SmsStatusResult {
  ok: boolean;
  provider: SmsProviderType;
  messageId: string;
  rawState: string;
  deliveryState: DeliveryLifecycleState;
  error?: string;
}

export interface AndroidGatewayConfig {
  url: string;
  username: string;
  password: string;
  defaultTestRecipient: string;
  timeoutMs?: number;
}

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
  defaultTestRecipient: string;
}

export interface ConfiguredSmsOptions {
  provider: string;
  androidGateway: AndroidGatewayConfig;
  twilio: TwilioConfig;
}

export interface SmsAdapter {
  sendTestSms(req: SmsSendRequest): Promise<SmsSendResult>;
  getSmsStatus?(messageId: string): Promise<SmsStatusResult>;
}

export function mapProviderStateToDeliveryLifecycle(
  rawState: string | undefined,
): DeliveryLifecycleState {
  const normalized = (rawState ?? "").trim().toLowerCase();
  if (normalized === "delivered" || normalized === "entregado") {
    return "ENTREGADO";
  }
  if (
    normalized === "sent" ||
    normalized === "processed" ||
    normalized === "enviado"
  ) {
    return "ENVIADO";
  }
  if (
    normalized === "failed" ||
    normalized === "undelivered" ||
    normalized === "fallido"
  ) {
    return "FALLIDO";
  }
  if (normalized === "simulado_auditado" || normalized === "simulated") {
    return "SIMULADO_AUDITADO";
  }
  return "ACEPTADO";
}

export function verifySmsGatewayWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  const cleanSecret = secret.trim();
  const cleanHeader = (signatureHeader ?? "").trim();
  if (!cleanSecret || !cleanHeader) return false;
  const providedHex = cleanHeader.replace(/^sha256=/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = createHmac("sha256", cleanSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  return timingSafeEqual(
    Buffer.from(providedHex, "hex"),
    Buffer.from(expectedHex, "hex"),
  );
}

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

export function isRealTestPhoneNumber(phone: string | undefined): boolean {
  if (!phone) return false;
  const cleaned = phone.trim().replace(/\s+/g, "");
  if (cleaned.includes("*")) return false;
  return E164_REGEX.test(cleaned);
}

export function resolveTestRecipient(
  configuredRecipient: string = env.smsTestRecipient,
): string | null {
  return isRealTestPhoneNumber(configuredRecipient)
    ? configuredRecipient.trim().replace(/\s+/g, "")
    : null;
}

export function maskPhoneForLog(phone: string): string {
  const cleaned = phone.trim();
  if (cleaned.includes("*")) return cleaned;
  if (cleaned.length <= 6) return "***";
  return `${cleaned.slice(0, 5)}***${cleaned.slice(-4)}`;
}

/**
 * Resuelve la URL final de android-sms-gateway soportando tanto base URL local
 * (ej. http://192.168.1.50:8080 -> /message) como endpoint completo (/message o /messages).
 */
export function resolveAndroidGatewayEndpoint(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  if (/\/messages?$/i.test(normalizedPath)) {
    parsed.pathname = normalizedPath;
  } else {
    parsed.pathname = `${normalizedPath}/message`;
  }
  return parsed.toString();
}

function buildBasicAuthHeader(username: string, password: string): string {
  const token = Buffer.from(`${username}:${password}`).toString("base64");
  return `Basic ${token}`;
}

function createSimulatedResult(target: string | null): SmsSendResult {
  return {
    ok: true,
    provider: "simulated",
    messageId: `SIM-${Date.now().toString(36).toUpperCase()}`,
    to: target ? maskPhoneForLog(target) : "No configurado",
    status: "SIMULADO_AUDITADO",
    deliveryState: "SIMULADO_AUDITADO",
  };
}

function createErrorResult(
  provider: Exclude<SmsProviderType, "simulated">,
  target: string,
  status: string,
  error: string,
): SmsSendResult {
  return {
    ok: false,
    provider,
    messageId: `ERR-${Date.now().toString(36).toUpperCase()}`,
    to: maskPhoneForLog(target),
    status,
    deliveryState: "FALLIDO",
    error,
  };
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const raw = await res.text();
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function createAndroidGatewaySmsAdapter(
  config: AndroidGatewayConfig = {
    url: env.smsGatewayUrl,
    username: env.smsGatewayUsername,
    password: env.smsGatewayPassword,
    defaultTestRecipient: env.smsTestRecipient,
    timeoutMs: env.smsGatewayTimeoutMs,
  },
  fetchImpl: typeof fetch = fetch,
): SmsAdapter {
  return {
    async sendTestSms(req: SmsSendRequest): Promise<SmsSendResult> {
      const target = resolveTestRecipient(config.defaultTestRecipient);
      const endpoint = resolveAndroidGatewayEndpoint(config.url);
      const username = config.username.trim();
      const password = config.password.trim();

      if (!endpoint || !username || !password || !target) {
        return createSimulatedResult(target);
      }

      const timeoutMs = config.timeoutMs ?? 10000;
      const body = JSON.stringify({
        textMessage: { text: req.body.slice(0, 1600) },
        phoneNumbers: [target],
      });

      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: buildBasicAuthHeader(username, password),
            "Content-Type": "application/json",
          },
          body,
          ...(timeoutMs > 0 ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
        });

        const payload = await parseJsonSafe<{
          id?: string;
          state?: string;
          message?: string;
          error?: string;
        }>(res);

        if (!res.ok) {
          return createErrorResult(
            "android_gateway",
            target,
            "ERROR_SMS_GATEWAY",
            payload?.message ?? payload?.error ?? `HTTP ${res.status}`,
          );
        }

        const id = payload?.id;
        if (typeof id !== "string" || !/^[A-Za-z0-9_-]+$/.test(id)) {
          return createErrorResult(
            "android_gateway",
            target,
            "ERROR_SMS_GATEWAY_ID",
            "El gateway no devolvió un ID de mensaje válido.",
          );
        }

        const rawState = payload?.state ?? "Pending";
        return {
          ok: true,
          provider: "android_gateway",
          messageId: id,
          to: maskPhoneForLog(target),
          status: rawState,
          deliveryState: mapProviderStateToDeliveryLifecycle(rawState),
        };
      } catch (err) {
        return createErrorResult(
          "android_gateway",
          target,
          "ERROR_RED_SMS_GATEWAY",
          err instanceof Error
            ? err.message
            : "Error de red con Android SMS Gateway",
        );
      }
    },

    async getSmsStatus(messageId: string): Promise<SmsStatusResult> {
      const cleanId = messageId.trim();
      const endpoint = resolveAndroidGatewayEndpoint(config.url);
      const username = config.username.trim();
      const password = config.password.trim();

      if (!endpoint || !username || !password) {
        return {
          ok: true,
          provider: "simulated",
          messageId: cleanId,
          rawState: "SIMULADO_AUDITADO",
          deliveryState: "SIMULADO_AUDITADO",
        };
      }

      if (!/^[A-Za-z0-9_-]+$/.test(cleanId)) {
        return {
          ok: false,
          provider: "android_gateway",
          messageId: cleanId,
          rawState: "INVALID_ID",
          deliveryState: "FALLIDO",
          error: "ID de mensaje inválido para consulta de estado.",
        };
      }

      const statusUrl = `${endpoint.replace(/\/+$/, "")}/${encodeURIComponent(cleanId)}`;
      const timeoutMs = config.timeoutMs ?? 10000;

      try {
        const res = await fetchImpl(statusUrl, {
          method: "GET",
          headers: {
            Authorization: buildBasicAuthHeader(username, password),
          },
          ...(timeoutMs > 0 ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
        });

        const payload = await parseJsonSafe<{
          id?: string;
          state?: string;
          recipients?: Array<{ state?: string; error?: string }>;
          message?: string;
          error?: string;
        }>(res);

        if (!res.ok) {
          return {
            ok: false,
            provider: "android_gateway",
            messageId: cleanId,
            rawState: `HTTP_${res.status}`,
            deliveryState: "ACEPTADO",
            error: payload?.message ?? payload?.error ?? `HTTP ${res.status}`,
          };
        }

        const recipientState = payload?.recipients?.[0]?.state;
        const recipientError = payload?.recipients?.[0]?.error;
        const rawState = recipientState ?? payload?.state ?? "Pending";

        return {
          ok: true,
          provider: "android_gateway",
          messageId: cleanId,
          rawState,
          deliveryState: mapProviderStateToDeliveryLifecycle(rawState),
          ...(recipientError ? { error: recipientError } : {}),
        };
      } catch (err) {
        return {
          ok: false,
          provider: "android_gateway",
          messageId: cleanId,
          rawState: "NETWORK_ERROR",
          deliveryState: "ACEPTADO",
          error:
            err instanceof Error
              ? err.message
              : "Error de red al consultar estado en Android SMS Gateway",
        };
      }
    },
  };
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
      const target = resolveTestRecipient(config.defaultTestRecipient);
      const hasCredentials =
        config.accountSid.trim().length > 0 &&
        config.authToken.trim().length > 0 &&
        config.fromNumber.trim().length > 0;

      if (!hasCredentials || !target) {
        return createSimulatedResult(target);
      }

      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid.trim())}/Messages.json`;
      const form = new URLSearchParams({
        To: target,
        From: config.fromNumber.trim(),
        Body: req.body.slice(0, 1600),
      });

      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: buildBasicAuthHeader(
              config.accountSid.trim(),
              config.authToken.trim(),
            ),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        });

        const payload = await parseJsonSafe<{
          sid?: string;
          status?: string;
          message?: string;
        }>(res);

        if (!res.ok) {
          return createErrorResult(
            "twilio",
            target,
            "ERROR_TWILIO",
            payload?.message ?? `HTTP ${res.status}`,
          );
        }

        const rawStatus = payload?.status ?? "queued";
        return {
          ok: true,
          provider: "twilio",
          messageId:
            payload?.sid ?? `TW-${Date.now().toString(36).toUpperCase()}`,
          to: maskPhoneForLog(target),
          status: rawStatus,
          deliveryState: mapProviderStateToDeliveryLifecycle(rawStatus),
        };
      } catch (err) {
        return createErrorResult(
          "twilio",
          target,
          "ERROR_RED_TWILIO",
          err instanceof Error ? err.message : "Error de red Twilio",
        );
      }
    },
  };
}

export function createConfiguredSmsAdapter(
  options: ConfiguredSmsOptions = {
    provider: env.smsProvider,
    androidGateway: {
      url: env.smsGatewayUrl,
      username: env.smsGatewayUsername,
      password: env.smsGatewayPassword,
      defaultTestRecipient: env.smsTestRecipient,
      timeoutMs: env.smsGatewayTimeoutMs,
    },
    twilio: {
      accountSid: env.twilioAccountSid,
      authToken: env.twilioAuthToken,
      fromNumber: env.twilioFromNumber,
      defaultTestRecipient: env.smsTestRecipient,
    },
  },
  fetchImpl: typeof fetch = fetch,
): SmsAdapter {
  const normalizedProvider = options.provider.trim().toLowerCase();

  if (normalizedProvider === "twilio") {
    return createTwilioSmsAdapter(options.twilio, fetchImpl);
  }

  if (normalizedProvider === "simulated") {
    const recipient = options.androidGateway.defaultTestRecipient;
    return {
      async sendTestSms(): Promise<SmsSendResult> {
        return createSimulatedResult(resolveTestRecipient(recipient));
      },
    };
  }

  return createAndroidGatewaySmsAdapter(options.androidGateway, fetchImpl);
}

export const smsAdapter = createConfiguredSmsAdapter();
