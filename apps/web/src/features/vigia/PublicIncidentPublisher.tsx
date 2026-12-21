import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiFetch } from '../../lib/api';
interface Publication { id: string; active: boolean; area: { latitude: number; longitude: number; radius_m: number }; expires_at: string; resolved_at: string | null }
export function PublicIncidentPublisher({ reportId }: { reportId: string }) {
  const [publication, setPublication] = useState<Publication | null>(), [error, setError] = useState('');
  const [revision, setRevision] = useState(0), [busy, setBusy] = useState(false);
  const running = useRef(false);
  const path = `/api/gestion/vigias/reportes/${encodeURIComponent(reportId)}/alerta-publica`;
  useEffect(() => {
    const controller = new AbortController(); setPublication(undefined); setError('');
    void apiFetch<{ publication: Publication | null }>(path, { signal: controller.signal }).then(r => { if (!controller.signal.aborted) setPublication(r.publication); })
      .catch(() => { if (!controller.signal.aborted) setError('No se pudo verificar si ya hay una publicación. Actualiza antes de enviar.'); });
    return () => controller.abort();
  }, [path, revision]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (running.current || publication !== null) return;
    const values = new FormData(event.currentTarget);
    const expires = new Date(String(values.get('expiry')));
    if (!Number.isFinite(expires.getTime())) return;
    running.current = true; setBusy(true); setError('');
    try {
      await apiFetch(path, { method: 'POST', body: JSON.stringify({
        area: { latitude: Number(values.get('latitude')), longitude: Number(values.get('longitude')), radius_m: Number(values.get('radius')) },
        expires_at: expires.toISOString(),
      }) });
      setRevision(n => n + 1);
    } catch { setError('No se pudo confirmar. Actualiza la publicación antes de reenviar.'); setPublication(undefined); }
    finally { running.current = false; setBusy(false); }
  }
  async function resolve() {
    if (running.current) return; running.current = true; setBusy(true);
    try { await apiFetch(path, { method: 'PATCH', body: JSON.stringify({ action: 'resolve' }) }); setRevision(n => n + 1); }
    catch { setError('No se pudo confirmar la resolución. Actualiza para comprobarla.'); }
    finally { running.current = false; setBusy(false); }
  }
  return <section className="space-y-3 rounded-xl border border-amber-300 bg-white p-4 text-navy-600">
    <h4 className="font-bold">Publicación y área de afectación</h4>
    <p className="text-sm">El centro y radio que elijas serán públicos. Define el área con criterio técnico, no la ubicación privada del reportante. Esta acción no envía SMS, Telegram ni pagos.</p>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {publication === undefined ? <button className="min-h-11 underline" disabled={busy} onClick={() => setRevision(n => n + 1)}>Actualizar publicación</button> : publication ? <>
      <p>{publication.resolved_at ? 'Resuelta' : publication.active ? 'Publicada y vigente' : 'Publicación vencida'} · Hasta {new Date(publication.expires_at).toLocaleString('es-CO')}</p>
      <p className="text-xs">Centro público: {publication.area.latitude}, {publication.area.longitude} · Radio: {publication.area.radius_m} m</p>
      {publication.active && <button className="min-h-12 rounded-xl border px-4" disabled={busy} onClick={() => void resolve()}>Resolver y retirar del feed público</button>}
    </> : <form onSubmit={e => void submit(e)} className="grid gap-3 sm:grid-cols-2">
      <label>Latitud pública<input type="number" name="latitude" step="any" min={-90} max={90} required className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label>
      <label>Longitud pública<input type="number" name="longitude" step="any" min={-180} max={180} required className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label>
      <label>Radio definido por Gestión (m)<input type="number" name="radius" min={25} max={10000} required className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label>
      <label>Vigencia (hora del dispositivo, máximo 24 h)<input type="datetime-local" name="expiry" required className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label>
      <label className="flex min-h-12 items-center gap-2 sm:col-span-2"><input type="checkbox" required />Confirmo que el área es pública y está revisada para esta amenaza.</label>
      <button disabled={busy} className="min-h-12 rounded-xl bg-navy-600 px-4 font-semibold text-white sm:col-span-2">{busy ? 'Publicando…' : 'Publicar aviso con área y caducidad'}</button>
    </form>}
  </section>;
}
