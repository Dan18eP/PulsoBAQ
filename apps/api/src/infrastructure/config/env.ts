import "dotenv/config";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "../../../../");

// Carga .env desde la raíz del monorepo independientemente del directorio de ejecución
loadEnv({ path: resolve(REPO_ROOT, ".env") });
loadEnv({ path: resolve(process.cwd(), "../../.env") });
loadEnv({ path: resolve(process.cwd(), ".env") });

const DEFAULT_DEV_SECRET = "pulsobq-dev-secret-change-in-production-32chars";
const INSECURE_SECRETS = new Set([
  DEFAULT_DEV_SECRET,
  "change-me-local-secret",
  "secret",
]);

export function validateProductionEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
): { ok: boolean; errors: string[] } {
  const nodeEnv = sourceEnv.NODE_ENV ?? "development";
  if (nodeEnv !== "production") {
    return { ok: true, errors: [] };
  }

  const errors: string[] = [];
  const dbUrl = sourceEnv.DATABASE_URL?.trim() ?? "";
  if (!dbUrl || !/^postgres(ql)?:\/\//i.test(dbUrl)) {
    errors.push("DATABASE_URL ausente o sin esquema postgresql://");
  }

  const secret = sourceEnv.BETTER_AUTH_SECRET?.trim() ?? "";
  if (!secret || secret.length < 32 || INSECURE_SECRETS.has(secret)) {
    errors.push(
      "BETTER_AUTH_SECRET ausente, inseguro o menor a 32 caracteres",
    );
  }

  const authUrl =
    sourceEnv.BETTER_AUTH_URL?.trim() ||
    (sourceEnv.RAILWAY_PUBLIC_DOMAIN
      ? `https://${sourceEnv.RAILWAY_PUBLIC_DOMAIN}`
      : "");
  if (!authUrl) {
    errors.push("BETTER_AUTH_URL o RAILWAY_PUBLIC_DOMAIN requerido");
  } else {
    try {
      const parsed = new URL(authUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.push("BETTER_AUTH_URL debe usar protocolo http o https");
      }
    } catch {
      errors.push("BETTER_AUTH_URL no es una URL válida");
    }
  }

  return { ok: errors.length === 0, errors };
}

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

function parseLoopbackUrl(raw: string | undefined, fallback: string): string {
  const candidate = (raw ?? fallback).trim();
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "::1") &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.origin;
    }
    return "";
  } catch {
    return "";
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 3001),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgresql://pulso:pulso_dev@localhost:5432/pulso_bq",
  betterAuthSecret:
    process.env.BETTER_AUTH_SECRET ?? DEFAULT_DEV_SECRET,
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
  qvacLocalEnabled: process.env.QVAC_LOCAL_ENABLED === "true",
  qvacLocalUrl: parseLoopbackUrl(process.env.QVAC_LOCAL_URL, "http://127.0.0.1:3010"),
  visionWorkerEnabled: process.env.VISION_WORKER_ENABLED === "true",
  visionWorkerUrl: parseLoopbackUrl(
    process.env.VISION_WORKER_URL,
    "http://127.0.0.1:8090",
  ),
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
  fzapApiUrl: process.env.FZAP_API_URL ?? "",
  fzapApiKey: process.env.FZAP_API_KEY ?? "",
  fzapWebhookSecret: process.env.FZAP_WEBHOOK_SECRET ?? "",
  fzapInstanceId: process.env.FZAP_INSTANCE_ID ?? "pulsobq",
  whatsappTestRecipient: process.env.WHATSAPP_TEST_RECIPIENT ?? "",
  fzapCommunityGroupJid: process.env.FZAP_COMMUNITY_GROUP_JID ?? "",
};
