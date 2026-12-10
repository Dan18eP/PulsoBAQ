import type { CampoInmueble, CampoQueue, EstadoEstructural, VisitaInput, VisitaResult } from './types';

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
