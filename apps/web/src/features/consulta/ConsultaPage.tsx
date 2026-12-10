import arroyosUrl from "../../../../../data/open_data/arroyos.geojson?url";
import { useEffect, useMemo, useState } from "react";
import {
  Map25D,
  type Inmueble25DCollection,
  type MapContextLayer,
  type Inmueble25DProperties,
  type SelectedMapFeature,
  type TipoAmenaza,
  type ZonaAmenazaProperties,
} from "../../components/map";
import { RiskMapHud, riskMapScopeData, type RiskMapScope } from "../../components/map/RiskMapHud";
import { useSession } from "../../lib/auth-client";
import { buildInmuebleMapGeoJson } from "../gestion/inmuebleMapGeoJson";
import { fetchAllMapInmuebles } from "../gestion/types";
import { extractUserRole } from "../auth/authHelpers";
import type { PulsoIconName } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import type { BadgeTone } from "../../components/ui/iconBadgeTokens.ts";
import { useCountUp } from "../../components/ui/useCountUp";
import { ActiveAlertsBanner } from "./components/ActiveAlertsBanner";
import { AssistantDrawer } from "./components/AssistantDrawer";
import { OpenDataAnalysisPanel } from './components/OpenDataAnalysisPanel';
import { ProximityAlerts } from './components/ProximityAlerts';
import { FichaControladaCard } from "./components/FichaControladaCard";
import { PreventionGuidePanel } from "./components/PreventionGuidePanel";
import { ZoneAggregateCards } from "./components/ZoneAggregateCards";
import { ZoneExplainabilityPanel } from "./components/ZoneExplainabilityPanel";
import { PublicPanicBar } from "../familia/PublicPanicBar";
import {
  fetchActivePublicAlerts,
  fetchPublicSummary,
  type PublicAlertsFetchResult,
} from "./consultaApi";
import type { PublicSummaryResponse, PublicZoneAggregate } from "./types";
import {
  filterPublicZones,
  VERIFIED_PUBLIC_SUMMARY,
} from "./verifiedPublicData";
import { VERIFIED_ZONAS_GEOJSON } from "./verifiedZonasGeoJson";
import {
  buildZoneExplainability,
  VERIFIED_PUBLIC_VULNERABLES_CRITICOS,
} from "./zoneExplainability";

export type PublicPortalView = "mapa" | "zonas" | "guia" | "ficha";

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
  valueClass,
  hintClass,
  activeDot = false,
  onClick,
}: {
  label: string;
  value: number;
  hint: string;
  icon: PulsoIconName;
  tone: BadgeTone;
  valueClass: string;
  hintClass: string;
  activeDot?: boolean;
  onClick: () => void;
}) {
  const animated = useCountUp(value);
  return (
    <button
      type="button"
      onClick={onClick}
      className="card-alcaldia interactive-card group flex items-start justify-between gap-3 p-4 text-left"
    >
      <div>
        <div className="flex items-center gap-2">
          <p className="font-display text-2xl font-bold tabular-nums text-navy-600 sm:text-3xl">
            <span className={valueClass}>{animated}</span>
          </p>
          {activeDot && (
            <span
              className="h-2.5 w-2.5 rounded-full bg-green-500 ring-4 ring-green-100"
              title="Monitoreo territorial activo"
            />
          )}
        </div>
        <p className="mt-0.5 text-xs font-bold text-navy-600">{label}</p>
        <p className={`mt-0.5 text-[11px] font-medium ${hintClass}`}>{hint}</p>
      </div>
      <PulsoIconBadge icon={icon} tone={tone} variant="solid" size="md" />
    </button>
  );
}

const VIEW_ICON: Record<PublicPortalView, PulsoIconName> = {
  mapa: "mapPin",
  zonas: "grid",
  guia: "shield",
  ficha: "idCard",
};

const VIEW_BANNER_SUMMARY: Record<
  PublicPortalView,
  { title: string; description: string }
> = {
  mapa: {
    title: "Centro de Gestión del Riesgo",
    description:
      "Portal de monitoreo 2.5D/2D, prevención y explicabilidad Ley 1523 de vulnerabilidades territoriales · Alcaldía de Barranquilla.",
  },
  zonas: {
    title: "Zonas y Barrios Monitoreados",
    description:
      "Consulta los conteos agregados por zona (ZI, ZD, ZF) sin datos personales y salta directo a su ubicación en el mapa.",
  },
  guia: {
    title: "Guía Práctica de Prevención",
    description:
      "Conoce qué hacer antes, durante y después ante inundaciones, deslizamientos en ladera e incendios de cobertura vegetal.",
  },
  ficha: {
    title: "Consulta Controlada de Ficha Familiar",
    description:
      "Revisa tu semáforo de riesgo por código y gestiona tus preferencias de alerta temprana conforme a la Ley 1581 de 2012.",
  },
};

