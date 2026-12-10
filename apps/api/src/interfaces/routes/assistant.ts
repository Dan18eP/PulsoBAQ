import { Hono } from "hono";
import {
  consultarAlertasZona,
  consultarRiesgoBarrio,
  guiaQueHacer,
  InvalidAssistantQuery,
  planQvacTool,
  resumenPlanZona,
  zoneId,
  type ResumenPlanZonaItem,
} from "../../infrastructure/ai/tools.js";
import {
  createQvacClient,
  type QvacMessage,
  type QvacTool,
} from "../../infrastructure/ai/qvacClient.js";
import { requireRole, type AppVariables } from "../../infrastructure/auth/middleware.js";
import { env } from "../../infrastructure/config/env.js";

const DOMAIN_CONSTANT_TOKENS = new Set([
  "0",
  "1",
  "2",
  "3",
  "5",
  "14",
  "48",
  "60",
  "2026",
  "1523",
  "1581",
]);

function addCostVariants(allowed: Set<string>, cop: number) {
  allowed.add(String(cop));
  allowed.add(String(Math.round(cop / 1_000_000)));
  allowed.add((cop / 1_000_000_000).toFixed(2));
  allowed.add(String(Number((cop / 1_000_000_000).toFixed(2))));
}

export function buildAllowedPlanTokens(
  plan: readonly ResumenPlanZonaItem[],
): Set<string> {
  const allowed = new Set<string>(DOMAIN_CONSTANT_TOKENS);

  const sums = {
    inmuebles_total: 0,
    inmuebles_criticos_antes: 0,
    inmuebles_criticos_despues: 0,
    inmuebles_criticos_mitigados: 0,
    personas_total: 0,
    personas_critico_antes: 0,
    menores_5_critico_antes: 0,
    menores_5_critico_despues: 0,
    adultos_mayores_critico_antes: 0,
    adultos_mayores_critico_despues: 0,
    discapacidad_critico_antes: 0,
    discapacidad_critico_despues: 0,
    vulnerables_critico_antes: 0,
    vulnerables_critico_despues: 0,
    obras_2026_sin_visita: 0,
    hogares_total: 0,
    hogares_acepta_notificaciones: 0,
    costo_mitigar_cop: 0,
    costo_reubicar_cop: 0,
    costo_plan_recomendado_cop: 0,
  };

  for (const z of plan) {
    allowed.add(String(z.orden_intervencion));
    if (z.umbral_lluvia_mm_h != null) {
      allowed.add(String(z.umbral_lluvia_mm_h));
    }
    for (const key of Object.keys(sums) as Array<keyof typeof sums>) {
      const val = z[key];
      sums[key] += val;
      if (key.startsWith("costo_")) {
        addCostVariants(allowed, val);
      } else {
        allowed.add(String(val));
      }
    }
  }

  for (const key of Object.keys(sums) as Array<keyof typeof sums>) {
    const total = sums[key];
    if (key.startsWith("costo_")) {
      addCostVariants(allowed, total);
    } else {
      allowed.add(String(total));
    }
  }

  if (sums.inmuebles_criticos_antes > 0) {
    const pct = Math.round(
      (sums.inmuebles_criticos_mitigados / sums.inmuebles_criticos_antes) * 100,
    );
    allowed.add(String(pct));
  }

  return allowed;
}

