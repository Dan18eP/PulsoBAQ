import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FamilyPrintableSheet } from '../../components/FamilyPrintableSheet';
import { PulsoIcon } from '../../components/ui/PulsoIcon';
import { PulsoIconBadge } from '../../components/ui/PulsoIconBadge';
import { threatVisual } from '../../components/ui/iconBadgeTokens.ts';
import {
  CampoApiError,
  analyzeFieldPhoto,
  fetchCampoQueue,
  formatVisionSummaryForNote,
  saveCampoVisita,
  transcribeFieldAudio,
  visitPayload,
} from './campoApi';
import { CampoZoneMap } from './CampoZoneMap';
import { THREAT_LABELS } from './familyGuidance';
import {
  buildVisitPayloadWithOptionalGps,
  requestFieldPosition,
  type FieldGpsCoords,
} from './geolocation';
import type {
  CampoInmueble,
  CampoQueue,
  EstadoEstructural,
  NivelRiesgo,
  VisionAnalyzeResponse,
  VisitaResult,
} from './types';
import { CampoVigiaTasks } from '../vigia/VigiaOperation';
import { VisitHistoryPanel } from './VisitHistoryPanel';

const RISK_PILL: Record<NivelRiesgo, string> = {
  CRITICO: 'bg-red-100 text-red-700 ring-1 ring-red-200',
  ALTO: 'bg-orange-100 text-orange-700 ring-1 ring-orange-200',
  MODERADO: 'bg-yellow-100 text-yellow-700 ring-1 ring-yellow-200',
  BAJO: 'bg-green-100 text-green-700 ring-1 ring-green-200',
};

const ESTADO_OPTIONS: Array<{
  value: EstadoEstructural;
  icon: 'checkCircle' | 'clock' | 'alertTriangle';
  activeCls: string;
  iconCls: string;
}> = [
  {
    value: 'Bueno',
    icon: 'checkCircle',
    activeCls: 'border-green-500 bg-green-50 text-green-700 ring-2 ring-green-200',
    iconCls: 'text-green-600',
  },
  {
    value: 'Regular',
    icon: 'clock',
    activeCls: 'border-yellow-400 bg-yellow-50 text-yellow-700 ring-2 ring-yellow-100',
    iconCls: 'text-yellow-700',
  },
  {
    value: 'Malo',
    icon: 'alertTriangle',
    activeCls: 'border-red-500 bg-red-50 text-red-700 ring-2 ring-red-200',
    iconCls: 'text-red-600',
  },
];