interface ConsultaPageProps {
  view: PublicPortalView;
  initialFichaCode?: string;
  selectedZonaId: string | null;
  initialAlertsResult?: PublicAlertsFetchResult;
  onSelectZonaId: (idZona: string | null) => void;
  onNavigate: (to: string) => void;
}

export function ConsultaPage({
  view,
  initialFichaCode = "",
  selectedZonaId,
  initialAlertsResult,
  onSelectZonaId,
  onNavigate,
}: ConsultaPageProps) {
  const { data: sessionData } = useSession();
  const userRole = extractUserRole(sessionData?.user);
  const isGestorMapFirst = userRole === "gestor_riesgo" && view === "mapa";
  const hideBannerForGestor =
    userRole === "gestor_riesgo" && (view === "mapa" || view === "zonas");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedInmueble, setSelectedInmueble] =
    useState<Inmueble25DProperties | null>(null);
  const [selectedFeature, setSelectedFeature] =
    useState<SelectedMapFeature | null>(null);
  const [hudMode, setHudMode] = useState<RiskMapScope>("zonas");
  const [allInmueblesGeoJson, setAllInmueblesGeoJson] =
    useState<Inmueble25DCollection | null>(null);

  const [summary, setSummary] = useState<PublicSummaryResponse>(
    VERIFIED_PUBLIC_SUMMARY,
  );
  const [alertsResult, setAlertsResult] = useState<PublicAlertsFetchResult>(
    initialAlertsResult ?? { alerts: [], status: "ok" },
  );
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedThreat, setSelectedThreat] = useState<string>("todas");
  const [showOfficialArroyos, setShowOfficialArroyos] = useState(true);

  useEffect(() => {
    if (view !== "mapa" || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const zonaParam = params.get("zona");
    if (zonaParam) {
      setSelectedInmueble(null);
      setSelectedFeature(null);
      onSelectZonaId(zonaParam);
      if (isGestorMapFirst) setDrawerOpen(true);
    }
  }, [view, isGestorMapFirst, onSelectZonaId]);

  useEffect(() => {
    if (initialAlertsResult) {
      setAlertsResult(initialAlertsResult);
    }
  }, [initialAlertsResult]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchPublicSummary(), fetchActivePublicAlerts()]).then(
      ([summaryRes, alertsRes]) => {
        if (!active) return;
        setSummary(summaryRes.summary);
        setIsLiveApi(summaryRes.isLiveApi);
        setAlertsResult(alertsRes);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const filteredZones = useMemo(
    () => filterPublicZones(summary.zonas, searchQuery, selectedThreat),
    [summary.zonas, searchQuery, selectedThreat],
  );

  const defaultPriorityZone = useMemo(
    () =>
      summary.zonas.find((z) => z.id_zona === "ZD-01") ??
      summary.zonas[0] ??
      VERIFIED_PUBLIC_SUMMARY.zonas[0],
    [summary.zonas],
  );

  const activeZoneDetail: PublicZoneAggregate = useMemo(
    () =>
      summary.zonas.find((z) => z.id_zona === selectedZonaId) ??
      defaultPriorityZone,
    [summary.zonas, selectedZonaId, defaultPriorityZone],
  );

  const enrichedZonasGeoJson = useMemo(() => {
    const byId = new Map(summary.zonas.map((z) => [z.id_zona, z]));
    return {
      ...VERIFIED_ZONAS_GEOJSON,
      features: VERIFIED_ZONAS_GEOJSON.features.map((feat) => {
        const agg = byId.get(feat.properties.id_zona);
        if (!agg || feat.properties.elemento !== "zona") return feat;
        return {
          ...feat,
          properties: {
            ...feat.properties,
            inmuebles_total: agg.total_inmuebles,
            inmuebles_criticos: agg.conteos_por_nivel.CRITICO,
          },
        };
      }),
    };
  }, [summary.zonas]);

  const publicContextLayers = useMemo<readonly MapContextLayer[]>(
    () => showOfficialArroyos ? [{ id: "arroyos_miciudad", url: arroyosUrl, type: "line", color: "#0ea5e9" }] : [],
    [showOfficialArroyos],
  );
  const mapFilters = useMemo(
    () => ({
      tipoAmenaza:
        selectedThreat !== "todas"
          ? (selectedThreat as TipoAmenaza)
          : undefined,
    }),
    [selectedThreat],
  );

  useEffect(() => {
    if (userRole !== "gestor_riesgo" || view !== "mapa") {
      setAllInmueblesGeoJson(null);
      return;
    }
    let active = true;
    fetchAllMapInmuebles()
      .then(({ items, isFallback }) => {
        if (active && !isFallback) setAllInmueblesGeoJson(buildInmuebleMapGeoJson(items));
      })
      .catch(() => {
        if (active) setAllInmueblesGeoJson(null);
      });
    return () => {
      active = false;
    };
  }, [userRole, view]);

  const scopeData = useMemo(() => riskMapScopeData(allInmueblesGeoJson), [allInmueblesGeoJson]);
  const activeHudGeoJson = useMemo<Inmueble25DCollection>(() => {
    if (hudMode === "predios" && allInmueblesGeoJson) return allInmueblesGeoJson;
    if (hudMode === "criticos") return { type: "FeatureCollection", features: scopeData.critical };
    if (hudMode === "vulnerables") return { type: "FeatureCollection", features: scopeData.vulnerable };
    return { type: "FeatureCollection", features: [] };
  }, [hudMode, allInmueblesGeoJson, scopeData]);

  const handleMapSelectZona = (zonaProps: ZonaAmenazaProperties) => {
    if (zonaProps.id_zona) {
      setSelectedInmueble(null);
      onSelectZonaId(zonaProps.id_zona);
      if (isGestorMapFirst) setDrawerOpen(true);
    }
  };

  const bannerCopy = VIEW_BANNER_SUMMARY[view];
  const activeExplain = buildZoneExplainability(activeZoneDetail);

  return (
    <div
      className={
        isGestorMapFirst
          ? "mx-auto max-w-[1600px] px-4 py-3 sm:px-6"
          : "mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6"
      }
    >
      {!hideBannerForGestor && (
        <>
          {/* Tarjeta institucional Navy (#142334), estilo Centro de Gestión del Riesgo */}
          <section className="no-print relative overflow-hidden rounded-2xl bg-navy-600 p-5 text-white shadow-sm sm:p-6">
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div key={view} className="animate-gentle-enter">
                  <span
                    className="mb-3 flex h-1.5 w-20 overflow-hidden rounded-full"
                    aria-hidden="true"
                  >
                    <span className="flex-1 bg-red-500" />
                    <span className="flex-1 bg-yellow-400" />
                    <span className="flex-1 bg-green-500" />
                  </span>
                  <h1 className="font-display text-2xl font-bold sm:text-3xl">
                    {bannerCopy.title}
                  </h1>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-navy-100 sm:text-sm">
                    {bannerCopy.description}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                <img
                  src="/brand/alcaldia-barranquilla-blanco.png"
                  alt="Alcaldía de Barranquilla"
                  className="hidden h-9 w-auto object-contain opacity-95 sm:block"
                />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-yellow-300">
                  {isLiveApi
                    ? "Dataset Oficial 14 Zonas · API en vivo"
                    : "Dataset Oficial 14 Zonas · Verificado"}
                </span>
              </div>
            </div>
          </section>

          {/* Estado de alertas vigentes (distingue ok vacío vs unavailable) */}
          <div className="no-print">
            <ActiveAlertsBanner
              alertsResult={alertsResult}
              onSelectZone={(idZona) => {
                onSelectZonaId(idZona);
                onNavigate("/consulta");
              }}
            />
          </div>
        </>
      )}

      {/* Vista 1: Map-First para Gestor o Mapa estándar para Ciudadano */}
      {view === "mapa" && isGestorMapFirst && (
        <section
          id="seccion-mapa"
          className="no-print relative h-[calc(100vh-115px)] min-h-[640px] w-full overflow-hidden rounded-2xl border-2 border-slate-300 bg-slate-100 shadow-xl ring-1 ring-slate-900/10"
        >
          <div className="absolute left-4 top-4 z-20 max-w-[calc(100%-5rem)] rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-lg">
            <RiskMapHud
              scope={hudMode}
              onChange={(scope) => {
                setHudMode(scope);
                setSelectedInmueble(null);
                setSelectedFeature(null);
                onSelectZonaId(null);
                setDrawerOpen(false);
              }}
              zones={summary.totales.zonas}
              properties={allInmueblesGeoJson?.features.length ?? 0}
              critical={scopeData.critical.length}
              vulnerable={scopeData.vulnerablePeople}
              criticalPeople={scopeData.criticalPeople}
              loaded={allInmueblesGeoJson !== null}
            />
          </div>

          <Map25D
            mode="gestion"
            zonasGeoJson={enrichedZonasGeoJson}
            inmueblesGeoJson={activeHudGeoJson}
            filters={mapFilters}
            selectedZonaId={selectedZonaId}
            contextLayers={publicContextLayers}
            defaultIsolateZone={false}
            hideTopControls={isGestorMapFirst}
            fitManagedTerritory
            onSelectZona={handleMapSelectZona}
            onSelectFeature={(feat) => {
              setSelectedFeature(feat);
              if (feat.kind !== "inmueble") {
                setSelectedInmueble(null);
              }
              if (feat.zona_id) {
                onSelectZonaId(feat.zona_id);
              }
              setDrawerOpen(true);
            }}
            onSelectInmueble={(inm) => {
              setSelectedInmueble(inm);
              if (inm.id_zona) {
                onSelectZonaId(inm.id_zona);
              }
              setDrawerOpen(true);
            }}
            height="100%"
          />

          {/* Drawer Lateral Flotante de Explicabilidad Ley 1523 */}
          <aside
            aria-label="Explicabilidad Ley 1523"
            className={`absolute bottom-4 right-4 top-4 z-20 w-[380px] max-w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl transition-transform duration-300 ease-out ${
              drawerOpen
                ? "translate-x-0"
                : "pointer-events-none translate-x-[calc(100%+2rem)]"
            }`}
          >
            <ZoneExplainabilityPanel
              zone={activeZoneDetail}
              selectedInmueble={selectedInmueble}
              selectedFeature={selectedFeature}
              isExplicitSelection={selectedZonaId !== null}
              onResetSelection={() => {
                setSelectedInmueble(null);
                setSelectedFeature(null);
                onSelectZonaId(null);
              }}
              onCloseDrawer={() => setDrawerOpen(false)}
              onOpenFicha={(code) =>
                onNavigate(`/ficha?ficha=${encodeURIComponent(code)}`)
              }
              onPrintReport={() => window.print()}
            />
          </aside>
        </section>
      )}

      {view === "mapa" && !isGestorMapFirst && (
        <div key="mapa" className="no-print animate-gentle-enter space-y-5">
          <section className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Zonas Monitoreadas"
              value={summary.totales.zonas}
              hint="Ladera, arroyos y cobertura vegetal"
              icon="layers"
              tone="navy"
              valueClass="text-navy-600"
              hintClass="text-green-700"
              activeDot
              onClick={() => onNavigate("/zonas")}
            />
            <KpiCard
              label="Inmuebles Evaluados"
              value={summary.totales.inmuebles}
              hint="Predios bajo supervisión agregada"
              icon="home"
              tone="green"
              valueClass="text-navy-600"
              hintClass="text-ink-soft"
              onClick={() => onNavigate("/zonas")}
            />
            <KpiCard
              label="Puntos Críticos"
              value={summary.totales.criticos}
              hint={`+${summary.totales.altos} en nivel alto bajo vigilancia`}
              icon="alertTriangle"
              tone="red"
              valueClass="text-red-600"
              hintClass="text-ink-soft"
              onClick={() => onNavigate("/zonas")}
            />
            <KpiCard
              label="Vulnerables"
              value={VERIFIED_PUBLIC_VULNERABLES_CRITICOS}
              hint="Personas en exposición crítica (Ley 1581)"
              icon="users"
              tone="amber"
              valueClass="text-navy-600"
              hintClass="text-ink-soft"
              onClick={() => onNavigate("/ficha")}
            />
          </section>

          <PublicPanicBar zones={summary.zonas} />

          <section id="seccion-mapa" className="space-y-3">
            {/* Barra funcional de escenarios de desastre para saltar directo a Inundación / Deslizamiento / Incendio en 2.5D */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-navy-100 bg-white/95 px-3.5 py-2.5 shadow-xs">
              <span className="text-xs font-bold text-navy-600">
                Explorar escenarios en Mapa:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "todas", label: "Panorama BAQ (14)", targetZone: null as string | null },
                  { id: "inundacion", label: "Inundación · ZI-01", targetZone: "ZI-01" },
                  { id: "deslizamiento", label: "Deslizamiento · ZD-01", targetZone: "ZD-01" },
                  { id: "incendio_forestal", label: "Incendio · ZF-01", targetZone: "ZF-01" },
                ].map((preset) => {
                  const active = selectedThreat === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreat(preset.id);
                        onSelectZonaId(preset.targetZone);
                      }}
                      className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-navy-600 text-yellow-400 shadow-xs"
                          : "bg-navy-50 text-navy-600 hover:bg-navy-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowOfficialArroyos((prev) => !prev)}
                  aria-pressed={showOfficialArroyos}
                  className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                    showOfficialArroyos
                      ? "border-sky-400 bg-sky-50 text-sky-800"
                      : "border-navy-100 bg-white text-ink-soft hover:bg-navy-50"
                  }`}
                >
                  Arroyos oficiales (414)
                </button>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="relative h-[450px] sm:h-[520px]">
              <Map25D
                mode="consulta"
                zonasGeoJson={enrichedZonasGeoJson}
                contextLayers={publicContextLayers}
                filters={mapFilters}
                selectedZonaId={selectedZonaId ?? activeZoneDetail.id_zona}
                defaultIsolateZone={selectedZonaId !== null}
                onSelectZona={handleMapSelectZona}
                height="100%"
              />
            </div>

            <ZoneExplainabilityPanel
              zone={activeZoneDetail}
              isExplicitSelection={selectedZonaId !== null}
              onResetSelection={() => onSelectZonaId(null)}
              onOpenFicha={(code) =>
                onNavigate(`/ficha?ficha=${encodeURIComponent(code)}`)
              }
              onPrintReport={() => window.print()}
            />
            </div>
          </section>
        </div>
      )}

      {/* Hoja imprimible limpia para "Descargar Reporte PDF" (Ley 1523 + Ley 1581 sin PII) */}
      <article className="print-only hidden rounded-2xl border border-navy-200 bg-white p-8 text-navy-600">
        <div className="flex items-center justify-between border-b border-navy-200 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-green-700">
              Alcaldía Distrital de Barranquilla · Oficina de Gestión del Riesgo
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold">
              Reporte Zonal Ley 1523 — {activeZoneDetail.id_zona} ({activeZoneDetail.nombre_zona})
            </h1>
          </div>
          <span className="rounded-lg border border-navy-200 px-3 py-1 text-xs font-bold">
            Índice: {activeExplain.indice_riesgo}/100 ({activeExplain.nivel})
          </span>
        </div>
        <p className="mt-4 text-xs text-ink-soft">
          {activeZoneDetail.localidad} · Barrios: {activeZoneDetail.barrios.join(", ")} · Medida recomendada:{" "}
          <strong>{activeExplain.medida}</strong>.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-navy-100 p-3">
            <strong>Amenaza:</strong> {activeExplain.amenaza_pct}%
          </div>
          <div className="rounded-xl border border-navy-100 p-3">
            <strong>Vulnerabilidad Física:</strong> {activeExplain.vuln_fisica_pct}%
          </div>
          <div className="rounded-xl border border-navy-100 p-3">
            <strong>Vulnerabilidad Social:</strong> {activeExplain.vuln_social_pct}%
          </div>
        </div>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-xs">
          {activeExplain.detalles_ley1523.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-6 border-t border-navy-100 pt-3 text-[11px] text-ink-soft">
          Documento generado en cumplimiento estricto de la Ley 1581 de 2012: datos agregados
          territorialmente sin nombres, cédulas, teléfonos ni coordenadas prediales individuales.
        </p>
      </article>

      {/* Vista 2: Dashboard Analítico de Zonas y Barrios */}
      {view === "zonas" && (
        <div className="no-print">
          <ZoneAggregateCards
            zones={filteredZones}
            allZones={summary.zonas}
            searchQuery={searchQuery}
            selectedThreat={selectedThreat}
            onSearchChange={setSearchQuery}
            onThreatChange={setSelectedThreat}
            onSelectInMap={(id) => {
              setHudMode("zonas");
              setSelectedInmueble(null);
              setSelectedFeature(null);
              onSelectZonaId(id);
              setDrawerOpen(true);
              onNavigate(`/consulta?zona=${encodeURIComponent(id)}`);
            }}
          />
        </div>
      )}

      {/* Vista 3: Guía Práctica Preventiva */}
      {view === "guia" && (
        <div className="no-print">
          <PreventionGuidePanel />
        </div>
      )}

      {/* Vista 4: Consulta Controlada de Ficha Familiar (Ley 1581) */}
      {view === "ficha" && (
        <div className="no-print">
          <FichaControladaCard initialCodigo={initialFichaCode} />
        </div>
      )}

      <OpenDataAnalysisPanel />
      <ProximityAlerts zones={summary.zonas} />
      {!(isGestorMapFirst && drawerOpen) && (
        <AssistantDrawer
          zones={summary.zonas}
          selectedZonaId={activeZoneDetail.id_zona}
          onSelectZona={(idZona) => {
            onSelectZonaId(idZona);
            onNavigate("/consulta");
          }}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
