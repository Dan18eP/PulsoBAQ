import { useEffect, useState } from "react";
import { GestionVigiaOperation } from "./VigiaOperation";
import { dateLabel, ReportSummary } from "./VigiaPage";
import { button, Card, field, heading, page, Problem, secondary, useAction } from "./VigiaForms";
import { participationLabels, vigiaApi, type Application, type Decision, type Report, type Review } from "./vigiaApi";

const applicationStatus = { pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada" };

export function GestionVigias() {
  const [applications, setApplications] = useState<Application[]>();
  const [reports, setReports] = useState<Report[]>();
  const [revision, setRevision] = useState(0);
  const [loadErrors, setLoadErrors] = useState({ applications: false, reports: false });
  const [invitation, setInvitation] = useState<{ url: string; email: string; expiresAt?: string | null }>();
  const [selectedReport, setSelectedReport] = useState<string>();
  const [copied, setCopied] = useState(false);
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
    <div className="flex items-center justify-between gap-3">
      <h2 className={heading}>Vigías</h2>
      <button className={secondary} onClick={refresh}>Actualizar</button>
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
            <p className="font-semibold break-all">{item.email}</p>
            <p className="text-sm">{participationLabels[item.participation]} · {applicationStatus[item.status]}</p>
            {item.status === "pending" && <div className="flex flex-wrap gap-2">
              <button className={button} disabled={action.pending} onClick={() => decide(item, "approved")}>Aprobar</button>
              <button className={secondary} disabled={action.pending} onClick={() => decide(item, "rejected")}>Rechazar</button>
            </div>}
            {item.status === "approved" && !item.enrolled && <button className={secondary} disabled={action.pending} onClick={() => decide(item, "approved")}>Regenerar enlace</button>}
          </li>)}
        </ul>
      </Card>
      <Card title="Cola operativa">
        {loadErrors.reports && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No se pudo consultar la cola operativa. Usa Actualizar para volver a intentar.</p>}
        {!loadErrors.reports && reports?.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No hay reportes ciudadanos en cola operativa.</p>}
        {!reports && !loadErrors.reports && <p role="status">Cargando reportes…</p>}
        <ul className="divide-y divide-navy-100">
          {reports?.map((item) => <li key={item.eventId ?? item.id} className="space-y-2 py-3">
            <ReportSummary report={item} />
            {item.status === "pending" && <div className="flex flex-wrap gap-2">
              <button className={button} disabled={action.pending} onClick={() => review(item.id ?? item.eventId, "confirmed")}>Confirmar</button>
              <button className={secondary} disabled={action.pending} onClick={() => review(item.id ?? item.eventId, "dismissed")}>Descartar</button>
            </div>}
            <button className={secondary} aria-expanded={selectedReport === item.eventId} onClick={() => setSelectedReport(selectedReport === item.eventId ? undefined : item.eventId)}>
              {selectedReport === item.eventId ? "Ocultar operación" : "Ver operación"}
            </button>
            {selectedReport === item.eventId && <GestionVigiaOperation key={item.eventId} report={item} />}
          </li>)}
        </ul>
      </Card>
    </div>
  </div>;
}
