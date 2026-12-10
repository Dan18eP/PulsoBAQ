import "dotenv/config";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";

// Carga .env desde la raíz del monorepo si se ejecuta dentro de apps/api
loadEnv({ path: resolve(process.cwd(), "../../.env") });
loadEnv({ path: resolve(process.cwd(), ".env") });

function parseOrigins(raw: string | undefined): string[] {
  const defaults = ["http://localhost:5173", "http://localhost:3001"];
  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN
    ? [`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`]
    : [];
  const configured = (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([...defaults, ...railwayDomain, ...configured]));
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 3001),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgresql://pulso:pulso_dev@localhost:5432/pulso_bq",
  betterAuthSecret:
    process.env.BETTER_AUTH_SECRET ??
    "pulsobq-dev-secret-change-in-production-32chars",
  betterAuthUrl:
    process.env.BETTER_AUTH_URL ??
    (process.env.RAILWAY_PUBLIC_DOMAIN
      ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
      : "http://localhost:5173"),
  trustedOrigins: parseOrigins(process.env.TRUSTED_ORIGINS),
  qvacApiUrl:
    process.env.QVAC_API_URL ?? "https://64.226.114.64/v1/chat/completions",
  qvacApiToken: process.env.QVAC_API_TOKEN ?? "",
  qvacModel: process.env.QVAC_MODEL ?? "Qwen3.8-27B-Q4_K_M",
  smsProvider: process.env.SMS_PROVIDER ?? "android_gateway",
  smsTestRecipient: process.env.SMS_TEST_RECIPIENT ?? "",
  smsGatewayUrl: process.env.SMS_GATEWAY_URL ?? "",
  smsGatewayUsername: process.env.SMS_GATEWAY_USERNAME ?? "",
  smsGatewayPassword: process.env.SMS_GATEWAY_PASSWORD ?? "",
  smsGatewayTimeoutMs:
    Number.isFinite(Number(process.env.SMS_GATEWAY_TIMEOUT_MS)) &&
    Number(process.env.SMS_GATEWAY_TIMEOUT_MS) > 0
      ? Number(process.env.SMS_GATEWAY_TIMEOUT_MS)
      : 10000,
  smsGatewayWebhookSecret: process.env.SMS_GATEWAY_WEBHOOK_SECRET ?? "",
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID ?? "",
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN ?? "",
  twilioFromNumber: process.env.TWILIO_FROM_NUMBER ?? "",
};
