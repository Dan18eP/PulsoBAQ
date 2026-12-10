import { useCallback, useEffect, useMemo, useState } from "react";
import { PulsoIcon, type PulsoIconName } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import {
  threatVisual,
  type BadgeTone,
} from "../../components/ui/iconBadgeTokens.ts";
import {
  fetchCompromisedZones,
  type CompromiseLevel,
  type CompromisedZonesResponse,
} from "./prediccionApi.ts";

interface PrediccionPageProps {
  onNavigate: (to: string) => void;
}

const LEVEL_STYLES: Record<
  CompromiseLevel,
  { pill: string; bar: string; label: string }
> = {
  CRITICO: {
    pill: "border-red-200 bg-red-100 text-red-800",
    bar: "bg-red-500",
    label: "Crítico",
  },
  ALTO: {
    pill: "border-amber-200 bg-amber-100 text-amber-800",
    bar: "bg-amber-500",
    label: "Alto",
  },
  MODERADO: {
    pill: "border-yellow-200 bg-yellow-100 text-navy-700",
    bar: "bg-yellow-400",
    label: "Moderado",
  },
  BAJO: {
    pill: "border-green-200 bg-green-100 text-green-800",
    bar: "bg-green-500",
    label: "Bajo",
  },
};

function resolveThreatMeta(tipo: string): {
  icon: PulsoIconName;
  tone: BadgeTone;
  label: string;
} {
  if (tipo === "incendio") {
    return { icon: "flame", tone: "red", label: "Incendio" };
  }
  return threatVisual(tipo);
}

function formatHourLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function PrediccionPage({ onNavigate }: PrediccionPageProps) {
  const [data, setData] = useState<CompromisedZonesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [threatFilter, setThreatFilter] = useState<string>("todas");
  const [levelFilter, setLevelFilter] = useState<string>("todos");

  const loadPrediction = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchCompromisedZones();
      setData(res);
    } catch (err) {
      setData(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el servicio de predicción de zonas comprometidas.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPrediction();
  }, [loadPrediction]);

  const queryNorm = searchText.trim().toLowerCase();

  const filteredZones = useMemo(() => {
    if (!data) return [];
    return data.zones.filter((z) => {
      if (threatFilter !== "todas") {
        const zThreat = z.tipo_amenaza.toLowerCase();
        if (threatFilter === "incendio") {
          if (!zThreat.includes("incendio")) return false;
        } else if (zThreat !== threatFilter) {
          return false;
        }
      }
      if (levelFilter !== "todos" && z.level !== levelFilter) {
        return false;
      }
      if (!queryNorm) return true;
      return (
        z.id_zona.toLowerCase().includes(queryNorm) ||
        z.nombre_zona.toLowerCase().includes(queryNorm) ||
        z.localidad.toLowerCase().includes(queryNorm) ||
        z.barrios.some((b) => b.toLowerCase().includes(queryNorm)) ||
        z.factors.some((f) => f.toLowerCase().includes(queryNorm))
      );
    });
  }, [data, threatFilter, levelFilter, queryNorm]);

  const filteredBarrios = useMemo(() => {
    if (!data) return [];
    return data.barrios.filter((b) => {
      if (threatFilter !== "todas" && b.tipo_amenaza) {
        const bThreat = b.tipo_amenaza.toLowerCase();
        if (threatFilter === "incendio") {
          if (!bThreat.includes("incendio")) return false;
        } else if (bThreat !== threatFilter) {
          return false;
        }
      }
      if (levelFilter !== "todos" && b.level !== levelFilter) {
        return false;
      }
      if (!queryNorm) return true;
      return (
        b.barrio.toLowerCase().includes(queryNorm) ||
        b.localidad.toLowerCase().includes(queryNorm) ||
        b.id_zona.toLowerCase().includes(queryNorm) ||
        b.factors.some((f) => f.toLowerCase().includes(queryNorm))
      );
    });
  }, [data, threatFilter, levelFilter, queryNorm]);

  const maxHourlyRain = useMemo(() => {
    if (!data?.weather?.hourly.length) return 1;
    return Math.max(
      1,
      ...data.weather.hourly.map((h) => h.precipitation_mm),
    );
  }, [data]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Banner Navy MIV Alcaldía con franja tricolor */}
      <section className="relative overflow-hidden rounded-2xl bg-navy-600 p-5 text-white shadow-sm sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 h-3 w-1/3 bg-green-500"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-0 h-1.5 w-1/6 bg-yellow-400"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <PulsoIconBadge
              icon="activity"
              tone="yellow"
              variant="solid"
              size="lg"
              className="hidden sm:inline-flex"
            />
            <div>
              <span
                className="mb-3 flex h-1.5 w-20 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <span className="flex-1 bg-red-500" />
                <span className="flex-1 bg-yellow-400" />
                <span className="flex-1 bg-green-500" />
              </span>
              <h1 className="font-display text-2xl font-bold sm:text-3xl">
                Predicción Territorial de Zonas Comprometidas
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy-100 sm:text-sm">
                Priorización dinámica en tiempo real integrando pronóstico de
                lluvia a 6 horas (Open-Meteo), estaciones de bomberos (MiCiudad)
                y puntos de encuentro comunitarios (datos.gov.co).
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadPrediction()}
              disabled={loading}
              className="btn-pulso border border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <PulsoIcon name="activity" className="h-4 w-4 text-yellow-400" />
              {loading ? "Actualizando..." : "Actualizar Lectura"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/consulta")}
              className="btn-pulso bg-yellow-400 text-navy-700 hover:bg-yellow-300"
            >
              <PulsoIcon name="mapPin" className="h-4 w-4" />
              Ir al Mapa Público
            </button>
          </div>
        </div>
      </section>

      {loading && !data && (
        <section
          role="status"
          className="card-alcaldia flex items-center gap-3 text-xs font-medium text-ink-soft"
        >
          <PulsoIcon name="clock" className="h-4 w-4 text-navy-600" />
          <span>
            Consultando pronóstico Open-Meteo 6h y puntaje de compromiso por
            zona y barrio...
          </span>
        </section>
      )}

      {errorMsg && (
        <section
          role="alert"
          className="card-alcaldia border-red-200 bg-red-50 space-y-3"
        >
          <div className="flex items-start gap-3">
            <PulsoIconBadge
              icon="alertTriangle"
              tone="red"
              variant="solid"
              size="md"
            />
            <div>
              <h2 className="font-display text-base font-bold text-red-800">
                Servicio de predicción no disponible
              </h2>
              <p className="mt-0.5 text-xs text-red-700">{errorMsg}</p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={() => void loadPrediction()}
              className="btn-pulso btn-pulso-primary"
            >
              Reintentar consulta
            </button>
          </div>
        </section>
      )}

      {data && (
        <>
          {/* 4 KPI Cards */}
          <section className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card-alcaldia flex items-start justify-between gap-3 p-4">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-navy-600 sm:text-3xl">
                  {data.summary.total_zones}
                </p>
                <p className="mt-0.5 text-xs font-bold text-navy-600">
                  Zonas Evaluadas
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">
                  Ranking territorial activo
                </p>
              </div>
              <PulsoIconBadge
                icon="layers"
                tone="navy"
                variant="solid"
                size="md"
              />
            </div>

            <div className="card-alcaldia flex items-start justify-between gap-3 p-4">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-red-600 sm:text-3xl">
                  {data.summary.critical_or_high_zones}
                </p>
                <p className="mt-0.5 text-xs font-bold text-navy-600">
                  Críticas o Altas
                </p>
                <p className="mt-0.5 text-[11px] text-red-700">
                  Prioridad de monitoreo preventivo
                </p>
              </div>
              <PulsoIconBadge
                icon="alertTriangle"
                tone="red"
                variant="solid"
                size="md"
              />
            </div>

            <div className="card-alcaldia flex items-start justify-between gap-3 p-4">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-sky-700 sm:text-3xl">
                  {data.weather && data.weather.status === "ok"
                    ? `${data.weather.max_precipitation_mm_h.toFixed(1)} mm`
                    : "N/D"}
                </p>
                <p className="mt-0.5 text-xs font-bold text-navy-600">
                  Lluvia Proyectada 6h
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">
                  {data.weather && data.weather.status === "ok"
                    ? data.weather.max_probability_pct != null
                      ? `Prob. máx ${Math.round(data.weather.max_probability_pct)}% · Open-Meteo`
                      : `Acum. ${data.weather.total_precipitation_6h_mm.toFixed(1)} mm · Open-Meteo`
                    : "Open-Meteo sin lectura"}
                </p>
              </div>
              <PulsoIconBadge
                icon="droplets"
                tone="sky"
                variant="solid"
                size="md"
              />
            </div>

            <div className="card-alcaldia flex items-start justify-between gap-3 p-4">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-green-700 sm:text-3xl">
                  {data.summary.total_barrios}
                </p>
                <p className="mt-0.5 text-xs font-bold text-navy-600">
                  Barrios Rankeados
                </p>
                <p className="mt-0.5 text-[11px] text-green-700">
                  {data.summary.planes_comunitarios_count} puntos comunitarios
                </p>
              </div>
              <PulsoIconBadge
                icon="users"
                tone="green"
                variant="solid"
                size="md"
              />
            </div>
          </section>

          {/* Tarjeta de Proyección de Lluvia 6h Open-Meteo */}
          <section className="card-alcaldia space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <PulsoIconBadge
                  icon="droplets"
                  tone="sky"
                  variant="solid"
                  size="md"
                />
                <div>
                  <h2 className="font-display text-base font-bold text-navy-600">
                    Proyección Pluviométrica Próximas 6 Horas (Open-Meteo)
                  </h2>
                  <p className="text-xs text-ink-soft">
                    Barranquilla · Ventana horaria usada para ponderar el riesgo
                    de arroyos e inestabilidad de ladera.
                  </p>
                </div>
              </div>
              {data.weather?.updated_at && (
                <span className="badge-clean bg-sky-50 text-sky-700">
                  Actualizado:{" "}
                  {new Date(data.weather.updated_at).toLocaleString("es-CO")}
                </span>
              )}
            </div>

            {!data.weather || data.weather.status === "unavailable" ? (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
              >
                {data.weather?.error ??
                  "El pronóstico horario de Open-Meteo no estuvo disponible en esta consulta; el puntaje refleja factores territoriales e incidentes reales."}
              </div>
            ) : data.weather.hourly.length === 0 ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                    Pico de Precipitación (6h)
                  </span>
                  <strong className="mt-0.5 block text-base text-sky-700 tabular-nums">
                    {data.weather.max_precipitation_mm_h.toFixed(1)} mm/h
                  </strong>
                </div>
                <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                    Probabilidad Máxima (6h)
                  </span>
                  <strong className="mt-0.5 block text-base text-navy-600 tabular-nums">
                    {data.weather.max_probability_pct != null
                      ? `${Math.round(data.weather.max_probability_pct)}%`
                      : "N/D"}
                  </strong>
                </div>
                <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                    Fuente Meteorológica
                  </span>
                  <strong className="mt-0.5 block text-navy-600">
                    {data.weather.source} · Horizonte {data.weather.horizon_hours}h
                  </strong>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {data.weather.hourly.slice(0, 6).map((hour) => {
                  const pct = Math.min(
                    100,
                    Math.round((hour.precipitation_mm / maxHourlyRain) * 100),
                  );
                  return (
                    <div
                      key={hour.time}
                      className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-navy-600">
                        <span>{formatHourLabel(hour.time)}</span>
                        <span className="tabular-nums text-sky-700">
                          {hour.precipitation_mm.toFixed(1)} mm
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
                        <div
                          className="animate-bar h-full rounded-full bg-sky-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {hour.precipitation_probability != null && (
                        <span className="mt-1.5 block text-[10px] text-ink-soft">
                          Prob. {Math.round(hour.precipitation_probability)}%
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Controles de Filtro */}
          <section className="card-alcaldia space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block text-xs font-semibold text-navy-600">
                Buscar zona, barrio o factor
                <div className="relative mt-1">
                  <PulsoIcon
                    name="search"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Ej. San Isidro, ZD-01, arroyo..."
                    className="min-h-[40px] w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-xs text-navy-600"
                  />
                </div>
              </label>

              <label className="block text-xs font-semibold text-navy-600">
                Filtrar por amenaza
                <select
                  value={threatFilter}
                  onChange={(e) => setThreatFilter(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
                >
                  <option value="todas">Todas las amenazas</option>
                  <option value="inundacion">Inundación</option>
                  <option value="deslizamiento">Deslizamiento</option>
                  <option value="incendio">Incendio</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-navy-600">
                Filtrar por nivel de compromiso
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
                >
                  <option value="todos">Todos los niveles</option>
                  <option value="CRITICO">Crítico</option>
                  <option value="ALTO">Alto</option>
                  <option value="MODERADO">Moderado</option>
                  <option value="BAJO">Bajo</option>
                </select>
              </label>
            </div>
          </section>

          {/* Zonas Rankeadas */}
          <section className="space-y-3" aria-labelledby="zonas-comprometidas-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="zonas-comprometidas-title"
                className="font-display text-lg font-bold text-navy-600"
              >
                Zonas Rankeadas por Índice de Compromiso ({filteredZones.length})
              </h2>
              <span className="badge-clean bg-navy-50 text-navy-600">
                Escala 0 - 100
              </span>
            </div>

            {filteredZones.length === 0 ? (
              <div className="card-alcaldia text-xs text-ink-soft">
                Ninguna zona coincide con los filtros seleccionados.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredZones.map((zone) => {
                  const levelStyle = LEVEL_STYLES[zone.level];
                  const tMeta = resolveThreatMeta(zone.tipo_amenaza);
                  return (
                    <article key={zone.id_zona} className="card-alcaldia space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <PulsoIconBadge
                            icon={tMeta.icon}
                            tone={tMeta.tone}
                            variant="solid"
                            size="sm"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-navy-600">
                                {zone.id_zona}
                              </span>
                              <span className="badge-clean bg-navy-50 text-navy-600">
                                {tMeta.label}
                              </span>
                            </div>
                            <h3 className="font-display text-sm font-bold text-navy-600">
                              {zone.nombre_zona}
                            </h3>
                            <p className="text-[11px] text-ink-soft">
                              {zone.localidad}
                              {zone.barrios.length > 0
                                ? ` · ${zone.barrios.join(", ")}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${levelStyle.pill}`}
                        >
                          {levelStyle.label} ({zone.compromise_score}/100)
                        </span>
                      </div>

                      {/* Barra de puntaje */}
                      <div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-navy-100">
                          <div
                            className={`animate-bar h-full rounded-full ${levelStyle.bar}`}
                            style={{ width: `${zone.compromise_score}%` }}
                          />
                        </div>
                      </div>

                      {/* Factores */}
                      {zone.factors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {zone.factors.map((factor) => (
                            <span
                              key={factor}
                              className="badge-clean bg-[#f8f9fa] text-navy-600 ring-1 ring-navy-100"
                            >
                              {factor}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bomberos + Planes comunitarios */}
                      <div className="grid gap-2 text-xs sm:grid-cols-2">
                        <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-2.5">
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                            Bomberos Más Cercano (MiCiudad)
                          </span>
                          <strong className="mt-0.5 block text-navy-600">
                            {zone.nearest_fire_station
                              ? `${zone.nearest_fire_station.nombre} · ${zone.nearest_fire_station.distancia_km.toFixed(2)} km`
                              : "Sin estación calculada"}
                          </strong>
                        </div>

                        <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-2.5">
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                            Puntos de Encuentro (datos.gov.co)
                          </span>
                          {zone.planes_comunitarios.length > 0 ? (
                            <ul className="mt-0.5 space-y-1 text-[11px] text-navy-600">
                              {zone.planes_comunitarios.slice(0, 2).map((p, idx) => (
                                <li key={`${p.barrio}-${idx}`}>
                                  <strong>{p.barrio}:</strong>{" "}
                                  {p.puntos_de_encuentro}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="mt-0.5 block text-[11px] text-ink-soft">
                              Sin punto registrado para esta zona en planes
                              comunitarios.
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Barrios Priorizados */}
          <section className="space-y-3" aria-labelledby="barrios-comprometidos-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="barrios-comprometidos-title"
                className="font-display text-lg font-bold text-navy-600"
              >
                Barrios Priorizados y Puntos de Encuentro ({filteredBarrios.length})
              </h2>
            </div>

            {filteredBarrios.length === 0 ? (
              <div className="card-alcaldia text-xs text-ink-soft">
                No hay barrios que coincidan con el filtro aplicado.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {filteredBarrios.map((b) => {
                  const levelStyle = LEVEL_STYLES[b.level];
                  return (
                    <article
                      key={`${b.id_zona}-${b.barrio}`}
                      className="card-alcaldia space-y-2.5 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-sm font-bold text-navy-600">
                            {b.barrio}
                          </h3>
                          <p className="text-[11px] text-ink-soft">
                            {b.localidad} · Zona {b.id_zona}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${levelStyle.pill}`}
                        >
                          {levelStyle.label} ({b.compromise_score})
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                        <div
                          className={`animate-bar h-full rounded-full ${levelStyle.bar}`}
                          style={{ width: `${b.compromise_score}%` }}
                        />
                      </div>

                      {b.factors.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {b.factors.map((f) => (
                            <span
                              key={f}
                              className="badge-clean bg-[#f8f9fa] text-[10px] text-navy-600 ring-1 ring-navy-100"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      )}

                      {b.nearest_fire_station && (
                        <p className="text-[11px] text-ink-soft">
                          <strong className="text-navy-600">Bomberos:</strong>{" "}
                          {b.nearest_fire_station.nombre} (
                          {b.nearest_fire_station.distancia_km.toFixed(2)} km)
                        </p>
                      )}

                      {b.planes_comunitarios.length > 0 && (
                        <div className="rounded-lg border border-green-100 bg-green-50/70 p-2 text-[11px] text-green-900">
                          <strong className="block">
                            Punto de encuentro (datos.gov.co):
                          </strong>
                          <span>
                            {b.planes_comunitarios[0]?.puntos_de_encuentro}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Pie metodológico y fuentes abiertas */}
          <footer className="card-alcaldia space-y-2 bg-[#f8f9fa] text-xs text-ink-soft">
            <div className="flex items-center gap-2 font-bold text-navy-600">
              <PulsoIcon name="shieldCheck" className="h-4 w-4 text-green-600" />
              <span>Metodología y Fuentes de Datos Abiertos</span>
            </div>
            <p>
              {data.methodology ??
                "El índice de compromiso territorial combina susceptibilidad zonal (Ley 1523), pronóstico de precipitación de las próximas 6 horas de Open-Meteo, reportes ciudadanos/vigías recientes y distancia a estaciones del Cuerpo de Bomberos de Barranquilla."}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                datos.gov.co (Planes Comunitarios de Riesgo)
              </span>
              <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                MiCiudad Barranquilla (Bomberos y Arroyos)
              </span>
              <span className="badge-clean bg-white text-navy-600 ring-1 ring-navy-100">
                Open-Meteo (Pronóstico horario 6h)
              </span>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
