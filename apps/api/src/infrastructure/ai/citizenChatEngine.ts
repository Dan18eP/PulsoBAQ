import { readFile } from "node:fs/promises";
import { createCitizenAssistant, type CitizenTopic } from "./citizenAssistant.js";
import { createQvacLocalBridge, type QvacLocalBridge } from "./qvacLocalBridge.js";
import {
  consultarAlertasZona,
  consultarRiesgoBarrio,
  guiaQueHacer,
} from "./tools.js";

const GUIDE_URL = new URL("../../../../../data/clean/guia_ciudadana_amenazas.json", import.meta.url);
const COMMUNITY_PLANS_URL = new URL("../../../../../data/open_data/planes_comunitarios.json", import.meta.url);

export const FICHA_HELP =
  "Para ver la situación de tu hogar, abre PulsoBQ → Mi ficha. No compartas el código por chat.";
export const BARRIO_PROMPT = "¿Cómo se llama tu barrio? Escribe solo el nombre.";
export const ZONA_PROMPT =
  "¿Cuál es tu zona? Escribe su código territorial, por ejemplo ZI-01. No envíes códigos de ficha.";

function normalizeForLexical(value: string): string {
  return value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function parseBarrioName(text: string): string | undefined {
  const name = text.trim();
  if (
    !/^[\p{L}\d][\p{L}\d\s'-]{0,79}$/u.test(name) ||
    !/\p{L}/u.test(name) ||
    /\d{5}/.test(name)
  ) {
    return undefined;
  }
  return name;
}

export function citizenIntent(text: string) {
  const value = text.trim().slice(0, 180);
  const normalized = normalizeForLexical(value);
  if (
    /\d{7,}/.test(normalized) ||
    /\bficha-[a-z0-9-]+\b/i.test(value) ||
    /\bficha\b|\bmi (casa|hogar|vivienda)\b|\bestado de mi familia\b/.test(normalized)
  ) {
    return { kind: "ficha" as const };
  }
  if (/\b(lluvia|alerta|alertas|aguacero)\b/.test(normalized)) {
    const zona = value.match(/\bZ[IDF]-\d{2}\b/i)?.[0];
    return { kind: "lluvia" as const, zona };
  }
  const guide = /\bdeslizamiento\b/.test(normalized)
    ? "deslizamiento"
    : /\bincendio\b/.test(normalized)
      ? "incendio_forestal"
      : /\b(inundacion|inunda)\b/.test(normalized)
        ? "inundacion"
        : null;
  if (guide && /que (hago|hacer)|guia|ayud/.test(normalized)) {
    return { kind: "guia" as const, amenaza: guide };
  }
  if (/\bbarrio\b|\briesgo\b|\bcomo esta\b/.test(normalized)) {
    if (
      /^mi barrio (esta|es|tiene)|^mi barrio[?!.]*$/.test(
        normalized.replace(/^¿/, ""),
      )
    ) {
      return { kind: "barrio" as const, barrio: undefined };
    }
    const candidateRaw =
      value.match(/\bbarrio\s+(?:se llama\s+)?([\p{L}\d][\p{L}\d\s'-]{0,79})[?.!]*$/iu)?.[1] ??
      value.match(/\briesgo\s+(?:tiene|de|en|del|hay\s+en)\s+(?:el\s+barrio\s+)?([\p{L}\d][\p{L}\d\s'-]{0,79})[?.!]*$/iu)?.[1] ??
      value.match(/\bc[oó]mo\s+est[aá]\s+(?:el\s+barrio\s+)?([\p{L}\d][\p{L}\d\s'-]{0,79})[?.!]*$/iu)?.[1] ??
      "";
    const cleaned = candidateRaw.replace(/[?.!,;:]+$/g, "").trim();
    const cleanedNorm = normalizeForLexical(cleaned);
    const rejected = /^(mi barrio|mi casa|mi hogar|mi vivienda|mi zona|la zona|este barrio|barrio|riesgo)$/.test(
      cleanedNorm,
    );
    const barrio = rejected ? undefined : parseBarrioName(cleaned);
    return { kind: "barrio" as const, barrio };
  }
  return { kind: "ayuda" as const };
}

export async function lexicalOpenGuidanceFallback(query: string): Promise<string[]> {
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
      for (const phase of ["antes", "durante", "despues"] as const) {
        const steps = phases[phase];
        if (!Array.isArray(steps)) continue;
        for (const step of steps) {
          const hay = normalizeForLexical(`${amenaza} ${phase} ${step}`);
          const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
          if (score > 0) {
            candidates.push({ score, line: `[Guía ${amenaza} · ${phase}] ${step}` });
          }
        }
      }
    }
  } catch {
    // Opcional en entornos sin archivos estáticos locales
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
    // Opcional en entornos sin archivos estáticos locales
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.line);
}

export interface CitizenChatEngineDeps {
  askCitizen?: (
    topic: CitizenTopic,
    approvedFacts: readonly string[],
  ) => Promise<{ facts: readonly string[]; source: "qvac" | "local" }>;
  localBridge?: QvacLocalBridge;
  queryBarrio?: typeof consultarRiesgoBarrio;
  queryAlerts?: typeof consultarAlertasZona;
  queryGuide?: typeof guiaQueHacer;
}

export interface TextQueryResult {
  text: string;
  forceReplyKind?: "barrio" | "zona";
  source: "qvac" | "local";
  usedRag?: boolean;
}

export interface VoiceQueryResult {
  transcript: string | null;
  text: string;
  audioWav: Buffer | null;
  audioMimeType?: string;
  source: "qvac" | "local";
}

export interface CitizenChatEngine {
  handleTextQuery(
    rawText: string,
    opts?: { replyToPrompt?: string },
  ): Promise<TextQueryResult>;
  handleVoiceQuery(
    audioBytes: Uint8Array,
    mimeType?: string,
    opts?: { outputFormat?: "wav" | "ogg" },
  ): Promise<VoiceQueryResult>;
}

export function createCitizenChatEngine(deps: CitizenChatEngineDeps = {}) {
  const askCitizen = deps.askCitizen ?? createCitizenAssistant();
  const localBridge = deps.localBridge ?? createQvacLocalBridge();
  const queryBarrio = deps.queryBarrio ?? consultarRiesgoBarrio;
  const queryAlerts = deps.queryAlerts ?? consultarAlertasZona;
  const queryGuide = deps.queryGuide ?? guiaQueHacer;

  async function replyBarrio(barrio: string): Promise<TextQueryResult> {
    const matches = await queryBarrio(barrio);
    if (!matches.length) {
      return {
        text: "No encontré ese barrio en la muestra. Revisa cómo está escrito.",
        source: "local",
      };
    }
    const facts = matches.map(
      (match) =>
        `${match.barrio} (${match.localidad}): ${match.total_inmuebles} inmuebles evaluados; ${match.conteos_por_nivel.CRITICO} en crítico.`,
    );
    const reply = await askCitizen("riesgo_barrio", facts);
    return {
      text: "Datos de muestra, no una evaluación de tu casa:\n" + reply.facts.join("\n"),
      source: reply.source,
    };
  }

  async function replyLluvia(zona: string): Promise<TextQueryResult> {
    const { alertas } = await queryAlerts(zona);
    if (!alertas.length) {
      return {
        text: "No encontré superaciones históricas para esa zona. Esto no confirma que no haya alertas ahora.",
        source: "local",
      };
    }
    const facts = alertas.map(
      (alerta) =>
        `${alerta.fecha_hora}: ${alerta.lluvia_mm} mm/h (umbral: ${alerta.umbral_lluvia_mm_h}).`,
    );
    const reply = await askCitizen("lluvia_historica", facts);
    return {
      text: "Registros históricos, no alertas vigentes:\n" + reply.facts.join("\n"),
      source: reply.source,
    };
  }

  async function replyGuia(amenaza: string): Promise<TextQueryResult> {
    const actions = await queryGuide(amenaza);
    const reply = await askCitizen("guia_preventiva", actions);
    return {
      text: "Qué hacer durante la emergencia:\n" + reply.facts.join("\n"),
      source: reply.source,
    };
  }

  async function handleTextQuery(
    rawText: string,
    opts: { replyToPrompt?: string } = {},
  ): Promise<TextQueryResult> {
    const text = rawText.trim();
    const intent = citizenIntent(text);
    if (intent.kind === "ficha") {
      return { text: FICHA_HELP, source: "local" };
    }

    if (opts.replyToPrompt === BARRIO_PROMPT) {
      const barrio = parseBarrioName(text);
      return barrio
        ? replyBarrio(barrio)
        : { text: BARRIO_PROMPT, forceReplyKind: "barrio", source: "local" };
    }

    if (opts.replyToPrompt === ZONA_PROMPT && /^Z[IDF]-\d{2}$/i.test(text)) {
      return replyLluvia(text);
    }

    switch (intent.kind) {
      case "barrio":
        return intent.barrio
          ? replyBarrio(intent.barrio)
          : { text: BARRIO_PROMPT, forceReplyKind: "barrio", source: "local" };
      case "lluvia":
        return intent.zona
          ? replyLluvia(intent.zona)
          : { text: ZONA_PROMPT, forceReplyKind: "zona", source: "local" };
      case "guia":
        return replyGuia(intent.amenaza);
      default: {
        if (text.length >= 5) {
          const ragHits = await localBridge.searchRag(text, 3);
          const lines = ragHits.length
            ? ragHits.map((h) => `${h.title}: ${h.text}`)
            : await lexicalOpenGuidanceFallback(text);
          if (lines.length > 0) {
            const reply = await askCitizen("guia_preventiva", lines);
            return {
              text: "Orientación preventiva territorial (Ley 1581):\n" + reply.facts.join("\n"),
              source: reply.source,
              usedRag: true,
            };
          }
        }
        return {
          text: "Puedo orientarte sobre riesgo por barrio, lluvia histórica o qué hacer ante una amenaza. Escribe el nombre de tu barrio, una zona (ej. ZI-01) o tu duda preventiva.",
          source: "local",
        };
      }
    }
  }

  async function handleVoiceQuery(
    audioBytes: Uint8Array,
    mimeType = "audio/ogg",
    opts?: { outputFormat?: "wav" | "ogg" },
  ): Promise<VoiceQueryResult> {
    const transcript = await localBridge.transcribeAudio(audioBytes, mimeType);
    if (!transcript) {
      return {
        transcript: null,
        text: "No pude entender el audio. Por favor escribe tu pregunta o indica tu barrio.",
        audioWav: null,
        source: "local",
      };
    }
    const resolved = await handleTextQuery(transcript);
    const desiredFormat = opts?.outputFormat ?? "wav";
    const audioWav = await localBridge.synthesizeSpeech(resolved.text, desiredFormat);
    const isOgg =
      Boolean(audioWav && audioWav.byteLength >= 4 && audioWav.toString("ascii", 0, 4) === "OggS");
    return {
      transcript,
      text: resolved.text,
      audioWav,
      ...(audioWav ? { audioMimeType: isOgg ? "audio/ogg; codecs=opus" : "audio/wav" } : {}),
      source: resolved.source,
    };
  }

  return {
    replyBarrio,
    replyLluvia,
    replyGuia,
    handleTextQuery,
    handleVoiceQuery,
  };
}
