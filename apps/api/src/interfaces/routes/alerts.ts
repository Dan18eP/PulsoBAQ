import { Hono } from "hono";
import {
  alertsService,
  type AlertChannel,
  type AlertsService,
} from "../../application/alerts/alerts-service.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";

const VALID_CHANNELS = new Set<AlertChannel>([
  "SMS",
  "TELEGRAM",
  "MULTICANAL",
]);

export function createAlertsRoutes(service: AlertsService = alertsService) {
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
      destinatario_prueba?: unknown;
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

    if (!idZona) {
      return c.json({ error: "id_zona es obligatorio" }, 400);
    }
    if (!canal || !VALID_CHANNELS.has(canal)) {
      return c.json(
        { error: "canal inválido. Usa: SMS, TELEGRAM o MULTICANAL." },
        400,
      );
    }
    if (!mensaje) {
      return c.json({ error: "mensaje es obligatorio" }, 400);
    }

    const result = await service.dispatchZoneAlertCampaign({
      id_zona: idZona,
      canal,
      mensaje,
      destinatario_prueba:
        typeof body.destinatario_prueba === "string"
          ? body.destinatario_prueba
          : undefined,
    });

    if (!result) {
      return c.json({ error: "Zona no encontrada" }, 404);
    }

    return c.json(result, 201);
  });

  return router;
}
