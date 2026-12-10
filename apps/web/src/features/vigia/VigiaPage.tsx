import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { fetchPublicSummary } from "../consulta/consultaApi";
import type { PublicZoneAggregate } from "../consulta/types";
import { button, Card, field, heading, page, Problem, secondary, useAction } from "./VigiaForms";
import { threatLabels, vigiaApi, type Dashboard, type Device, type Report, type Threat } from "./vigiaApi";

const bogotaDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
export const dateLabel = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? bogotaDate.format(new Date(value)) : "Sin registro";
export const reportStatus = { pending: "En revisión", confirmed: "Confirmado", dismissed: "Descartado" };
const deviceStatus = { active: "Habilitada", paused: "Pausada", revoked: "Desvinculada", pending: "Pendiente de vinculación" };
const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" });
const dollars = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 6 });
const formatAmount = (value?: string | number) => value == null || !Number.isFinite(Number(value)) ? "Sin datos" : dollars.format(Number(value));

function ZoneSelect({ zones }: { zones: PublicZoneAggregate[] }) {
  const id = useId();
  return <div><label htmlFor={id} className="block">Zona</label>
    <select id={id} className={field} name="zone" defaultValue="" required>
      <option value="" disabled>Selecciona una zona</option>
      {zones.map((zone) => <option key={zone.id_zona} value={zone.id_zona}>{zone.nombre_zona} ({zone.id_zona})</option>)}
    </select>
  </div>;
}

function ReportForm({ onSaved, zones }: { onSaved: () => void; zones: PublicZoneAggregate[] }) {
  const action = useAction();
  const [receipt, setReceipt] = useState("");
  const [location, setLocation] = useState<GeolocationCoordinates>();
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  function locate() {
    setLocationError("");
    if (!navigator.geolocation) { setLocationError("Usa una zona para ubicar el reporte."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation(coords);
      setLocating(false);
    }, () => {
      setLocationError("No se pudo obtener la ubicación. Selecciona una zona.");
      setLocating(false);
    }, { timeout: 10000, maximumAge: 0 });
  }
  const draft = useRef<{ key: string; id: string } | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const point = location ? { latitude: location.latitude, longitude: location.longitude } : { zoneId: String(data.get("zone")) };
    const payload = { threatType: data.get("threat") as Threat, ...point, description: String(data.get("description")).trim() || undefined };
    const key = JSON.stringify(payload);
    setReceipt("");
    void action.run(async () => {
      if (draft.current?.key !== key) draft.current = { key, id: crypto.randomUUID() };
      const { report } = await vigiaApi.report({ ...payload, eventId: draft.current.id });
      setReceipt(report.eventId ?? report.id ?? draft.current.id);
      draft.current = null;
      setLocation(undefined);
      form.reset();
      onSaved();
    });
  }
  return <Card title="Reportar situación">
    <p className="text-sm">Reporta desde un lugar seguro. Si vas conduciendo, detente antes de usar el celular.</p>
    <form className="space-y-4" onSubmit={submit}>
      <label className="block">Tipo de amenaza
        <select className={field} name="threat">{Object.entries(threatLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      </label>
      {location ? <p role="status">Ubicación capturada.</p> : <ZoneSelect zones={zones} />}
      <button type="button" className={secondary} disabled={locating || action.pending} onClick={location ? () => setLocation(undefined) : locate}>
        {location ? "Seleccionar zona" : locating ? "Ubicando…" : "Usar mi ubicación"}
      </button>
      {locationError && <Problem message={locationError} />}
      <label className="block">Descripción (opcional)<textarea className={field} name="description" maxLength={500} rows={3} /></label>
      <button className={button} disabled={action.pending}>Enviar reporte</button>
    </form>
    {receipt && <p role="status" className="break-all text-sm text-green-700">Reporte recibido: {receipt}</p>}
    {action.error && <Problem message={action.error} />}
  </Card>;
}

function CameraPreview() {
  const video = useRef<HTMLVideoElement>(null);
  const [clip, setClip] = useState<File>();
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (clip) {
      const url = URL.createObjectURL(clip);
      player.src = url;
      return () => { player.removeAttribute("src"); player.load(); URL.revokeObjectURL(url); };
    }
    if (!camera) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("La cámara local requiere HTTPS o localhost.");
      return;
    }
    void navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then((result) => {
      if (cancelled) { result.getTracks().forEach((track) => track.stop()); return; }
      stream = result;
      player.srcObject = stream;
    }).catch(() => { if (!cancelled) setError("No se pudo abrir la cámara de este equipo."); });
    return () => {
      cancelled = true;
      player.srcObject = null;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [camera, clip]);
  return <div className="space-y-3">
    <p className="text-sm">Abre una cámara conectada a este equipo o reproduce un clip local para la demo.</p>
    <button className={secondary} onClick={() => { setError(""); setClip(undefined); setCamera(!camera); }}>{camera ? "Cerrar cámara local" : "Ver cámara local en vivo"}</button>
    <label className="block text-sm">Clip de simulación<input className={field} type="file" accept="video/mp4,.mp4" onChange={(event) => { setError(""); setCamera(false); setClip(event.target.files?.[0]); }} /></label>
    {clip && <p className="text-sm font-semibold">Simulación</p>}
    {(camera || clip) && <video ref={video} className="w-full max-h-72 rounded-xl bg-navy-600" aria-label={clip ? "Clip de simulación" : "Cámara local"} controls={Boolean(clip)} autoPlay={camera} muted playsInline />}
    {error && <Problem message={error} />}
  </div>;
}