export function validateGestionBriefFidelity(
  reply: string,
  plan: readonly ResumenPlanZonaItem[],
): { valid: boolean; reason?: string } {
  if (!reply.trim() || plan.length === 0) {
    return { valid: false, reason: "Respuesta o plan vacío." };
  }

  const totalCritDespues = plan.reduce(
    (acc, z) => acc + z.inmuebles_criticos_despues,
    0,
  );
  const totalVulnDespues = plan.reduce(
    (acc, z) => acc + z.vulnerables_critico_despues,
    0,
  );

  // Impide afirmar cero críticos o cero vulnerables residuales cuando el plan modela residual > 0
  if (
    totalVulnDespues > 0 &&
    /\b0\s+(?:personas?\s+)?vulnerables?\b/i.test(reply)
  ) {
    return {
      valid: false,
      reason: "Afirma 0 vulnerables cuando existe población vulnerable residual.",
    };
  }
  if (
    totalCritDespues > 0 &&
    (/\b0\s+inmuebles?\s+cr[ií]ticos?\b/i.test(reply) ||
      /->\s*0\b/.test(reply) ||
      /\b100\s*%/.test(reply))
  ) {
    return {
      valid: false,
      reason: "Afirma reducción total a 0 cuando quedan inmuebles críticos residuales.",
    };
  }

  const allowed = buildAllowedPlanTokens(plan);

  // Limpia códigos de zona (ej. ZI-01, ZD-02) y sufijos ordinales/unidades antes de extraer cifras
  const sanitized = reply
    .replace(/\bZ[IDF]-\d{2}\b/gi, " ")
    .replace(/\bLey\s+15(?:23|81)\b/gi, " ")
    .replace(/<\s*5a\b/gi, " ")
    .replace(/\b60\+/g, " ")
    .replace(/\b48\s*h\b/gi, " ");

  const rawMatches = sanitized.match(/\d+(?:[.,]\d+)*/g) ?? [];
  for (const token of rawMatches) {
    const normalizedDotThousands = /^\d{1,3}(?:\.\d{3})+$/.test(token)
      ? token.replace(/\./g, "")
      : token.replace(",", ".");
    if (!allowed.has(normalizedDotThousands) && !allowed.has(token)) {
      return {
        valid: false,
        reason: `Cifra no sustentada en los datos autorizados: ${token}`,
      };
    }
  }

  return { valid: true };
}

export interface AssistantRoutesDeps {
  qvac?: {
    complete(
      messages: readonly QvacMessage[],
      tools?: readonly QvacTool[],
    ): Promise<{
      content: string | null;
      toolCalls: Array<{
        id: string;
        type: "function";
        function: { name: string; arguments: string };
      }>;
    }>;
  };
  loadPlan?: (zona: string | null) => Promise<ResumenPlanZonaItem[]>;
}

export function createAssistantRoutes(deps: AssistantRoutesDeps = {}) {
  const router = new Hono<{ Variables: AppVariables }>();
  const qvac = deps.qvac ?? createQvacClient();
  const loadPlan = deps.loadPlan ?? ((zona) => resumenPlanZona(zona));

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
      if (error instanceof InvalidAssistantQuery) {
        return c.json({ error: error.message }, 400);
      }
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
        {
          role: "system",
          content:
            "Eres un asistente de gestión de riesgo. Usa resumen_plan_zona antes de responder. Explica solo los agregados suministrados, incluyendo población vulnerable antes y después, sin inventar cifras ni asumir cero residual si los datos muestran casos pendientes. Aclara que son datos sintéticos.",
        },
        {
          role: "user",
          content:
            "Resume la selección del plan con medidas, población vulnerable en crítico antes y después, costos COP y reducción modelada.",
        },
      ];
      const first = await qvac.complete(messages, [planQvacTool]);
      const call = first.toolCalls[0];
      if (
        first.toolCalls.length !== 1 ||
        call?.function.name !== planQvacTool.function.name
      ) {
        return c.json(
          { error: "QVAC no solicitó la herramienta de plan autorizada." },
          503,
        );
      }
      const plan = await loadPlan(zona);
      if (!plan.length) return c.json({ error: "Zona no encontrada." }, 404);
      const final = await qvac.complete([
        ...messages,
        { role: "assistant", content: first.content, tool_calls: [call] },
        { role: "tool", tool_call_id: call.id, content: JSON.stringify(plan) },
      ]);
      if (!final.content || final.toolCalls.length) {
        return c.json({ error: "QVAC no devolvió una explicación." }, 503);
      }

      const fidelity = validateGestionBriefFidelity(final.content, plan);
      if (!fidelity.valid) {
        return c.json(
          {
            error: "La respuesta de QVAC fue descartada por falta de fidelidad numérica.",
            reason: fidelity.reason,
          },
          503,
        );
      }

      return c.json({
        reply: final.content,
        model: env.qvacModel,
        verified_plan: plan,
      });
    } catch (error) {
      if (error instanceof InvalidAssistantQuery) {
        return c.json({ error: error.message }, 400);
      }
      return c.json({ error: "Asistente QVAC temporalmente no disponible." }, 503);
    }
  });
  return router;
}
