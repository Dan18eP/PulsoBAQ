import { useCallback, useEffect, useMemo, useState } from "react";
import { isAuthError, apiFetch } from "../../lib/api";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
import { CostComparisonCard } from "./components/CostComparisonCard";
import { EmergencyTriagePanel } from "./components/EmergencyTriagePanel";
import { InmuebleDetailSheet } from "./components/InmuebleDetailSheet";
import { InmueblesList } from "./components/InmueblesList";
import { Map25D } from "./components/Map25D";
import { OpenDataLayerToggle } from "./components/OpenDataLayerToggle";
import { QualityAuditModal } from "./components/QualityAuditModal";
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
  pageSize: 100,
};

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
  const [fallbackReason, setFallbackReason] = useState<string | undefined>();
  const [authError, setAuthError] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedInmueble, setSelectedInmueble] =
    useState<InmueblePriorizadoDto | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<InmuebleDetalleDto | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  const [auditModalOpen, setAuditModalOpen] = useState<boolean>(false);
  const [auditReport, setAuditReport] = useState<DataQualityReportDto>(
    VERIFIED_ETL_QUALITY_REPORT,
  );
  const [isAuditFallback, setIsAuditFallback] = useState<boolean>(true);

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
        setFallbackReason(res.reason);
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
        setIsAuditFallback(auditRes.isFallback);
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
      return;
    }

    let cancelled = false;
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

  const handleSelectInmueble = useCallback(
    (inmueble: InmueblePriorizadoDto) => {
      setSelectedInmueble(inmueble);
      setSelectedDetail(null);
      setLoadingDetail(true);
      fetchInmuebleDetail(inmueble.id_inmueble)
        .then(({ detail }) => {
          setSelectedDetail(detail);
        })
        .catch((err) => {
          if (isAuthError(err)) {
            clearPrivateStateOnAuthError(err.message);
          }
        })
        .finally(() => {
          setLoadingDetail(false);
        });
    },
    [clearPrivateStateOnAuthError],
  );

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
  const simulatedItems = useMemo(
    () =>
      applySimulationToInmuebles(
        items,
        simulationMode,
        activeSimZonesSet,
        zonePlans,
      ),
    [items, simulationMode, activeSimZonesSet, zonePlans],
  );

  const visibleItems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q) return simulatedItems;
    return simulatedItems.filter(
      (i) =>
        i.id_inmueble.toLowerCase().includes(q) ||
        i.barrio.toLowerCase().includes(q) ||
        i.direccion_aprox.toLowerCase().includes(q) ||
        i.id_zona.toLowerCase().includes(q),
    );
  }, [simulatedItems, filters.search]);

  const localidadesOptions = useMemo(
    () =>
      Array.from(
        new Set([
          "Localidad Suroccidente",
          "Localidad Suroriente",
          "Localidad Centro",
          "Localidad Occidente",
          "Localidad Norte",
          ...items.map((i) => i.localidad),
        ]),
      ).sort(),
    [items],
  );

  const barriosOptions = useMemo(
    () => Array.from(new Set(items.map((i) => i.barrio))).sort(),
    [items],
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
    setFilters(INITIAL_FILTERS);
  }, []);

  const hasActiveFilters =
    Boolean(filters.localidad) ||
    Boolean(filters.barrio) ||
    Boolean(filters.id_zona) ||
    Boolean(filters.tipo_amenaza) ||
    Boolean(filters.nivel_riesgo) ||
    filters.solo_2026_sin_visita ||
    Boolean(filters.search);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Encabezado Operativo `/gestion` */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Centro de Gestión del Riesgo · /gestion
              </span>
              <span className="text-xs text-slate-400">
                Ley 1523 &amp; Ley 1581 · Sample Oficial (
                {auditReport.clean_inmuebles} inmuebles · 14 zonas)
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold sm:text-xl">
              Priorización Territorial, Plan 14 Zonas y Simulador Antes/Después
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-500/50 hover:bg-slate-800/80 disabled:opacity-50"
            >
              {refreshing ? "Actualizando..." : "↻ Actualizar datos"}
            </button>

            <button
              type="button"
              onClick={() => setAuditModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/50 hover:bg-slate-800/80"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Auditoría ETL (5/5 cascaritas)
            </button>

            <button
              type="button"
              disabled={downloadingCsv || Boolean(authError)}
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {downloadingCsv ? "Exportando..." : "⬇ Exportar CSV Oficial"}
            </button>
          </div>
        </div>

        {/* Navegación interna mobile-first entre los módulos de /gestion */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("mapa_predios")}
            className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === "mapa_predios"
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700"
            }`}
          >
            1. Mapa 2.5D y Lista Priorizada ({baselineKpis.total_inmuebles})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("plan_simulador")}
            className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === "plan_simulador"
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700"
            }`}
          >
            2. Plan 14 Zonas, Simulador y Costeo COP
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("lluvia_alertas")}
            className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              activeTab === "lluvia_alertas"
                ? "bg-sky-400 text-slate-950"
                : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700"
            }`}
          >
            3. Alertas Lluvia y SMS Habeas Data ({rainAlerts.length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "vigias"}
            onClick={() => setActiveTab("vigias")}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === "vigias"
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                : "border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <span>4. Vigías Comunitarios</span>
            {vigiaPendingCount > 0 && (
              <span className="badge-clean bg-amber-100 text-amber-800">
                {vigiaPendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "emergencias"}
            onClick={() => setActiveTab("emergencias")}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === "emergencias"
                ? "border-rose-400/70 bg-rose-500/25 text-rose-100"
                : "border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <PulsoIcon name="siren" className="h-3.5 w-3.5" />
            <span>5. Emergencias y Pánico</span>
            {openEmergenciesCount > 0 && (
              <span className="badge-clean bg-red-500 text-white">
                {openEmergenciesCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {activeTab === "emergencias" ? (
        <div className="mx-auto max-w-7xl px-4 py-4">
          <div className="rounded-3xl bg-surface p-4 text-navy-600 sm:p-6">
            <EmergencyTriagePanel />
          </div>
        </div>
      ) : activeTab === "vigias" ? (
        <div className="bg-surface text-navy-600">
          <GestionVigias
            onPendingCountChange={setVigiaPendingCount}
            onFocusZoneOnMap={(idZona) => {
              setFilters((f) => ({ ...f, id_zona: idZona, page: 1 }));
              setActiveTab("mapa_predios");
            }}
          />
        </div>
      ) : (
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4">
        {authError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-xs text-rose-100"
          >
            <strong>Acceso restringido (401/403):</strong> {authError} Inicia
            sesión con el rol <code>gestor_riesgo</code> en{" "}
            <a href="/login" className="font-bold underline">
              /login
            </a>{" "}
            para cargar datos operativos o exportar el CSV oficial.
          </div>
        )}

        {csvError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
          >
            <strong>Error en exportación oficial:</strong> {csvError}
          </div>
        )}

        {!authError && (isFallbackApi || isMapFallback || isPlanFallback) && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <strong>Modo respaldo local activo:</strong>{" "}
            {fallbackReason ? <code>{fallbackReason}</code> : "API no disponible"}.
            Mostrando únicamente los {mapBaseItems.length} registros del respaldo
            local ({lastSyncedAt ? `verificado ${lastSyncedAt}` : "sin conexión"}).
          </div>
        )}

        {/* Barra transversal obligatoria de KPIs y población vulnerable crítica (HU-10) */}
        <VulnerableKpisBar
          baseline={baselineKpis}
          simulationMode={simulationMode}
          simulationResult={simulationResult}
          isFallback={isMapFallback || isPlanFallback}
          sourceLabel={
            isMapFallback || isPlanFallback
              ? "Respaldo local (muestra reducida)"
              : "PostgreSQL en vivo"
          }
          lastUpdatedAt={lastSyncedAt}
        />

        {/* Simulador transversal siempre accesible para ver impacto Antes/Después en Mapa y Plan */}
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

        {activeTab === "mapa_predios" && (
          <>
            {/* Barra de Filtros Sincronizada (Mapa + Lista) */}
            <section
              aria-label="Filtros territoriales de inmuebles"
              className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <input
                  type="search"
                  value={filters.search}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, search: e.target.value }))
                  }
                  placeholder="Buscar ID, barrio o dirección..."
                  aria-label="Buscar por identificador, barrio o dirección"
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />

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
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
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
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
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
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="">Todas las zonas (14)</option>
                  {KNOWN_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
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
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="">Todas las amenazas</option>
                  <option value="inundacion">Inundación</option>
                  <option value="deslizamiento">Deslizamiento</option>
                  <option value="incendio_forestal">Incendio vegetal</option>
                </select>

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
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                >
                  <option value="">Todos los niveles</option>
                  <option value="CRITICO">CRÍTICO (85–100)</option>
                  <option value="ALTO">ALTO (70–84)</option>
                  <option value="MODERADO">MODERADO (40–69)</option>
                  <option value="BAJO">BAJO (0–39)</option>
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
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
                    className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-amber-400 focus:ring-amber-400"
                  />
                  <span>
                    Solo construcciones nuevas <strong>2026 sin visita</strong>{" "}
                    ({auditReport.construcciones_2026_sin_visita} detectadas)
                  </span>
                </label>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-[34px] rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </section>

            {/* Toggle aislado de Datos Abiertos (`data/open_data/`, apagado por defecto) */}
            <OpenDataLayerToggle
              enabled={openDataEnabled}
              onToggle={setOpenDataEnabled}
              layers={openDataLayers}
              onToggleSubLayer={handleToggleSubLayer}
            />

            {/* Layout Mapa + Lista + Panel Explicable */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                <Map25D
                  baseItems={mapBaseItems}
                  simulatedItems={simulatedMapItems}
                  filters={filters}
                  selectedId={selectedInmueble?.id_inmueble ?? null}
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

                <InmueblesList
                  items={visibleItems}
                  total={total}
                  page={filters.page}
                  pageSize={filters.pageSize}
                  loading={loading}
                  selectedId={selectedInmueble?.id_inmueble ?? null}
                  onSelect={handleSelectInmueble}
                  onPageChange={(nextPage) =>
                    setFilters((f) => ({ ...f, page: nextPage }))
                  }
                />
              </div>

              <div className="lg:col-span-4">
                <InmuebleDetailSheet
                  inmueble={selectedInmueble}
                  detail={selectedDetail}
                  loadingDetail={loadingDetail}
                  downloadingCsv={downloadingCsv}
                  onClose={() => {
                    setSelectedInmueble(null);
                    setSelectedDetail(null);
                  }}
                  onDownloadCsv={handleDownloadCsv}
                />
              </div>
            </div>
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

            <div className="space-y-4 lg:col-span-4">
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
                <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-300">
                      Acciones Concretas · {focusedZone.id_zona}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFocusedZone(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      Ver consolidado 14 zonas
                    </button>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-slate-300">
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
      </main>
      )}

      <QualityAuditModal
        open={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        report={auditReport}
        isFallback={isAuditFallback}
        onFilterUnvisited2026={() => {
          setFilters((f) => ({ ...f, solo_2026_sin_visita: true, page: 1 }));
          setActiveTab("mapa_predios");
        }}
      />
    </div>
  );
}

export default GestionPage;
