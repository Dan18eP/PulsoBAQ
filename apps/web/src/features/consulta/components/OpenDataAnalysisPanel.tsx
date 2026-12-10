import { useEffect, useState } from 'react';

interface Analysis {
  origin: string; generated_at: string;
  sources: { dataset_id: string; name: string; status: string; records: number | null; source_url: string | null; retrieved_at: string | null; license: string | null; note: string }[];
  prediction: { status: 'unavailable'; reason: string; requirements: string[] };
  explanation: string;
}
export function OpenDataAnalysisPanel() {
  const [data, setData] = useState<Analysis>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined); setError(false);
    void fetch('/api/public/open-data/analysis', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), cache: 'no-store' })
      .then(async r => { if (!r.ok) throw Error(); const value = await r.json(); if (value.origin !== 'datos-abiertos' || !Array.isArray(value.sources) || value.prediction?.status !== 'unavailable') throw Error(); return value as Analysis; })
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [revision]);
  return <section className="card-alcaldia space-y-4 p-5" aria-labelledby="open-data-analysis-title">
    <h2 id="open-data-analysis-title" className="text-xl font-bold text-navy-600">Datos abiertos y análisis territorial</h2>
    <p className="text-sm">Contexto real de MiCiudad y datos.gov.co. Separado de las viviendas y zonas sintéticas del reto.</p>
    {error ? <p role="alert">No se pudo verificar el catálogo. <button className="underline" onClick={() => setRevision(n => n + 1)}>Reintentar</button></p> : !data ? <p role="status">Verificando fuentes…</p> : <>
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm"><strong>Predicción de incidentes no disponible</strong><p className="mt-2">{data.prediction.reason}</p><p className="mt-2">No se publican probabilidades ni horizontes sin validar.</p></div>
      <ul className="grid gap-3 sm:grid-cols-2">{data.sources.map(source => <li key={source.dataset_id} className="rounded-xl border border-navy-100 p-3 text-sm">
        <strong>{source.name.replaceAll('_', ' ')}</strong><p>{source.status === 'verified' ? 'Integridad verificada' : source.status === 'stale' ? 'Descarga desactualizada' : 'No disponible'}</p>
        <p>{source.records === null ? 'Registros sin verificar' : `${source.records.toLocaleString('es-CO')} registros`}</p>
        {source.retrieved_at && <p>Descargado: {new Date(source.retrieved_at).toLocaleString('es-CO')}</p>}
        <p className="mt-1 text-xs">{source.note}</p><p className="mt-1 text-xs">Licencia: {source.license ?? 'Sin verificar'}</p>
        {source.source_url && /^https:\/\/(miciudad\.barranquilla\.gov\.co|(?:www\.)?datos\.gov\.co)\//.test(source.source_url) && <a className="mt-2 inline-block min-h-11 py-2 font-semibold underline" href={source.source_url} target="_blank" rel="noreferrer">Consultar fuente</a>}
      </li>)}</ul><p className="text-xs text-ink-soft">{data.explanation}</p>
    </>}
  </section>;
}
