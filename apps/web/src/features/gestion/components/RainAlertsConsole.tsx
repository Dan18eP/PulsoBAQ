import { useEffect, useState } from "react";
import {
  dispatchZoneAlertCampaign,
  fetchNotificationAuditLogs,
  refreshNotificationDeliveryStatus,
} from "../planApi";
import type {
  NotificationAuditLogEntry,
  RainThresholdEvent,
  ZonePreventionPlan,
} from "../planTypes";

export interface RainAlertsConsoleProps {
  alerts: RainThresholdEvent[];
  zones: ZonePreventionPlan[];
  isHistoricalReplayFallback?: boolean;
}

export function RainAlertsConsole({
  alerts,
  zones,
  isHistoricalReplayFallback = false,
}: RainAlertsConsoleProps) {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    alerts[0]?.id_zona ?? "ZI-01",
  );
  const [customMessage, setCustomMessage] = useState<string>("");
  const [channel, setChannel] = useState<"SMS" | "TELEGRAM" | "MULTICANAL">("SMS");
  const [dispatching, setDispatching] = useState<boolean>(false);
  const [dispatchError, setDispatchError] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<NotificationAuditLogEntry[]>([]);
  const [logsFromDb, setLogsFromDb] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetchNotificationAuditLogs(zones).then(({ logs, isLiveApi }) => {
      if (cancelled) return;
      if (isLiveApi) {
        setAuditLogs(logs);
        setLogsFromDb(true);
      }
    });
    const handleRefreshDelivery = async (log: NotificationAuditLogEntry) => {
    const target = log.id_registro ?? log.id_campana;
    setRefreshingId(log.id_campana);
    try {
      const updated = await refreshNotificationDeliveryStatus(target);
      setAuditLogs((prev) =>
        prev.map((entry) =>
          entry.id_campana === log.id_campana
            ? {
                ...entry,
                estado: updated.estado,
                provider_message_id:
                  updated.provider_message_id ?? entry.provider_message_id,
                error: updated.error ?? entry.error,
              }
            : entry,
        ),
      );
    } catch {
      // Mantiene estado actual si el proveedor/API no responde
    } finally {
      setRefreshingId(null);
    }
  };

  const renderDeliveryBadge = (estado: string) => {
    const norm = estado.toUpperCase();
    if (norm === "ENTREGADO") {
      return (
        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
          ✓ ENTREGADO EN TELÉFONO
        </span>
      );
    }
    if (norm === "ACEPTADO" || norm === "ENVIADO" || norm === "ENVIADO_API") {
      return (
        <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
          {norm} (pendiente confirmación)
        </span>
      );
    }
    if (norm === "SIMULADO_AUDITADO") {
      return (
        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
          SIMULADO AUDITADO (sin envío real)
        </span>
      );
    }
    if (norm === "FALLIDO" || norm === "ERROR_ENVIO") {
      return (
        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
          FALLIDO
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
        {estado}
      </span>
    );
  };

  return () => {
      cancelled = true;
    };
  }, [zones]);

  const selectedZone = zones.find((z) => z.id_zona === selectedZoneId);
  const matchingAlert = alerts.find((a) => a.id_zona === selectedZoneId);

  const defaultMessage = matchingAlert
    ? `[PulsoBQ Alerta Pluviométrica] Registro de ${matchingAlert.lluvia_mm} mm/h en ${matchingAlert.id_estacion} supera el umbral (${matchingAlert.umbral_lluvia_mm_h} mm/h) de ${matchingAlert.id_zona} (${matchingAlert.nombre_zona}). Evite cruzar cauces y siga la ruta preventiva oficial.`
    : `[PulsoBQ Prevención] Aviso preventivo para ${selectedZoneId} (${selectedZone?.nombre_zona ?? ""}). Revise su ficha familiar y mantenga canales atentos.`;

  const effectiveMessage = customMessage.trim() || defaultMessage;

  const handleDispatch = async () => {
    setDispatching(true);
    setDispatchError(false);
    try {
      const logEntry = await dispatchZoneAlertCampaign(
        {
          id_zona: selectedZoneId,
          canal: channel,
          mensaje: effectiveMessage,
        },
        selectedZone,
      );
      setAuditLogs((prev) => [
        logEntry,
        ...prev.filter((entry) => entry.id_campana !== logEntry.id_campana),
      ]);
    } catch {
      setDispatchError(true);
    } finally {
      setDispatching(false);
    }
  };

  const handleRefreshDelivery = async (log: NotificationAuditLogEntry) => {
    const target = log.id_registro ?? log.id_campana;
    setRefreshingId(log.id_campana);
    try {
      const updated = await refreshNotificationDeliveryStatus(target);
      setAuditLogs((prev) =>
        prev.map((entry) =>
          entry.id_campana === log.id_campana
            ? {
                ...entry,
                estado: updated.estado,
                provider_message_id:
                  updated.provider_message_id ?? entry.provider_message_id,
                error: updated.error ?? entry.error,
              }
            : entry,
        ),
      );
    } catch {
      // Mantiene estado actual si el proveedor/API no responde
    } finally {
      setRefreshingId(null);
    }
  };

  const renderDeliveryBadge = (estado: string) => {
    const norm = estado.toUpperCase();
    if (norm === "ENTREGADO") {
      return (
        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
          ✓ ENTREGADO EN TELÉFONO
        </span>
      );
    }
    if (norm === "ACEPTADO" || norm === "ENVIADO" || norm === "ENVIADO_API") {
      return (
        <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
          {norm} (pendiente confirmación)
        </span>
      );
    }
    if (norm === "SIMULADO_AUDITADO") {
      return (
        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
          SIMULADO AUDITADO (sin envío real)
        </span>
      );
    }
    if (norm === "FALLIDO" || norm === "ERROR_ENVIO") {
      return (
        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
          FALLIDO
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
        {estado}
      </span>
    );
  };

  return (
    <section
      aria-label="Consola de alertas de lluvia y despacho de prueba bajo Ley 1581"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Evaluación Pluviométrica + Ley 1581 (Habeas Data)
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                isHistoricalReplayFallback
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
              }`}
            >
              {isHistoricalReplayFallback
                ? "Serie Histórica Septiembre 2026 (lluvia_horaria_sep2026.csv · no vigencia meteorológica actual)"
                : `PostgreSQL Conectado · ${alerts.length} superaciones evaluadas en serie sep-2026`}
            </span>
          </div>
          <h3 className="mt-1.5 text-sm font-bold text-slate-100">
            Superaciones de Umbral por Estación (`2.880` lecturas) y Despacho
            auditable de SMS y Telegram de prueba
          </h3>
        </div>
      </div>

      {/* Eventos detectados sobre umbral */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {alerts.slice(0, 6).map((a) => {
          const isSelected = a.id_zona === selectedZoneId;
          const handleRefreshDelivery = async (log: NotificationAuditLogEntry) => {
    const target = log.id_registro ?? log.id_campana;
    setRefreshingId(log.id_campana);
    try {
      const updated = await refreshNotificationDeliveryStatus(target);
      setAuditLogs((prev) =>
        prev.map((entry) =>
          entry.id_campana === log.id_campana
            ? {
                ...entry,
                estado: updated.estado,
                provider_message_id:
                  updated.provider_message_id ?? entry.provider_message_id,
                error: updated.error ?? entry.error,
              }
            : entry,
        ),
      );
    } catch {
      // Mantiene estado actual si el proveedor/API no responde
    } finally {
      setRefreshingId(null);
    }
  };

  const renderDeliveryBadge = (estado: string) => {
    const norm = estado.toUpperCase();
    if (norm === "ENTREGADO") {
      return (
        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
          ✓ ENTREGADO EN TELÉFONO
        </span>
      );
    }
    if (norm === "ACEPTADO" || norm === "ENVIADO" || norm === "ENVIADO_API") {
      return (
        <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-300">
          {norm} (pendiente confirmación)
        </span>
      );
    }
    if (norm === "SIMULADO_AUDITADO") {
      return (
        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
          SIMULADO AUDITADO (sin envío real)
        </span>
      );
    }
    if (norm === "FALLIDO" || norm === "ERROR_ENVIO") {
      return (
        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
          FALLIDO
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
        {estado}
      </span>
    );
  };

  return (
            <button
              key={a.id_alerta}
              type="button"
              onClick={() => {
                setSelectedZoneId(a.id_zona);
                setCustomMessage("");
              }}
              className={`rounded-xl border p-2.5 text-left text-xs transition ${
                isSelected
                  ? "border-sky-400/60 bg-sky-500/15"
                  : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-slate-100">
                  {a.id_zona} · {a.id_estacion} ({a.nombre_estacion})
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    a.severidad === "ALERTA_ROJA"
                      ? "bg-red-500/20 text-red-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {a.lluvia_mm} mm/h (umbral {a.umbral_lluvia_mm_h})
                </span>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-300">
                {a.nombre_zona} · Registro serie: <code>{a.fecha_hora}</code>
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-300">
                Habilitados Ley 1581: {a.hogares_habilitados_ley1581} de{" "}
                {a.hogares_zona_total} hogares
              </p>
            </button>
          );
        })}
      </div>

      {/* Formulario de campaña con filtro estricto Habeas Data */}
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] text-slate-400">
              Zona objetivo
            </label>
            <select
              value={selectedZoneId}
              onChange={(e) => {
                setSelectedZoneId(e.target.value);
                setCustomMessage("");
              }}
              aria-label="Zona objetivo para alerta"
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100"
            >
              {zones.map((z) => (
                <option key={z.id_zona} value={z.id_zona}>
                  {z.id_zona} — {z.nombre_zona} (
                  {z.hogares_acepta_notificaciones}/{z.hogares_total} autoriz.)
                </option>
              ))}
            </select>
          </div>

          <label className="block text-[11px] text-slate-400">
            Canal de prueba (destino configurado en el servidor)
            <select
              value={channel}
              onChange={(event) => {
                const val = event.target.value;
                setChannel(
                  val === "TELEGRAM"
                    ? "TELEGRAM"
                    : val === "MULTICANAL"
                      ? "MULTICANAL"
                      : "SMS",
                );
              }}
              className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
            >
              <option value="SMS">SMS (SMSGate Cloud / Local)</option>
              <option value="TELEGRAM">Telegram</option>
              <option value="MULTICANAL">Multicanal (SMS + Telegram)</option>
            </select>
          </label>
        </div>

        <div className="mt-2.5">
          <label className="block text-[11px] text-slate-400">
            Mensaje preventivo
          </label>
          <textarea
            rows={2}
            value={effectiveMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-xs text-slate-100"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-emerald-300">
            ✓ Filtro obligatorio activo:{" "}
            <code>acepta_notificaciones === true</code> (
            {selectedZone?.hogares_acepta_notificaciones ?? 0} hogares incluidos
            ·{" "}
            {Math.max(
              0,
              (selectedZone?.hogares_total ?? 0) -
                (selectedZone?.hogares_acepta_notificaciones ?? 0),
            )}{" "}
            excluidos por Ley 1581)
          </span>

          <button
            type="button"
            disabled={dispatching || !selectedZone?.hogares_acepta_notificaciones}
            onClick={() => void handleDispatch()}
            className="min-h-[38px] rounded-xl bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
          >
            {dispatching
              ? "Despachando campaña..."
              : channel === "SMS"
                ? "Enviar un SMS de prueba"
                : channel === "TELEGRAM"
                  ? "Enviar un Telegram de prueba"
                  : "Enviar prueba Multicanal (SMS + Telegram)"}
          </button>
        </div>
      </div>

      {dispatchError && (
        <p role="alert" className="mt-2 text-xs text-rose-300">
          No se pudo confirmar el despacho. Consulta la bitácora antes de volver a enviar.
        </p>
      )}
      <div className="mt-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-300">
            Bitácora Auditable de Notificaciones (Ley 1581 ·{" "}
            {logsFromDb ? "PostgreSQL notificaciones_log" : "Sesión actual"})
          </p>
        </div>

        {auditLogs.length === 0 ? (
          <p className="mt-1.5 text-xs text-slate-500">
            Aún no hay campañas despachadas en la bitácora.
          </p>
        ) : (
          <div className="mt-1.5 max-h-48 space-y-1.5 overflow-y-auto">
            {auditLogs.map((log, idx) => (
              <div
                key={`${log.id_campana}-${idx}`}
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-emerald-300">
                    {log.id_campana} · {log.timestamp} · {log.id_zona} (
                    {log.canal})
                  </span>
                  {log.hogares_elegibles != null &&
                    log.hogares_zona_total != null && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                        acepta_notificaciones=True:{" "}
                        {log.hogares_elegibles}/
                        {log.hogares_zona_total} (
                        {log.hogares_excluidos_habeas_data ?? 0} excluidos)
                      </span>
                    )}
                </div>
                {(log.sms_prueba_aceptados != null || log.telegram_prueba_aceptados != null) && (
                  <p className="mt-1 text-slate-400">
                    {log.canal === "TELEGRAM"
                      ? `Telegram de prueba aceptados: ${log.telegram_prueba_aceptados ?? 0}`
                      : `SMS de prueba aceptados: ${log.sms_prueba_aceptados ?? 0}`} ·
                    Hogares notificados: {log.hogares_notificados ?? 0}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-slate-400">
                  <p>
                    Destino prueba: <code>{log.destinatario_prueba}</code> ·{" "}
                    {renderDeliveryBadge(log.estado)}
                    {log.idempotente ? " · Reutilizada (idempotente 15m)" : ""}
                    {log.provider ? ` (${log.provider})` : ""}
                    {log.provider_message_id
                      ? ` · ID: ${log.provider_message_id}`
                      : ""}
                  </p>
                  {log.canal !== "TELEGRAM" &&
                    log.estado.toUpperCase() !== "SIMULADO_AUDITADO" &&
                    log.estado.toUpperCase() !== "ENTREGADO" &&
                    (log.id_registro || log.id_campana.startsWith("CMP-")) && (
                      <button
                        type="button"
                        disabled={refreshingId === log.id_campana}
                        onClick={() => void handleRefreshDelivery(log)}
                        className="rounded-lg border border-sky-400/50 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        {refreshingId === log.id_campana
                          ? "Consultando SMSGate…"
                          : "Verificar entrega"}
                      </button>
                    )}
                </div>
                {log.error && (
                  <p className="mt-0.5 text-rose-300">Detalle: {log.error}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
