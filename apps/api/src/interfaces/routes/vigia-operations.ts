import { and, desc, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { evaluateVigiaWarning, fetchVigiaForecast } from "../../application/vigia/early-warning.js";
import { gestionPlanService } from "../../application/plan/plan-service.js";
import { requireRole, type AppVariables } from "../../infrastructure/auth/middleware.js";
import { createFzapAdapter } from "../../infrastructure/messaging/fzapAdapter.js";
import { createTelegramNotifier } from "../../infrastructure/messaging/telegramNotify.js";
import { db } from "../../infrastructure/db/index.js";
import { inmuebles, user, vigiaReports, vigiaOperations } from "../../infrastructure/db/schema.js";
import { vigiaEnvironment } from "./vigia.js";

const manager = requireRole("gestor_riesgo");
const field = requireRole("funcionario_campo");

function reportFilter(id: string | undefined) {
  return and(eq(vigiaReports.id, id ?? ""), eq(vigiaReports.environment, vigiaEnvironment));
}

async function assess(report: typeof vigiaReports.$inferSelect) {
  const now = new Date();
  const [signals, sample, { zones }] = await Promise.all([
    db.select().from(vigiaReports).where(and(
      eq(vigiaReports.zoneId, report.zoneId),
      eq(vigiaReports.environment, vigiaEnvironment),
      gte(vigiaReports.occurredAt, new Date(now.getTime() - 15 * 60_000)),
    )),
    db.select({ latitude: inmuebles.latitud, longitude: inmuebles.longitud })
      .from(inmuebles).where(eq(inmuebles.idZona, report.zoneId)).limit(1),
    gestionPlanService.getZonesPlan(),
  ]);
  const latitude = sample[0]?.latitude ?? report.latitude ?? 10.9685;
  const longitude = sample[0]?.longitude ?? report.longitude ?? -74.7813;
  const forecast = await fetchVigiaForecast(latitude, longitude, now);
  return { warning: evaluateVigiaWarning(signals, forecast, now), planAvailable: zones.some((zone) => zone.id_zona === report.zoneId) };
}

export async function latestVigiaAlert(zoneIds: string[]) {
  if (zoneIds.length === 0) return null;
  const [result] = await db.select({
    zoneId: vigiaReports.zoneId,
    publishedAt: vigiaOperations.publishedAt,
    threatType: vigiaReports.threatType,
  }).from(vigiaOperations).innerJoin(vigiaReports, eq(vigiaReports.id, vigiaOperations.reportId))
    .where(and(eq(vigiaReports.environment, vigiaEnvironment), inArray(vigiaReports.zoneId, zoneIds), isNotNull(vigiaOperations.publishedAt), inArray(vigiaOperations.deliveryStatus, ["simulated", "accepted"])))
    .orderBy(desc(vigiaOperations.publishedAt)).limit(1);
  if (!result) return null;
  return { ...result, message: "Gestión publicó una alerta de vigías para la zona." };
}

export function createVigiaOperationsRoutes() {
  const app = new Hono<{ Variables: AppVariables }>();
  const operationPath = "/api/gestion/vigias/reportes/:id/operacion";

  app.get(operationPath, manager, async (c) => {
    const [report] = await db.select().from(vigiaReports).where(reportFilter(c.req.param("id")));
    if (!report) return c.json({ error: "Reporte no encontrado." }, 404);
    const [assessment, [operation], officials] = await Promise.all([
      assess(report),
      db.select().from(vigiaOperations).where(eq(vigiaOperations.reportId, report.id)),
      db.select({ id: user.id, name: user.name }).from(user).where(eq(user.role, "funcionario_campo")).orderBy(user.name),
    ]);
    return c.json({ ...assessment, operation: operation ?? null, officials });
  });

  app.post(operationPath, manager, async (c) => {
    const payload = await c.req.json<{ action?: string; officialId?: string }>().catch(() => null);
    if (!payload) return c.json({ error: "Acción inválida." }, 400);
    const [report] = await db.select().from(vigiaReports).where(reportFilter(c.req.param("id")));
    if (!report) return c.json({ error: "Reporte no encontrado." }, 404);
    const actor = c.get("user").id;
    const now = new Date();

    if (payload.action === "assign" && typeof payload.officialId === "string") {
      const [official] = await db.select({ id: user.id }).from(user)
        .where(and(eq(user.id, payload.officialId), eq(user.role, "funcionario_campo")));
      if (!official || report.status === "dismissed") return c.json({ error: "Asignación inválida." }, 400);
      const values = { officialId: official.id, assignedAt: now, assignedBy: actor };
      const [operation] = await db.insert(vigiaOperations).values({ reportId: report.id, ...values })
        .onConflictDoUpdate({ target: vigiaOperations.reportId, set: values, setWhere: isNull(vigiaOperations.verification) })
        .returning();
      if (!operation) return c.json({ error: "La verificación ya se completó." }, 409);
      return c.json({ operation });
    }

    if (report.status !== "confirmed") return c.json({ error: "Primero confirma el reporte." }, 409);

    if (payload.action === "activate") {
      const assessment = await assess(report);
      if (!assessment.planAvailable || !assessment.warning.proposeMitigation) {
        return c.json({ error: "La evaluación de la zona aún no propone un plan." }, 409);
      }
      const values = { activatedAt: now, activatedBy: actor, rationale: assessment };
      const [operation] = await db.insert(vigiaOperations).values({ reportId: report.id, ...values })
        .onConflictDoUpdate({ target: vigiaOperations.reportId, set: values, setWhere: isNull(vigiaOperations.activatedAt) })
        .returning();
      if (!operation) return c.json({ error: "El plan ya está activo." }, 409);
      return c.json({ operation });
    }

    if (payload.action === "publish") {
      if (vigiaEnvironment !== "demo") return c.json({ error: "Utiliza el despacho institucional para una alerta real." }, 409);
      const chatId = process.env.VIGIA_DEMO_TELEGRAM_CHAT_ID?.trim();
      const [operation] = await db.update(vigiaOperations).set({ publishedAt: now, publishedBy: actor, deliveryStatus: chatId ? "dispatching" : "simulated" })
        .where(and(eq(vigiaOperations.reportId, report.id), isNotNull(vigiaOperations.activatedAt), isNull(vigiaOperations.publishedAt)))
        .returning();
      if (!operation) return c.json({ error: "Activa el plan primero. Cada reporte admite una publicación." }, 409);
      if (!chatId) return c.json({ operation, delivery: "simulated" });
      const demoMessage =
        "PulsoBQ. Simulación de vigías en la zona " + report.zoneId + ". Prueba del plan de mitigación.";
      const notifier = createTelegramNotifier(process.env.TELEGRAM_BOT_TOKEN, chatId);
      const result = await notifier.sendTestAlert(demoMessage);
      await createFzapAdapter()
        .sendCommunityGroupBroadcast(demoMessage)
        .catch(() => null);
      const [updated] = await db.update(vigiaOperations).set({
        deliveryStatus: result.status,
        providerMessageId: result.status === "accepted" ? result.messageId : null,
      }).where(eq(vigiaOperations.reportId, report.id)).returning();
      return c.json({ operation: updated, delivery: result.status });
    }
    return c.json({ error: "Acción inválida." }, 400);
  });

  app.get("/api/campo/vigias", field, async (c) => {
    const items = await db.select({
      reportId: vigiaOperations.reportId, zoneId: vigiaReports.zoneId, threatType: vigiaReports.threatType,
      assignedAt: vigiaOperations.assignedAt, verification: vigiaOperations.verification,
    }).from(vigiaOperations).innerJoin(vigiaReports, eq(vigiaReports.id, vigiaOperations.reportId))
      .where(and(eq(vigiaOperations.officialId, c.get("user").id), eq(vigiaReports.environment, vigiaEnvironment)))
      .orderBy(desc(vigiaOperations.assignedAt)).limit(100);
    return c.json({ items });
  });

  app.patch("/api/campo/vigias/:id", field, async (c) => {
    const payload = await c.req.json<{ verification?: string }>().catch(() => null);
    const verification = typeof payload?.verification === "string" ? payload.verification.trim() : "";
    if (!verification || verification.length > 500) return c.json({ error: "Ingresa un resultado de hasta 500 caracteres." }, 400);
    const [report] = await db.select({ id: vigiaReports.id }).from(vigiaReports).where(reportFilter(c.req.param("id")));
    if (!report) return c.json({ error: "Verificación no disponible." }, 404);
    const [operation] = await db.update(vigiaOperations).set({ verification, verifiedAt: new Date() })
      .where(and(eq(vigiaOperations.reportId, report.id), eq(vigiaOperations.officialId, c.get("user").id), isNull(vigiaOperations.verification)))
      .returning();
    if (!operation) return c.json({ error: "Verificación no disponible." }, 404);
    return c.json({ operation });
  });
  return app;
}
