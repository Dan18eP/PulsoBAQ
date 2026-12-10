import { useEffect, useState, type FormEvent } from "react";
import { button, Card, field, Problem, secondary, useAction } from "./VigiaForms";
import { PublicIncidentPublisher } from './PublicIncidentPublisher';
import { dateLabel } from "./VigiaPage";
import { threatLabels, vigiaApi, type DeliveryStatus, type FieldTask, type Operation, type OperationAction, type Report } from "./vigiaApi";

const deliveryLabels: Record<DeliveryStatus, string> = {
  simulated: "Prueba registrada en la bitácora",
  dispatching: "Enviando a Telegram",
  accepted: "Telegram aceptó la solicitud. Entrega sin confirmar",
  not_configured: "El destino de prueba de Telegram requiere configuración",
  failed: "Falló el envío de prueba a Telegram",
};

const priorities = { alta: "Alta", revision: "En revisión", sin_senal: "Sin señal reciente" };

export function GestionVigiaOperation({ report }: { report: Report }) {
  const id = report.id ?? report.eventId;
  const [operation, setOperation] = useState<Operation>();
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const action = useAction();
  useEffect(() => {
    let active = true;
    setLoadError("");
    setOperation(undefined);
    void vigiaApi.operation(id).then((value) => {
      if (active) setOperation(value);
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : "No se pudo consultar la operación.");
    });
    return () => { active = false; };
  }, [id, revision, report.status]);

  function update(command: OperationAction) {
    setNotice("");
    void action.run(async () => {
      const result = await vigiaApi.updateOperation(id, command);
      if (result.operation) setOperation({ ...operation!, operation: result.operation });
      setNotice(command.action === "publish" ? (result.delivery ? deliveryLabels[result.delivery] : "Solicitud de publicación registrada.") : command.action === "activate" ? "Plan de mitigación activado." : "Verificación asignada.");
      setRevision((value) => value + 1);
    });
  }

  function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const officialId = String(new FormData(event.currentTarget).get("official"));
    update({ action: "assign", officialId });
  }

  const publisher = report.status === 'confirmed' ? <PublicIncidentPublisher key={id} reportId={id} /> : null;
  if (loadError) return <div className="space-y-2"><Problem message={loadError} /><button className={secondary} onClick={() => setRevision((value) => value + 1)}>Reintentar</button>{publisher}</div>;
  if (!operation) return <div className="space-y-3"><p role="status">Consultando señales y pronóstico…</p>{publisher}</div>;
  const { warning, operation: state, officials, planAvailable } = operation;
  return <div className="space-y-3 rounded-xl bg-navy-50 p-3 text-sm">
    <h4 className="font-semibold">Alerta temprana y mitigación</h4>
    <p>Prioridad: {priorities[warning.priority]} · {warning.corroborated ? "Señales corroboradas" : "Corroboración pendiente"}</p>
    <p>Evolución: {warning.evolution === "persistente" ? "Señal persistente" : "Sin serie de detecciones"}</p>
    <p>{warning.forecast ? `Lluvia: ${warning.forecast.probability} % · ${warning.forecast.source} · ${dateLabel(warning.forecast.validAt)}` : "Pronóstico de lluvia no disponible"}</p>
    <p>{planAvailable ? warning.proposeMitigation ? "La regla propone activar el plan de la zona." : "Plan disponible. La regla permanece en observación." : "No hay un plan disponible para la zona."}</p>
    {state?.verification && <p className="break-words">Resultado de campo: {state.verification}</p>}
    {state?.activatedAt && <p>Plan activado: {dateLabel(state.activatedAt)}</p>}
    {state?.publishedAt && <p>{state.deliveryStatus ? deliveryLabels[state.deliveryStatus] : "Publicación registrada"} · {dateLabel(state.publishedAt)}</p>}
    {report.status !== "dismissed" && officials.length > 0 && !state?.verification && <form onSubmit={assign} className="space-y-2">
      <label className="block" htmlFor={"official-" + id}>Funcionario de campo</label>
        <select id={"official-" + id} name="official" className={field} defaultValue={state?.officialId ?? ""} required>
          <option value="" disabled>Seleccionar funcionario</option>
          {officials.map((official) => <option key={official.id} value={official.id}>{official.name}</option>)}
        </select>
      <button className={secondary} disabled={action.pending}>Asignar verificación</button>
    </form>}
    {report.status === "confirmed" && <div className="flex flex-wrap gap-2">
      {planAvailable && warning.proposeMitigation && !state?.activatedAt && <button className={button} disabled={action.pending} onClick={() => {
        if (window.confirm("¿Activar el plan de mitigación de esta zona?")) update({ action: "activate" });
      }}>Activar plan</button>}
      {state?.activatedAt && !state.publishedAt && <button className={secondary} disabled={action.pending} onClick={() => {
        if (window.confirm("¿Publicar la alerta de prueba?")) update({ action: "publish" });
      }}>Publicar alerta de prueba</button>}
    </div>}
    {publisher}
    {action.error && <Problem message={action.error} />}
    {notice && <p role="status">{notice}</p>}
  </div>;
}

export function CampoVigiaTasks() {
  const [tasks, setTasks] = useState<FieldTask[]>();
  const [notice, setNotice] = useState("");
  const action = useAction();
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((count) => count + 1);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    setLoadError("");
    void vigiaApi.fieldTasks().then(({ items }) => {
      if (active) setTasks(items);
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : "No se pudieron consultar las verificaciones.");
    });
    return () => { active = false; };
  }, [revision]);

  function save(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const verification = String(new FormData(event.currentTarget).get("verification")).trim();
    if (!verification) return;
    setNotice("");
    void action.run(async () => {
      await vigiaApi.verify(id, verification);
      setNotice("Resultado de la verificación guardado.");
      refresh();
    });
  }

  return <div className="no-print text-navy-600">
    <Card title="Verificaciones de vigías">
      <button className={secondary} onClick={refresh}>Actualizar verificaciones</button>
      {loadError && <Problem message={loadError} />}
      {action.error && <Problem message={action.error} />}
      {notice && <p role="status">{notice}</p>}
      {!tasks && !loadError && <p role="status">Cargando verificaciones…</p>}
      {tasks?.length === 0 && <p>Sin verificaciones asignadas.</p>}
      <ul className="divide-y divide-navy-100">
        {tasks?.map((task) => <li key={task.reportId} className="space-y-2 py-3">
          <h3 className="font-semibold">{threatLabels[task.threatType]} · {task.zoneId}</h3>
          <p className="text-sm">Asignada: {dateLabel(task.assignedAt)}</p>
          {task.verification ? <p className="break-words text-sm">Resultado: {task.verification}</p> : <form className="space-y-2" onSubmit={(event) => save(event, task.reportId)}>
            <label className="block">Resultado de la verificación<textarea name="verification" className={field} maxLength={500} required rows={3} /></label>
            <button className={button} disabled={action.pending}>Guardar resultado</button>
          </form>}
        </li>)}
      </ul>
    </Card>
  </div>;
}
