import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const directory = new URL('../../../../../data/open_data/', import.meta.url);
const allowed = ['arroyos', 'bomberos', 'amenazas_1', 'amenazas_2', 'barrios_pot', 'planes_comunitarios'] as const;
type Reader = (name: string) => Promise<string>;
const diskReader: Reader = name => readFile(new URL(name, directory), 'utf8');
const WEEK = 7 * 86400_000;

export async function analyzeOpenData(read: Reader = diskReader, now = new Date()) {
  const manifest = await read('manifest.json').then(JSON.parse).catch(() => null);
  const sources = await Promise.all(allowed.map(async id => {
    const entry = manifest?.fuentes?.[id];
    const base = { dataset_id: `open:${id}`, name: id, origin: 'datos-abiertos' as const };
    try {
      // Paths are selected by this allowlist; manifest cannot read arbitrary files.
      const filename = `${id}.${id === 'planes_comunitarios' ? 'json' : 'geojson'}`;
      if (entry?.archivo !== filename || entry?.estado !== 'ok') throw Error('missing');
      const [raw, meta] = await Promise.all([read(filename), read(`${id}.metadata.json`).then(JSON.parse)]);
      const digest = createHash('sha256').update(raw).digest('hex');
      if (digest !== meta.sha256) throw Error('integrity');
      const parsed = JSON.parse(raw);
      const records = Array.isArray(parsed) ? parsed.length : parsed.type === 'FeatureCollection' && Array.isArray(parsed.features) ? parsed.features.length : null;
      if (records === null || records !== entry.registros || records !== meta.registros) throw Error('counts');
      const source = new URL(entry.cita_url);
      if (source.protocol !== 'https:' || !['miciudad.barranquilla.gov.co', 'www.datos.gov.co', 'datos.gov.co'].includes(source.hostname)) throw Error('source');
      const captured = meta.descargado_utc ?? entry.consulta_utc;
      const age = now.getTime() - Date.parse(captured);
      if (!Number.isFinite(age) || age < -60_000) throw Error('date');
      return { ...base, status: age <= WEEK ? 'verified' as const : 'stale' as const,
        records, source_url: source.href, retrieved_at: captured as string, sha256: digest,
        license: typeof meta.licencia === 'string' ? meta.licencia : 'No declarada en los metadatos locales; verificar en la fuente.',
        observation_period: null, note: 'Fecha de descarga, no fecha de observación ni pronóstico.' };
    } catch {
      return { ...base, status: 'unavailable' as const, records: null, source_url: null, retrieved_at: null,
        sha256: null, license: null, observation_period: null, note: 'Fuente ausente, inconsistente o sin integridad verificable.' };
    }
  }));
  return { origin: 'datos-abiertos' as const, generated_at: now.toISOString(), sources,
    sample: { dataset_id: 'sample-oficial', synthetic: true, excluded_from_analysis: true },
    prediction: { status: 'unavailable' as const, model: null, horizon: null, probability: null, validation: null,
      reason: 'Las capas locales aportan contexto territorial. No hay una serie temporal de incidentes con objetivo, horizonte y evaluación fuera de muestra que permita publicar un pronóstico validado.',
      requirements: ['Serie temporal verificable', 'Objetivo e horizonte acordados', 'Baseline y evaluación temporal', 'Licencia y cobertura comprobadas'] },
    explanation: 'Análisis descriptivo de fuentes abiertas, sin inferencia QVAC ni probabilidades de emergencia. Las capas externas no cambian los puntajes, el ranking o el CSV de la muestra sintética.' };
}

let cache: { at: number; result: ReturnType<typeof analyzeOpenData> } | undefined;
export function openDataAnalysis() {
  if (!cache || Date.now() - cache.at > 300_000) cache = { at: Date.now(), result: analyzeOpenData() };
  return cache.result;
}