function Cameras({ devices, refresh, zones }: { devices: Device[]; refresh: () => void; zones: PublicZoneAggregate[] }) {
  const action = useAction();
  const [pairing, setPairing] = useState<{ code: string; expiresAt: string }>();
  const [preview, setPreview] = useState<string>();
  function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void action.run(async () => {
      setPairing(await vigiaApi.pair(String(data.get("name")).trim(), String(data.get("zone"))));
      form.reset();
      refresh();
    });
  }
  return <Card title="Mis cámaras">
    <form onSubmit={pair} className="grid gap-3 sm:grid-cols-2">
      <label className="block">Nombre del equipo<input name="name" className={field} maxLength={80} required /></label>
      <ZoneSelect zones={zones} />
      <div className="sm:col-span-2"><button className={button} disabled={action.pending}>Vincular dispositivo</button></div>
    </form>
    {pairing && <p role="status" className="rounded-xl bg-green-50 p-3 break-all">Ingresa el código <strong>{pairing.code}</strong> en el nodo antes del {dateLabel(pairing.expiresAt)}.</p>}
    {action.error && <Problem message={action.error} />}
    {devices.length === 0 && <p>Todavía no tienes dispositivos.</p>}
    <ul className="space-y-3">
      {devices.map((device) => <li key={device.id} className="space-y-2 rounded-xl border border-navy-100 p-3">
        <h3 className="font-semibold">{device.name} · {device.zoneId}</h3>
        <p className="text-sm">{device.status === "active" ? (device.lastSeenAt && Date.now() - Date.parse(device.lastSeenAt) < 300000 ? "Conectada" : "Sin conexión") : deviceStatus[device.status]} · Última conexión: {dateLabel(device.lastSeenAt)}</p>
        <p className="text-sm">Última detección: {dateLabel(device.lastDetectionAt)}</p>
        {device.status !== "revoked" && <div className="flex flex-wrap gap-2">
          {device.status === "active" && <button className={secondary} onClick={() => setPreview(preview === device.id ? undefined : device.id)}>{preview === device.id ? "Cerrar vista" : "Ver fuente local"}</button>}
          {device.status !== "pending" && <button className={secondary} disabled={action.pending} onClick={() => void action.run(async () => {
            await vigiaApi.deviceStatus(device.id, device.status === "paused" ? "active" : "paused");
            setPreview(undefined);
            refresh();
          })}>{device.status === "paused" ? "Reactivar" : "Pausar"}</button>}
          <button className={secondary} disabled={action.pending} onClick={() => void action.run(async () => {
            setPairing(await vigiaApi.rotate(device.id));
            setPreview(undefined);
            refresh();
          })}>Generar nuevo código</button>
          <button className={secondary} disabled={action.pending} onClick={() => {
            if (!window.confirm("¿Desvincular este equipo de forma definitiva?")) return;
            void action.run(async () => {
              await vigiaApi.deviceStatus(device.id, "revoked");
              setPairing(undefined);
              setPreview(undefined);
              refresh();
            });
          }}>Desvincular</button>
        </div>}
        {device.status === "active" && preview === device.id && <CameraPreview key={device.id} />}
      </li>)}
    </ul>
  </Card>;
}

export function ReportSummary({ report }: { report: Report }) {
  return <>
    <h3 className="font-semibold">{threatLabels[report.threatType]} · {report.zoneId}</h3>
    <p className="text-sm">{report.origin === "edge" ? "Cámara Edge" : "Reporte manual"} · {dateLabel(report.occurredAt)} · {reportStatus[report.status]}</p>
    {report.description && <p className="text-sm break-words">{report.description}</p>}
  </>;
}

