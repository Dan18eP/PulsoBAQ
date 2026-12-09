import type { RiskLevel } from "../../../components/map/types";
import type { PublicZoneAggregate } from "../types";

interface ZoneAggregateCardsProps {
  zones: readonly PublicZoneAggregate[];
  searchQuery: string;
  selectedThreat: string;
  selectedZonaId: string | null;
  onChangeSearch: (q: string) => void;
  onChangeThreat: (threat: string) => void;
  onSelectZona: (idZona: string) => void;
}

const THREAT_TABS = [
  { id: "todas", label: "Todas (14)" },
  { id: "inundacion", label: "Inundación" },
  { id: "deslizamiento", label: "Deslizamiento" },
  { id: "incendio_forestal", label: "Incendio Vegetal" },
] as const;

const THREAT_BADGE: Record<string, { label: string; classes: string }> = {
  inundacion: {
    label: "Inundación",
    classes: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  deslizamiento: {
    label: "Deslizamiento",
    classes: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  incendio_forestal: {
    label: "Incendio Vegetal",
    classes: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
};

function getDominantZoneSemaphore(counts: Record<RiskLevel, number>): {
  label: string;
  dotColor: string;
  badgeClasses: string;
} {
  if (counts.CRITICO > 0) {
    return {
      label: `${counts.CRITICO} en riesgo crítico`,
      dotColor: "#ef4444",
      badgeClasses: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    };
  }
  if (counts.ALTO > 0) {
    return {
      label: `${counts.ALTO} en riesgo alto`,
      dotColor: "#f97316",
      badgeClasses: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    };
  }
  return {
    label: "Vigilancia preventiva",
    dotColor: "#eab308",
    badgeClasses: "bg-yellow-500/15 text-yellow-200 border-yellow-500/30",
  };
}

export function ZoneAggregateCards({
  zones,
  searchQuery,
  selectedThreat,
  selectedZonaId,
  onChangeSearch,
  onChangeThreat,
  onSelectZona,
}: ZoneAggregateCardsProps) {
  return (
    <section id="seccion-zonas" className="space-y-3.5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div>
          <h2 className="text-base font-bold text-white">
            Riesgo Agregado por Zona y Barrio
          </h2>
          <p className="text-xs text-slate-400">
            Consulta pública anonimizada (Ley 1581): conteos zonales sin exponer
            hogares ni predios individuales.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="buscar-barrio-zona" className="sr-only">
            Buscar por barrio, localidad o código de zona
          </label>
          <input
            id="buscar-barrio-zona"
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Buscar barrio o zona (ej. San Isidro, ZD-01)..."
            className="min-h-[44px] w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 transition focus:border-emerald-400"
          />
        </div>
      </div>

      {/* Filtros táctiles >=44px por tipo de amenaza */}
      <div
        role="tablist"
        aria-label="Filtrar zonas por tipo de amenaza"
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {THREAT_TABS.map((tab) => {
          const active = selectedThreat === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeThreat(tab.id)}
              className={`min-h-[44px] shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-emerald-500 text-slate-950 shadow"
                  : "border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {zones.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
          No se encontraron zonas ni barrios para el filtro seleccionado.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {zones.map((zone) => {
            const isSelected = selectedZonaId === zone.id_zona;
            const threatInfo = THREAT_BADGE[zone.tipo_amenaza] ?? {
              label: zone.tipo_amenaza,
              classes: "bg-slate-800 text-slate-300 border-slate-700",
            };
            const sem = getDominantZoneSemaphore(zone.conteos_por_nivel);

            return (
              <button
                key={zone.id_zona}
                type="button"
                onClick={() => onSelectZona(zone.id_zona)}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                  isSelected
                    ? "border-emerald-400 bg-emerald-500/10 ring-1 ring-emerald-400/50"
                    : "border-slate-800 bg-slate-900/80 hover:border-slate-700 hover:bg-slate-900"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="rounded-lg bg-slate-950 px-2 py-1 font-mono text-xs font-bold text-white">
                    {zone.id_zona}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${threatInfo.classes}`}
                  >
                    {threatInfo.label}
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-bold text-white">
                  {zone.nombre_zona}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {zone.localidad} · Barrios: {zone.barrios.join(", ")}
                </p>

                <div className="mt-3 flex w-full items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sem.badgeClasses}`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: sem.dotColor }}
                    />
                    {sem.label}
                  </span>
                  <span className="text-[11px] font-medium text-slate-300">
                    {zone.total_inmuebles} viviendas
                  </span>
                </div>

                {/* Distribución agregada por nivel */}
                <div className="mt-2.5 grid w-full grid-cols-4 gap-1 text-center text-[10px]">
                  <div className="rounded-lg bg-rose-500/10 py-1 text-rose-300">
                    <span className="block font-bold">
                      {zone.conteos_por_nivel.CRITICO}
                    </span>
                    Crítico
                  </div>
                  <div className="rounded-lg bg-orange-500/10 py-1 text-orange-300">
                    <span className="block font-bold">
                      {zone.conteos_por_nivel.ALTO}
                    </span>
                    Alto
                  </div>
                  <div className="rounded-lg bg-yellow-500/10 py-1 text-yellow-200">
                    <span className="block font-bold">
                      {zone.conteos_por_nivel.MODERADO}
                    </span>
                    Mod.
                  </div>
                  <div className="rounded-lg bg-emerald-500/10 py-1 text-emerald-300">
                    <span className="block font-bold">
                      {zone.conteos_por_nivel.BAJO}
                    </span>
                    Bajo
                  </div>
                </div>

                {zone.umbral_lluvia_mm_h !== null && (
                  <p className="mt-2 text-[10px] text-sky-300">
                    Umbral de alerta por lluvia:{" "}
                    <strong>{zone.umbral_lluvia_mm_h} mm/h</strong>
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
