import { Hono } from "hono";
import {
  alertsService,
  CampaignExpiredError,
  InvalidCampaignError,
  type AlertChannel,
  type AlertsService,
} from "../../application/alerts/alerts-service.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";
import { env } from "../../infrastructure/config/env.js";
import { verifySmsGatewayWebhookSignature } from "../../infrastructure/messaging/smsAdapter.js";

const VALID_CHANNELS = new Set<AlertChannel>([
  "SMS",
  "TELEGRAM",
  "WHATSAPP",
  "MULTICANAL",
]);

export function createAlertsRoutes(
  service: AlertsService = alertsService,
  webhookSecretProvider: () => string = () => env.smsGatewayWebhookSecret,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.use("/api/gestion/alerts/*", requireRole("gestor_riesgo"));

  router.get("/api/gestion/alerts/rain", async (c) => {
    const result = await service.getRainThresholdAlerts();
    return c.json(result);
  });

  router.get("/api/gestion/alerts/log", async (c) => {
    const logs = await service.listNotificationLogs(30);
    return c.json({ logs });
  });

  router.post("/api/gestion/alerts/dispatch", async (c) => {
    let body: {
      id_zona?: unknown;
      canal?: unknown;
      mensaje?: unknown;
      idempotency_key?: unknown;
      expires_at?: unknown;
      vigencia_minutos?: unknown;
    };

    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }

    const idZona = typeof body.id_zona === "string" ? body.id_zona.trim() : "";
    const canal =
      typeof body.canal === "string"
        ? (body.canal.trim().toUpperCase() as AlertChannel)
        : undefined;
    const mensaje = typeof body.mensaje === "string" ? body.mensaje.trim() : "";
    const idempotencyKey =
      typeof body.idempotency_key === "string"
        ? body.idempotency_key.trim()
        : undefined;
    const expiresAt =
      typeof body.expires_at === "string" ? body.expires_at.trim() : undefined;
    const vigenciaMinutos =
      typeof body.vigencia_minutos === "number"
        ? body.vigencia_minutos
        : undefined;

    if (!idZona) {
      return c.json({ error: "id_zona es obligatorio" }, 400);
    }
    if (!canal || !VALID_CHANNELS.has(canal)) {
      return c.json(
        { error: "canal inválido. Usa: SMS, TELEGRAM, WHATSAPP o MULTICANAL." },
        400,
      );
    }
    if (!mensaje) {
      return c.json({ error: "mensaje es obligatorio" }, 400);
    }

    try {
      const result = await service.dispatchZoneAlertCampaign({
        id_zona: idZona,
        canal,
        mensaje,
        idempotency_key: idempotencyKey,
        expires_at: expiresAt,
        vigencia_minutos: vigenciaMinutos,
      });

      if (!result) {
        return c.json({ error: "Zona no encontrada" }, 404);
      }

      return c.json(result, result.deduplicado ? 200 : 201);
    } catch (err) {
      if (err instanceof CampaignExpiredError || err instanceof InvalidCampaignError) {
        return c.json({ error: err.message }, 400);
      }
      throw err;
    }
  });

  router.post("/api/gestion/alerts/:id/refresh-status", async (c) => {
    const id = Number.parseInt(c.req.param("id"), 10);
    if (!Number.isInteger(id) || id < 1) {
      return c.json({ error: "ID de notificación inválido" }, 400);
    }
    const updated = await service.refreshNotificationStatus(id);
    if (!updated) {
      return c.json({ error: "Registro de notificación no encontrado" }, 404);
    }
    return c.json(updated);
  });

  router.post("/api/webhooks/smsgate", async (c) => {
    const secret = webhookSecretProvider().trim();
    if (!secret) {
      return c.json({ error: "Webhook SMSGate no configurado en servidor." }, 503);
    }

    const rawBody = await c.req.text();
    const signature = c.req.header("x-signature");
    if (!verifySmsGatewayWebhookSignature(rawBody, signature, secret)) {
      return c.json({ error: "Firma HMAC de webhook inválida" }, 401);
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }

    const updated = await service.processSmsGatewayWebhook(
      payload as Parameters<AlertsService["processSmsGatewayWebhook"]>[0],
    );
    if (!updated) {
      return c.json({ ok: true, matched: false }, 202);
    }
    return c.json({ ok: true, matched: true, log: updated }, 200);
  });

  return router;
}
