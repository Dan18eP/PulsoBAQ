import { useEffect, useState } from "react";
import {
  dispatchZoneAlertCampaign,
  fetchNotificationAuditLogs,
  getRefreshableSms,
  refreshCampaignSmsDelivery,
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
  const [channel, setChannel] = useState<"SMS" | "TELEGRAM" | "WHATSAPP" | "MULTICANAL">("SMS");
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
    setRefreshingId(log.id_campana);
    try {
      const updated = await refreshCampaignSmsDelivery(log);
      setAuditLogs((prev) =>
        prev.map((entry) => entry === log ? updated : entry),
      );
    } catch {
      // Conserva el último estado conocido si el proveedor no responde.
    } finally {
      setRefreshingId(null);
    }
  };

  const renderDeliveryBadge = (estado: string) => {
    const norm = estado.toUpperCase();
    if (norm === "ENTREGADO") {
      return (
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
          ✓ ENTREGADO EN TELÉFONO
        </span>
      );
    }
    if (norm === "ACEPTADO" || norm === "ENVIADO" || norm === "ENVIADO_API") {
      return (
        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
          {norm} (pendiente confirmación)
        </span>
      );
    }
    if (norm === "SIMULADO_AUDITADO") {
      return (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
          SIMULADO AUDITADO (sin envío real)
        </span>
      );
    }
    if (norm === "FALLIDO" || norm === "ERROR_ENVIO") {
      return (
        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800">
          FALLIDO
        </span>
      );
    }
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-800">
        {estado}
      </span>
    );
  };

  return (
    <section
      aria-label="Consola de alertas de lluvia y despacho de prueba bajo Ley 1581"
      className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-800">
              Serie histórica de lluvia · septiembre de 2026
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                isHistoricalReplayFallback
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {isHistoricalReplayFallback
                ? "Datos históricos de respaldo"
                : `${alerts.length} registros sobre el umbral`}
            </span>
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-900">Simulador de alertas preventivas</h3>
          <p className="mt-1 text-sm text-slate-600">
            Practica el envío de alertas con datos históricos. La prueba se dirige al contacto configurado y el alcance de una campaña incluye solo hogares con autorización, conforme a la Ley 1581.
          </p>
        </div>
      </div>

      {/* Eventos detectados sobre umbral */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {alerts.slice(0, 6).map((a) => {
          const isSelected = a.id_zona === selectedZoneId;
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
                  ? "border-sky-200 bg-sky-50"
                  : "border-slate-200 bg-slate-50 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-slate-900">
                  {a.id_zona} · {a.id_estacion} ({a.nombre_estacion})
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    a.severidad === "ALERTA_ROJA"
                      ? "bg-red-50 text-red-800"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {a.lluvia_mm} mm/h (umbral {a.umbral_lluvia_mm_h})
                </span>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-700">
                {a.nombre_zona} · Registro serie: <code>{a.fecha_hora}</code>
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-800">
                Habilitados Ley 1581: {a.hogares_habilitados_ley1581} de{" "}
                {a.hogares_zona_total} hogares
              </p>
            </button>
          );
        })}
      </div>

      {/* Formulario de campaña con filtro estricto Habeas Data */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-slate-600">
              Zona objetivo
            </label>
            <select
              value={selectedZoneId}
              onChange={(e) => {
                setSelectedZoneId(e.target.value);
                setCustomMessage("");
              }}
              aria-label="Zona objetivo para alerta"
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {zones.map((z) => (
                <option key={z.id_zona} value={z.id_zona}>
                  {z.id_zona} — {z.nombre_zona} (
                  {z.hogares_acepta_notificaciones}/{z.hogares_total} autoriz.)
                </option>
              ))}
            </select>
          </div>

          <label className="block text-[11px] text-slate-600">
            Canal de prueba
            <select
              value={channel}
              onChange={(event) => {
                const next = event.target.value;
                setChannel(
                  next === "TELEGRAM" || next === "WHATSAPP" || next === "MULTICANAL"
                    ? next
                    : "SMS",
                );
              }}
              className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              <option value="SMS">SMS preventivo (Simulación)</option>
              <option value="TELEGRAM">Telegram</option>
              <option value="WHATSAPP">WhatsApp (FZAP)</option>
              <option value="MULTICANAL">Multicanal (SMS + Telegram)</option>
            </select>
          </label>
        </div>

        <div className="mt-2.5">
          <label className="block text-[11px] text-slate-600">
            Mensaje preventivo
          </label>
          <textarea
            rows={2}
            value={effectiveMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-xs text-slate-900"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-emerald-800">
            Solo hogares con autorización (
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
            className="min-h-[38px] rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {dispatching ? "Enviando…" : `Enviar alerta de prueba por ${channel === "MULTICANAL" ? "SMS y Telegram" : channel}`}
          </button>
        </div>
      </div>

      {dispatchError && (
        <p role="alert" className="mt-2 text-xs text-rose-800">
          No se pudo confirmar el despacho. Consulta la bitácora antes de volver a enviar.
        </p>
      )}
      <div className="mt-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-700">
            Bitácora de notificaciones · {logsFromDb ? "Registro guardado" : "Sesión actual"}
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
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-emerald-800">
                    {log.id_campana} · {log.timestamp} · {log.id_zona} (
                    {log.canal})
                  </span>
                  {log.hogares_elegibles != null &&
                    log.hogares_zona_total != null && (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Hogares autorizados:{" "}
                        {log.hogares_elegibles}/
                        {log.hogares_zona_total} (
                        {log.hogares_excluidos_habeas_data ?? 0} excluidos)
                      </span>
                    )}
                </div>
                {(log.sms_prueba_aceptados != null || log.telegram_prueba_aceptados != null) && (
                  <p className="mt-1 text-slate-600">
                    {log.canal !== "SMS" && `Telegram de prueba aceptados: ${log.telegram_prueba_aceptados ?? 0} · `}
                    {log.canal !== "TELEGRAM" && `SMS de prueba aceptados: ${log.sms_prueba_aceptados ?? 0} · `}
                    Hogares notificados: {log.hogares_notificados ?? 0}
                  </p>
                )}
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <p>
                    Destino prueba: <code>{log.destinatario_prueba}</code> ·{" "}
                    {log.canal !== "MULTICANAL" && renderDeliveryBadge(log.estado)}
                    {log.idempotente && " · Campaña reutilizada"}
                    {log.canal !== "MULTICANAL" && log.provider ? ` (${log.provider})` : ""}
                    {log.canal !== "MULTICANAL" && log.provider_message_id
                      ? ` · ID: ${log.provider_message_id}`
                      : ""}
                  </p>
                  {log.canal === "MULTICANAL" && log.resultados_canales?.map((channel) => (
                    <span key={channel.id_campana} className="flex items-center gap-1">
                      {channel.canal} {renderDeliveryBadge(channel.estado)}
                    </span>
                  ))}
                  {getRefreshableSms(log) && (
                      <button
                        type="button"
                        disabled={refreshingId !== null}
                        onClick={() => void handleRefreshDelivery(log)}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-50"
                      >
                        {refreshingId === log.id_campana
                          ? "Consultando SMSGate…"
                          : "Verificar entrega del SMS"}
                      </button>
                    )}
                </div>
                {log.error && (
                  <p className="mt-0.5 text-rose-800">Detalle: {log.error}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
