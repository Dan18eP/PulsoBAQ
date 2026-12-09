import { useEffect, useMemo, useState } from "react";
import {
  Map25D,
  type TipoAmenaza,
  type ZonaAmenazaProperties,
} from "../../components/map";
import { PulsoBrand } from "../../components/ui/PulsoBrand";
import { PulsoIcon } from "../../components/ui/PulsoIcon";
import { ActiveAlertsBanner } from "./components/ActiveAlertsBanner";
import { FichaControladaCard } from "./components/FichaControladaCard";
import { PreventionGuidePanel } from "./components/PreventionGuidePanel";
import { ZoneAggregateCards } from "./components/ZoneAggregateCards";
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

export type PublicPortalView = "mapa" | "zonas" | "guia" | "ficha";

const VIEW_BANNER_SUMMARY: Record<
  PublicPortalView,
  { title: string; description: string }
> = {
  mapa: {
    title: "Mapa 2.5D de Amenazas y Ciudad",
    description:
      "Explora en 2.5D las 14 zonas de amenaza, arroyos, vegetación y equipamiento urbano de Barranquilla bajo Ley 1581.",
  },
  zonas: {
    title: "Zonas y Barrios Monitoreados",
    description:
      "Consulta los conteos agregados por zona (ZI, ZD, ZF) sin datos personales y salta directo a su ubicación en el mapa 2.5D.",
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
  onSelectZonaId: (idZona: string | null) => void;
  onNavigate: (to: string) => void;
}

export function ConsultaPage({
  view,
  initialFichaCode = "",
  selectedZonaId,
  onSelectZonaId,
  onNavigate,
}: ConsultaPageProps) {
  const [summary, setSummary] = useState<PublicSummaryResponse>(
    VERIFIED_PUBLIC_SUMMARY,
  );
  const [alertsResult, setAlertsResult] = useState<PublicAlertsFetchResult>({
    alerts: [],
    status: "ok",
  });
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedThreat, setSelectedThreat] = useState<string>("todas");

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

  const selectedZoneDetail: PublicZoneAggregate | null = useMemo(
    () => summary.zonas.find((z) => z.id_zona === selectedZonaId) ?? null,
    [summary.zonas, selectedZonaId],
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

  const mapFilters = useMemo(
    () => ({
      tipoAmenaza:
        selectedThreat !== "todas"
          ? (selectedThreat as TipoAmenaza)
          : undefined,
    }),
    [selectedThreat],
  );

  const handleMapSelectZona = (zonaProps: ZonaAmenazaProperties) => {
    if (zonaProps.id_zona) {
      onSelectZonaId(zonaProps.id_zona);
    }
  };

  const bannerCopy = VIEW_BANNER_SUMMARY[view];

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Tarjeta institucional 100% color plano Navy (#142334), resumiendo la vista activa */}
      <section className="rounded-2xl bg-navy-600 p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="mb-3 flex h-1.5 w-20 overflow-hidden rounded-full" aria-hidden="true">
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

          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <img
              src="/brand/alcaldia-barranquilla-blanco.png"
              alt="Alcaldía de Barranquilla"
              className="hidden h-9 w-auto object-contain opacity-95 sm:block"
            />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-yellow-300">
              {isLiveApi ? "Conectado a API Distrital" : "Dataset Oficial 14 Zonas"}
            </span>
          </div>
        </div>
      </section>

      {/* Estado de alertas vigentes (distingue ok vacío vs unavailable) */}
      <ActiveAlertsBanner
        alertsResult={alertsResult}
        onSelectZone={(idZona) => {
          onSelectZonaId(idZona);
          onNavigate("/consulta");
        }}
      />

      {/* Vista 1: Mapa 2.5D + Vegetación + Inspector Zonal */}
      {view === "mapa" && (
        <div className="animate-gentle-enter space-y-5">
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="card-alcaldia p-4">
              <p className="text-xs font-medium text-ink-soft">
                Zonas Monitoreadas
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-navy-600">
                {summary.totales.zonas}
              </p>
              <p className="mt-1 text-[11px] font-medium text-green-700">
                7 inundación · 5 ladera · 2 vegetal
              </p>
            </div>

            <div className="card-alcaldia p-4">
              <p className="text-xs font-medium text-ink-soft">
                Viviendas Evaluadas (Agregado)
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-navy-600">
                {summary.totales.inmuebles}
              </p>
              <p className="mt-1 text-[11px] text-ink-soft">
                Cero datos personales ni coordenadas prediales
              </p>
            </div>

            <div className="card-alcaldia p-4">
              <p className="text-xs font-medium text-ink-soft">
                Prioridad Crítica Zonal
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-red-600">
                {summary.totales.criticos}
              </p>
              <p className="mt-1 text-[11px] text-ink-soft">
                +{summary.totales.altos} en nivel alto bajo vigilancia
              </p>
            </div>
          </section>

          <section
            id="seccion-mapa"
            className="grid gap-4 lg:grid-cols-[1fr_340px]"
          >
            <div className="relative h-[430px] sm:h-[500px]">
              <Map25D
                mode="consulta"
                zonasGeoJson={enrichedZonasGeoJson}
                filters={mapFilters}
                selectedZonaId={selectedZonaId}
                onSelectZona={handleMapSelectZona}
                height="100%"
              />
            </div>

            <aside className="card-alcaldia flex flex-col justify-between p-5">
              {selectedZoneDetail ? (
                <div className="animate-gentle-enter">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-navy-600 px-2.5 py-1 font-mono text-xs font-bold text-yellow-400">
                      {selectedZoneDetail.id_zona}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectZonaId(null)}
                      className="text-xs font-semibold text-ink-soft hover:text-navy-600"
                    >
                      Limpiar
                    </button>
                  </div>

                  <h3 className="mt-2.5 font-display text-lg font-bold text-navy-600">
                    {selectedZoneDetail.nombre_zona}
                  </h3>
                  <p className="mt-1 text-xs text-ink-soft">
                    {selectedZoneDetail.localidad} · Barrios:{" "}
                    <strong className="text-navy-600">
                      {selectedZoneDetail.barrios.join(", ")}
                    </strong>
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
                      <span className="block text-[10px] text-ink-muted">
                        Viviendas en zona
                      </span>
                      <strong className="font-display text-lg text-navy-600">
                        {selectedZoneDetail.total_inmuebles}
                      </strong>
                    </div>
                    <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-3">
                      <span className="block text-[10px] text-ink-muted">
                        Umbral lluvia
                      </span>
                      <strong className="font-display text-lg text-green-700">
                        {selectedZoneDetail.umbral_lluvia_mm_h !== null
                          ? `${selectedZoneDetail.umbral_lluvia_mm_h} mm/h`
                          : "Temp. seca"}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs">
                    <p className="font-semibold text-navy-600">
                      Distribución agregada:
                    </p>
                    <div className="flex justify-between text-red-700">
                      <span>Crítico (85–100):</span>
                      <strong>
                        {selectedZoneDetail.conteos_por_nivel.CRITICO}
                      </strong>
                    </div>
                    <div className="flex justify-between text-orange-700">
                      <span>Alto (70–84):</span>
                      <strong>
                        {selectedZoneDetail.conteos_por_nivel.ALTO}
                      </strong>
                    </div>
                    <div className="flex justify-between text-yellow-700">
                      <span>Moderado (40–69):</span>
                      <strong>
                        {selectedZoneDetail.conteos_por_nivel.MODERADO}
                      </strong>
                    </div>
                    <div className="flex justify-between text-green-700">
                      <span>Bajo (0–39):</span>
                      <strong>
                        {selectedZoneDetail.conteos_por_nivel.BAJO}
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2.5">
                    <PulsoBrand variant="symbol" />
                    <span className="badge-clean bg-green-50 text-green-700">
                      Mapa 2.5D Interactivo
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-navy-600">
                    Selecciona una zona o barrio
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
                    Toca cualquier polígono de inundación, deslizamiento o
                    cobertura vegetal en el mapa 2.5D para revisar el resumen
                    agregado de tu sector y su umbral de lluvia.
                  </p>
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate("/zonas")}
                  className="btn-pulso btn-pulso-outline w-full"
                >
                  <PulsoIcon name="grid" className="h-4 w-4 text-navy-600" />
                  <span>Ver 14 Zonas y Barrios</span>
                </button>

                <div className="rounded-xl border border-green-200 bg-green-50/70 p-3 text-[11px] leading-relaxed text-navy-600">
                  <strong className="text-green-700">Garantía Ley 1581:</strong>{" "}
                  En el mapa público nunca se muestran predios individuales,
                  grupos SISBÉN ni teléfonos.
                </div>
              </div>
            </aside>
          </section>
        </div>
      )}

      {/* Vista 2: Vista propia e independiente de Zonas y Barrios Monitoreados */}
      {view === "zonas" && (
        <ZoneAggregateCards
          zones={filteredZones}
          searchQuery={searchQuery}
          selectedThreat={selectedThreat}
          selectedZonaId={selectedZonaId}
          onChangeSearch={setSearchQuery}
          onChangeThreat={setSelectedThreat}
          onSelectZona={(id) => {
            onSelectZonaId(id);
            onNavigate("/consulta");
          }}
        />
      )}

      {/* Vista 3: Guía Práctica Preventiva */}
      {view === "guia" && <PreventionGuidePanel />}

      {/* Vista 4: Consulta Controlada de Ficha Familiar */}
      {view === "ficha" && (
        <FichaControladaCard initialCodigo={initialFichaCode} />
      )}
    </div>
  );
}
