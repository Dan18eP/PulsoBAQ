import type { RiskLevel } from "../../../components/map/types";
import { PulsoIcon } from "../../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../../components/ui/PulsoIconBadge";
import { threatVisual } from "../../../components/ui/iconBadgeTokens.ts";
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
  { id: "inundacion", label: "Inundación (7)" },
  { id: "deslizamiento", label: "Deslizamiento (5)" },
  { id: "incendio_forestal", label: "Incendio Vegetal (2)" },
] as const;

const THREAT_BADGE: Record<string, { label: string; classes: string }> = {
  inundacion: {
    label: "Inundación",
    classes: "bg-sky-50 text-sky-700",
  },
  deslizamiento: {
    label: "Deslizamiento",
    classes: "bg-amber-50 text-amber-700",
  },
  incendio_forestal: {
    label: "Incendio Vegetal",
    classes: "bg-red-50 text-red-700",
  },
};

function getDominantZoneSemaphore(counts: Record<RiskLevel, number>): {
  label: string;
  dotColor: string;
  badgeClasses: string;
} {
  if (counts.CRITICO > 0) {
    return {
      label: `${counts.CRITICO} crítico`,
      dotColor: "#ef4444",
      badgeClasses: "bg-red-50 text-red-700",
    };
  }
  if (counts.ALTO > 0) {
    return {
      label: `${counts.ALTO} alto`,
      dotColor: "#f97316",
      badgeClasses: "bg-orange-50 text-orange-700",
    };
  }
  return {
    label: "Vigilancia",
    dotColor: "#279b48",
    badgeClasses: "bg-green-50 text-green-700",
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
    <section id="seccion-zonas" className="animate-gentle-enter space-y-4">
      <div className="card-alcaldia flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="badge-clean bg-green-50 text-green-700">
            Ley 1581 · Agregados Territoriales
          </span>
          <h2 className="mt-1 font-display text-lg font-bold text-navy-600">
            Zonas y Barrios Monitoreados
          </h2>
          <p className="text-xs text-ink-soft">
            Conteos zonales anonimizados sin exponer datos personales ni predios
            individuales.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-navy-400">
            <PulsoIcon name="search" className="h-4 w-4" />
          </span>
          <input
            type="search"
            aria-label="Buscar barrio o zona"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Buscar barrio o zona (San Isidro, ZD-01)..."
            className="min-h-[44px] w-full rounded-xl border border-navy-200 bg-[#f8f9fa] py-2 pl-9 pr-3 text-xs text-navy-600 placeholder-ink-muted transition focus:border-green-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <md-chip-set aria-label="Filtrar zonas por amenaza">
        {THREAT_TABS.map((tab) => (
          <md-filter-chip
            key={tab.id}
            label={tab.label}
            selected={selectedThreat === tab.id || undefined}
            onClick={() => onChangeThreat(tab.id)}
          />
        ))}
      </md-chip-set>

      {zones.length === 0 ? (
        <div className="card-alcaldia text-center text-xs text-ink-soft">
          No se encontraron zonas ni barrios para el filtro seleccionado.
        </div>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {zones.map((zone) => {
            const isSelected = selectedZonaId === zone.id_zona;
            const threatInfo = THREAT_BADGE[zone.tipo_amenaza] ?? {
              label: zone.tipo_amenaza,
              classes: "bg-navy-50 text-navy-600",
            };
            const sem = getDominantZoneSemaphore(zone.conteos_por_nivel);
            const visual = threatVisual(zone.tipo_amenaza);
            const total = zone.total_inmuebles || 1;
            const dist = [
              { k: "c", n: zone.conteos_por_nivel.CRITICO, c: "bg-red-500" },
              { k: "a", n: zone.conteos_por_nivel.ALTO, c: "bg-orange-500" },
              { k: "m", n: zone.conteos_por_nivel.MODERADO, c: "bg-yellow-400" },
              { k: "b", n: zone.conteos_por_nivel.BAJO, c: "bg-green-500" },
            ];

            return (
              <div
                key={zone.id_zona}
                className={`card-alcaldia group flex flex-col justify-between p-4 hover:-translate-y-0.5 ${
                  isSelected
                    ? "border-green-500 ring-2 ring-green-200"
                    : "hover:border-navy-200"
                }`}
              >
                <div>
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="rounded-lg border border-navy-200 bg-navy-50 px-2.5 py-0.5 font-mono text-xs font-bold text-navy-600">
                      {zone.id_zona}
                    </span>
                    <span className={`badge-clean text-[11px] ${threatInfo.classes}`}>
                      {threatInfo.label}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-start gap-3">
                    <PulsoIconBadge icon={visual.icon} tone={visual.tone} variant="solid" size="md" />
                    <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-navy-600">
                    {zone.nombre_zona}
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {zone.localidad} · {zone.barrios.join(", ")}
                  </p>
                    </div>
                  </div>
                  <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-navy-50" aria-hidden="true">
                    {dist.map((d) =>
                      d.n > 0 ? (
                        <span
                          key={d.k}
                          className={`animate-bar h-full ${d.c}`}
                          style={{ width: `${(d.n / total) * 100}%` }}
                        />
                      ) : null,
                    )}
                  </div>
                </div>

                <div className="mt-3 space-y-2.5 border-t border-navy-50 pt-3">
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className={`badge-clean text-[11px] ${sem.badgeClasses}`}>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: sem.dotColor }}
                      />
                      {sem.label}
                    </span>
                    <span className="text-xs font-semibold text-navy-600">
                      {zone.total_inmuebles} viviendas
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectZona(zone.id_zona)}
                    className="btn-pulso group/cta w-full bg-[#142334] text-white shadow-sm hover:bg-[#1e344d]"
                  >
                    <PulsoIcon name="mapPin" className="h-4 w-4 text-yellow-400" />
                    <span>Ver en Mapa 2.5D</span>
                    <PulsoIcon name="arrowRight" className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-1" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
