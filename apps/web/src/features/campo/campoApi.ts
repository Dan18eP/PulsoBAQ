import type {
  CampoInmueble,
  CampoQueue,
  CampoTranscribeResponse,
  EstadoEstructural,
  VisionAnalyzeResponse,
  VisitaInput,
  VisitaResult,
} from './types';

export class CampoApiError extends Error {
  constructor(readonly status: number) {
    super(status === 401 ? 'Tu sesión terminó. Inicia sesión de nuevo.' : status === 403 ? 'Tu rol no permite registrar visitas de campo.' : 'No se pudo completar la operación con el servidor.');
  }
}
async function request(path: string, init: RequestInit = {}) {
  const timeout = AbortSignal.timeout(30_000);
  const response = await fetch(path, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout, credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...init.headers } });
  if (!response.ok) throw new CampoApiError(response.status);
  return response.json();
}
export function isPending2026(item: CampoInmueble) {
  return item.anio_construccion_aprox === 2026 && item.sin_visita_tecnica === true;
}
function isItem(value: unknown): value is CampoInmueble {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return ['id_inmueble', 'direccion_aprox', 'barrio', 'localidad', 'id_zona', 'tipo_amenaza', 'estado_estructural', 'medida_recomendada'].every(k => typeof v[k] === 'string')
    && (v.anio_construccion_aprox === null || Number.isInteger(v.anio_construccion_aprox))
    && typeof v.sin_visita_tecnica === 'boolean' && typeof v.puntaje_riesgo === 'number' && Number.isFinite(v.puntaje_riesgo) && v.puntaje_riesgo >= 0 && v.puntaje_riesgo <= 100
    && ['BAJO', 'MODERADO', 'ALTO', 'CRITICO'].includes(String(v.nivel_riesgo)) && Number.isInteger(v.posicion_priorizacion);
}
export async function fetchCampoQueue(signal?: AbortSignal): Promise<CampoQueue> {
  const found = new Map<string, CampoInmueble>();
  let page = 1, target = 0, total = 0;
  do {
    const response = await request(`/api/campo/visitas?solo_sin_visita=true&pageSize=200&page=${page}`, { signal });
    if (!Array.isArray(response.items) || !response.items.every(isItem) || !Number.isInteger(response.pendientes_2026_sin_visita) || response.pendientes_2026_sin_visita < 0 || !Number.isInteger(response.total) || response.total < 0) throw Error('La respuesta de la cola no es válida. Actualiza para volver a consultar.');
    target = response.pendientes_2026_sin_visita;
    total = response.total;
    for (const item of response.items as CampoInmueble[]) if (isPending2026(item)) found.set(item.id_inmueble, item);
    if (!response.items.length || found.size >= target) break;
    page++;
  } while ((page - 1) * 200 < total);
  return {
    items: [...found.values()].sort((a, b) => a.posicion_priorizacion - b.posicion_priorizacion || b.puntaje_riesgo - a.puntaje_riesgo || a.id_inmueble.localeCompare(b.id_inmueble)),
    pendientes_2026_sin_visita: target,
  };
}
export function visitPayload(item: CampoInmueble, estado: EstadoEstructural | '', note: string): VisitaInput {
  if (!['Bueno', 'Regular', 'Malo'].includes(estado)) throw Error('Selecciona el estado observado en esta visita.');
  if (!isPending2026(item)) throw Error('Este inmueble ya no está pendiente de visita. Actualiza la cola.');
  if (note.trim().length > 500) throw Error('La nota admite hasta 500 caracteres.');
  return { id_inmueble: item.id_inmueble, estado_estructural_reportado: estado as EstadoEstructural, es_obra_nueva_2026: true, ...(note.trim() ? { observaciones: note.trim() } : {}) };
}
export async function saveCampoVisita(input: VisitaInput): Promise<VisitaResult> {
  const result = await request('/api/campo/visitas', { method: 'POST', body: JSON.stringify(input) });
  if (!isItem(result.inmueble_actualizado) || result.inmueble_actualizado.id_inmueble !== input.id_inmueble || result.inmueble_actualizado.sin_visita_tecnica || !result.visita || result.visita.id_inmueble !== input.id_inmueble || !Number.isInteger(result.visita.id) || !Number.isFinite(Date.parse(result.visita.created_at)) || !Number.isInteger(result.total_recalculados)) throw Error('No pudimos verificar la confirmación de la visita. Actualiza la cola antes de reenviarla.');
  return result as VisitaResult;
}
export async function analyzeFieldPhoto(imageBase64: string, idZona: string): Promise<VisionAnalyzeResponse> {
  if (!imageBase64.trim()) throw Error('Selecciona una foto válida para analizar.');
  const response = await fetch('/api/campo/vision-analyze', {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image_base64: imageBase64, id_zona: idZona }),
  });
  if (response.status === 401 || response.status === 403) throw new CampoApiError(response.status);
  if (response.status === 503) throw Error('El análisis visual YOLO local no está activo en este equipo. Registra la observación manualmente.');
  if (!response.ok) throw new CampoApiError(response.status);
  const data = await response.json() as Partial<VisionAnalyzeResponse>;
  if (!data || typeof data.threat_type !== 'string' || !data.exposure_count) {
    throw Error('Respuesta inválida del worker de visión local.');
  }
  return {
    threat_type: data.threat_type,
    confidence: Number(data.confidence ?? 0),
    exposure_count: {
      pedestrians: Number(data.exposure_count.pedestrians ?? 0),
      vehicles: Number(data.exposure_count.vehicles ?? 0),
    },
    sensor_hash: typeof data.sensor_hash === 'string' ? data.sensor_hash : '',
    signals: Array.isArray(data.signals) ? data.signals.filter((s): s is string => typeof s === 'string') : [],
    inference_ms: Number(data.inference_ms ?? 0),
    raw_media_discarded: Boolean(data.raw_media_discarded ?? true),
    source: typeof data.source === 'string' ? data.source : 'yolo_edge',
  };
}
export async function transcribeFieldAudio(audioBase64: string, mimeType = 'audio/webm'): Promise<CampoTranscribeResponse> {
  if (!audioBase64.trim()) throw Error('No se capturó audio para transcribir.');
  const response = await fetch('/api/campo/transcribe', {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType }),
  });
  if (response.status === 401 || response.status === 403) throw new CampoApiError(response.status);
  if (response.status === 503) throw Error('El dictado QVAC Whisper local no está activo en este equipo. Escribe la nota manualmente.');
  if (!response.ok) throw new CampoApiError(response.status);
  const data = await response.json() as Partial<CampoTranscribeResponse>;
  if (!data || typeof data.text !== 'string' || !data.text.trim()) {
    throw Error('No pudimos obtener transcripción clara del audio.');
  }
  return { text: data.text.trim(), source: typeof data.source === 'string' ? data.source : 'qvac_whisper' };
}
export function formatVisionSummaryForNote(analysis: VisionAnalyzeResponse): string {
  const confPct = Math.round(Math.max(0, Math.min(1, analysis.confidence)) * 100);
  const signals = analysis.signals.length > 0 ? ` · Señales: ${analysis.signals.slice(0, 2).join(', ')}` : '';
  return `[Visión Edge] ${analysis.threat_type} (${confPct}%) · Peatones: ${analysis.exposure_count.pedestrians} · Vehículos: ${analysis.exposure_count.vehicles}${signals}`;
}
