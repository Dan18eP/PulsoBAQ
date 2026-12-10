import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface KnowledgeChunk {
  id: string;
  title: string;
  source: string;
  text: string;
}

export interface RagHit extends KnowledgeChunk {
  score: number;
}

const DEFAULT_REPO_ROOT = resolve(
  fileURLToPath(new URL("../../../../../../", import.meta.url)),
);

const THREAT_LABEL: Record<string, string> = {
  inundacion: "Inundación y Arroyos",
  deslizamiento: "Deslizamiento en Ladera",
  incendio_forestal: "Incendio Vegetal",
};

const PHASE_LABEL: Record<string, string> = {
  antes: "Antes",
  durante: "Durante",
  despues: "Después",
};

export function normalizeText(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export async function loadTerritorialKnowledgeChunks(
  repoRoot = DEFAULT_REPO_ROOT,
): Promise<KnowledgeChunk[]> {
  const chunks: KnowledgeChunk[] = [];

  try {
    const guidePath = resolve(repoRoot, "data/clean/guia_ciudadana_amenazas.json");
    const guide = JSON.parse(await readFile(guidePath, "utf8")) as {
      amenazas?: Record<string, Record<string, string[]>>;
    };
    for (const [threat, phases] of Object.entries(guide.amenazas ?? {})) {
      const threatTitle = THREAT_LABEL[threat] ?? threat;
      for (const phase of ["antes", "durante", "despues"] as const) {
        const steps = phases[phase];
        if (!Array.isArray(steps) || !steps.length) continue;
        const phaseTitle = PHASE_LABEL[phase] ?? phase;
        chunks.push({
          id: `guia:${threat}:${phase}`,
          title: `Guía ${threatTitle} (${phaseTitle})`,
          source: "data/clean/guia_ciudadana_amenazas.json",
          text: steps.join(" "),
        });
      }
    }
  } catch {
    // Opcional si el subconjunto de tests no incluye data/clean
  }

  try {
    const plansPath = resolve(repoRoot, "data/open_data/planes_comunitarios.json");
    const plans = JSON.parse(await readFile(plansPath, "utf8")) as Array<{
      no?: string;
      barrio?: string;
      localidad?: string;
      puntos_de_encuentro?: string;
      rutas_de_evacuaci_n?: string;
    }>;
    for (const plan of plans) {
      const barrio = (plan.barrio ?? "").trim();
      if (!barrio) continue;
      chunks.push({
        id: `plan:${plan.no ?? barrio}`,
        title: `Plan Comunitario · ${barrio}`,
        source: "data/open_data/planes_comunitarios.json",
        text: `Localidad ${plan.localidad ?? "Barranquilla"}. Punto de encuentro: ${plan.puntos_de_encuentro ?? "por confirmar"}. Ruta de evacuación: ${plan.rutas_de_evacuaci_n ?? "por confirmar"}.`,
      });
    }
  } catch {
    // Opcional si data/open_data no está presente
  }

  try {
    const zonasPath = resolve(repoRoot, "data/clean/zonas_amenaza.geojson");
    const geo = JSON.parse(await readFile(zonasPath, "utf8")) as {
      features?: Array<{
        properties?: {
          id_zona?: string;
          nombre_zona?: string;
          tipo_amenaza?: string;
          nivel_amenaza?: string;
          umbral_lluvia_mm_h?: number | null;
        };
      }>;
    };
    const seen = new Set<string>();
    for (const feature of geo.features ?? []) {
      const p = feature.properties;
      if (!p?.id_zona || seen.has(p.id_zona)) continue;
      seen.add(p.id_zona);
      const umbral =
        p.umbral_lluvia_mm_h != null
          ? ` Umbral de lluvia: ${p.umbral_lluvia_mm_h} mm/h.`
          : "";
      chunks.push({
        id: `zona:${p.id_zona}`,
        title: `Zona ${p.id_zona} · ${p.nombre_zona ?? ""}`.trim(),
        source: "data/clean/zonas_amenaza.geojson",
        text: `Amenaza principal: ${THREAT_LABEL[p.tipo_amenaza ?? ""] ?? p.tipo_amenaza ?? "territorial"} (nivel ${p.nivel_amenaza ?? "monitoreado"}).${umbral}`,
      });
    }
  } catch {
    // Opcional si data/clean no está presente
  }

  return chunks;
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function rankChunksLexical(
  chunks: readonly KnowledgeChunk[],
  query: string,
  topK = 3,
): RagHit[] {
  const tokens = normalizeText(query)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
  if (!tokens.length) return [];

  return chunks
    .map((chunk) => {
      const haystack = normalizeText(`${chunk.title} ${chunk.text}`);
      const matches = tokens.reduce(
        (acc, token) => acc + (haystack.includes(token) ? 1 : 0),
        0,
      );
      return {
        ...chunk,
        score: matches / tokens.length,
      };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, topK));
}

export function rankChunksByEmbedding(
  chunks: readonly KnowledgeChunk[],
  vectors: readonly (readonly number[])[],
  queryVector: readonly number[],
  topK = 3,
): RagHit[] {
  return chunks
    .map((chunk, idx) => ({
      ...chunk,
      score: cosineSimilarity(queryVector, vectors[idx] ?? []),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, topK));
}
