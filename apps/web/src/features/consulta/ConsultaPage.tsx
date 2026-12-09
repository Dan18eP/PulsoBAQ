import { useEffect, useMemo, useState } from "react";
import { Map25D, type TipoAmenaza, type ZonaAmenazaProperties } from "../../components/map";
import { ActiveAlertsBanner } from "./components/ActiveAlertsBanner";
import { FichaControladaCard } from "./components/FichaControladaCard";
import { PreventionGuidePanel } from "./components/PreventionGuidePanel";
import { ZoneAggregateCards } from "./components/ZoneAggregateCards";
import { fetchActivePublicAlerts, fetchPublicSummary } from "./consultaApi";
import type {
  PublicOpenRainAlert,
  PublicSummaryResponse,
  PublicZoneAggregate,
} from "./types";
import {
  filterPublicZones,
  VERIFIED_PUBLIC_SUMMARY,
} from "./verifiedPublicData";
import { VERIFIED_ZONAS_GEOJSON } from "./verifiedZonasGeoJson";

interface ConsultaPageProps {
  initialFichaCode?: string;
}

export function ConsultaPage({ initialFichaCode = "" }: ConsultaPageProps) {
  const [summary, setSummary] = useState<PublicSummaryResponse>(
    VERIFIED_PUBLIC_SUMMARY,
  );
  const [activeAlerts, setActiveAlerts] = useState<PublicOpenRainAlert[] | null>(null);
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedThreat, setSelectedThreat] = useState<string>("todas");
  const [selectedZonaId, setSelectedZonaId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchPublicSummary(), fetchActivePublicAlerts()]).then(
      ([summaryRes, alertsRes]) => {
        if (!active) return;
        setSummary(summaryRes.summary);
        setIsLiveApi(summaryRes.isLiveApi);
        setActiveAlerts(alertsRes);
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

  // Enriquecemos las propiedades agregadas del GeoJSON zonal (cero predios / cero PII)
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
      setSelectedZonaId(zonaProps.id_zona);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
      {/* Encabezado y KPIs agregados sin PII */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 shadow-lg sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
              Protección Ley 1581 · Cero Datos de Hogares
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-300">
              {isLiveApi
                ? "Conectado a /api/public/summary"
                : "Dataset Oficial Auditado (14 zonas)"}
            </span>
          </div>
          <a
            href="#seccion-ficha"
            className="inline-flex min-h-[40px] items-center rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-300 transition hover:bg-sky-500/25"
          >
            Tengo un código de Ficha Familiar →
          </a>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <span className="text-[11px] text-slate-400">
              Zonas Monitoreadas
            </span>
            <p className="mt-0.5 text-xl font-black text-white">
              {summary.totales.zonas}
            </p>
            <span className="text-[10px] text-slate-400">
              7 inundación · 5 ladera · 2 vegetal
            </span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <span className="text-[11px] text-slate-400">
              Viviendas Evaluadas
            </span>
            <p className="mt-0.5 text-xl font-black text-white">
              {summary.totales.inmuebles}
            </p>
            <span className="text-[10px] text-slate-400">
              Agregado territorial sin coordenadas
            </span>
          </div>

          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
            <span className="text-[11px] text-rose-200">
              Riesgo Crítico Zonal
            </span>
            <p className="mt-0.5 text-xl font-black text-rose-300">
              {summary.totales.criticos}
            </p>
            <span className="text-[10px] text-rose-200/80">
              Prioridad inmediata de prevención
            </span>
          </div>

          <div className="rounded-xl border border-orange-500/25 bg-orange-500/10 p-3">
            <span className="text-[11px] text-orange-200">
              Riesgo Alto Zonal
            </span>
            <p className="mt-0.5 text-xl font-black text-orange-300">
              {summary.totales.altos}
            </p>
            <span className="text-[10px] text-orange-200/80">
              Mitigación y vigilancia activa
            </span>
          </div>
        </div>
      </section>

      {/* Alertas vigentes por lluvia sobre umbral (estado vacío si no hay vigentes) */}
      <ActiveAlertsBanner
        alerts={activeAlerts}
        onSelectZone={(idZona) => setSelectedZonaId(idZona)}
      />

      {/* Mapa 2.5D Zonal (mode="consulta" -> omite estrictamente predios individuales) + Panel/Sheet */}
      <section
        id="seccion-mapa"
        className="grid gap-4 lg:grid-cols-[1fr_340px]"
      >
        <div className="relative h-[400px] sm:h-[470px]">
          <Map25D
            mode="consulta"
            zonasGeoJson={enrichedZonasGeoJson}
            filters={mapFilters}
            selectedZonaId={selectedZonaId}
            onSelectZona={handleMapSelectZona}
            height="100%"
          />
        </div>

        {/* Detalle agregado de zona seleccionada (Bottom card en móvil / lateral en desktop) */}
        <aside className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          {selectedZoneDetail ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
                  {selectedZoneDetail.id_zona}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedZonaId(null)}
                  className="min-h-[36px] rounded-lg px-2.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  Limpiar selección
                </button>
              </div>

              <h3 className="mt-2.5 text-base font-bold text-white">
                {selectedZoneDetail.nombre_zona}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {selectedZoneDetail.localidad} · Barrios:{" "}
                <strong>{selectedZoneDetail.barrios.join(", ")}</strong>
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                  <span className="block text-[10px] text-slate-400">
                    Viviendas en la zona
                  </span>
                  <strong className="text-base text-white">
                    {selectedZoneDetail.total_inmuebles}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-2.5">
                  <span className="block text-[10px] text-slate-400">
                    Umbral lluvia
                  </span>
                  <strong className="text-base text-sky-300">
                    {selectedZoneDetail.umbral_lluvia_mm_h !== null
                      ? `${selectedZoneDetail.umbral_lluvia_mm_h} mm/h`
                      : "Temporada seca"}
                  </strong>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                <p className="font-semibold text-slate-200">
                  Resumen por nivel de riesgo:
                </p>
                <div className="flex justify-between text-rose-300">
                  <span>Crítico (85–100):</span>
                  <strong>
                    {selectedZoneDetail.conteos_por_nivel.CRITICO}
                  </strong>
                </div>
                <div className="flex justify-between text-orange-300">
                  <span>Alto (70–84):</span>
                  <strong>{selectedZoneDetail.conteos_por_nivel.ALTO}</strong>
                </div>
                <div className="flex justify-between text-yellow-200">
                  <span>Moderado (40–69):</span>
                  <strong>
                    {selectedZoneDetail.conteos_por_nivel.MODERADO}
                  </strong>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Bajo (0–39):</span>
                  <strong>{selectedZoneDetail.conteos_por_nivel.BAJO}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                Mapa Zonal 2.5D Interactivo
              </span>
              <h3 className="mt-3 text-base font-bold text-white">
                Selecciona un polígono o tarjeta de zona
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Toca cualquier polígono de amenaza en el mapa 2.5D (o cambia
                entre vista Vectorial y Satelital Esri en la leyenda) para
                revisar el diagnóstico agregado de tu barrio y umbral de alerta.
              </p>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-[11px] leading-relaxed text-slate-300">
            <strong className="text-emerald-300">Garantía Ley 1581:</strong> En
            este visor público no se cargan predios individuales, grupos SISBÉN
            ni teléfonos de hogares.
          </div>
        </aside>
      </section>

      {/* Tarjetas agregadas filtrables */}
      <ZoneAggregateCards
        zones={filteredZones}
        searchQuery={searchQuery}
        selectedThreat={selectedThreat}
        selectedZonaId={selectedZonaId}
        onChangeSearch={setSearchQuery}
        onChangeThreat={setSelectedThreat}
        onSelectZona={(id) => setSelectedZonaId(id)}
      />

      {/* Guía práctica preventiva */}
      <PreventionGuidePanel />

      {/* Consulta controlada de ficha familiar + Habeas Data */}
      <FichaControladaCard initialCodigo={initialFichaCode} />
    </div>
  );
}
