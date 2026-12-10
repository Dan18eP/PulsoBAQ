import { readFile } from "node:fs/promises";
import { Hono } from "hono";
import {
  createCitizenAssistant,
  type CitizenTopic,
} from "../../infrastructure/ai/citizenAssistant.js";
import {
  createQvacLocalBridge,
  type QvacLocalBridge,
} from "../../infrastructure/ai/qvacLocalBridge.js";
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
  isLoopbackQvacUrl,
  type QvacMessage,
  type QvacTool,
} from "../../infrastructure/ai/qvacClient.js";
import { requireRole, type AppVariables } from "../../infrastructure/auth/middleware.js";
import { env } from "../../infrastructure/config/env.js";

const GUIDE_URL = new URL("../../../../../data/clean/guia_ciudadana_amenazas.json", import.meta.url);
const COMMUNITY_PLANS_URL = new URL("../../../../../data/open_data/planes_comunitarios.json", import.meta.url);

function normalizeForLexical(value: string): string {
  return value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

async function lexicalOpenGuidanceFallback(query: string): Promise<string[]> {
  const tokens = normalizeForLexical(query)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
  if (!tokens.length) return [];

  const candidates: Array<{ score: number; line: string }> = [];
  try {
    const guideRaw = JSON.parse(await readFile(GUIDE_URL, "utf8")) as {
      amenazas?: Record<string, Record<string, string[]>>;
    };
    for (const [amenaza, phases] of Object.entries(guideRaw.amenazas ?? {})) {
      for (const [fase, steps] of Object.entries(phases)) {
        for (const step of steps) {
          const hay = normalizeForLexical(`${amenaza} ${fase} ${step}`);
          const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
          if (score > 0) {
            candidates.push({ score, line: `[Guía ${amenaza} · ${fase}] ${step}` });
          }
        }
      }
    }
  } catch {
    // Continúa si el archivo no está disponible en un test unitario aislado
  }

  try {
    const plans = JSON.parse(await readFile(COMMUNITY_PLANS_URL, "utf8")) as Array<{
      barrio?: string;
      localidad?: string;
      puntos_de_encuentro?: string;
      rutas_de_evacuaci_n?: string;
    }>;
    for (const plan of plans) {
      const line = `Plan comunitario ${plan.barrio ?? ""} (${plan.localidad ?? ""}): punto de encuentro ${plan.puntos_de_encuentro ?? "por confirmar"}; ruta ${plan.rutas_de_evacuaci_n ?? "por confirmar"}.`;
      const hay = normalizeForLexical(line);
      const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
      if (score > 0) {
        candidates.push({ score, line });
      }
    }
  } catch {
    // Continúa sin planes abiertos si faltan en un entorno reducido
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.line);
}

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
    personas_vulnerables_total: 0,
    personas_vulnerables_critico_antes: 0,
    personas_vulnerables_critico_despues: 0,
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
      if (val == null) continue;
      sums[key] += val;
      if (key.startsWith("costo_")) {
        addCostVariants(allowed, val);
      } else {
        allowed.add(String(val));
      }
    }
  }

  for (const key of Object.keys(sums) as Array<keyof typeof sums>) {
    if (plan.some((z) => z[key] == null)) continue;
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
    (acc, z) => acc + (z.personas_vulnerables_critico_despues ?? 0),
    0,
  );

  // Impide afirmar cero críticos o cero vulnerables residuales cuando el plan modela residual > 0
  if (
    (totalVulnDespues > 0 || plan.some((z) => z.k_anonimato_critico_suprimido)) &&
    /\b0\s+(?:personas?\s+)?vulnerables?\b/i.test(reply)
  ) {
    return {
      valid: false,
      reason: "Afirma 0 vulnerables cuando el dato es positivo o está suprimido.",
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
  citizenAssistant?: (
    topic: CitizenTopic,
    approvedFacts: readonly string[],
  ) => Promise<{ facts: readonly string[]; source: "qvac" | "local" }>;
  localBridge?: QvacLocalBridge;
}

export function createAssistantRoutes(deps: AssistantRoutesDeps = {}) {
  const router = new Hono<{ Variables: AppVariables }>();
  const qvac = deps.qvac ?? createQvacClient();
  const loadPlan = deps.loadPlan ?? ((zona) => resumenPlanZona(zona));
  const askCitizen = deps.citizenAssistant ?? createCitizenAssistant(qvac);
  const localBridge = deps.localBridge ?? createQvacLocalBridge();

  router.post("/api/public/assistant", async (c) => {
    const body = await c.req.json().catch(() => null);
    try {
      switch (body?.tool) {
        case "consultar_riesgo_barrio": {
          const data = await consultarRiesgoBarrio(body.barrio);
          const facts = data.map(
            (m) =>
              `${m.barrio} (${m.localidad}): ${m.total_inmuebles} inmuebles evaluados; ${m.conteos_por_nivel.CRITICO} en crítico y ${m.conteos_por_nivel.ALTO} en alto.`,
          );
          const organized = await askCitizen("riesgo_barrio", facts);
          return c.json({
            data,
            summary_lines: organized.facts,
            assistant_source: organized.source,
          });
        }
        case "consultar_alertas_zona": {
          const data = await consultarAlertasZona(body.id_zona);
          const facts = data.alertas.map(
            (a) =>
              `${a.id_zona} · ${a.fecha_hora}: ${a.lluvia_mm} mm/h (umbral ${a.umbral_lluvia_mm_h} mm/h · ${a.severidad}).`,
          );
          const organized = await askCitizen("lluvia_historica", facts);
          return c.json({
            data,
            summary_lines: organized.facts,
            assistant_source: organized.source,
          });
        }
        case "guia_que_hacer": {
          const data = await guiaQueHacer(body.amenaza, body.fase);
          const organized = await askCitizen("guia_preventiva", data);
          return c.json({
            data,
            summary_lines: organized.facts,
            assistant_source: organized.source,
          });
        }
        case "buscar_orientacion_abierta": {
          const query = typeof body.query === "string" ? body.query.trim() : "";
          if (!query || query.length > 240) {
            throw new InvalidAssistantQuery("Consulta abierta inválida.");
          }
          if (/\d{7,}/.test(query) || /\bficha-[a-z0-9-]+\b/i.test(query)) {
            throw new InvalidAssistantQuery(
              "Por Ley 1581 no envíes códigos de ficha, cédulas ni teléfonos al asistente.",
            );
          }
          const ragHits = await localBridge.searchRag(query, 3);
          const rawLines = ragHits.length
            ? ragHits.map((h) => `${h.title}: ${h.text}`)
            : await lexicalOpenGuidanceFallback(query);
          const organized = await askCitizen("guia_preventiva", rawLines);
          return c.json({
            data: organized.facts,
            summary_lines: organized.facts,
            assistant_source: organized.source,
            rag_source: ragHits.length ? "qvac_embed" : "lexical",
          });
        }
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

  router.post("/api/public/assistant/tts", async (c) => {
    const body = await c.req.json().catch(() => null);
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    if (!rawText || rawText.length > 600) {
      return c.json({ error: "Texto inválido para síntesis de voz." }, 400);
    }
    if (/\d{7,}/.test(rawText) || /\bficha-[a-z0-9-]+\b/i.test(rawText)) {
      return c.json(
        { error: "Texto bloqueado por protección Ley 1581." },
        400,
      );
    }
    const wav = await localBridge.synthesizeSpeech(rawText);
    if (!wav) {
      return c.json(
        { error: "Síntesis de voz local QVAC no disponible." },
        503,
      );
    }
    c.header("Cache-Control", "no-store");
    c.header("Content-Type", "audio/wav");
    return c.body(new Uint8Array(wav), 200);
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
        processing: isLoopbackQvacUrl(env.qvacApiUrl) ? "local" : "remote",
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
