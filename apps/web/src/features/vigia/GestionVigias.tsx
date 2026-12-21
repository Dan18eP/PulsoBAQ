import { useEffect, useMemo, useState } from "react";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import { threatVisual } from "../../components/ui/iconBadgeTokens.ts";
import { GestionVigiaOperation } from "./VigiaOperation";
import { dateLabel, ReportSummary } from "./VigiaPage";
import { button, Card, field, heading, page, Problem, secondary, useAction } from "./VigiaForms";
import { participationLabels, vigiaApi, type Application, type Decision, type Report, type Review } from "./vigiaApi";

const applicationStatus = { pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada" };

interface GestionVigiasProps {
  onFocusZoneOnMap?: (idZona: string) => void;
  onPendingCountChange?: (count: number) => void;
}

export function GestionVigias({ onFocusZoneOnMap, onPendingCountChange }: GestionVigiasProps = {}) {
  const [applications, setApplications] = useState<Application[]>();
  const [reports, setReports] = useState<Report[]>();
  const [revision, setRevision] = useState(0);
  const [loadErrors, setLoadErrors] = useState({ applications: false, reports: false });
  const [invitation, setInvitation] = useState<{ url: string; email: string; expiresAt?: string | null }>();
  const [selectedReport, setSelectedReport] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | Review>("all");
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const action = useAction();
  const refresh = () => setRevision((value) => value + 1);
  useEffect(() => {
    let current = true;
    setLoadErrors({ applications: false, reports: false });
    void Promise.allSettled([vigiaApi.applications(), vigiaApi.queue()]).then(([requests, queue]) => {
      if (!current) return;
      if (requests.status === "fulfilled") setApplications(requests.value.items);
      if (queue.status === "fulfilled") setReports(queue.value.items);
      setLoadErrors({ applications: requests.status === "rejected", reports: queue.status === "rejected" });
    });
    return () => { current = false; };
  }, [revision]);

  const kpis = useMemo(() => {
    const pendingApplications = (applications ?? []).filter((item) => item.status === "pending").length;
    const pendingReports = (reports ?? []).filter((item) => item.status === "pending").length;
    const confirmedReports = (reports ?? []).filter((item) => item.status === "confirmed").length;
    return { pendingApplications, pendingReports, confirmedReports };
  }, [applications, reports]);

  useEffect(() => {
    if (!onPendingCountChange) return;
    onPendingCountChange(kpis.pendingApplications + kpis.pendingReports);
  }, [kpis.pendingApplications, kpis.pendingReports, onPendingCountChange]);

  const availableZones = useMemo(() => {
    const unique = new Set<string>();
    for (const r of reports ?? []) {
      if (r.zoneId) unique.add(r.zoneId);
    }
    return [...unique].sort();
  }, [reports]);

  const filteredReports = useMemo(() => {
    if (!reports) return undefined;
    return reports.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (zoneFilter !== "all" && item.zoneId !== zoneFilter) return false;
      return true;
    });
  }, [reports, statusFilter, zoneFilter]);

  function decide(item: Application, decision: Decision) {
    setInvitation(undefined);
    setCopied(false);
    void action.run(async () => {
      const result = await vigiaApi.decide(item.id, decision);
      if (result.token) {
        const hash = new URLSearchParams({ token: result.token });
        setInvitation({ url: new URL("/vigia/alta#" + hash, window.location.origin).href, email: item.email, expiresAt: result.expiresAt });
      }
      refresh();
    });
  }

  function review(id: string, status: Review) {
    void action.run(async () => {
      await vigiaApi.review(id, status);
      refresh();
    });
  }

  return <div className={page}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className={heading}>Red de Vigías Comunitarios</h2>
        <p className="text-xs text-ink-soft">
          Revisión de solicitudes ciudadanas, corroboración de reportes y activación operativa por zona.
        </p>
      </div>
      <button className={secondary} onClick={refresh}>Actualizar</button>
    </div>

    <div className="grid gap-3 sm:grid-cols-3">
      <div className="card-alcaldia flex items-center gap-3 p-4">
        <PulsoIconBadge icon="users" tone="yellow" variant="soft" size="md" />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Solicitudes pendientes</p>
          <p className="font-display text-2xl font-bold text-navy-600">{kpis.pendingApplications}</p>
        </div>
      </div>
      <div className="card-alcaldia flex items-center gap-3 p-4">
        <PulsoIconBadge icon="bell" tone="amber" variant="soft" size="md" />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Reportes en revisión</p>
          <p className="font-display text-2xl font-bold text-navy-600">{kpis.pendingReports}</p>
        </div>
      </div>
      <div className="card-alcaldia flex items-center gap-3 p-4">
        <PulsoIconBadge icon="checkCircle" tone="green" variant="soft" size="md" />
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Reportes confirmados</p>
          <p className="font-display text-2xl font-bold text-green-700">{kpis.confirmedReports}</p>
        </div>
      </div>
    </div>

    {action.error && <Problem message={action.error} />}
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card title="Solicitudes de ingreso">
        {invitation && <div className="space-y-2 rounded-xl bg-green-50 p-3">
          <p className="text-sm break-words">Enlace para {invitation.email}. Vence el {dateLabel(invitation.expiresAt)}. Comparte el enlace con la persona solicitante.</p>
          <label className="block text-sm">Enlace de alta<input className={field} readOnly value={invitation.url} onFocus={(event) => event.currentTarget.select()} /></label>
          <button className={secondary} disabled={action.pending} onClick={() => void action.run(async () => {
            await navigator.clipboard.writeText(invitation.url);
            setCopied(true);
          })}>Copiar enlace</button>
          <button className={secondary} onClick={() => setInvitation(undefined)}>Ocultar enlace</button>
          {copied && <p role="status">Enlace copiado.</p>}
        </div>}
        {loadErrors.applications && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No se pudieron consultar las solicitudes. Usa Actualizar para volver a intentar.</p>}
        {!loadErrors.applications && applications?.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No hay solicitudes de ingreso pendientes.</p>}
        {!applications && !loadErrors.applications && <p role="status">Cargando solicitudes…</p>}
        <ul className="divide-y divide-navy-100">
          {applications?.map((item) => <li key={item.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold break-all text-navy-600">{item.email}</p>
              <span className={`badge-clean ${
                item.status === "approved"
                  ? "bg-green-100 text-green-700"
                  : item.status === "rejected"
                    ? "bg-red-100 text-red-700"
                    : "bg-yellow-100 text-yellow-800"
              }`}>
                {applicationStatus[item.status]}
              </span>
            </div>
            <p className="text-xs text-ink-soft">
              {participationLabels[item.participation]}
              {item.zoneId ? ` · Zona ${item.zoneId}` : ""}
              {item.canCollaborate24h ? " · Colaboración continua" : ""}
            </p>
            {item.priorityTier && (
              <div className="flex flex-wrap items-center gap-2">
                <span className={`badge-clean ${
                  item.priorityTier === "critica"
                    ? "bg-red-100 text-red-700"
                    : item.priorityTier === "alta"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-navy-50 text-navy-600"
                }`}>
                  {item.priorityTier === "critica"
                    ? "Prioridad Zona Crítica"
                    : item.priorityTier === "alta"
                      ? "Prioridad Alta"
                      : "Prioridad Estándar"}
                  {typeof item.priorityScore === "number" ? ` (${item.priorityScore}/100)` : ""}
                </span>
                {item.priorityRationale && (
                  <span className="text-[11px] text-ink-soft">{item.priorityRationale}</span>
                )}
              </div>
            )}
            {item.status === "pending" && <div className="flex flex-wrap gap-2">
              <button className={button} disabled={action.pending} onClick={() => decide(item, "approved")}>Aprobar</button>
              <button className={secondary} disabled={action.pending} onClick={() => decide(item, "rejected")}>Rechazar</button>
            </div>}
            {item.status === "approved" && !item.enrolled && <button className={secondary} disabled={action.pending} onClick={() => decide(item, "approved")}>Regenerar enlace</button>}
          </li>)}
        </ul>
      </Card>
      <Card title="Cola operativa">
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filtrar por estado"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "all" | "pending" | Review)}
            className="min-h-10 rounded-xl border border-navy-200 bg-white px-3 text-xs font-semibold text-navy-600 focus:border-green-600 focus:outline-none"
          >
            <option value="all">Todos los estados</option>
            <option value="pending">En revisión</option>
            <option value="confirmed">Confirmados</option>
            <option value="dismissed">Descartados</option>
          </select>
          <select
            aria-label="Filtrar por zona"
            value={zoneFilter}
            onChange={(event) => setZoneFilter(event.target.value)}
            className="min-h-10 rounded-xl border border-navy-200 bg-white px-3 text-xs font-semibold text-navy-600 focus:border-green-600 focus:outline-none"
          >
            <option value="all">Todas las zonas</option>
            {availableZones.map((zone) => (
              <option key={zone} value={zone}>{zone}</option>
            ))}
          </select>
        </div>

        {loadErrors.reports && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No se pudo consultar la cola operativa. Usa Actualizar para volver a intentar.</p>}
        {!loadErrors.reports && filteredReports?.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No hay reportes para el filtro actual.</p>}
        {!reports && !loadErrors.reports && <p role="status">Cargando reportes…</p>}
        <ul className="divide-y divide-navy-100">
          {filteredReports?.map((item) => {
            const tv = threatVisual(item.threatType);
            return (
              <li key={item.eventId ?? item.id} className="space-y-2.5 py-3">
                <div className="flex items-start gap-2.5">
                  <PulsoIconBadge icon={tv.icon} tone={tv.tone} variant="soft" size="sm" />
                  <div className="min-w-0 flex-1">
                    <ReportSummary report={item} />
                  </div>
                </div>
                {item.status === "pending" && <div className="flex flex-wrap gap-2">
                  <button className={button} disabled={action.pending} onClick={() => review(item.id ?? item.eventId, "confirmed")}>Confirmar</button>
                  <button className={secondary} disabled={action.pending} onClick={() => review(item.id ?? item.eventId, "dismissed")}>Descartar</button>
                </div>}
                <div className="flex flex-wrap gap-2">
                  <button className={secondary} aria-expanded={selectedReport === item.eventId} onClick={() => setSelectedReport(selectedReport === item.eventId ? undefined : item.eventId)}>
                    {selectedReport === item.eventId ? "Ocultar operación" : "Ver operación"}
                  </button>
                  {onFocusZoneOnMap && item.zoneId && (
                    <button
                      type="button"
                      onClick={() => onFocusZoneOnMap(item.zoneId)}
                      className="btn-pulso btn-pulso-outline"
                    >
                      <PulsoIcon name="mapPin" className="h-4 w-4 text-green-600" />
                      <span>Ver zona en mapa 2.5D</span>
                    </button>
                  )}
                </div>
                {selectedReport === item.eventId && <GestionVigiaOperation key={item.eventId} report={item} />}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  </div>;
}
