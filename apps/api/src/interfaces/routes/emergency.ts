import { Hono } from "hono";
import {
  emergencyService,
  EmergencyServiceError,
  type EmergencyService,
} from "../../application/emergency/emergency-service.js";
import type { EmergencyThreatType } from "../../domain/emergency/triage.js";
import { getFamiliaSessionCookie } from "../../infrastructure/auth/familiaSession.js";
import {
  requireRole,
  type AppVariables,
} from "../../infrastructure/auth/middleware.js";

function mapServiceError(err: unknown) {
  if (err instanceof EmergencyServiceError) {
    return { status: err.status, body: { error: err.message } };
  }
  return null;
}

export function createEmergencyRoutes(
  service: EmergencyService = emergencyService,
) {
  const router = new Hono<{ Variables: AppVariables }>();

  router.post("/api/public/emergency/panic", async (c) => {
    c.header("Cache-Control", "no-store");
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return c.json({ error: "Payload JSON invalido." }, 400);
    }

    const payload = body as {
      threat_type?: unknown;
      confirmed?: unknown;
      latitude?: unknown;
      longitude?: unknown;
      id_zona?: unknown;
      note?: unknown;
    };

    if (payload.confirmed !== true) {
      return c.json(
        { error: "Debes confirmar la emergencia antes de enviar el panico." },
        400,
      );
    }

    const session = getFamiliaSessionCookie(c);

    try {
      const incident = await service.createPanicIncident({
        threat_type:
          typeof payload.threat_type === "string"
            ? (payload.threat_type as EmergencyThreatType)
            : ("" as EmergencyThreatType),
        confirmed: true,
        ficha_codigo: session ? session.ficha_codigo : null,
        latitude:
          typeof payload.latitude === "number" ? payload.latitude : null,
        longitude:
          typeof payload.longitude === "number" ? payload.longitude : null,
        id_zona: typeof payload.id_zona === "string" ? payload.id_zona : null,
        note: typeof payload.note === "string" ? payload.note : null,
      });

      return c.json({ incident }, 201);
    } catch (err) {
      const mapped = mapServiceError(err);
      if (mapped) return c.json(mapped.body, mapped.status);
      return c.json({ error: "No se pudo registrar la emergencia." }, 503);
    }
  });

  router.get(
    "/api/gestion/emergencies",
    requireRole("gestor_riesgo"),
    async (c) => {
      c.header("Cache-Control", "no-store");
      const status = c.req.query("status");
      try {
        const incidents = await service.listEmergencyIncidents(status);
        return c.json({ incidents }, 200);
      } catch (err) {
        const mapped = mapServiceError(err);
        if (mapped) return c.json(mapped.body, mapped.status);
        return c.json(
          { error: "No se pudo consultar la cola de emergencias." },
          503,
        );
      }
    },
  );

  router.patch(
    "/api/gestion/emergencies/:id",
    requireRole("gestor_riesgo"),
    async (c) => {
      c.header("Cache-Control", "no-store");
      const body = await c.req.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return c.json({ error: "Payload JSON invalido." }, 400);
      }

      const status = (body as { status?: unknown }).status;
      if (status !== "dispatched" && status !== "resolved") {
        return c.json(
          { error: "Estado invalido. Usa: dispatched o resolved." },
          400,
        );
      }

      try {
        const incident = await service.updateEmergencyIncidentStatus(
          c.req.param("id") ?? "",
          status,
          c.get("user").id,
        );
        return c.json({ incident }, 200);
      } catch (err) {
        const mapped = mapServiceError(err);
        if (mapped) return c.json(mapped.body, mapped.status);
        return c.json(
          { error: "No se pudo actualizar el estado del incidente." },
          503,
        );
      }
    },
  );

  return router;
}
