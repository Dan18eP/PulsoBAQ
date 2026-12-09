import type { OpenDataLayerOption } from "../types";

export interface OpenDataLayerToggleProps {
  enabled: boolean;
  onToggle: (nextEnabled: boolean) => void;
  layers: OpenDataLayerOption[];
  onToggleSubLayer?: (layerId: string) => void;
}

export function OpenDataLayerToggle({
  enabled,
  onToggle,
  layers,
  onToggleSubLayer,
}: OpenDataLayerToggleProps) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Contexto Territorial Abierto
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
              Aislado del sample (910)
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Superpone capas de MiCiudad / datos.gov.co (`data/open_data/`) sin
            alterar KPIs ni el CSV oficial.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Activar capas de datos abiertos"
          onClick={() => onToggle(!enabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-400 ${
            enabled
              ? "border-sky-400/60 bg-sky-500/30"
              : "border-slate-700 bg-slate-800"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
              enabled
                ? "translate-x-6 bg-sky-300"
                : "translate-x-1 bg-slate-400"
            }`}
          />
        </button>
      </div>

      {enabled && (
        <div className="mt-3 border-t border-slate-800 pt-2.5">
          <div className="flex flex-wrap gap-2">
            {layers.map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={() => onToggleSubLayer?.(layer.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                  layer.enabled
                    ? "border-sky-500/50 bg-sky-500/15 text-sky-200"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    layer.enabled ? "bg-sky-400" : "bg-slate-600"
                  }`}
                />
                <span className="font-medium">{layer.label}</span>
                <span className="text-[10px] text-slate-400">
                  ({layer.recordsHint})
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Fuentes citadas: Alcaldía de Barranquilla (`miciudad`) y Portal
            Nacional de Datos Abiertos (`datos.gov.co`).
          </p>
        </div>
      )}
    </div>
  );
}
