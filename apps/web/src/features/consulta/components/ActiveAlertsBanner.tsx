import type { PublicOpenRainAlert } from "../types";

interface ActiveAlertsBannerProps {
  alerts: readonly PublicOpenRainAlert[] | null;
  onSelectZone: (idZona: string) => void;
}

export function ActiveAlertsBanner({
  alerts,
  onSelectZone,
}: ActiveAlertsBannerProps) {
  if (alerts === null) {
    return <p role="status">No hay datos recientes para confirmar el estado de las alertas.</p>;
  }

  if (alerts.length === 0) {
    return (
      <section
        aria-label="Estado de alertas comunitarias vigentes"
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300 sm:text-sm">
              Sin Alertas Activas Vigentes
            </h2>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-medium text-slate-400">
            Monitoreo continuo · Sin datos personales (Ley 1581)
          </span>
        </div>
        <p className="mt-1.5 text-xs text-slate-400">
          No hay alertas vigentes por superación de umbral de lluvia en este
          momento.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Alertas comunitarias activas por zona"
      className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-slate-900/90 to-rose-500/10 p-3.5 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-rose-400 ring-4 ring-rose-500/20" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 sm:text-sm">
            Alertas Abiertas por Umbral de Lluvia ({alerts.length})
          </h2>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
          Avisos zonales abiertos · Sin datos personales (Ley 1581)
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
              className="flex min-h-[56px] flex-col items-start rounded-xl border border-slate-800/90 bg-slate-950/85 p-3 text-left transition hover:border-amber-400/50 hover:bg-slate-900"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-white">
                  {alert.id_zona} · {alert.lluvia_mm} mm/h
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    isRed
                      ? "bg-rose-500/20 text-rose-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  Umbral {alert.umbral_lluvia_mm_h} mm/h
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-200">
                {alert.nombre_zona}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                {alert.recomendacion_publica}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
