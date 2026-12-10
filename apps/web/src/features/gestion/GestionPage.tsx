import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isAuthError, apiFetch } from "../../lib/api";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
import { CostComparisonCard } from "./components/CostComparisonCard";
import { EmergencyTriagePanel } from "./components/EmergencyTriagePanel";
import { InmuebleDetailSheet } from "./components/InmuebleDetailSheet";
import { InmueblesList } from "./components/InmueblesList";
import { Map25D } from "./components/Map25D";
import { OpenDataLayerToggle } from "./components/OpenDataLayerToggle";
import { QvacZoneBriefCard } from "./components/QvacZoneBriefCard";
import { RainAlertsConsole } from "./components/RainAlertsConsole";
import { RiskSimulatorPanel } from "./components/RiskSimulatorPanel";
import { VulnerableKpisBar } from "./components/VulnerableKpisBar";
import { ZonePlanView } from "./components/ZonePlanView";
import {
  applySimulationToInmuebles,
  deriveBaselineKpisFromInmuebles,
  fetchRainThresholdAlerts,
  fetchZonesPreventionPlan,
  simulatePreventionPlan,
  VERIFIED_14_ZONE_PLANS,
  VERIFIED_RAIN_THRESHOLD_ALERTS,
} from "./planApi";
import type {
  MitigationSimulationResult,
  RainThresholdEvent,
  SimulationMode,
  ZonePreventionPlan,
} from "./planTypes";
import {
  downloadOfficialPrioritizationCsv,
  matchesInmuebleFilters,
  fetchAllMapInmuebles,
  fetchInmuebleDetail,
  fetchPrioritizedInmuebles,
  fetchQualityAuditReport,
  VERIFIED_ETL_QUALITY_REPORT,
  type DataQualityReportDto,
  type GestionFiltersState,
  type InmuebleDetalleDto,
  type InmueblePriorizadoDto,
  type OpenDataLayerOption,
} from "./types";

import { GestionVigias } from "../vigia/GestionVigias";
import { vigiaApi } from "../vigia/vigiaApi";

type GestionTab = "mapa_predios" | "plan_simulador" | "lluvia_alertas" | "vigias" | "emergencias";

const INITIAL_FILTERS: GestionFiltersState = {
  localidad: "",
  barrio: "",
  id_zona: "",
  tipo_amenaza: "",
  nivel_riesgo: "",
  solo_2026_sin_visita: false,
  search: "",
  page: 1,
  pageSize: 10,
};

const filterControlClass = "min-h-10 min-w-0 rounded-lg border border-slate-200/80 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600";

const KNOWN_ZONES = [
  "ZI-01",
  "ZI-02",
  "ZI-03",
  "ZI-04",
  "ZI-05",
  "ZI-06",
  "ZI-07",
  "ZD-01",
  "ZD-02",
  "ZD-03",
  "ZD-04",
  "ZD-05",
  "ZF-01",
  "ZF-02",
];

const DEFAULT_OPEN_DATA_LAYERS: OpenDataLayerOption[] = [
  {
    id: "arroyos_miciudad",
    label: "Arroyos Oficiales",
    source: "MiCiudad MapServer/3",
    recordsHint: "414 de 417 cauces",
    enabled: true,
  },
  {
    id: "bomberos_miciudad",
    label: "Estaciones de Bomberos",
    source: "MiCiudad MapServer/1",
    recordsHint: "5 estaciones",
    enabled: true,
  },
  {
    id: "planes_comunitarios",
    label: "Planes Comunitarios · panel",
    source: "datos.gov.co",
    recordsHint: "Rutas y puntos",
    enabled: false,
  },
];

