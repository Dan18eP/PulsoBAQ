import { useEffect, useState } from 'react';
interface History {
  inmueble: { id: string; estado: string; fecha: string | null }; total: number;
  items: { id: number; created_at: string; estado_anterior: string | null; estado_observado: string; observaciones: string | null; autor: string }[];
}
export function VisitHistoryPanel({ inmuebleId, scope, revision }: { inmuebleId?: string; scope: 'campo' | 'gestion'; revision?: number }) {
  const [lookup, setLookup] = useState(inmuebleId ?? '');
  const [id, setId] = useState(inmuebleId ?? '');
  const [page, setPage] = useState(1), [retry, setRetry] = useState(0);
  const [data, setData] = useState<History>(), [error, setError] = useState('');
  useEffect(() => { setId(inmuebleId ?? ''); setLookup(inmuebleId ?? ''); setPage(1); }, [inmuebleId]);
  useEffect(() => {
    setData(undefined); setError('');
    if (!id) return;
    const controller = new AbortController();
    void fetch(`/api/${scope}/inmuebles/${encodeURIComponent(id)}/visitas?page=${page}&pageSize=10`, {
      credentials: 'include', cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then(async r => {
      if (!r.ok) throw Error(r.status === 401 || r.status === 403 ? 'Sesión sin autorización para este historial.' : r.status === 404 ? 'No se encontró el inmueble.' : 'No se pudo consultar el historial.');
      const value = await r.json(); if (!Array.isArray(value.items) || value.inmueble?.id !== id || !Number.isInteger(value.total)) throw Error('Respuesta no verificable.'); return value as History;
    }).then(value => { if (!controller.signal.aborted) setData(value); }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [id, scope, page, revision, retry]);
  return <section className="no-print space-y-3 rounded-xl border border-current/20 p-4" aria-label="Historial privado de visitas">
    <h3 className="text-lg font-bold">Última visita e historial</h3>
    <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setData(undefined); setId(lookup.trim()); setPage(1); setRetry(n => n + 1); }}>
      <label className="flex-1">Código del inmueble<input value={lookup} onChange={e => setLookup(e.target.value)} maxLength={100} pattern="[A-Za-z0-9_-]+" required className="mt-1 min-h-11 w-full rounded-lg border border-current/30 bg-transparent p-2" /></label>
      <button className="min-h-11 self-end rounded-lg border border-current/30 px-4">Consultar</button>
    </form>
    {error ? <p role="alert">{error}</p> : id && !data ? <p role="status">Consultando historial…</p> : data && <>
      <p>Estado vigente: <strong>{data.inmueble.estado}</strong> · Última fecha: {data.inmueble.fecha ?? 'Sin visita registrada'}</p>
      {!data.total ? <p>No hay visitas guardadas.</p> : <ol className="space-y-3">{data.items.map((visit, index) => <li key={visit.id} className="rounded-lg border border-current/20 p-3 text-sm">
        <strong>{page === 1 && index === 0 ? 'Última visita · ' : ''}{new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }).format(new Date(visit.created_at))}</strong>
        <p>{visit.estado_anterior ?? 'Estado anterior sin registro'} → {visit.estado_observado}</p><p className="whitespace-pre-wrap break-words">{visit.observaciones ?? 'Sin observaciones adicionales.'}</p><p>Registró: {visit.autor}</p>
      </li>)}</ol>}
      <div className="flex items-center gap-3"><button className="min-h-11 rounded-lg border px-3 disabled:opacity-40" disabled={page === 1} onClick={() => setPage(n => n - 1)}>Anterior</button><span>Página {page}</span><button className="min-h-11 rounded-lg border px-3 disabled:opacity-40" disabled={page * 10 >= data.total} onClick={() => setPage(n => n + 1)}>Siguiente</button></div>
    </>}
  </section>;
}