function Activity({ dashboard }: { dashboard: Dashboard }) {
  const days = new Set(dashboard.contributionDays);
  const dates = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(Date.now() - (27 - index) * 86400000);
    return dateKey.format(date);
  });
  return <Card title="Mi actividad">
    <p className="font-semibold">Racha actual: {dashboard.streak} {dashboard.streak === 1 ? "día" : "días"}</p>
    <p className="text-sm">Últimos 28 días en Bogotá. Cada fecha cuenta una vez con un aporte validado.</p>
    <ol className="grid max-w-xs grid-cols-7 gap-1.5" aria-label="Calendario de aportes">
      {dates.map((date) => <li key={date} className={days.has(date) ? "rounded-md bg-green-600 text-white" : "rounded-md bg-navy-50"}><span className="block py-1 text-center text-xs" title={date} aria-label={date + (days.has(date) ? " con aporte" : " sin aporte")}>{date.slice(-2)}</span></li>)}
    </ol>
    <p className="text-sm">Cámaras activas: {dashboard.activeCameras}</p>
    <p className="text-sm">Última alerta: {dashboard.lastAlert ? [dashboard.lastAlert.title || dashboard.lastAlert.message, dashboard.lastAlert.zoneId, dashboard.lastAlert.publishedAt && dateLabel(dashboard.lastAlert.publishedAt)].filter(Boolean).join(" · ") : "Sin alertas publicadas para tus zonas"}</p>
  </Card>;
}

export function VigiaPage() {
  const [zones, setZones] = useState<PublicZoneAggregate[]>([]);
  useEffect(() => {
    let active = true;
    void fetchPublicSummary().then(({ summary }) => { if (active) setZones(summary.zonas); });
    return () => { active = false; };
  }, []);
  const [dashboard, setDashboard] = useState<Dashboard>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  const report = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    setError("");
    async function loadDashboard() {
      try {
        const data = await vigiaApi.dashboard();
        if (active) { setDashboard(data); setError(""); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo cargar el panel.");
      }
    }
    void loadDashboard();
    const interval = window.setInterval(() => void loadDashboard(), 30000);
    return () => { active = false; window.clearInterval(interval); };
  }, [revision]);
  return <div className={page}>
    <header className="card-alcaldia flex flex-wrap items-center justify-between gap-3">
      <h1 className={heading}>Mis vigías</h1>
      <button className={button} onClick={() => { report.current?.focus(); report.current?.scrollIntoView({ block: "center" }); }}>Reportar situación</button>
    </header>
    {error && <><Problem message={error} /><button className={secondary} onClick={refresh}>Reintentar carga</button></>}
    {!error && !dashboard && <p role="status">Cargando tu actividad…</p>}
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <div ref={report} tabIndex={-1}><ReportForm onSaved={refresh} zones={zones} /></div>
        {dashboard && <Cameras devices={dashboard.devices} refresh={refresh} zones={zones} />}
      </div>
      {dashboard && <div className="space-y-5">
        <Activity dashboard={dashboard} />
        <Card title="Incentivos">
          <p className="text-sm">Montos registrados por el ledger.</p>
          <p>Pendiente: {formatAmount(dashboard.rewards.pending)}</p>
          <p>Liquidado: {formatAmount(dashboard.rewards.paid)}</p>
          {dashboard.incentiveModel && (
            <div className="space-y-1.5 rounded-xl border border-navy-100 bg-navy-50/60 p-3 text-xs text-navy-600">
              <p className="font-bold">Esquema en 2 capas (disponibilidad + corroboración):</p>
              <p>
                Base por vigilancia activa ({dashboard.incentiveModel.availabilityBase.activeDevicesCount} cámaras · racha {dashboard.incentiveModel.availabilityBase.streakDays} d):{" "}
                <strong>{formatAmount(dashboard.incentiveModel.availabilityBase.estimatedBasePdemo)} PDEMO</strong>
              </p>
              <p>
                Bono por señales corroboradas ({dashboard.incentiveModel.corroborationBonus.corroboratedReportsCount}):{" "}
                <strong>{formatAmount(dashboard.incentiveModel.corroborationBonus.estimatedBonusPdemo)} PDEMO</strong>
              </p>
              <p className="text-[11px] text-ink-soft">{dashboard.incentiveModel.policyNote}</p>
            </div>
          )}
          {(dashboard.rewards.items ?? []).filter((reward) => reward.status === "paid" && reward.txHash).map((receipt) => <p key={receipt.reportId} className="break-all text-sm">Comprobante: {receipt.txHash}</p>)}
        </Card>
        <Card title="Reportes recientes">
          {dashboard.reports.length === 0 && <p>Todavía no hay reportes.</p>}
          <ul className="divide-y divide-navy-100">{dashboard.reports.map((item) => <li key={item.eventId ?? item.id} className="py-2"><ReportSummary report={item} /></li>)}</ul>
        </Card>
      </div>}
    </div>
  </div>;
}
