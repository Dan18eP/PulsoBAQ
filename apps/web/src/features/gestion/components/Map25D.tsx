import { useMemo, useState } from "react";
import {
  Map25D as SharedMapLibre25D,
  type Inmueble25DProperties,
  type InmuebleSimulationMap,
  type Map25DFilters,
  type ZonaAmenazaCollection,
} from "../../../components/map";
import { RiskMapHud, riskMapScopeData, type RiskMapScope } from "../../../components/map/RiskMapHud";
import {
  formatThreatLabel,
  type GestionFiltersState,
  type InmueblePriorizadoDto,
  type OpenDataLayerOption,
} from "../types";
import { buildInmuebleMapGeoJson, normalizeThreat } from "../inmuebleMapGeoJson";
import rawZonasClean from "../zonasAmenazaClean.json";
import arroyosUrl from "../../../../../../data/open_data/arroyos.geojson?url";
import bomberosUrl from "../../../../../../data/open_data/bomberos.geojson?url";

const OPEN_MAP_LAYERS = [
  { id: "arroyos_miciudad", url: arroyosUrl, type: "line", color: "#22d3ee" },
  { id: "bomberos_miciudad", url: bomberosUrl, type: "circle", color: "#f472b6" },
] as const;

export interface GestionMap25DProps {
  /** Todos los inmuebles cargados desde PostgreSQL (`GET /api/gestion/inmuebles`) en estado basal */
  baseItems: InmueblePriorizadoDto[];
  /** Inmuebles recalculados tras aplicar el simulador Antes vs. Después (o iguales a baseItems en línea base) */
  simulatedItems: InmueblePriorizadoDto[];
  /** Estado actual de filtros territoriales de `/gestion` */
  filters: GestionFiltersState;
  /** ID del inmueble seleccionado */
  selectedId: string | null;
  /** ID de la zona enfocada */
  selectedZonaId: string | null;
  /** Callback al hacer clic sobre un edificio 2.5D en MapLibre */
  onSelectInmueble: (inmueble: InmueblePriorizadoDto) => void;
  /** Callback al hacer clic sobre un polígono de zona en MapLibre */
  onSelectZonaId?: (idZona: string) => void;
  openDataEnabled: boolean;
  openDataLayers: OpenDataLayerOption[];
}

