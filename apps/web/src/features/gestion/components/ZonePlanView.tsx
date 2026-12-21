import { useState } from "react";
import { formatCopCurrency } from "../planApi";
import type { ZonePreventionPlan } from "../planTypes";
import { formatThreatLabel, getMeasureBadgeClasses } from "../types";

interface ZonePlanViewProps {
  zones: ZonePreventionPlan[];
  selectedZoneId: string | null;
  simulatedActiveZones: Set<string>;
  onSelectZone: (zone: ZonePreventionPlan) => void;
  onSimulateSingleZone: (idZona: string) => void;
  onFilterInmueblesByZone: (idZona: string) => void;
}

const actionClass = "min-h-8 rounded-lg border px-2.5 text-xs font-semibold";

export function ZonePlanView({
  zones,
  selectedZoneId,
  simulatedActiveZones,
  onSelectZone,
  onSimulateSingleZone,
  onFilterInmueblesByZone,
}: ZonePlanViewProps) {
  const [showAllZones, setShowAllZones] = useState(false);
  const orderedZones = [...zones].sort((a, b) => a.orden_intervencion - b.orden_intervencion);
  const visibleZones = showAllZones ? orderedZones : orderedZones.slice(0, 6);

  return (
    <section aria-labelledby="zone-plan-title" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 id="zone-plan-title" className="text-base font-bold">Plan de prevención por zona</h2>
          <p className="mt-0.5 text-xs text-slate-600">Orden de intervención y medidas recomendadas</p>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">{zones.length} zonas</span>
      </header>

      <div id="gestion-priority-zones" className="divide-y divide-slate-200">
        {visibleZones.map((zone) => (
          <article key={zone.id_zona} className={`px-4 py-3 ${zone.id_zona === selectedZoneId ? "bg-emerald-50/70" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold">
                  <span className="tabular-nums text-slate-500">#{zone.orden_intervencion}</span>
                  {zone.id_zona} · {zone.nombre_zona}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {formatThreatLabel(zone.tipo_amenaza)}
                  </span>
                </h3>
                <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-700">
                  <strong className="text-red-800">{zone.inmuebles_criticos_antes} críticos</strong>
                  <strong className="text-orange-800">{zone.inmuebles_altos_antes} altos</strong>
                  <span>Mitigar {formatCopCurrency(zone.costo_mitigar_cop)}</span>
                  <span>Reubicar {formatCopCurrency(zone.costo_reubicar_cop)}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-label={`Simular ${zone.id_zona}`}
                  onClick={() => {
                    onSelectZone(zone);
                    onSimulateSingleZone(zone.id_zona);
                  }}
                  className={`${actionClass} border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100`}
                >
                  Simular
                </button>
                <button
                  type="button"
                  aria-label={`Ver predios de ${zone.id_zona}`}
                  onClick={() => onFilterInmueblesByZone(zone.id_zona)}
                  className={`${actionClass} border-slate-200 bg-white text-slate-800 hover:bg-slate-100`}
                >
                  Ver predios
                </button>
              </div>
            </div>

            <details
              open={zone.orden_intervencion === 1}
              className="group mt-1.5 text-xs"
            >
              <summary className="w-fit cursor-pointer rounded text-xs font-semibold text-slate-600 hover:text-slate-900">
                <span className="group-open:hidden">Ver detalle</span>
                <span className="hidden group-open:inline">Ocultar detalle</span>
              </summary>
              <div className="mt-2 space-y-1 border-l-2 border-slate-200 pl-3 text-slate-700">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 font-semibold ${getMeasureBadgeClasses(zone.medida_principal)}`}>
                    {zone.medida_principal}
                  </span>
                  <span>Críticos tras el plan: <strong>{zone.inmuebles_criticos_despues}</strong></span>
                  {simulatedActiveZones.has(zone.id_zona) && <span className="text-emerald-800">En simulación</span>}
                </p>
                <p>
                  {zone.k_anonimato_critico_suprimido || zone.personas_vulnerables_critico_antes == null
                    ? "Dato protegido por privacidad (< 3 personas · Ley 1581)"
                    : `${zone.personas_vulnerables_critico_antes} personas vulnerables en riesgo crítico`}
                </p>
                {zone.porque_explicable[0] && <p>{zone.porque_explicable[0]}</p>}
                <button type="button" onClick={() => onSelectZone(zone)} className="font-semibold text-slate-700 underline underline-offset-2">
                  Ver síntesis y costos de la zona
                </button>
              </div>
            </details>
          </article>
        ))}
      </div>
      {orderedZones.length > 6 && (
        <div className="border-t border-slate-200/80 px-4 py-3">
          <button
            type="button"
            aria-expanded={showAllZones}
            aria-controls="gestion-priority-zones"
            onClick={() => setShowAllZones((visible) => !visible)}
            className={`${actionClass} border-slate-200/80 bg-white text-slate-800 hover:bg-slate-50`}
          >
            {showAllZones ? "Mostrar solo las 6 prioritarias" : `Mostrar todas las zonas (${orderedZones.length})`}
          </button>
        </div>
      )}
    </section>
  );
}
