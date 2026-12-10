import type { PublicAlertsFetchResult } from "../consultaApi";
import { PulsoIconBadge } from "../../../components/ui/PulsoIconBadge";

interface ActiveAlertsBannerProps {
  alertsResult: PublicAlertsFetchResult;
  onSelectZone: (idZona: string) => void;
}

export function ActiveAlertsBanner({
  alertsResult,
  onSelectZone,
}: ActiveAlertsBannerProps) {
  const { alerts, status } = alertsResult;

  if (status === "unavailable") {
    return (
      <section
        id="seccion-alertas"
        aria-label="Estado del servicio público de alertas"
        className="animate-gentle-enter flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-navy-100 bg-white px-4 py-3 shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <PulsoIconBadge icon="wifiOff" tone="amber" variant="soft" size="sm" />
          <p className="text-xs font-semibold text-navy-600">
            No se pudo consultar el servicio de alertas vigentes en este momento.
          </p>
        </div>
        <span className="badge-clean bg-navy-50 text-ink-soft">
          Esperando conexión `/api/public/alerts`
        </span>
      </section>
    );
  }

  if (alerts.length === 0) {
    return (
      <section
        id="seccion-alertas"
        aria-label="Estado de alertas comunitarias vigentes"
        className="animate-gentle-enter flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3"
      >
        <div className="flex items-center gap-2.5">
          <PulsoIconBadge icon="checkCircle" tone="green" variant="solid" size="sm" />
          <p className="text-xs font-semibold text-green-700">
            Sin alertas vigentes por superación de umbral de lluvia en este momento.
          </p>
        </div>
        <span className="badge-clean bg-white text-green-700">
          Monitoreo activo · Ley 1581
        </span>
      </section>
    );
  }

  return (
    <section
      id="seccion-alertas"
      aria-label="Alertas comunitarias vigentes por zona"
      className="card-alcaldia border-red-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PulsoIconBadge icon="alertTriangle" tone="red" variant="solid" size="sm" pulse />
          <h2 className="font-display text-sm font-bold text-navy-600">
            Alertas Vigentes por Umbral de Lluvia ({alerts.length})
          </h2>
        </div>
        <span className="badge-clean bg-red-50 text-red-700">
          Avisos zonales abiertos · Sin datos personales
        </span>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {alerts.map((alert) => {
          const isRed = alert.severidad === "ALERTA_ROJA";
          return (
            <button
              key={alert.id_alerta}
              type="button"
              onClick={() => onSelectZone(alert.id_zona)}
              className="interactive-card flex min-h-[56px] flex-col items-start rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-left transition hover:border-green-400 hover:bg-white"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-navy-600">
                  {alert.id_zona} · {alert.lluvia_mm} mm/h
                </span>
                <span
                  className={`badge-clean text-[10px] ${
                    isRed
                      ? "bg-red-100 text-red-700"
                      : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  Umbral {alert.umbral_lluvia_mm_h} mm/h
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-navy-600">
                {alert.nombre_zona}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-ink-soft">
                {alert.recomendacion_publica}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
