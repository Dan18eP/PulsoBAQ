import { useMemo } from "react";
import {
  Map25D as SharedMapLibre25D,
  type Inmueble25DCollection,
  type Inmueble25DFeature,
  type Inmueble25DProperties,
  type InmuebleSimulationMap,
  type Map25DFilters,
  type NivelAmenaza,
  type OfficialMeasure,
  type TipoAmenaza,
  type ZonaAmenazaCollection,
} from "../../../components/map";
import {
  formatThreatLabel,
  type GestionFiltersState,
  type InmueblePriorizadoDto,
  type OpenDataLayerOption,
} from "../types";
import rawZonasClean from "../zonasAmenazaClean.json";
const arroyosUrl = new URL("../../../../../../data/open_data/arroyos.geojson", import.meta.url).href;
const bomberosUrl = new URL("../../../../../../data/open_data/bomberos.geojson", import.meta.url).href;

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

interface RawPolygonGeometry {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

function isValidPolygonGeometry(geom: unknown): geom is RawPolygonGeometry {
  if (!geom || typeof geom !== "object") return false;
  const g = geom as { type?: unknown; coordinates?: unknown };
  return (
    (g.type === "Polygon" || g.type === "MultiPolygon") &&
    Array.isArray(g.coordinates)
  );
}

/**
 * Construye una huella rectangular WGS84 proporcional a `area_construida_m2 / num_pisos`
 * si el registro en BD aún no trae `geometry_geojson` precalculado.
 */
function buildFootprintPolygon(
  lat: number,
  lng: number,
  areaConstruidaM2: number,
  numPisos: number,
): { type: "Polygon"; coordinates: number[][][] } {
  const footprintM2 = Math.max(24, areaConstruidaM2 / Math.max(1, numPisos));
  const halfSideM = Math.sqrt(footprintM2) / 2;
  const dLat = halfSideM / 110_574;
  const dLng = halfSideM / (111_320 * Math.cos((lat * Math.PI) / 180));

  return {
    type: "Polygon",
    coordinates: [
      [
        [lng - dLng, lat - dLat],
        [lng + dLng, lat - dLat],
        [lng + dLng, lat + dLat],
        [lng - dLng, lat + dLat],
        [lng - dLng, lat - dLat],
      ],
    ],
  };
}

function normalizeThreat(tipo: string): TipoAmenaza {
  if (
    tipo === "inundacion" ||
    tipo === "deslizamiento" ||
    tipo === "incendio_forestal"
  ) {
    return tipo;
  }
  return "inundacion";
}

function normalizeNivelAmenaza(nivel: string): NivelAmenaza {
  const clean = nivel.trim().toLowerCase();
  if (clean === "alta" || clean === "media" || clean === "baja") {
    return clean;
  }
  return "media";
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

  const inmueblesGeoJson = useMemo<Inmueble25DCollection>(() => {
    const features: Inmueble25DFeature[] = baseItems.map((item) => {
      const geometry = isValidPolygonGeometry(item.geometry_geojson)
        ? (item.geometry_geojson as Inmueble25DFeature["geometry"])
        : buildFootprintPolygon(
            item.latitud,
            item.longitud,
            item.area_construida_m2,
            item.num_pisos,
          );

      const altura = Math.max(3.2, Number((item.num_pisos * 3.2).toFixed(1)));

      return {
        type: "Feature",
        id: item.id_inmueble,
        properties: {
          id_inmueble: item.id_inmueble,
          id_zona: item.id_zona,
          barrio: item.barrio,
          localidad: item.localidad,
          tipo_amenaza: normalizeThreat(item.tipo_amenaza),
          nivel_amenaza: normalizeNivelAmenaza(item.nivel_amenaza),
          altura,
          num_pisos: item.num_pisos,
          anio_construccion_aprox: item.anio_construccion_aprox ?? undefined,
          construccion_nueva_2026: item.construccion_nueva_2026,
          sin_visita_tecnica: item.sin_visita_tecnica,
          tipo_ocupacion: item.tipo_ocupacion,
          estado_estructural: item.estado_estructural,
          material_predominante: item.material_predominante,
          num_hogares: item.num_hogares,
          num_personas: item.num_personas,
          menores_5: item.menores_5,
          adultos_mayores: item.adultos_mayores,
          personas_discapacidad: item.personas_discapacidad,
          score_amenaza: item.score_amenaza,
          vuln_fisica: item.vuln_fisica,
          vuln_social: item.vuln_social,
          exposicion_factor: item.exposicion_factor,
          puntaje_riesgo: item.puntaje_riesgo,
          nivel_riesgo: item.nivel_riesgo,
          medida_recomendada: item.medida_recomendada as OfficialMeasure,
          posicion_priorizacion: item.posicion_priorizacion,
        },
        geometry,
      };
    });

    return {
      type: "FeatureCollection",
      features,
    };
  }, [baseItems]);

  // Mapa `feature-state` en vivo para recolorear las extrusiones 3D de MapLibre al simular Antes vs. Después
  const simulationState = useMemo<InmuebleSimulationMap | undefined>(() => {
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
  }, [simulatedItems]);

  const mapFilters = useMemo<Map25DFilters>(
    () => ({
      localidad: filters.localidad || undefined,
      barrio: filters.barrio || undefined,
      idZona: filters.id_zona || undefined,
      tipoAmenaza: filters.tipo_amenaza
        ? normalizeThreat(filters.tipo_amenaza)
        : undefined,
      soloObras2026SinVisita: filters.solo_2026_sin_visita || undefined,
    }),
    [
      filters.localidad,
      filters.barrio,
      filters.id_zona,
      filters.tipo_amenaza,
      filters.solo_2026_sin_visita,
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
      aria-label="Gemelo Digital 2.5D MapLibre GL JS de zonas de amenaza e inmuebles"
      className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Gemelo Digital 2.5D (MapLibre GL JS) · 14 Zonas + {baseItems.length}{" "}
            Inmuebles
          </h2>
          {filters.tipo_amenaza && (
            <span className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
              Amenaza: {formatThreatLabel(filters.tipo_amenaza)}
            </span>
          )}
          {openDataEnabled && activeOpenLayers.length > 0 && (
            <span className="rounded-md border border-sky-500/40 bg-sky-950 px-2 py-0.5 text-[10px] text-sky-200">
              Contexto abierto: {activeOpenLayers.map((l) => l.label).join(" · ")}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-red-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
            Crítico ({counts.CRITICO})
          </span>
          <span className="inline-flex items-center gap-1 text-orange-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />
            Alto ({counts.ALTO})
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
            Moderado ({counts.MODERADO})
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Bajo ({counts.BAJO})
          </span>
        </div>
      </div>

      <SharedMapLibre25D
        mode="gestion"
        zonasGeoJson={zonasGeoJson}
        inmueblesGeoJson={inmueblesGeoJson}
        filters={mapFilters}
        simulationState={simulationState}
        contextLayers={mapContextLayers}
        selectedInmuebleId={selectedId}
        selectedZonaId={selectedZonaId}
        height="460px"
        className="rounded-none border-0"
        onSelectInmueble={handleMapSelectInmueble}
        onSelectZona={(zona) => onSelectZonaId?.(zona.id_zona)}
      />
    </section>
  );
}
