import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import type { PublicZoneAggregate } from "../types";

interface ZoneAggregateCardsProps {
  zones: PublicZoneAggregate[];
  allZones?: PublicZoneAggregate[];
  searchQuery: string;
  selectedThreat: string;
  onSearchChange: (value: string) => void;
  onThreatChange: (value: string) => void;
  onSelectInMap: (idZona: string) => void;
}

type SortOrder = "criticas" | "viviendas" | "codigo";

const THREAT_META: Record<
  string,
  { label: string; pill: string; color: string }
> = {
  inundacion: {
    label: "Inundación",
    pill: "bg-sky-50 text-sky-700 border-sky-200",
    color: "#0284C7",
  },
  deslizamiento: {
    label: "Deslizamiento",
    pill: "bg-amber-50 text-amber-800 border-amber-200",
    color: "#F59E0B",
  },
  incendio_forestal: {
    label: "Incendio Vegetal",
    pill: "bg-rose-50 text-rose-700 border-rose-200",
    color: "#EF4444",
  },
};

export function ZoneAggregateCards({
  zones,
  allZones,
  searchQuery,
  selectedThreat,
  onSearchChange,
  onThreatChange,
  onSelectInMap,
}: ZoneAggregateCardsProps) {
  const [sortOrder, setSortOrder] = useState<SortOrder>("criticas");
  const baseZones = allZones ?? zones;

  const stats = useMemo(() => {
    const total = baseZones.length || 14;
    const inundacion = baseZones.filter((z) => z.tipo_amenaza === "inundacion").length;
    const deslizamiento = baseZones.filter((z) => z.tipo_amenaza === "deslizamiento").length;
    const incendio = baseZones.filter((z) => z.tipo_amenaza === "incendio_forestal").length;
    const totalViviendas = baseZones.reduce((a, z) => a + z.total_inmuebles, 0);
    const totalCriticos = baseZones.reduce((a, z) => a + z.conteos_por_nivel.CRITICO, 0);
    return {
      total,
      inundacion,
      deslizamiento,
      incendio,
      totalViviendas,
      totalCriticos,
    };
  }, [baseZones]);

  const topRiskZones = useMemo(() => {
    return [...baseZones]
      .sort((a, b) => {
        const critDiff = b.conteos_por_nivel.CRITICO - a.conteos_por_nivel.CRITICO;
        if (critDiff !== 0) return critDiff;
        return b.conteos_por_nivel.ALTO - a.conteos_por_nivel.ALTO;
      })
      .slice(0, 5);
  }, [baseZones]);

  const sortedZones = useMemo(() => {
    const list = [...zones];
    if (sortOrder === "criticas") {
      return list.sort((a, b) => {
        const diff = b.conteos_por_nivel.CRITICO - a.conteos_por_nivel.CRITICO;
        if (diff !== 0) return diff;
        return b.conteos_por_nivel.ALTO - a.conteos_por_nivel.ALTO;
      });
    }
    if (sortOrder === "viviendas") {
      return list.sort((a, b) => b.total_inmuebles - a.total_inmuebles);
    }
    return list.sort((a, b) => a.id_zona.localeCompare(b.id_zona));
  }, [zones, sortOrder]);

  // Donut SVG math (r = 52, circumference = 2 * pi * 52 ≈ 326.73)
  const r = 52;
  const circ = 2 * Math.PI * r;
  const pctInund = stats.inundacion / stats.total;
  const pctDesliz = stats.deslizamiento / stats.total;
  const pctIncend = stats.incendio / stats.total;

  const lenInund = circ * pctInund;
  const lenDesliz = circ * pctDesliz;
  const lenIncend = circ * pctIncend;

  return (
    <div className="space-y-6">
      {/* Fila superior analítica (2 columnas) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Izquierda: Donut Chart interactivo */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Distribución por Amenaza
              </h2>
              <p className="text-xs text-slate-500">
                Haz clic en un segmento para filtrar la tabla
              </p>
            </div>
            {selectedThreat !== "todas" && (
              <button
                type="button"
                onClick={() => onThreatChange("todas")}
                className="text-xs font-semibold text-[#0284C7] hover:underline"
              >
                Ver todas
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="18"
                />
                <circle
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="18"
                  strokeDasharray={`${lenInund} ${circ - lenInund}`}
                  strokeDashoffset={0}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onClick={() =>
                    onThreatChange(selectedThreat === "inundacion" ? "todas" : "inundacion")
                  }
                />
                <circle
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="18"
                  strokeDasharray={`${lenDesliz} ${circ - lenDesliz}`}
                  strokeDashoffset={-lenInund}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onClick={() =>
                    onThreatChange(selectedThreat === "deslizamiento" ? "todas" : "deslizamiento")
                  }
                />
                <circle
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="18"
                  strokeDasharray={`${lenIncend} ${circ - lenIncend}`}
                  strokeDashoffset={-(lenInund + lenDesliz)}
                  className="cursor-pointer transition-opacity hover:opacity-80"
                  onClick={() =>
                    onThreatChange(
                      selectedThreat === "incendio_forestal" ? "todas" : "incendio_forestal",
                    )
                  }
                />
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-2xl font-bold text-[#0F172A]">
                  {stats.total}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  Zonas
                </span>
              </div>
            </div>

            <div className="w-full space-y-2.5 text-xs">
              {[
                {
                  key: "inundacion",
                  label: "Inundación",
                  count: stats.inundacion,
                  pct: Math.round(pctInund * 100),
                  dot: "bg-[#0284C7]",
                },
                {
                  key: "deslizamiento",
                  label: "Deslizamiento",
                  count: stats.deslizamiento,
                  pct: Math.round(pctDesliz * 100),
                  dot: "bg-[#F59E0B]",
                },
                {
                  key: "incendio_forestal",
                  label: "Incendio Vegetal",
                  count: stats.incendio,
                  pct: Math.round(pctIncend * 100),
                  dot: "bg-[#EF4444]",
                },
              ].map((item) => {
                const active = selectedThreat === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onThreatChange(active ? "todas" : item.key)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 transition ${
                      active ? "bg-slate-100 font-bold" : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                      <span>{item.label}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {item.count} ({item.pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span>
              Mostrando:{" "}
              <strong className="text-slate-700">
                {selectedThreat === "todas"
                  ? `Todas (${stats.total})`
                  : `${THREAT_META[selectedThreat]?.label ?? selectedThreat} (${zones.length})`}
              </strong>
            </span>
            {selectedThreat !== "todas" && (
              <button
                type="button"
                onClick={() => onThreatChange("todas")}
                className="font-semibold text-[#0284C7] hover:underline"
              >
                Limpiar filtro
              </button>
            )}
          </div>
        </div>

        {/* Derecha: Distribución de Riesgo por Zona (Top 5) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                Concentración de Riesgo por Zona
              </h2>
              <p className="text-xs text-slate-500">
                {stats.totalViviendas} viviendas · {stats.totalCriticos} en riesgo crítico (Ley 1581)
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-red-600" /> Crítico
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Alto
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#FACC15]" /> Mod
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Bajo
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {topRiskZones.map((z) => {
              const total = Math.max(1, z.total_inmuebles);
              const wCrit = (z.conteos_por_nivel.CRITICO / total) * 100;
              const wAlto = (z.conteos_por_nivel.ALTO / total) * 100;
              const wMod = (z.conteos_por_nivel.MODERADO / total) * 100;
              const wBajo = (z.conteos_por_nivel.BAJO / total) * 100;
              return (
                <button
                  key={z.id_zona}
                  type="button"
                  onClick={() => onSelectInMap(z.id_zona)}
                  className="block w-full space-y-1 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      <span className="mr-1.5 font-mono text-[11px] text-slate-500">
                        {z.id_zona}
                      </span>
                      {z.nombre_zona}
                    </span>
                    <span className="tabular-nums text-[11px] font-semibold text-slate-600">
                      {z.conteos_por_nivel.CRITICO} crítico · {z.conteos_por_nivel.ALTO} alto ·{" "}
                      {z.total_inmuebles} viv.
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    {wCrit > 0 && (
                      <div style={{ width: `${wCrit}%` }} className="bg-red-600" />
                    )}
                    {wAlto > 0 && (
                      <div style={{ width: `${wAlto}%` }} className="bg-amber-500" />
                    )}
                    {wMod > 0 && (
                      <div style={{ width: `${wMod}%` }} className="bg-[#FACC15]" />
                    )}
                    {wBajo > 0 && (
                      <div style={{ width: `${wBajo}%` }} className="bg-emerald-500" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bloque principal: Tabla Territorial de las 14 Zonas */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {/* Barra superior integrada */}
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "todas", label: `Todas (${stats.total})` },
              { id: "inundacion", label: `Inundación (${stats.inundacion})` },
              { id: "deslizamiento", label: `Deslizamiento (${stats.deslizamiento})` },
              { id: "incendio_forestal", label: `Incendio Vegetal (${stats.incendio})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onThreatChange(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  selectedThreat === tab.id
                    ? "bg-[#0F172A] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar barrio, localidad o ZD-01..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Ordenar zonas"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
            >
              <option value="criticas">Más críticas primero</option>
              <option value="viviendas">Más viviendas</option>
              <option value="codigo">Código A–Z</option>
            </select>
          </div>
        </div>

        {/* Tabla de 5 columnas */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Zona y Sector</th>
                <th className="px-4 py-3">Amenaza</th>
                <th className="px-4 py-3">Estado de Riesgo</th>
                <th className="px-4 py-3 text-right">Viviendas</th>
                <th className="px-4 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sortedZones.map((zone) => {
                const meta = THREAT_META[zone.tipo_amenaza] ?? THREAT_META.inundacion;
                const crit = zone.conteos_por_nivel.CRITICO;
                const alto = zone.conteos_por_nivel.ALTO;
                const total = Math.max(1, zone.total_inmuebles);
                return (
                  <tr key={zone.id_zona} className="transition-colors hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          {zone.id_zona}
                        </span>
                        <span className="font-semibold text-[#0F172A]">
                          {zone.nombre_zona}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {zone.localidad} · {zone.barrios.slice(0, 3).join(", ")}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.pill}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {crit > 0 && (
                          <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                            {crit} Crítico
                          </span>
                        )}
                        {alto > 0 && (
                          <span className="inline-flex rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
                            {alto} Alto
                          </span>
                        )}
                        {crit === 0 && alto === 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            En vigilancia
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F172A]">
                      {zone.total_inmuebles}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectInMap(zone.id_zona)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-[#0F172A] hover:text-white active:scale-95"
                      >
                        <span>Ver en Mapa</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {sortedZones.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                    No se encontraron zonas con los filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
