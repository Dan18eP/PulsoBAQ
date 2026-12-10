import type { RiskLevel, TipoAmenaza } from "../../components/map/types.ts";

export type GuidePhase = "antes" | "durante" | "despues";

export interface PublicBarrioAggregateDto {
  barrio: string;
  localidad: string;
  zonas: string[];
  total_inmuebles: number;
  conteos_por_nivel: Record<RiskLevel, number>;
}

export interface ZoneHistoricalAlertDto {
  id_zona: string;
  fecha_hora: string;
  lluvia_mm: number;
  umbral_lluvia_mm_h: number;
  severidad: string;
}

export interface ZoneAlertsAssistantData {
  historico: boolean;
  alertas: ZoneHistoricalAlertDto[];
}

export type CitizenIntent =
  | { kind: "redirect_ficha"; reason: "ficha" | "pii" }
  | { kind: "barrio"; barrio: string }
  | { kind: "ask_barrio" }
  | { kind: "alertas_zona"; id_zona: string }
  | { kind: "guia"; amenaza: TipoAmenaza; fase: GuidePhase }
  | { kind: "ayuda" };

function normalizeText(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export interface OpenGuidanceResponse {
  lines: string[];
  rag_source?: "qvac_embed" | "lexical";
  assistant_source?: "qvac" | "fallback";
}

export function sanitizeTelegramBotUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (
      url.protocol === "https:" &&
      (url.hostname === "t.me" || url.hostname === "telegram.me") &&
      url.pathname.length > 1
    ) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeWhatsappUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    const allowedHosts = new Set(["wa.me", "api.whatsapp.com", "chat.whatsapp.com"]);
    if (
      url.protocol === "https:" &&
      allowedHosts.has(url.hostname) &&
      url.pathname.length > 1
    ) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCitizenQuestion(
  rawText: string,
  knownBarrios: readonly string[],
  activeZonaId?: string | null,
): CitizenIntent {
  const clean = rawText.trim().slice(0, 200);
  const norm = normalizeText(clean);

  // Protección estricta Ley 1581: nunca enviar códigos de ficha, teléfonos o cédulas al chat
  if (/\d{7,}/.test(norm) || /\bficha-[a-z0-9-]+\b/i.test(clean)) {
    return { kind: "redirect_ficha", reason: "pii" };
  }
  if (/\bficha\b|\bmi (casa|hogar|vivienda)\b|\bmi familia\b/.test(norm)) {
    return { kind: "redirect_ficha", reason: "ficha" };
  }

  const matchedZona = clean.match(/\bZ[IDF]-\d{2}\b/i)?.[0]?.toUpperCase();
  const isRainHistory = /\b(alerta|alertas|historial|historico|registrad[ao]s?)\b/.test(norm);
  if (matchedZona || (isRainHistory && activeZonaId)) {
    return {
      kind: "alertas_zona",
      id_zona: matchedZona ?? activeZonaId ?? "ZI-01",
    };
  }

  const fase: GuidePhase = /\bantes\b/.test(norm)
    ? "antes"
    : /\bdespues\b/.test(norm)
      ? "despues"
      : "durante";

  if (/\b(deslizamiento|ladera|talud|grieta|derrumbe)\b/.test(norm)) {
    return { kind: "guia", amenaza: "deslizamiento", fase };
  }
  if (/\b(incendio|humo|quema|fuego|llama)\b/.test(norm)) {
    return { kind: "guia", amenaza: "incendio_forestal", fase };
  }
  if (/\b(llueve|lluvia|aguacero|inundacion|inunda|arroyo)\b/.test(norm)) {
    return { kind: "guia", amenaza: "inundacion", fase };
  }

  const sortedBarrios = [...knownBarrios].sort((a, b) => b.length - a.length);
  for (const barrio of sortedBarrios) {
    const normBarrio = normalizeText(barrio);
    if (normBarrio && norm.includes(normBarrio)) {
      return { kind: "barrio", barrio };
    }
  }

  if (/\b(barrio|sector|riesgo|zona)\b/.test(norm)) {
    return { kind: "ask_barrio" };
  }

  return { kind: "ayuda" };
}

async function postPublicAssistant<T>(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const timeout = AbortSignal.timeout(12_000);
  const res = await fetch("/api/public/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  const body = (await res.json().catch(() => null)) as
    | { data?: T; error?: string }
    | null;

  if (!res.ok) {
    throw new Error(
      body?.error || "El asistente ciudadano no está disponible en este momento.",
    );
  }
  if (!body || body.data === undefined) {
    throw new Error("Respuesta inválida del servicio público de asistencia.");
  }
  return body.data;
}

export function queryBarrioRisk(
  barrio: string,
  signal?: AbortSignal,
): Promise<PublicBarrioAggregateDto[]> {
  return postPublicAssistant<PublicBarrioAggregateDto[]>(
    { tool: "consultar_riesgo_barrio", barrio },
    signal,
  );
}

export function queryZoneHistoricalAlerts(
  idZona: string,
  signal?: AbortSignal,
): Promise<ZoneAlertsAssistantData> {
  return postPublicAssistant<ZoneAlertsAssistantData>(
    { tool: "consultar_alertas_zona", id_zona: idZona },
    signal,
  );
}

export function queryPreventionGuide(
  amenaza: TipoAmenaza,
  fase: GuidePhase = "durante",
  signal?: AbortSignal,
): Promise<string[]> {
  return postPublicAssistant<string[]>(
    { tool: "guia_que_hacer", amenaza, fase },
    signal,
  );
}

export async function queryOpenGuidance(
  query: string,
  signal?: AbortSignal,
): Promise<OpenGuidanceResponse> {
  const clean = query.trim().slice(0, 240);
  if (!clean) {
    throw new Error("Escribe una consulta para buscar orientación preventiva.");
  }
  const timeout = AbortSignal.timeout(12_000);
  const res = await fetch("/api/public/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool: "buscar_orientacion_abierta", query: clean }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  const body = (await res.json().catch(() => null)) as
    | {
        data?: unknown;
        summary_lines?: unknown;
        rag_source?: "qvac_embed" | "lexical";
        assistant_source?: "qvac" | "fallback";
        error?: string;
      }
    | null;

  if (!res.ok) {
    throw new Error(
      body?.error || "El asistente ciudadano no está disponible en este momento.",
    );
  }

  const rawLines = Array.isArray(body?.summary_lines)
    ? body.summary_lines
    : Array.isArray(body?.data)
      ? body.data
      : [];
  const lines = rawLines.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  if (lines.length === 0) {
    throw new Error("No encontramos orientación específica para tu consulta.");
  }

  return {
    lines,
    rag_source: body?.rag_source,
    assistant_source: body?.assistant_source,
  };
}

export async function requestCitizenSpeechAudio(
  text: string,
  signal?: AbortSignal,
): Promise<Blob | null> {
  const clean = text.trim().slice(0, 600);
  if (!clean) return null;
  try {
    const timeout = AbortSignal.timeout(15_000);
    const res = await fetch("/api/public/assistant/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.toLowerCase().includes("audio/")) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}
