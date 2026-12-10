import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { FamilyPrintableSheet } from '../../components/FamilyPrintableSheet';
import { CampoApiError, fetchCampoQueue, saveCampoVisita, visitPayload } from './campoApi';
import { THREAT_LABELS } from './familyGuidance';
import type { CampoInmueble, CampoQueue, EstadoEstructural, VisitaResult } from './types';

import { CampoVigiaTasks } from "../vigia/VigiaOperation";

export function CampoPage() {
  const [queue, setQueue] = useState<CampoQueue | null>(null);
  const [selected, setSelected] = useState<CampoInmueble | null>(null);
  const [estado, setEstado] = useState<EstadoEstructural | ''>('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [receipt, setReceipt] = useState<VisitaResult | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const inFlight = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const sheetContainer = useRef<HTMLDivElement>(null);

  const reload = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true); setLoadError('');
    try {
      const result = await fetchCampoQueue(controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setQueue(result);
      setSelected(current => current && result.items.some(item => item.id_inmueble === current.id_inmueble) ? result.items.find(item => item.id_inmueble === current.id_inmueble)! : result.items[0] ?? null);
      setEstado(''); setNote(''); setUncertain(false); setSaveError('');
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        setLoadError(error instanceof Error ? error.message : 'No pudimos cargar la cola. Vuelve a intentarlo.');
        // No conservar viviendas privadas si la sesión ya no autoriza su lectura.
        if (error instanceof CampoApiError && [401, 403].includes(error.status)) { setQueue(null); setSelected(null); setReceipt(null); setShowSheet(false); }
      }
    } finally { if (!controller.signal.aborted && mounted.current) setLoading(false); }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => { mounted.current = false; activeRequest.current?.abort(); };
  }, [reload]);
  useEffect(() => { if (showSheet) sheetContainer.current?.focus(); }, [showSheet]);

  const choose = (item: CampoInmueble) => {
    if (inFlight.current || uncertain) return;
    setSelected(item); setEstado(''); setNote(''); setReceipt(null); setShowSheet(false); setSaveError(''); setUncertain(false);
    requestAnimationFrame(() => formHeading.current?.focus());
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || inFlight.current || uncertain || receipt || loading || loadError) return;
    let input;
    try { input = visitPayload(selected, estado, note); } catch (error) { setSaveError((error as Error).message); return; }
    inFlight.current = true; setSaving(true); setSaveError('');
    try {
      const result = await saveCampoVisita(input);
      if (!mounted.current) return;
      setReceipt(result); setEstado(''); setNote('');
      // Sólo se retira tras respuesta verificada del POST. Luego se consulta de nuevo.
      setQueue(current => current ? { items: current.items.filter(item => item.id_inmueble !== input.id_inmueble), pendientes_2026_sin_visita: Math.max(0, current.pendientes_2026_sin_visita - 1) } : current);
      setShowSheet(false);
      await reload();
    } catch (error) {
      if (!mounted.current) return;
      const knownRejected = error instanceof CampoApiError && [400, 401, 403, 404].includes(error.status);
      setSaveError(knownRejected ? error.message : 'No pudimos confirmar el guardado. Actualiza la cola antes de reenviar para evitar duplicar la visita.');
      setUncertain(!knownRejected);
      if (error instanceof CampoApiError && [401, 403].includes(error.status)) { setQueue(null); setSelected(null); setShowSheet(false); setLoadError(error.message); }
    } finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };

  const printable = receipt?.inmueble_actualizado ?? selected;
  return <section className="mx-auto max-w-5xl space-y-5 px-4 py-6 pb-28" aria-labelledby="campo-title">
    <header className="no-print flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-400">Operación en terreno</p><h1 id="campo-title" className="mt-2 text-3xl font-bold text-white">Cada visita cuenta</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">Atiende las construcciones 2026 pendientes. Confirma lo que observas y entrega a la familia su ficha de prevención.</p></div>
      <button type="button" onClick={() => void reload()} disabled={saving || loading} className="min-h-12 rounded-xl border border-slate-600 px-4 py-3 text-sm font-semibold disabled:opacity-50">{loading ? 'Consultando…' : 'Actualizar cola'}</button>
    </header>
    <CampoVigiaTasks />
    <div className="no-print rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-5" role="status" aria-live="polite">
      <span className="text-4xl font-bold text-emerald-300">{queue?.pendientes_2026_sin_visita ?? '—'}</span><span className="ml-3 text-sm text-emerald-100">obras 2026 sin visita técnica</span>
      <p className="mt-2 text-xs text-slate-300">Conteo consultado al servidor. La cola se actualiza después de guardar cada visita.</p>
    </div>
    {loadError && <div role="alert" className="no-print rounded-xl border border-rose-400/40 bg-rose-500/10 p-4 text-rose-100">{loadError} Usa «Actualizar cola» para volver a consultar.</div>}
    {receipt && <div role="status" className="no-print space-y-3 rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-5">
      <h2 className="text-xl font-bold text-emerald-200">Visita guardada</h2><p className="text-sm text-slate-200">{receipt.visita.id_inmueble} · Registro #{receipt.visita.id}. Riesgo actualizado: {receipt.inmueble_actualizado.puntaje_riesgo}/100 ({receipt.inmueble_actualizado.nivel_riesgo}).</p>
      <p className="text-sm text-slate-300">El servidor confirmó el registro y recalculó {receipt.total_recalculados} inmuebles.</p>
      <div className="flex flex-wrap gap-3"><button type="button" onClick={() => setShowSheet(value => !value)} className="min-h-12 rounded-xl bg-white px-5 py-3 font-bold text-slate-950">{showSheet ? 'Ocultar ficha' : 'Ficha de la familia visitada'}</button>{selected && <button type="button" onClick={() => choose(selected)} className="min-h-12 rounded-xl border border-emerald-300/50 px-5 py-3 font-semibold">Continuar con la siguiente</button>}</div>
    </div>}
    {showSheet && printable && <div ref={sheetContainer} tabIndex={-1}><FamilyPrintableSheet inmueble={printable} visitedAt={receipt?.visita.created_at} /></div>}
    <div className="no-print grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section className="order-2 lg:order-1" aria-labelledby="queue-title"><h2 id="queue-title" className="mb-3 text-lg font-bold">Cola por prioridad</h2>
        {loading && !queue && <p role="status" className="p-4 text-slate-300">Cargando visitas pendientes…</p>}
        {queue && !queue.items.length && !loading && !loadError && <p className="rounded-xl border border-slate-700 p-5 text-slate-300">No quedan construcciones 2026 pendientes de visita.</p>}
        {queue && queue.items.length < queue.pendientes_2026_sin_visita && <p className="mb-3 text-sm text-amber-200">La cola cambió durante la consulta. Actualiza para comprobar los pendientes.</p>}
        <ol className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">{queue?.items.map(item => <li key={item.id_inmueble}><button type="button" onClick={() => choose(item)} disabled={saving || loading || uncertain || !!loadError} aria-pressed={selected?.id_inmueble === item.id_inmueble && !receipt} className={`min-h-20 w-full rounded-xl border p-4 text-left disabled:opacity-50 ${selected?.id_inmueble === item.id_inmueble && !receipt ? 'border-emerald-400 bg-emerald-400/10' : 'border-slate-700 bg-slate-900 hover:border-slate-500'}`}>
          <span className="flex flex-wrap justify-between gap-2"><strong className="text-base">{item.id_inmueble}</strong><span className="text-sm font-bold text-amber-200">{item.nivel_riesgo} · {item.puntaje_riesgo}</span></span>
          <span className="mt-1 block text-sm text-slate-300">{item.direccion_aprox} · {item.barrio}</span><span className="mt-2 block text-xs text-slate-400">Prioridad #{item.posicion_priorizacion} · {THREAT_LABELS[item.tipo_amenaza] ?? item.tipo_amenaza}</span>
        </button></li>)}</ol>
      </section>
      {selected && !receipt && <form onSubmit={event => void submit(event)} className="order-1 h-fit space-y-5 rounded-2xl border border-slate-700 bg-slate-900 p-5 lg:order-2" aria-labelledby="visit-title" aria-busy={saving}>
        <div><p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Registro rápido</p><h2 id="visit-title" ref={formHeading} tabIndex={-1} className="mt-2 text-xl font-bold">Visitar {selected.id_inmueble}</h2><p className="mt-2 text-sm text-slate-300">{selected.direccion_aprox} · {selected.barrio}</p><p className="mt-1 text-xs text-slate-400">Estado anterior: {selected.estado_estructural}. Selecciona lo observado hoy.</p></div>
        <fieldset disabled={saving || loading || !!loadError || uncertain}><legend className="mb-3 font-semibold">1. Estado estructural observado</legend><div className="grid grid-cols-3 gap-2">{(['Bueno', 'Regular', 'Malo'] as const).map(value => <label key={value} className={`flex min-h-14 cursor-pointer items-center justify-center gap-1 rounded-xl border px-1 text-sm font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-300 ${estado === value ? 'border-emerald-300 bg-emerald-300/15 text-emerald-200' : 'border-slate-600'}`}><input type="radio" name="estado" value={value} checked={estado === value} onChange={() => setEstado(value)} className="accent-emerald-400" required />{value}</label>)}</div></fieldset>
        <div><label htmlFor="campo-note" className="block font-semibold">2. Nota de la visita <span className="text-sm font-normal text-slate-400">(opcional)</span></label><textarea id="campo-note" value={note} onChange={event => setNote(event.target.value)} maxLength={500} rows={3} disabled={saving || loading || uncertain || !!loadError} placeholder="Observaciones del inmueble. Evita nombres y teléfonos." className="mt-3 w-full rounded-xl border border-slate-600 bg-slate-950 p-3 text-base" /><p className="mt-1 text-right text-xs text-slate-400">{note.length}/500</p></div>
        {saveError && <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-100">{saveError}</p>}
        <button type="submit" disabled={!estado || saving || loading || uncertain || !!loadError} className="min-h-14 w-full rounded-xl bg-emerald-400 px-4 py-4 text-base font-bold text-slate-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-45">{saving ? 'Guardando visita…' : '3. Confirmar visita'}</button>
        <button type="button" onClick={() => setShowSheet(value => !value)} className="min-h-12 w-full rounded-xl border border-slate-600 px-3 py-3 text-sm font-semibold">{showSheet ? 'Ocultar ficha previa' : 'Ver ficha familiar previa'}</button>
      </form>}
    </div>
  </section>;
}