export function Map25D({
  baseItems,
  simulatedItems,
  filters,
  selectedId,
  selectedZonaId,
  onSelectInmueble,
  onSelectZonaId,
  openDataEnabled,
  openDataLayers,
}: GestionMap25DProps) {
  const [scope, setScope] = useState<RiskMapScope>("predios");
  const zonasGeoJson = useMemo(
    () => rawZonasClean as unknown as ZonaAmenazaCollection,
    [],
  );

  const byIdMap = useMemo(() => {
    const map = new Map<string, InmueblePriorizadoDto>();
    for (const item of simulatedItems) {
      map.set(item.id_inmueble, item);
    }
    return map;
  }, [simulatedItems]);

  const inmueblesGeoJson = useMemo(() => buildInmuebleMapGeoJson(simulatedItems), [simulatedItems]);
  const scopeData = useMemo(() => riskMapScopeData(inmueblesGeoJson), [inmueblesGeoJson]);
  const displayedInmuebles = useMemo(() => {
    if (scope === "zonas") return { ...inmueblesGeoJson, features: [] };
    if (scope === "criticos") return { ...inmueblesGeoJson, features: scopeData.critical };
    if (scope === "vulnerables") return { ...inmueblesGeoJson, features: scopeData.vulnerable };
    return inmueblesGeoJson;
  }, [scope, inmueblesGeoJson, scopeData]);

  // Mapa `feature-state` en vivo para recolorear las extrusiones 3D de MapLibre al simular Antes vs. Después
  const simulationState = useMemo<InmuebleSimulationMap | undefined>(() => {
    if (baseItems === simulatedItems) return undefined;
    const overrides: InmuebleSimulationMap = {};
    let hasChanges = false;

    for (const sim of simulatedItems) {
      overrides[sim.id_inmueble] = {
        puntaje_simulado: sim.puntaje_riesgo,
        nivel_simulado: sim.nivel_riesgo,
      };
      hasChanges = true;
    }

    return hasChanges ? overrides : undefined;
  }, [baseItems, simulatedItems]);

  const mapFilters = useMemo<Map25DFilters>(
    () => ({
      localidad: filters.localidad || undefined,
      barrio: filters.barrio || undefined,
      idZona: filters.id_zona || undefined,
      tipoAmenaza: filters.tipo_amenaza
        ? normalizeThreat(filters.tipo_amenaza)
        : undefined,
      soloObras2026SinVisita: filters.solo_2026_sin_visita || undefined,
      nivelRiesgo: filters.nivel_riesgo || undefined,
    }),
    [
      filters.localidad,
      filters.barrio,
      filters.id_zona,
      filters.tipo_amenaza,
      filters.solo_2026_sin_visita,
      filters.nivel_riesgo,
    ],
  );

  const counts = useMemo(
    () => ({
      CRITICO: simulatedItems.filter((i) => i.nivel_riesgo === "CRITICO")
        .length,
      ALTO: simulatedItems.filter((i) => i.nivel_riesgo === "ALTO").length,
      MODERADO: simulatedItems.filter((i) => i.nivel_riesgo === "MODERADO")
        .length,
      BAJO: simulatedItems.filter((i) => i.nivel_riesgo === "BAJO").length,
    }),
    [simulatedItems],
  );

  const activeOpenLayers = useMemo(
    () => openDataEnabled ? openDataLayers.filter((layer) => layer.enabled) : [],
    [openDataEnabled, openDataLayers],
  );
  const mapContextLayers = useMemo(
    () => OPEN_MAP_LAYERS.filter((layer) =>
      activeOpenLayers.some((active) => active.id === layer.id),
    ),
    [activeOpenLayers],
  );

  const handleMapSelectInmueble = (props: Inmueble25DProperties) => {
    const found = byIdMap.get(props.id_inmueble);
    if (found) {
      onSelectInmueble(found);
    }
  };

  return (
    <section
      aria-labelledby="gestion-map-heading"
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="gestion-map-heading" className="text-sm font-bold text-slate-900">
            Mapa territorial de inmuebles priorizados
          </h2>
          {filters.tipo_amenaza && (
            <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
              Amenaza: {formatThreatLabel(filters.tipo_amenaza)}
            </span>
          )}
          {openDataEnabled && activeOpenLayers.length > 0 && (
            <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] text-sky-800">
              Contexto abierto: {activeOpenLayers.map((l) => l.label).join(" · ")}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-red-800">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            Crítico ({counts.CRITICO})
          </span>
          <span className="inline-flex items-center gap-1 text-orange-800">
            <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />
            Alto ({counts.ALTO})
          </span>
          <span className="inline-flex items-center gap-1 text-amber-800">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Moderado ({counts.MODERADO})
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-800">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Bajo ({counts.BAJO})
          </span>
        </div>
      </div>

      <div className="border-b border-slate-200 bg-white px-4 py-2">
        <RiskMapHud
          scope={scope}
          onChange={setScope}
          zones={new Set(zonasGeoJson.features
            .filter(({ properties }) => properties.elemento === "zona")
            .map(({ properties }) => properties.id_zona)).size}
          properties={baseItems.length}
          critical={scopeData.critical.length}
          vulnerable={scopeData.vulnerablePeople}
          criticalPeople={scopeData.criticalPeople}
          loaded={baseItems.length > 0}
        />
      </div>
      <SharedMapLibre25D
        mode="gestion"
        defaultIsolateZone={false}
        fitManagedTerritory
        zonasGeoJson={zonasGeoJson}
        inmueblesGeoJson={displayedInmuebles}
        filters={mapFilters}
        simulationState={simulationState}
        contextLayers={mapContextLayers}
        selectedInmuebleId={selectedId}
        selectedZonaId={selectedZonaId}
        height="clamp(600px, 72vh, 760px)"
        className="rounded-none border-0 [&_.maplibregl-ctrl-attrib]:hidden"
        onSelectInmueble={handleMapSelectInmueble}
        onSelectZona={(zona) => onSelectZonaId?.(zona.id_zona)}
      />
    </section>
  );
}
