import { useEffect, useRef, useState } from 'react';
import { proximity, validIncident, type Incident, type PositionFix } from '../proximity';
export function ProximityAlerts({ zones }: { zones: { id_zona: string; nombre_zona: string }[] }) {
  const [consent, setConsent] = useState(false), [zone, setZone] = useState('');
  const [point, setPoint] = useState<PositionFix | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]), [error, setError] = useState('');
  const [notice, setNotice] = useState(''), [now, setNow] = useState(Date.now()), [locating, setLocating] = useState(false);
  const [checkedAt, setCheckedAt] = useState<number>(), [truncated, setTruncated] = useState(false);
  const seen = useRef(new Set<string>()), generation = useRef(0);
  useEffect(() => {
    if (!consent) return;
    const controller = new AbortController(); let busy = false;
    const read = async () => {
      if (busy) return; busy = true;
      try {
        const r = await fetch('/api/public/incidents', { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
        if (!r.ok) throw Error();
        const data = await r.json(), time = Date.now();
        if (!Array.isArray(data.incidents) || !Number.isFinite(Date.parse(data.generated_at)) || Math.abs(time - Date.parse(data.generated_at)) > 60000 || !data.incidents.every((value: unknown) => validIncident(value, time))) throw Error();
        if (!controller.signal.aborted) { setIncidents(data.incidents); setCheckedAt(time); setTruncated(data.truncated === true); setError(''); }
      } catch { if (!controller.signal.aborted) { setIncidents([]); setCheckedAt(undefined); setError('No se puede comprobar la vigencia de los avisos. No interpretes esta ausencia como una zona segura.'); } }
      finally { busy = false; }
    };
    void read(); const polling = setInterval(() => void read(), 30000), clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { controller.abort(); clearInterval(polling); clearInterval(clock); };
  }, [consent]);
  const valid = incidents.filter(i => validIncident(i, now));
  const matches = valid.filter(i => point ? proximity(i, point, now) === 'inside' : !!zone && i.zone_id === zone);
  const ambiguous = !!point && valid.some(i => proximity(i, point, now) === 'uncertain');
  useEffect(() => {
    if (!consent) return;
    const newIds = matches.filter(i => !seen.current.has(i.id));
    if (newIds.length) { newIds.forEach(i => seen.current.add(i.id)); setNotice(`${newIds.length} aviso(s) nuevo(s) en el área que consultaste.`); }
  }, [consent, matches.map(i => i.id).join(',')]);
  function revoke() {
    generation.current++; setConsent(false); setPoint(null); setZone(''); setIncidents([]); setNotice(''); setError(''); setCheckedAt(undefined); seen.current.clear(); setLocating(false);
  }
  function locate() {
    if (!navigator.geolocation) { setError('GPS no disponible. Elige una zona manualmente.'); return; }
    const request = ++generation.current; setLocating(true);
    navigator.geolocation.getCurrentPosition(fix => {
      if (generation.current !== request) return;
      setPoint({ latitude: fix.coords.latitude, longitude: fix.coords.longitude, accuracy: fix.coords.accuracy, timestamp: fix.timestamp }); setZone(''); setLocating(false); setError('');
    }, () => { if (generation.current === request) { setLocating(false); setError('No se obtuvo permiso o ubicación. Puedes elegir una zona.'); } }, { maximumAge: 0, timeout: 10000 });
  }
  useEffect(() => () => { generation.current++; }, []);
  return <section className="card-alcaldia space-y-3 p-5" aria-labelledby="proximity-title">
    <h2 id="proximity-title" className="text-xl font-bold text-navy-600">Avisos por proximidad</h2>
    <p className="text-sm">Con la app abierta, consulta incidentes confirmados y publicados. Tu ubicación se evalúa sólo aquí: no se envía ni se guarda. No es seguimiento continuo ni push con la app cerrada.</p>
    <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" checked={consent} onChange={e => e.target.checked ? setConsent(true) : revoke()} />Quiero consultar avisos de mi área</label>
    {consent && <>
      <label className="block text-sm">Zona elegida (suscripción manual, no GPS)<select value={zone} onChange={e => { generation.current++; setLocating(false); setPoint(null); setZone(e.target.value); setNotice(''); }} className="mt-1 min-h-12 w-full rounded-lg border border-navy-200 bg-white p-2"><option value="">Selecciona una zona</option>{zones.map(z => <option key={z.id_zona} value={z.id_zona}>{z.nombre_zona} ({z.id_zona})</option>)}</select></label>
      <button className="btn-pulso btn-pulso-outline min-h-12" onClick={locate} disabled={locating}>{locating ? 'Obteniendo permiso…' : 'Usar ubicación actual durante 5 minutos'}</button>
      {point && <p className="text-xs">Ubicación temporal {now - point.timestamp <= 300000 ? 'vigente' : 'vencida: vuelve a solicitarla'}. No se guarda al salir.</p>}
      {notice && matches.length > 0 && !error && <p role="alert" className="rounded-xl bg-amber-50 p-3 font-semibold text-amber-900">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {ambiguous && <p className="text-sm text-amber-800">La precisión o antigüedad del GPS no permite confirmar cercanía a algún aviso. Elige una zona o solicita otra ubicación.</p>}
      {!error && checkedAt && !matches.length && <p className="text-sm">No hay coincidencias verificadas en tu selección. Esto no confirma ausencia de riesgo.</p>}
      {truncated && <p className="text-sm">El feed está limitado a las últimas 100 publicaciones; la consulta no es exhaustiva.</p>}
      <ul className="space-y-2">{matches.map(i => <li key={i.id} className="rounded-xl border border-amber-300 p-3"><strong>{i.simulation ? 'SIMULACIÓN · ' : ''}{i.zone_id}</strong><p>{i.message}</p><p className="text-xs">Vigente hasta {new Date(i.expires_at).toLocaleString('es-CO')}. Área definida por Gestión, no radio universal de seguridad.</p></li>)}</ul>
      <button className="min-h-12 underline" onClick={revoke}>Retirar autorización y borrar mi selección</button>
    </>}
  </section>;
}