export function GestionPage() {
  const [activeTab, setActiveTab] = useState<GestionTab>("mapa_predios");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const vigiasPanelRef = useRef<HTMLDivElement>(null);
  const [vigiaPendingCount, setVigiaPendingCount] = useState<number>(0);
  const [openEmergenciesCount, setOpenEmergenciesCount] = useState<number>(0);

  // --- Estado HU-09 (Mapa + Lista + Explicabilidad + Auditoría ETL) ---
  const [filters, setFilters] = useState<GestionFiltersState>(INITIAL_FILTERS);
  const [allMapItems, setAllMapItems] = useState<InmueblePriorizadoDto[]>([]);
  const [items, setItems] = useState<InmueblePriorizadoDto[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [isFallbackApi, setIsFallbackApi] = useState<boolean>(false);
  const [isMapFallback, setIsMapFallback] = useState<boolean>(true);
  const [isPlanFallback, setIsPlanFallback] = useState<boolean>(true);
  const [isSimFallback, setIsSimFallback] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedInmueble, setSelectedInmueble] =
    useState<InmueblePriorizadoDto | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<InmuebleDetalleDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  const [auditReport, setAuditReport] = useState<DataQualityReportDto>(
    VERIFIED_ETL_QUALITY_REPORT,
  );

  const [openDataEnabled, setOpenDataEnabled] = useState<boolean>(false);
  const [openDataLayers, setOpenDataLayers] = useState<OpenDataLayerOption[]>(
    DEFAULT_OPEN_DATA_LAYERS,
  );

  // --- Estado HU-10 (Plan 14 Zonas + Simulador + Costeo COP + Lluvia/SMS) ---
  const [zonePlans, setZonePlans] = useState<ZonePreventionPlan[]>(
    VERIFIED_14_ZONE_PLANS,
  );
  const [focusedZone, setFocusedZone] = useState<ZonePreventionPlan | null>(
    null,
  );
  const [simulationMode, setSimulationMode] =
    useState<SimulationMode>("baseline");
  const [selectedSimZones, setSelectedSimZones] = useState<string[]>([
    "ZD-01",
    "ZI-01",
    "ZI-02",
  ]);
  const [simulationResult, setSimulationResult] =
    useState<MitigationSimulationResult | null>(null);
  const [simulating, setSimulating] = useState<boolean>(false);
  const [rainAlerts, setRainAlerts] = useState<RainThresholdEvent[]>(
    VERIFIED_RAIN_THRESHOLD_ALERTS,
  );
  const [isRainFallback, setIsRainFallback] = useState<boolean>(true);

  const clearPrivateStateOnAuthError = useCallback((message: string) => {
    setAuthError(message);
    setAllMapItems([]);
    setItems([]);
    setTotal(0);
    setSelectedInmueble(null);
    setSelectedDetail(null);
    setSimulationResult(null);
  }, []);

  // Carga del listado priorizado desde `/api/gestion/inmuebles` (HU-05)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetchPrioritizedInmuebles(filters)
      .then((res) => {
        if (cancelled) return;
        setAuthError(null);
        setItems(res.data.items);
        setTotal(res.data.total);
        setIsFallbackApi(res.isFallback);
      })
      .catch((err) => {
        if (cancelled) return;
        if (isAuthError(err)) {
          clearPrivateStateOnAuthError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    filters.localidad,
    filters.barrio,
    filters.id_zona,
    filters.tipo_amenaza,
    filters.nivel_riesgo,
    filters.solo_2026_sin_visita,
    filters.page,
    filters.pageSize,
    refreshTick,
    clearPrivateStateOnAuthError,
  ]);

  // Carga/refresco de los inmuebles 2.5D, auditoría ETL, plan 14 zonas y lluvia
  useEffect(() => {
    let cancelled = false;
    setRefreshing(true);

    Promise.all([
      fetchAllMapInmuebles(),
      fetchQualityAuditReport(),
      fetchZonesPreventionPlan(),
      fetchRainThresholdAlerts(),
    ])
      .then(([mapRes, auditRes, planRes, rainRes]) => {
        if (cancelled) return;
        setAuthError(null);
        setAllMapItems(mapRes.items);
        setIsMapFallback(mapRes.isFallback);
        setAuditReport(auditRes.report);
        setZonePlans(planRes.zones);
        setIsPlanFallback(planRes.isFallback);
        setRainAlerts(rainRes.alerts);
        setIsRainFallback(rainRes.isFallback);
        setLastSyncedAt(
          new Date().toLocaleTimeString("es-CO", { hour12: false }),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        if (isAuthError(err)) {
          clearPrivateStateOnAuthError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshTick, clearPrivateStateOnAuthError]);

  // Refresco automático al volver a la pestaña/vista (ej. tras registrar visita en /campo)
  useEffect(() => {
    const triggerRefresh = () => {
      if (document.visibilityState === "visible") {
        setRefreshTick((t) => t + 1);
      }
    };
    window.addEventListener("focus", triggerRefresh);
    document.addEventListener("visibilitychange", triggerRefresh);
    return () => {
      window.removeEventListener("focus", triggerRefresh);
      document.removeEventListener("visibilitychange", triggerRefresh);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      vigiaApi.applications(),
      vigiaApi.queue(),
      apiFetch<{ incidents?: Array<{ status?: string }> }>("/api/gestion/emergencies"),
    ])
      .then(([reqs, queue, emerg]) => {
        if (cancelled) return;
        const pendingApps =
          reqs.status === "fulfilled"
            ? reqs.value.items.filter((i) => i.status === "pending").length
            : 0;
        const pendingReports =
          queue.status === "fulfilled"
            ? queue.value.items.filter((i) => i.status === "pending").length
            : 0;
        setVigiaPendingCount(pendingApps + pendingReports);
        if (emerg.status === "fulfilled" && Array.isArray(emerg.value.incidents)) {
          setOpenEmergenciesCount(
            emerg.value.incidents.filter((i) => i.status === "open").length,
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const mapBaseItems = useMemo(
    () => (allMapItems.length > 0 ? allMapItems : items),
    [allMapItems, items],
  );

  // Ejecución del simulador Antes vs. Después cuando cambia el modo, zonas o datos base
  useEffect(() => {
    if (simulationMode === "baseline") {
      setSimulationResult(null);
      setIsSimFallback(false);
      setSimulating(false);
      return;
    }

    let cancelled = false;
    setSimulationResult(null);
    setSimulating(true);

    simulatePreventionPlan(
      zonePlans,
      simulationMode,
      selectedSimZones,
      mapBaseItems,
    )
      .then(({ result, isFallback }) => {
        if (!cancelled) {
          setSimulationResult(result);
          setIsSimFallback(isFallback);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (isAuthError(err)) {
          clearPrivateStateOnAuthError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setSimulating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    simulationMode,
    selectedSimZones,
    zonePlans,
    mapBaseItems,
    refreshTick,
    clearPrivateStateOnAuthError,
  ]);

  const handleSelectInmueble = useCallback((inmueble: InmueblePriorizadoDto) => {
    setSelectedInmueble(inmueble);
  }, []);

  const selectedId = selectedInmueble?.id_inmueble;
  useEffect(() => {
    if (!selectedId) return;

    let cancelled = false;
    setSelectedDetail(null);
    setLoadingDetail(true);
    fetchInmuebleDetail(selectedId)
      .then(({ detail }) => {
        if (!cancelled) setSelectedDetail(detail);
      })
      .catch((err) => {
        if (!cancelled && isAuthError(err)) clearPrivateStateOnAuthError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, clearPrivateStateOnAuthError]);

  const handleDownloadCsv = useCallback(async () => {
    setDownloadingCsv(true);
    setCsvError(null);
    try {
      await downloadOfficialPrioritizationCsv();
    } catch (err) {
      if (isAuthError(err)) {
        clearPrivateStateOnAuthError(err.message);
      }
      setCsvError(
        err instanceof Error
          ? err.message
          : "No se pudo descargar el CSV oficial del servidor.",
      );
    } finally {
      setDownloadingCsv(false);
    }
  }, [clearPrivateStateOnAuthError]);

  const activeSimZonesSet = useMemo(() => {
    if (simulationMode === "baseline") return new Set<string>();
    if (simulationMode === "zonas_seleccionadas") {
      return new Set(selectedSimZones);
    }
    return new Set(zonePlans.map((z) => z.id_zona));
  }, [simulationMode, selectedSimZones, zonePlans]);

  const baselineKpis = useMemo(() => {
    const liveHogares = !isPlanFallback
      ? zonePlans.reduce((acc, z) => acc + z.hogares_total, 0)
      : undefined;
    return deriveBaselineKpisFromInmuebles(mapBaseItems, liveHogares);
  }, [mapBaseItems, isPlanFallback, zonePlans]);

  // Aplica dinámicamente los factores de simulación sobre los inmuebles del Mapa 2.5D y la lista
  const simulatedMapItems = useMemo(
    () =>
      applySimulationToInmuebles(
        mapBaseItems,
        simulationMode,
        activeSimZonesSet,
        zonePlans,
      ),
    [mapBaseItems, simulationMode, activeSimZonesSet, zonePlans],
  );
  const search = filters.search.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!search) return null;
    return mapBaseItems.filter((item) =>
      matchesInmuebleFilters(item, filters) &&
      [item.id_inmueble, item.barrio, item.direccion_aprox, item.id_zona]
        .some((value) => value.toLowerCase().includes(search)),
    );
  }, [filters, mapBaseItems, search]);
  const listTotal = searchResults?.length ?? total;
  const currentPage = Math.min(
    filters.page,
    Math.max(1, Math.ceil(listTotal / filters.pageSize)),
  );
  const firstIndex = (currentPage - 1) * filters.pageSize;
  const visibleItems = useMemo(
    () => applySimulationToInmuebles(
      searchResults?.slice(firstIndex, firstIndex + filters.pageSize) ?? items,
      simulationMode,
      activeSimZonesSet,
      zonePlans,
    ),
    [searchResults, firstIndex, filters.pageSize, items, simulationMode, activeSimZonesSet, zonePlans],
  );

  const localidadesOptions = useMemo(
    () => Array.from(new Set(mapBaseItems.map((item) => item.localidad))).sort(),
    [mapBaseItems],
  );
  const barriosOptions = useMemo(
    () => Array.from(new Set(mapBaseItems.map((item) => item.barrio))).sort(),
    [mapBaseItems],
  );

  const handleToggleSubLayer = useCallback((layerId: string) => {
    setOpenDataLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, enabled: !l.enabled } : l)),
    );
  }, []);

  const handleToggleSimZone = useCallback((idZona: string) => {
    setSelectedSimZones((prev) =>
      prev.includes(idZona)
        ? prev.filter((z) => z !== idZona)
        : [...prev, idZona],
    );
  }, []);

  const handleSelectTopCriticalZones = useCallback(() => {
    const criticalZoneIds = zonePlans
      .filter((z) => z.inmuebles_criticos_antes > 0)
      .map((z) => z.id_zona);
    setSelectedSimZones(criticalZoneIds);
  }, [zonePlans]);

  const handleSimulateSingleZone = useCallback((idZona: string) => {
    setSelectedSimZones([idZona]);
    setSimulationMode("zonas_seleccionadas");
  }, []);

  const handleFilterInmueblesByZone = useCallback((idZona: string) => {
    setFilters((f) => ({ ...f, id_zona: idZona, page: 1 }));
    setActiveTab("mapa_predios");
  }, []);

  const resetFilters = useCallback(() => {
    setFilters((current) => ({ ...INITIAL_FILTERS, pageSize: current.pageSize }));
  }, []);

  const hasActiveFilters =
    Boolean(filters.localidad) ||
    Boolean(filters.barrio) ||
    Boolean(filters.id_zona) ||
    Boolean(filters.tipo_amenaza) ||
    Boolean(filters.nivel_riesgo) ||
    filters.solo_2026_sin_visita ||
    Boolean(filters.search);

  const tabs: { id: GestionTab; label: string }[] = [
    { id: "mapa_predios", label: `Priorización (${baselineKpis.total_inmuebles || auditReport.clean_inmuebles})` },
    { id: "plan_simulador", label: "Plan 14 Zonas y Simulador" },
    { id: "lluvia_alertas", label: "Alertas y SMS" },
    { id: "vigias", label: "Vigías" },
    { id: "emergencias", label: "Emergencias y Pánico" },
  ];

  return (
    <div className="mx-auto min-h-screen w-full max-w-7xl space-y-4 px-4 py-6 text-slate-900 sm:px-6">
      <header className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Gestión y Simulador
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Priorización de inmuebles y prevención del riesgo en Barranquilla
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => {
                if (activeTab === "vigias") {
                  vigiasPanelRef.current
                    ?.querySelector<HTMLButtonElement>(":scope > div > div:first-child > button")
                    ?.click();
                } else {
                  setRefreshTick((tick) => tick + 1);
                }
              }}
              className="min-h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              {refreshing ? "Actualizando…" : "Actualizar"}
            </button>
            <button
              type="button"
              disabled={downloadingCsv || Boolean(authError)}
              onClick={handleDownloadCsv}
              className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {downloadingCsv ? "Exportando…" : "Exportar CSV"}
            </button>
          </div>
        </div>

        <nav aria-label="Vistas de Gestión" className="flex w-fit max-w-full gap-2 overflow-x-auto p-0.5">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeTab === id}
              onClick={() => {
                setSelectedInmueble(null);
                setActiveTab(id);
              }}
              className={`min-h-9 shrink-0 rounded-lg px-3 text-sm font-semibold transition ${activeTab === id
                ? "bg-slate-900 text-white shadow-sm"
                : "border border-slate-200/80 bg-white/80 text-slate-600 hover:bg-white"
              }`}
            >
              {id === "emergencias" && <PulsoIcon name="siren" className="mr-1 inline h-3.5 w-3.5" />}
              {label}
              {id === "vigias" && vigiaPendingCount > 0 && (
                <span className="badge-clean ml-2 bg-amber-100 text-amber-800">{vigiaPendingCount}</span>
              )}
              {id === "emergencias" && openEmergenciesCount > 0 && (
                <span className="badge-clean ml-2 bg-red-500 text-white">{openEmergenciesCount}</span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <div className="space-y-4">
        {authError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            Acceso restringido. <a href="/login" className="font-semibold underline">Inicia sesión</a> con una cuenta de gestión del riesgo.
          </p>
        )}
        {csvError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            No se pudo exportar el CSV. Inténtalo de nuevo.
          </p>
        )}

        {(activeTab === "mapa_predios" || activeTab === "plan_simulador") && (
          <VulnerableKpisBar
            baseline={baselineKpis}
            simulationMode={simulationMode}
            simulationResult={simulationResult}
            isFallback={isMapFallback || isPlanFallback}
            lastUpdatedAt={lastSyncedAt}
          />
        )}

        {activeTab === "plan_simulador" && (
          <RiskSimulatorPanel
            mode={simulationMode}
            selectedZones={selectedSimZones}
            zones={zonePlans}
            baseline={baselineKpis}
            result={simulationResult}
            simulating={simulating}
            isFallback={isSimFallback}
            onChangeMode={setSimulationMode}
            onToggleZone={handleToggleSimZone}
            onSelectTopCriticalZones={handleSelectTopCriticalZones}
          />
        )}

        {activeTab === "mapa_predios" && (
          <>
            {isFallbackApi && !authError && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                La lista usa datos de respaldo. Actualiza para recuperar el listado oficial.
              </p>
            )}
            <section aria-label="Filtros territoriales de inmuebles" className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-3.5">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                <input
                  type="search"
                  value={filters.search}
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, search: event.target.value, page: 1 }))
                  }
                  placeholder="Buscar ID, barrio o dirección..."
                  aria-label="Buscar por identificador, barrio o dirección"
                  className={filterControlClass}
                />
                <select
                  value={filters.nivel_riesgo}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      nivel_riesgo: e.target.value,
                      page: 1,
                    }))
                  }
                  aria-label="Filtrar por nivel de riesgo"
                  className={filterControlClass}
                >
                  <option value="">Nivel</option>
                  <option value="CRITICO">CRÍTICO (85–100)</option>
                  <option value="ALTO">ALTO (70–84)</option>
                  <option value="MODERADO">MODERADO (40–69)</option>
                  <option value="BAJO">BAJO (0–39)</option>
                </select>
                <select
                  value={filters.tipo_amenaza}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      tipo_amenaza: e.target.value,
                      page: 1,
                    }))
                  }
                  aria-label="Filtrar por tipo de amenaza"
                  className={filterControlClass}
                >
                  <option value="">Amenaza</option>
                  <option value="inundacion">Inundación</option>
                  <option value="deslizamiento">Deslizamiento</option>
                  <option value="incendio_forestal">Incendio vegetal</option>
                </select>
                <button
                  type="button"
                  aria-expanded={showAdvancedFilters}
                  aria-controls="gestion-advanced-filters"
                  onClick={() => setShowAdvancedFilters((visible) => !visible)}
                  className="min-h-10 rounded-lg border border-slate-200/80 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Más filtros
                </button>
              </div>
              <div id="gestion-advanced-filters" hidden={!showAdvancedFilters}>
                <div className="mt-3 grid gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-3">
                  <select
                    value={filters.localidad}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        localidad: e.target.value,
                        page: 1,
                      }))
                    }
                    aria-label="Filtrar por localidad"
                    className={filterControlClass}
                  >
                    <option value="">Todas las localidades</option>
                    {localidadesOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filters.barrio}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        barrio: e.target.value,
                        page: 1,
                      }))
                    }
                    aria-label="Filtrar por barrio"
                    className={filterControlClass}
                  >
                    <option value="">Todos los barrios</option>
                    {barriosOptions.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filters.id_zona}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        id_zona: e.target.value,
                        page: 1,
                      }))
                    }
                    aria-label="Filtrar por zona de amenaza"
                    className={filterControlClass}
                  >
                    <option value="">Todas las zonas (14)</option>
                    {KNOWN_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={filters.solo_2026_sin_visita}
                    onChange={(e) =>
                      setFilters((f) => ({
                        ...f,
                        solo_2026_sin_visita: e.target.checked,
                        page: 1,
                      }))
                    }
                    className="h-4 w-4 accent-green-700"
                  />
                  <span>
                    Solo 2026 sin visita ({auditReport.construcciones_2026_sin_visita})
                  </span>
                </label>
                <OpenDataLayerToggle
                  enabled={openDataEnabled}
                  onToggle={setOpenDataEnabled}
                  layers={openDataLayers}
                  onToggleSubLayer={handleToggleSubLayer}
                />
              </div>
            </section>

            <InmueblesList
              items={visibleItems}
              total={listTotal}
              page={searchResults ? currentPage : filters.page}
              pageSize={filters.pageSize}
              loading={searchResults ? refreshing : loading}
              selectedId={selectedId ?? null}
              onClearFilters={hasActiveFilters ? resetFilters : undefined}
              onSelect={handleSelectInmueble}
              onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
              onPageSizeChange={(pageSize) =>
                setFilters((current) => ({ ...current, pageSize, page: 1 }))
              }
            />

            <Map25D
              baseItems={mapBaseItems}
              simulatedItems={simulatedMapItems}
              filters={filters}
              selectedId={selectedId ?? null}
              selectedZonaId={filters.id_zona || focusedZone?.id_zona || null}
              onSelectInmueble={handleSelectInmueble}
              onSelectZonaId={(idZona) =>
                setFilters((f) => ({
                  ...f,
                  id_zona: f.id_zona === idZona ? "" : idZona,
                  page: 1,
                }))
              }
              openDataEnabled={openDataEnabled}
              openDataLayers={openDataLayers}
            />

            {selectedInmueble && (
              <InmuebleDetailSheet
                key={selectedInmueble.id_inmueble}
                inmueble={selectedInmueble}
                detail={selectedDetail?.id_inmueble === selectedId ? selectedDetail : null}
                loadingDetail={loadingDetail}
                downloadingCsv={downloadingCsv}
                onClose={() => setSelectedInmueble(null)}
                onDownloadCsv={handleDownloadCsv}
              />
            )}
          </>
        )}

        {activeTab === "plan_simulador" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ZonePlanView
                zones={zonePlans}
                selectedZoneId={focusedZone?.id_zona ?? null}
                simulatedActiveZones={activeSimZonesSet}
                onSelectZone={setFocusedZone}
                onSimulateSingleZone={handleSimulateSingleZone}
                onFilterInmueblesByZone={handleFilterInmueblesByZone}
              />
            </div>

            <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
              <QvacZoneBriefCard
                zones={zonePlans}
                focusedZone={focusedZone}
                onSelectZone={setFocusedZone}
              />
              <CostComparisonCard
                zones={zonePlans}
                focusedZone={focusedZone}
              />
              {focusedZone && (
                <div className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-800">
                      Acciones Concretas · {focusedZone.id_zona}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFocusedZone(null)}
                      className="text-[11px] text-slate-600 hover:text-slate-800"
                    >
                      Ver consolidado 14 zonas
                    </button>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-slate-700">
                    {focusedZone.acciones_concretas.map((act, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "lluvia_alertas" && (
          <RainAlertsConsole
            alerts={rainAlerts}
            zones={zonePlans}
            isHistoricalReplayFallback={isRainFallback}
          />
        )}
        {activeTab === "emergencias" && <EmergencyTriagePanel />}
        {activeTab === "vigias" && (
          <section aria-labelledby="gestion-vigias-heading" className="space-y-4">
            <header className="rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm px-4 py-3">
              <h2 id="gestion-vigias-heading" className="text-lg font-bold">Vigías</h2>
              <p className="mt-1 text-sm text-slate-600">
                Solicitudes de nuevos vigías comunitarios y reportes ciudadanos en terreno.
              </p>
            </header>
            {/* La cabecera de Gestión conserva el acceso a la acción de recarga del módulo. */}
            <div ref={vigiasPanelRef} className="[&>div]:max-w-none [&>div]:p-0 [&>div>div:first-child]:hidden">
              <GestionVigias
                onPendingCountChange={setVigiaPendingCount}
                onFocusZoneOnMap={handleFilterInmueblesByZone}
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default GestionPage;
