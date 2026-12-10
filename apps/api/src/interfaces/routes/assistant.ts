import { Hono } from "hono";
import {
  consultarAlertasZona, consultarRiesgoBarrio, guiaQueHacer,
  InvalidAssistantQuery, planQvacTool, resumenPlanZona, zoneId,
} from "../../infrastructure/ai/tools.js";
import { createQvacClient, type QvacMessage } from "../../infrastructure/ai/qvacClient.js";
import { requireRole, type AppVariables } from "../../infrastructure/auth/middleware.js";
import { env } from "../../infrastructure/config/env.js";

export function createAssistantRoutes() {
  const router = new Hono<{ Variables: AppVariables }>();
  const qvac = createQvacClient();
  router.post("/api/public/assistant", async (c) => {
    const body = await c.req.json().catch(() => null);
    try {
      switch (body?.tool) {
        case "consultar_riesgo_barrio":
          return c.json({ data: await consultarRiesgoBarrio(body.barrio) });
        case "consultar_alertas_zona":
          return c.json({ data: await consultarAlertasZona(body.id_zona) });
        case "guia_que_hacer":
          return c.json({ data: await guiaQueHacer(body.amenaza, body.fase) });
        default:
          return c.json({ error: "Consulta pública no disponible." }, 400);
      }
    } catch (error) {
      if (error instanceof InvalidAssistantQuery) return c.json({ error: error.message }, 400);
      return c.json({ error: "Consulta temporalmente no disponible." }, 503);
    }
  });

  router.post("/api/gestion/assistant", requireRole("gestor_riesgo"), async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || (body.scope !== "single_zone" && body.scope !== "top_3_zones")) {
      return c.json({ error: "Selección de plan inválida." }, 400);
    }
    try {
      const zona = body.scope === "single_zone" ? zoneId(body.id_zona) : null;
      const messages: QvacMessage[] = [
        { role: "system", content: "Eres un asistente de gestión de riesgo. Usa resumen_plan_zona antes de responder. Explica solo los agregados suministrados, sin inventar cifras. Aclara que son datos sintéticos." },
        { role: "user", content: "Resume la selección del plan con medidas, costos COP y reducción modelada." },
      ];
      const first = await qvac.complete(messages, [planQvacTool]);
      const call = first.toolCalls[0];
      if (first.toolCalls.length !== 1 || call?.function.name !== planQvacTool.function.name) {
        return c.json({ error: "QVAC no solicitó la herramienta de plan autorizada." }, 503);
      }
      const plan = await resumenPlanZona(zona);
      if (!plan.length) return c.json({ error: "Zona no encontrada." }, 404);
      const final = await qvac.complete([
        ...messages,
        { role: "assistant", content: first.content, tool_calls: [call] },
        { role: "tool", tool_call_id: call.id, content: JSON.stringify(plan) },
      ]);
      if (!final.content || final.toolCalls.length) {
        return c.json({ error: "QVAC no devolvió una explicación." }, 503);
      }
      return c.json({ reply: final.content, model: env.qvacModel });
    } catch (error) {
      if (error instanceof InvalidAssistantQuery) return c.json({ error: error.message }, 400);
      return c.json({ error: "Asistente QVAC temporalmente no disponible." }, 503);
    }
  });
  return router;
}