export function CampoPage() {
  const [queue, setQueue] = useState<CampoQueue | null>(null);
  const [selected, setSelected] = useState<CampoInmueble | null>(null);
  const [estado, setEstado] = useState<EstadoEstructural | ''>('');
  const [note, setNote] = useState('');
  const [gps, setGps] = useState<FieldGpsCoords | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'ready' | 'unavailable'>('idle');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [receipt, setReceipt] = useState<VisitaResult | null>(null);
  const [showSheet, setShowSheet] = useState(false);
  const [sessionInitialPending, setSessionInitialPending] = useState<number | null>(null);
  const [sessionVisited, setSessionVisited] = useState(0);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionResult, setVisionResult] = useState<VisionAnalyzeResponse | null>(null);
  const [visionError, setVisionError] = useState('');
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const inFlight = useRef(false);
  const visitDraft = useRef<{ fingerprint: string; key: string } | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const sheetContainer = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);

  const reload = useCallback(async () => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setLoading(true);
    setLoadError('');
    try {
      const result = await fetchCampoQueue(controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setQueue(result);
      setSessionInitialPending((prev) => (prev === null ? result.pendientes_2026_sin_visita : prev));
      setSelected((current) =>
        current && result.items.some((item) => item.id_inmueble === current.id_inmueble)
          ? result.items.find((item) => item.id_inmueble === current.id_inmueble)!
          : (result.items[0] ?? null),
      );
      setEstado('');
      setNote('');
      setGps(null);
      setGpsStatus('idle');
      setUncertain(false);
      setSaveError('');
      setVisionResult(null);
      setVisionError('');
      setVoiceError('');
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        setLoadError(
          error instanceof Error ? error.message : 'No pudimos cargar la cola. Vuelve a intentarlo.',
        );
        // No conservar viviendas privadas si la sesión ya no autoriza su lectura.
        if (error instanceof CampoApiError && [401, 403].includes(error.status)) {
          setQueue(null);
          setSelected(null);
          setReceipt(null);
          setShowSheet(false);
        }
      }
    } finally {
      if (!controller.signal.aborted && mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      activeRequest.current?.abort();
      if (mediaRecorderRef.current?.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup failure
        }
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    };
  }, [reload]);

  useEffect(() => {
    if (showSheet) sheetContainer.current?.focus();
  }, [showSheet]);

  const choose = (item: CampoInmueble) => {
    if (inFlight.current || uncertain) return;
    setSelected(item);
    setEstado('');
    setNote('');
    setGps(null);
    setGpsStatus('idle');
    setReceipt(null);
    setShowSheet(false);
    setSaveError('');
    setUncertain(false);
    setVisionResult(null);
    setVisionError('');
    setVoiceError('');
    requestAnimationFrame(() => formHeading.current?.focus());
  };

  const appendNoteText = (snippet: string) => {
    const clean = snippet.trim();
    if (!clean) return;
    setNote((prev) => {
      const base = prev.trim();
      const combined = base ? `${base} · ${clean}` : clean;
      return combined.slice(0, 500);
    });
  };

  const handlePhotoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selected) return;
    if (file.size > 4 * 1024 * 1024) {
      setVisionError('La foto supera 4 MB. Toma o elige una imagen más liviana.');
      return;
    }
    setVisionLoading(true);
    setVisionError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(Error('No pudimos leer la imagen seleccionada.'));
        reader.readAsDataURL(file);
      });
      const result = await analyzeFieldPhoto(dataUrl, selected.id_zona);
      if (!mounted.current) return;
      setVisionResult(result);
    } catch (error) {
      if (!mounted.current) return;
      setVisionResult(null);
      setVisionError(
        error instanceof Error
          ? error.message
          : 'El análisis visual YOLO local no está disponible.',
      );
    } finally {
      if (mounted.current) setVisionLoading(false);
    }
  };

  const stopVoiceCapture = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleToggleVoice = async () => {
    if (transcribingVoice) return;
    if (recordingVoice) {
      stopVoiceCapture();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Este navegador no soporta dictado de audio. Escribe la nota manualmente.');
      return;
    }
    setVoiceError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const usedType = recorder.mimeType || 'audio/webm';
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        if (mounted.current) setRecordingVoice(false);
        const blob = new Blob(voiceChunksRef.current, { type: usedType });
        voiceChunksRef.current = [];
        if (blob.size === 0 || !mounted.current) return;
        setTranscribingVoice(true);
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const raw = String(reader.result ?? '');
            const base64 = raw.includes(',') ? raw.split(',')[1] ?? '' : raw;
            const res = await transcribeFieldAudio(base64, usedType);
            if (!mounted.current) return;
            appendNoteText(res.text);
          } catch (error) {
            if (!mounted.current) return;
            setVoiceError(
              error instanceof Error
                ? error.message
                : 'Dictado QVAC Whisper no disponible. Escribe la nota manualmente.',
            );
          } finally {
            if (mounted.current) setTranscribingVoice(false);
          }
        };
        reader.onerror = () => {
          if (mounted.current) {
            setTranscribingVoice(false);
            setVoiceError('No pudimos leer el audio grabado.');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingVoice(true);
    } catch {
      setVoiceError('No pudimos activar el micrófono. Escribe la nota manualmente.');
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setRecordingVoice(false);
    }
  };

  const handleAttachGps = async () => {
    if (gpsStatus === 'locating') return;
    setGpsStatus('locating');
    const coords = await requestFieldPosition();
    if (!mounted.current) return;
    if (coords) {
      setGps(coords);
      setGpsStatus('ready');
    } else {
      setGps(null);
      setGpsStatus('unavailable');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || inFlight.current || uncertain || receipt || loading || loadError) return;
    let baseInput;
    try {
      baseInput = visitPayload(selected, estado, note);
    } catch (error) {
      setSaveError((error as Error).message);
      return;
    }
    const fingerprint = JSON.stringify(baseInput);
    if (visitDraft.current?.fingerprint !== fingerprint) visitDraft.current = { fingerprint, key: crypto.randomUUID() };
    const payload = { ...buildVisitPayloadWithOptionalGps(baseInput, gps), idempotency_key: visitDraft.current.key };
    inFlight.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const result = await saveCampoVisita(payload);
      if (!mounted.current) return;
      setReceipt(result);
      visitDraft.current = null;
      setSessionVisited((c) => c + 1);
      setEstado('');
      setNote('');
      setGps(null);
      setGpsStatus('idle');
      setVisionResult(null);
      setVisionError('');
      setVoiceError('');
      // Sólo se retira tras respuesta verificada del POST. Luego se consulta de nuevo.
      setQueue((current) =>
        current
          ? {
              items: current.items.filter((item) => item.id_inmueble !== payload.id_inmueble),
              pendientes_2026_sin_visita: Math.max(0, current.pendientes_2026_sin_visita - 1),
            }
          : current,
      );
      setShowSheet(false);
      await reload();
    } catch (error) {
      if (!mounted.current) return;
      const knownRejected =
        error instanceof CampoApiError && [400, 401, 403, 404].includes(error.status);
      setSaveError(
        knownRejected
          ? error.message
          : 'No pudimos confirmar el guardado. Actualiza la cola antes de reenviar para evitar duplicar la visita.',
      );
      setUncertain(!knownRejected);
      if (error instanceof CampoApiError && [401, 403].includes(error.status)) {
        setQueue(null);
        setSelected(null);
        setShowSheet(false);
        setLoadError(error.message);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const printable = receipt?.inmueble_actualizado ?? selected;
  const totalDenominator =
    sessionInitialPending && sessionInitialPending > 0 ? sessionInitialPending : 1;
  const progressPct = Math.min(100, Math.round((sessionVisited / totalDenominator) * 100));

  return (
    <section
      className="animate-gentle-enter mx-auto max-w-6xl space-y-5 px-4 py-5 pb-32 sm:px-6 lg:pb-8"
      aria-labelledby="campo-title"
    >
      {/* Cabecera Institucional Navy (#142334) */}
      <header className="no-print relative overflow-hidden rounded-2xl bg-navy-600 p-5 text-white shadow-sm sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 h-3 w-1/3 bg-green-500"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-0 h-1.5 w-1/6 bg-yellow-400"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <PulsoIconBadge
              icon="building"
              tone="yellow"
              variant="solid"
              size="lg"
              className="hidden sm:inline-flex"
            />
            <div>
              <span className="mb-3 flex h-1.5 w-20 overflow-hidden rounded-full" aria-hidden="true">
                <span className="flex-1 bg-red-500" />
                <span className="flex-1 bg-yellow-400" />
                <span className="flex-1 bg-green-500" />
              </span>
              <h1 id="campo-title" className="font-display text-2xl font-bold sm:text-3xl">
                Operación en Terreno (/campo)
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy-100 sm:text-sm">
                Cola priorizada de construcciones 2026 sin visita técnica. Registra lo observado en
                máximo tres toques y entrega la ficha familiar preventiva.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <img
              src="/brand/alcaldia-barranquilla-blanco.png"
              alt="Alcaldía de Barranquilla"
              className="hidden h-9 w-auto object-contain opacity-95 sm:block"
            />
            <button
              type="button"
              onClick={() => void reload()}
              disabled={saving || loading}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <PulsoIcon name="clock" className="h-3.5 w-3.5 text-yellow-400" />
              <span>{loading ? 'Consultando…' : 'Actualizar cola'}</span>
            </button>
          </div>
        </div>
      </header>

      <CampoVigiaTasks />

      {/* Indicador de pendientes + progreso de jornada */}
      <div
        className="no-print card-alcaldia grid gap-4 p-4 sm:grid-cols-2 sm:items-center"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-3.5">
          <PulsoIconBadge icon="layers" tone="green" variant="solid" size="lg" />
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular-nums text-navy-600">
                {queue?.pendientes_2026_sin_visita ?? '—'}
              </span>
              <span className="text-xs font-bold text-green-700">
                obras 2026 sin visita técnica
              </span>
            </div>
            <p className="text-[11px] text-ink-soft">
              Conteo consultado en tiempo real al servidor. Se actualiza tras cada registro.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-navy-100 bg-[#f8fafc] p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-navy-600">
            <span>Progreso en esta jornada</span>
            <span className="tabular-nums text-green-700">
              {sessionVisited} / {sessionInitialPending ?? '—'} atendidas
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
            <div
              className="animate-bar h-full rounded-full bg-green-500 transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="no-print flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <PulsoIconBadge icon="alertTriangle" tone="red" variant="solid" size="sm" />
          <div>
            <p className="font-bold">No se pudo consultar la cola de campo</p>
            <p className="mt-0.5">{loadError} Usa «Actualizar cola» para volver a consultar.</p>
          </div>
        </div>
      )}

      {receipt && (
        <div
          role="status"
          className="no-print card-alcaldia animate-gentle-enter space-y-3 border-green-300 bg-green-50/70 p-5"
        >
          <div className="flex items-start gap-3">
            <PulsoIconBadge icon="checkCircle" tone="green" variant="solid" size="md" />
            <div>
              <h2 className="font-display text-lg font-bold text-green-700">Visita guardada</h2>
              <p className="mt-0.5 text-xs text-navy-600">
                <strong>{receipt.visita.id_inmueble}</strong> · Registro #{receipt.visita.id}. Riesgo
                actualizado: <strong>{receipt.inmueble_actualizado.puntaje_riesgo}/100</strong> (
                {receipt.inmueble_actualizado.nivel_riesgo}).
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft">
                El servidor confirmó el registro y recalculó {receipt.total_recalculados} inmuebles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setShowSheet((value) => !value)}
              className="btn-pulso btn-pulso-primary"
            >
              <PulsoIcon name="idCard" className="h-4 w-4 text-yellow-400" />
              <span>{showSheet ? 'Ocultar ficha' : 'Ficha de la familia visitada'}</span>
            </button>
            {selected && (
              <button
                type="button"
                onClick={() => choose(selected)}
                className="btn-pulso btn-pulso-outline"
              >
                <span>Continuar con la siguiente</span>
                <PulsoIcon name="arrowRight" className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {showSheet && printable && (
        <div ref={sheetContainer} tabIndex={-1}>
          <FamilyPrintableSheet inmueble={printable} visitedAt={receipt?.visita.created_at} />
        </div>
      )}

      {selected && (
        <CampoZoneMap idZona={selected.id_zona} barrio={selected.barrio} />
      )}

      <div className="no-print grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Cola por prioridad */}
        <section className="card-alcaldia order-2 p-4 lg:order-1" aria-labelledby="queue-title">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="queue-title" className="font-display text-base font-bold text-navy-600">
              Cola por prioridad
            </h2>
            <span className="badge-clean bg-navy-50 text-navy-600">
              Orden Ley 1523
            </span>
          </div>

          {loading && !queue && (
            <div role="status" className="space-y-2 py-2">
              {[0, 1, 2].map((k) => (
                <div key={k} className="h-20 animate-pulse rounded-xl bg-navy-50" />
              ))}
              <p className="text-center text-xs text-ink-soft">Cargando visitas pendientes…</p>
            </div>
          )}

          {queue && !queue.items.length && !loading && !loadError && (
            <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-xs font-semibold text-green-700">
              <PulsoIconBadge icon="checkCircle" tone="green" variant="solid" size="sm" />
              <span>No quedan construcciones 2026 pendientes de visita.</span>
            </div>
          )}

          {queue && queue.items.length < queue.pendientes_2026_sin_visita && (
            <p className="mb-3 rounded-xl border border-yellow-200 bg-yellow-50 p-2.5 text-xs font-medium text-yellow-700">
              La cola cambió durante la consulta. Actualiza para comprobar los pendientes.
            </p>
          )}

          <ol className="max-h-[32rem] space-y-2.5 overflow-y-auto pr-1">
            {queue?.items.map((item) => {
              const isSelected = selected?.id_inmueble === item.id_inmueble && !receipt;
              const visual = threatVisual(item.tipo_amenaza);
              return (
                <li key={item.id_inmueble}>
                  <button
                    type="button"
                    onClick={() => choose(item)}
                    disabled={saving || loading || uncertain || !!loadError}
                    aria-pressed={isSelected}
                    className={`interactive-card group flex min-h-[76px] w-full items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:opacity-50 ${
                      isSelected
                        ? 'border-green-500 bg-green-50/70 ring-2 ring-green-200'
                        : 'border-navy-100 bg-white hover:border-navy-200'
                    }`}
                  >
                    <PulsoIconBadge icon={visual.icon} tone={visual.tone} variant="solid" size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-mono text-sm text-navy-600">
                          {item.id_inmueble}
                        </strong>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${RISK_PILL[item.nivel_riesgo]}`}
                        >
                          {item.nivel_riesgo} · {item.puntaje_riesgo}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-navy-600">
                        {item.direccion_aprox} · {item.barrio}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-soft">
                        Prioridad #{item.posicion_priorizacion} ·{' '}
                        {THREAT_LABELS[item.tipo_amenaza] ?? item.tipo_amenaza}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Formulario rápido de 3 toques */}
        {selected && !receipt && (
          <form
            onSubmit={(event) => void submit(event)}
            className="card-alcaldia order-1 h-fit space-y-4 p-5 lg:order-2"
            aria-labelledby="visit-title"
            aria-busy={saving}
          >
            <div>
              <span className="badge-clean bg-green-50 text-green-700">
                Registro rápido (máx. 3 toques)
              </span>
              <h2
                id="visit-title"
                ref={formHeading}
                tabIndex={-1}
                className="mt-2 font-display text-xl font-bold text-navy-600 focus:outline-none"
              >
                Visitar {selected.id_inmueble}
              </h2>
              <p className="mt-1 text-xs font-medium text-navy-600">
                {selected.direccion_aprox} · {selected.barrio}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-soft">
                Estado previo registrado: <strong>{selected.estado_estructural}</strong>.
                Selecciona lo observado hoy.
              </p>
            </div>

            <fieldset disabled={saving || loading || !!loadError || uncertain}>
              <legend className="mb-2.5 text-xs font-bold text-navy-600">
                1. Estado estructural observado
              </legend>
              <div className="grid grid-cols-3 gap-2.5">
                {ESTADO_OPTIONS.map((opt) => {
                  const checked = estado === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-bold transition active:scale-95 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-green-600 ${
                        checked
                          ? opt.activeCls
                          : 'border-navy-200 bg-[#f8fafc] text-navy-600 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="estado"
                        value={opt.value}
                        checked={checked}
                        onChange={() => setEstado(opt.value)}
                        className="sr-only"
                        required
                      />
                      <PulsoIcon
                        name={opt.icon}
                        className={`h-5 w-5 ${checked ? opt.iconCls : 'text-navy-400'}`}
                      />
                      <span>{opt.value}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="campo-note" className="block text-xs font-bold text-navy-600">
                2. Nota de la visita{' '}
                <span className="font-normal text-ink-muted">(opcional)</span>
              </label>
              <textarea
                id="campo-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={3}
                disabled={saving || loading || uncertain || !!loadError}
                placeholder="Observaciones del inmueble. Evita nombres y teléfonos."
                className="mt-2 w-full rounded-xl border border-navy-200 bg-[#f8fafc] p-3 text-sm text-navy-600 placeholder-ink-muted transition focus:border-green-500 focus:bg-white focus:outline-none"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleAttachGps()}
                    disabled={saving || gpsStatus === 'locating'}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1 text-[11px] font-semibold text-navy-600 transition hover:border-green-500 hover:bg-green-50 disabled:opacity-50"
                  >
                    <PulsoIcon name="mapPin" className="h-3.5 w-3.5 text-green-600" />
                    <span>
                      {gpsStatus === 'locating'
                        ? 'Ubicando…'
                        : gpsStatus === 'ready' && gps
                          ? `GPS adjunto (${gps.lat}, ${gps.lon})`
                          : gpsStatus === 'unavailable'
                            ? 'Ubicación no disponible (opcional)'
                            : 'Adjuntar ubicación (opcional)'}
                    </span>
                  </button>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(event) => void handlePhotoSelected(event)}
                    className="hidden"
                    aria-label="Seleccionar foto para análisis local en borde"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={saving || loading || uncertain || !!loadError || visionLoading}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-navy-200 bg-white px-3 py-1 text-[11px] font-semibold text-navy-600 transition hover:border-green-500 hover:bg-green-50 disabled:opacity-50"
                  >
                    <PulsoIcon name="camera" className="h-3.5 w-3.5 text-navy-600" />
                    <span>
                      {visionLoading ? 'Analizando foto en borde…' : 'Analizar foto en borde (sin guardar)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleVoice()}
                    disabled={saving || loading || uncertain || !!loadError || transcribingVoice}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                      recordingVoice
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : 'border-navy-200 bg-white text-navy-600 hover:border-green-500 hover:bg-green-50'
                    }`}
                  >
                    <PulsoIcon
                      name="mic"
                      className={`h-3.5 w-3.5 ${recordingVoice ? 'text-red-600' : 'text-green-600'}`}
                    />
                    <span>
                      {recordingVoice
                        ? 'Detener dictado'
                        : transcribingVoice
                          ? 'Transcribiendo (QVAC)…'
                          : 'Dictar nota por voz'}
                    </span>
                  </button>
                </div>
                <span className="text-[11px] text-ink-muted">{note.length}/500</span>
              </div>

              {visionError && (
                <p
                  role="status"
                  className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800"
                >
                  {visionError}
                </p>
              )}

              {voiceError && (
                <p
                  role="status"
                  className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800"
                >
                  {voiceError}
                </p>
              )}

              {visionResult && (() => {
                const tv = threatVisual(visionResult.threat_type);
                const confPct = Math.round(Math.max(0, Math.min(1, visionResult.confidence)) * 100);
                return (
                  <div className="mt-2 rounded-xl border border-navy-100 bg-navy-50/60 p-3 text-xs text-navy-600">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PulsoIconBadge icon={tv.icon} tone={tv.tone} variant="solid" size="sm" />
                        <div>
                          <p className="font-bold text-navy-600">
                            {visionResult.threat_type} · {confPct}% confianza
                          </p>
                          <p className="text-[11px] text-ink-soft">
                            Exposición en borde: {visionResult.exposure_count.pedestrians} peatones ·{' '}
                            {visionResult.exposure_count.vehicles} vehículos
                          </p>
                        </div>
                      </div>
                      <span className="badge-clean bg-green-100 text-green-700">
                        {visionResult.raw_media_discarded ? 'Foto descartada en RAM' : 'Solo conteo'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-ink-muted">
                        Ley 1581: la imagen no se sube ni se persiste en servidor.
                      </span>
                      <button
                        type="button"
                        onClick={() => appendNoteText(formatVisionSummaryForNote(visionResult))}
                        className="btn-pulso btn-pulso-tonal min-h-[32px] px-3 py-1 text-[11px]"
                      >
                        Anexar resumen a nota
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {saveError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700"
              >
                {saveError}
              </p>
            )}

            {/* Barra fija de una mano en móvil sobre BottomNav; estática en escritorio */}
            <div className="sticky bottom-[4.75rem] z-20 -mx-2 rounded-2xl border border-navy-100 bg-white/95 p-2 shadow-lg backdrop-blur-md lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={!estado || saving || loading || uncertain || !!loadError}
                  className="btn-pulso btn-pulso-primary min-h-14 w-full text-sm font-bold shadow-md disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <PulsoIcon name="checkCircle" className="h-4 w-4 text-yellow-400" />
                  <span>{saving ? 'Guardando visita…' : '3. Confirmar visita'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSheet((value) => !value)}
                  className="btn-pulso btn-pulso-outline min-h-11 w-full text-xs"
                >
                  <PulsoIcon name="idCard" className="h-4 w-4 text-navy-600" />
                  <span>
                    {showSheet ? 'Ocultar ficha previa' : 'Ver ficha familiar previa'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
      <VisitHistoryPanel scope="campo" inmuebleId={receipt?.visita.id_inmueble ?? selected?.id_inmueble} revision={receipt?.visita.id} />
    </section>
  );
}
