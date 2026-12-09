import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  type GeoJSONSource,
  type LayerSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  BARRANQUILLA_CITY_DETAILS_GEOJSON,
  filterFeaturesInBounds,
  type ViewportBounds,
} from "./cityDetailsGeoJson";
import { MapLegend } from "./MapLegend";
import { SAMPLE_INMUEBLES_MOCK, SAMPLE_ZONAS_MOCK } from "./sampleMock";
import {
  buildInmueblesFilter,
  buildZonasFilter,
  createOfflineBarranquillaStyle,
  DEFAULT_CAMERA,
  ESRI_SATELLITE_STYLE,
  EXTRUSION_HEIGHT_EXPR,
  OPENFREEMAP_LIBERTY_STYLE,
  RISK_COLOR_EXPR,
  THREAT_COLORS,
  VEGETATION_COLOR_EXPR,
} from "./styles";
import type {
  Inmueble25DProperties,
  Map25DBaseStyle,
  Map25DProps,
  ZonaAmenazaProperties,
} from "./types";
import { BARRANQUILLA_VEGETATION_GEOJSON } from "./vegetationGeoJson";

const ZONAS_SOURCE_ID = "pulsobq-zonas";
const INMUEBLES_SOURCE_ID = "pulsobq-inmuebles";
const VEGETATION_SOURCE_ID = "pulsobq-vegetation";
const CITY_DETAILS_SOURCE_ID = "pulsobq-city-details";

const LAYER_IDS = {
  contextBuildings3d: "pulsobq-context-buildings-3d",
  vegetation3d: "pulsobq-vegetation-3d",
  cityRiverFill: "pulsobq-city-river-fill",
  cityRiverLine: "pulsobq-city-river-line",
  cityPools: "pulsobq-city-pools",
  cityPublic3d: "pulsobq-city-public-3d",
  cityPoles3d: "pulsobq-city-poles-3d",
  zonasFill: "pulsobq-zonas-fill",
  zonasOutline: "pulsobq-zonas-outline",
  caucesLine: "pulsobq-cauces-line",
  inmueblesExtrusion: "pulsobq-inmuebles-extrusion",
  inmuebles2026Highlight: "pulsobq-inmuebles-2026-highlight",
} as const;

function getMapViewportBounds(map: MapLibreMap): ViewportBounds {
  const b = map.getBounds();
  return {
    west: b.getWest(),
    south: b.getSouth(),
    east: b.getEast(),
    north: b.getNorth(),
  };
}

function computeFeatureCenter(
  coordinates: unknown,
): [number, number] | null {
  const pts: number[][] = [];
  const collect = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (
      node.length >= 2 &&
      typeof node[0] === "number" &&
      typeof node[1] === "number"
    ) {
      pts.push([node[0], node[1]]);
      return;
    }
    node.forEach(collect);
  };
  collect(coordinates);
  if (pts.length === 0) return null;
  const sum = pts.reduce(
    (acc, p) => [acc[0] + p[0], acc[1] + p[1]],
    [0, 0],
  );
  return [sum[0] / pts.length, sum[1] / pts.length];
}

export function Map25D({
  mode,
  zonasGeoJson,
  inmueblesGeoJson,
  filters,
  simulationState,
  selectedInmuebleId,
  selectedZonaId,
  defaultBaseStyle = "liberty",
  darkMode = false,
  height = "100%",
  className = "",
  onSelectZona,
  onSelectInmueble,
}: Map25DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const compassNeedleRef = useRef<SVGSVGElement | null>(null);

  const [baseStyle, setBaseStyle] = useState<Map25DBaseStyle>(defaultBaseStyle);
  const [showVegetation, setShowVegetation] = useState(true);
  const [isStyleLoading, setIsStyleLoading] = useState(true);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);

  const onSelectZonaRef = useRef(onSelectZona);
  const onSelectInmuebleRef = useRef(onSelectInmueble);
  onSelectZonaRef.current = onSelectZona;
  onSelectInmuebleRef.current = onSelectInmueble;

  const activeZonas = useMemo(
    () => zonasGeoJson ?? SAMPLE_ZONAS_MOCK,
    [zonasGeoJson],
  );

  // Ley 1581 de 2012: en modo 'consulta' jamás cargamos predios individuales al mapa.
  const activeInmuebles = useMemo(
    () => (mode === "consulta" ? null : (inmueblesGeoJson ?? SAMPLE_INMUEBLES_MOCK)),
    [mode, inmueblesGeoJson],
  );

  /**
   * Viewport culling estricto: actualiza las fuentes GeoJSON para que MapLibre
   * renderice ÚNICAMENTE las geometrías visibles dentro de `map.getBounds()`.
   */
  const syncViewportSources = useCallback(
    (map: MapLibreMap) => {
      const bounds = getMapViewportBounds(map);

      const vegSrc = map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource | undefined;
      if (vegSrc) {
        vegSrc.setData(filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds));
      }

      const citySrc = map.getSource(CITY_DETAILS_SOURCE_ID) as GeoJSONSource | undefined;
      if (citySrc) {
        citySrc.setData(filterFeaturesInBounds(BARRANQUILLA_CITY_DETAILS_GEOJSON, bounds));
      }

      const zonasSrc = map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource | undefined;
      if (zonasSrc) {
        zonasSrc.setData(filterFeaturesInBounds(activeZonas, bounds));
      }

      if (mode !== "consulta" && activeInmuebles) {
        const inmSrc = map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource | undefined;
        if (inmSrc) {
          inmSrc.setData(filterFeaturesInBounds(activeInmuebles, bounds));
        }
      }
    },
    [activeZonas, activeInmuebles, mode],
  );

  const applyDomainLayers = useCallback(
    (map: MapLibreMap) => {
      if (!map.isStyleLoaded()) return;

      const bounds = getMapViewportBounds(map);
      const style = map.getStyle();
      let buildingSourceId: string | undefined;
      let buildingSourceLayer: string | undefined;
      let insertBeforeId: string | undefined;

      // Enriquecer terreno y áreas verdes del mapa base para eliminar zonas blancas planas
      style?.layers?.forEach((layer: LayerSpecification) => {
        const lWithSource = layer as { source?: string; "source-layer"?: string };
        const lid = layer.id.toLowerCase();

        if (!darkMode && layer.type === "background") {
          try {
            map.setPaintProperty(layer.id, "background-color", "#eef3eb");
          } catch {
            // Capa no mutable
          }
        }

        if (
          !darkMode &&
          layer.type === "fill" &&
          (lid.includes("park") ||
            lid.includes("grass") ||
            lid.includes("wood") ||
            lid.includes("forest") ||
            lid.includes("green"))
        ) {
          try {
            map.setPaintProperty(layer.id, "fill-color", "#bbf7d0");
            map.setPaintProperty(layer.id, "fill-opacity", 0.85);
          } catch {
            // Capa no mutable
          }
        }

        if (!buildingSourceId && lWithSource["source-layer"] === "building" && lWithSource.source) {
          buildingSourceId = lWithSource.source;
          buildingSourceLayer = lWithSource["source-layer"];
        }
        if (layer.type === "fill-extrusion" && !layer.id.startsWith("pulsobq-")) {
          try {
            map.setLayoutProperty(layer.id, "visibility", "none");
          } catch {
            // Capa de estilo externo no mutable
          }
        }
        if (
          !insertBeforeId &&
          layer.type === "symbol" &&
          (layer.id.includes("label") || layer.id.includes("highway-name"))
        ) {
          insertBeforeId = layer.id;
        }
      });

      // Edificios contextuales 2.5D en piedra clara
      if (
        buildingSourceId &&
        map.getSource(buildingSourceId) &&
        !map.getLayer(LAYER_IDS.contextBuildings3d)
      ) {
        map.addLayer(
          {
            id: LAYER_IDS.contextBuildings3d,
            source: buildingSourceId,
            "source-layer": buildingSourceLayer,
            type: "fill-extrusion",
            minzoom: 13.8,
            filter: ["!", ["has", "hide_3d"]],
            paint: {
              "fill-extrusion-color": darkMode ? "#1e293b" : "#dce3ec",
              "fill-extrusion-height": [
                "interpolate",
                ["linear"],
                ["zoom"],
                13.8,
                0,
                14.8,
                ["max", 6, ["coalesce", ["get", "render_height"], 10]],
              ],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.55,
            },
          },
          insertBeforeId,
        );
      }

      // 1. Vegetación 2.5D (solo lo visible en viewport)
      const visibleVeg = filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds);
      if (!map.getSource(VEGETATION_SOURCE_ID)) {
        map.addSource(VEGETATION_SOURCE_ID, {
          type: "geojson",
          data: visibleVeg,
        });
      } else {
        (map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource).setData(visibleVeg);
      }

      if (!map.getLayer(LAYER_IDS.vegetation3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetation3d,
            type: "fill-extrusion",
            source: VEGETATION_SOURCE_ID,
            layout: {
              visibility: showVegetation ? "visible" : "none",
            },
            paint: {
              "fill-extrusion-color": VEGETATION_COLOR_EXPR,
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 5],
              "fill-extrusion-base": 0,
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.78,
            },
          },
          insertBeforeId,
        );
      } else {
        map.setLayoutProperty(
          LAYER_IDS.vegetation3d,
          "visibility",
          showVegetation ? "visible" : "none",
        );
      }

      // 2. Simulación Urbana Realista: Ríos, Piscinas, Estructuras Públicas y Postes (Viewport Culling estricto + LOD)
      const visibleCity = filterFeaturesInBounds(BARRANQUILLA_CITY_DETAILS_GEOJSON, bounds);
      if (!map.getSource(CITY_DETAILS_SOURCE_ID)) {
        map.addSource(CITY_DETAILS_SOURCE_ID, {
          type: "geojson",
          data: visibleCity,
        });
      } else {
        (map.getSource(CITY_DETAILS_SOURCE_ID) as GeoJSONSource).setData(visibleCity);
      }

      if (!map.getLayer(LAYER_IDS.cityRiverFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityRiverFill,
            type: "fill",
            source: CITY_DETAILS_SOURCE_ID,
            filter: ["all", ["==", ["get", "tipo"], "rio"], ["==", ["geometry-type"], "Polygon"]],
            paint: {
              "fill-color": "#60a5fa",
              "fill-opacity": 0.65,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityRiverLine)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityRiverLine,
            type: "line",
            source: CITY_DETAILS_SOURCE_ID,
            filter: ["all", ["==", ["get", "tipo"], "rio"], ["==", ["geometry-type"], "LineString"]],
            paint: {
              "line-color": "#38bdf8",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 6],
              "line-opacity": 0.85,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityPools)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityPools,
            type: "fill",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 13.6,
            filter: ["==", ["get", "tipo"], "piscina"],
            paint: {
              "fill-color": ["coalesce", ["get", "color"], "#06b6d4"],
              "fill-outline-color": "#ffffff",
              "fill-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityPublic3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityPublic3d,
            type: "fill-extrusion",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 12.6,
            filter: ["==", ["get", "tipo"], "estructura_publica"],
            paint: {
              "fill-extrusion-color": ["coalesce", ["get", "color"], "#142334"],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 16],
              "fill-extrusion-base": 0,
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.9,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityPoles3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityPoles3d,
            type: "fill-extrusion",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 14.8,
            filter: ["==", ["get", "tipo"], "poste"],
            paint: {
              "fill-extrusion-color": "#64748b",
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 9],
              "fill-extrusion-base": 0,
              "fill-extrusion-opacity": 0.95,
            },
          },
          insertBeforeId,
        );
      }

      // 3. Zonas de Amenaza (filtradas al viewport)
      const visibleZonas = filterFeaturesInBounds(activeZonas, bounds);
      if (!map.getSource(ZONAS_SOURCE_ID)) {
        map.addSource(ZONAS_SOURCE_ID, {
          type: "geojson",
          data: visibleZonas,
          promoteId: "id_zona",
        });
      } else {
        (map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource).setData(visibleZonas);
      }

      if (!map.getLayer(LAYER_IDS.zonasFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.zonasFill,
            type: "fill",
            source: ZONAS_SOURCE_ID,
            filter: buildZonasFilter(filters, "zona"),
            paint: {
              "fill-color": [
                "match",
                ["get", "tipo_amenaza"],
                "inundacion",
                THREAT_COLORS.inundacion,
                "deslizamiento",
                THREAT_COLORS.deslizamiento,
                "incendio_forestal",
                THREAT_COLORS.incendio_forestal,
                "#64748b",
              ],
              "fill-opacity": [
                "case",
                ["==", ["get", "id_zona"], selectedZonaId ?? ""],
                0.42,
                ["==", ["get", "nivel_amenaza"], "alta"],
                0.26,
                0.15,
              ],
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.zonasOutline)) {
        map.addLayer(
          {
            id: LAYER_IDS.zonasOutline,
            type: "line",
            source: ZONAS_SOURCE_ID,
            filter: buildZonasFilter(filters, "zona"),
            paint: {
              "line-color": [
                "match",
                ["get", "tipo_amenaza"],
                "inundacion",
                "#0284c7",
                "deslizamiento",
                "#d97706",
                "incendio_forestal",
                "#dc2626",
                "#64748b",
              ],
              "line-width": [
                "case",
                ["==", ["get", "id_zona"], selectedZonaId ?? ""],
                3,
                1.5,
              ],
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.caucesLine)) {
        map.addLayer(
          {
            id: LAYER_IDS.caucesLine,
            type: "line",
            source: ZONAS_SOURCE_ID,
            filter: buildZonasFilter(filters, "cauce"),
            paint: {
              "line-color": "#0ea5e9",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 16, 5],
              "line-dasharray": [2, 1.5],
              "line-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      // 4. Inmuebles 2.5D (solo en 'gestion' y 'campo', nunca en 'consulta' por Ley 1581)
      if (mode !== "consulta" && activeInmuebles) {
        const visibleInmuebles = filterFeaturesInBounds(activeInmuebles, bounds);
        if (!map.getSource(INMUEBLES_SOURCE_ID)) {
          map.addSource(INMUEBLES_SOURCE_ID, {
            type: "geojson",
            data: visibleInmuebles,
            promoteId: "id_inmueble",
          });
        } else {
          (map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource).setData(visibleInmuebles);
        }

        const inmuebleFilter = buildInmueblesFilter(filters, mode);

        if (!map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
          map.addLayer({
            id: LAYER_IDS.inmueblesExtrusion,
            type: "fill-extrusion",
            source: INMUEBLES_SOURCE_ID,
            ...(inmuebleFilter ? { filter: inmuebleFilter } : {}),
            paint: {
              "fill-extrusion-color": RISK_COLOR_EXPR,
              "fill-extrusion-height": EXTRUSION_HEIGHT_EXPR,
              "fill-extrusion-base": 0,
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": [
                "case",
                ["boolean", ["feature-state", "selected"], false],
                1.0,
                0.92,
              ],
            },
          });
        }

        if (mode === "campo" && !map.getLayer(LAYER_IDS.inmuebles2026Highlight)) {
          map.addLayer({
            id: LAYER_IDS.inmuebles2026Highlight,
            type: "line",
            source: INMUEBLES_SOURCE_ID,
            filter: [
              "all",
              ["==", ["get", "construccion_nueva_2026"], true],
              ["==", ["get", "sin_visita_tecnica"], true],
            ],
            paint: {
              "line-color": "#eab308",
              "line-width": 2.5,
            },
          });
        }
      } else {
        if (map.getLayer(LAYER_IDS.inmuebles2026Highlight)) {
          map.removeLayer(LAYER_IDS.inmuebles2026Highlight);
        }
        if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
          map.removeLayer(LAYER_IDS.inmueblesExtrusion);
        }
        if (map.getSource(INMUEBLES_SOURCE_ID)) {
          map.removeSource(INMUEBLES_SOURCE_ID);
        }
      }
    },
    [
      activeZonas,
      activeInmuebles,
      darkMode,
      filters,
      mode,
      selectedZonaId,
      showVegetation,
    ],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const startOffline =
      typeof navigator !== "undefined" && navigator.onLine === false;

    const initialStyle = startOffline
      ? createOfflineBarranquillaStyle(darkMode)
      : baseStyle === "satellite"
        ? ESRI_SATELLITE_STYLE
        : OPENFREEMAP_LIBERTY_STYLE;

    if (startOffline) setIsOfflineFallback(true);

    const map = new MapLibreMap({
      container,
      style: initialStyle,
      center: DEFAULT_CAMERA.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: mode === "consulta" ? 32 : DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      minZoom: 11,
      maxZoom: 20,
      maxTileCacheSize: 250,
      refreshExpiredTiles: false,
      fadeDuration: 120,
      cancelPendingTileRequestsWhileZooming: true,
      canvasContextAttributes: { antialias: true },
    });

    mapRef.current = map;

    map.on("style.load", () => {
      setIsStyleLoading(false);
      applyDomainLayers(map);
    });

    map.on("idle", () => {
      setIsStyleLoading(false);
    });

    map.on("error", (ev) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setIsOfflineFallback(true);
        setIsStyleLoading(false);
        map.setStyle(createOfflineBarranquillaStyle(darkMode));
      } else if (ev?.error) {
        console.debug("[MapLibre]", ev.error.message || ev.error);
      }
    });

    map.on("rotate", () => {
      if (compassNeedleRef.current) {
        compassNeedleRef.current.style.transform = `rotate(${-map.getBearing()}deg)`;
      }
    });

    const handleZonaClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature?.properties || !onSelectZonaRef.current) return;
      onSelectZonaRef.current(feature.properties as unknown as ZonaAmenazaProperties);
    };

    const handleInmuebleClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature?.properties || !onSelectInmuebleRef.current) return;
      onSelectInmuebleRef.current(feature.properties as unknown as Inmueble25DProperties);
    };

    const setPointerCursor = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const resetCursor = () => {
      map.getCanvas().style.cursor = "";
    };

    map.on("click", LAYER_IDS.zonasFill, handleZonaClick);
    map.on("click", LAYER_IDS.inmueblesExtrusion, handleInmuebleClick);
    map.on("mouseenter", LAYER_IDS.zonasFill, setPointerCursor);
    map.on("mouseleave", LAYER_IDS.zonasFill, resetCursor);
    map.on("mouseenter", LAYER_IDS.inmueblesExtrusion, setPointerCursor);
    map.on("mouseleave", LAYER_IDS.inmueblesExtrusion, resetCursor);

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-culling estricto cada vez que el usuario mueve o hace zoom en el mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleViewportChange = () => {
      if (map.isStyleLoaded()) {
        syncViewportSources(map);
      }
    };

    map.on("moveend", handleViewportChange);
    return () => {
      map.off("moveend", handleViewportChange);
    };
  }, [syncViewportSources]);

  // Cambio de estilo base (Vectorial OpenFreeMap vs Satelital Esri)
  const isFirstStyleRender = useRef(true);
  useEffect(() => {
    if (isFirstStyleRender.current) {
      isFirstStyleRender.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;

    setIsStyleLoading(true);
    setIsOfflineFallback(false);
    map.setStyle(
      baseStyle === "satellite" ? ESRI_SATELLITE_STYLE : OPENFREEMAP_LIBERTY_STYLE,
    );
  }, [baseStyle]);

  // Sincronización de datos GeoJSON, filtros, vegetación y modo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    applyDomainLayers(map);

    if (map.getLayer(LAYER_IDS.zonasFill)) {
      map.setFilter(LAYER_IDS.zonasFill, buildZonasFilter(filters, "zona"));
    }
    if (map.getLayer(LAYER_IDS.zonasOutline)) {
      map.setFilter(LAYER_IDS.zonasOutline, buildZonasFilter(filters, "zona"));
    }
    if (map.getLayer(LAYER_IDS.caucesLine)) {
      map.setFilter(LAYER_IDS.caucesLine, buildZonasFilter(filters, "cauce"));
    }
    if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
      map.setFilter(
        LAYER_IDS.inmueblesExtrusion,
        buildInmueblesFilter(filters, mode) ?? null,
      );
    }
  }, [applyDomainLayers, filters, mode]);

  // Vuelo suave de cámara al seleccionar una zona desde tarjetas o alertas
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedZonaId) return;
    const targetFeat = activeZonas.features.find(
      (f) =>
        f.properties.id_zona === selectedZonaId &&
        f.properties.elemento === "zona",
    );
    if (!targetFeat) return;
    const center = computeFeatureCenter(targetFeat.geometry.coordinates);
    if (!center) return;

    map.flyTo({
      center,
      zoom: Math.max(map.getZoom(), 14.2),
      pitch: mode === "consulta" ? 38 : DEFAULT_CAMERA.pitch,
      duration: 650,
    });
  }, [selectedZonaId, activeZonas, mode]);

  // Simulación Antes vs. Después vía feature-state
  const prevSimIdsRef = useRef<string[]>([]);
  const prevSelectedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === "consulta" || !map.getSource(INMUEBLES_SOURCE_ID)) return;

    prevSimIdsRef.current.forEach((id) => {
      map.removeFeatureState({ source: INMUEBLES_SOURCE_ID, id }, "puntaje_simulado");
      map.removeFeatureState({ source: INMUEBLES_SOURCE_ID, id }, "nivel_simulado");
    });

    const nextIds = simulationState ? Object.keys(simulationState) : [];
    nextIds.forEach((id) => {
      const override = simulationState?.[id];
      if (override) {
        map.setFeatureState(
          { source: INMUEBLES_SOURCE_ID, id },
          {
            puntaje_simulado: override.puntaje_simulado,
            nivel_simulado: override.nivel_simulado,
          },
        );
      }
    });
    prevSimIdsRef.current = nextIds;
  }, [simulationState, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === "consulta" || !map.getSource(INMUEBLES_SOURCE_ID)) return;

    if (prevSelectedIdRef.current) {
      map.setFeatureState(
        { source: INMUEBLES_SOURCE_ID, id: prevSelectedIdRef.current },
        { selected: false },
      );
    }
    if (selectedInmuebleId) {
      map.setFeatureState(
        { source: INMUEBLES_SOURCE_ID, id: selectedInmuebleId },
        { selected: true },
      );
    }
    prevSelectedIdRef.current = selectedInmuebleId ?? null;
  }, [selectedInmuebleId, mode]);

  const handleResetCamera = () => {
    mapRef.current?.easeTo({
      center: DEFAULT_CAMERA.center,
      zoom: DEFAULT_CAMERA.zoom,
      pitch: mode === "consulta" ? 32 : DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      duration: 500,
    });
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-navy-100 bg-[#eef3eb] shadow-sm ${className}`}
      style={{ height }}
    >
      {isStyleLoading && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20">
          <md-linear-progress indeterminate />
        </div>
      )}

      <div ref={containerRef} className="h-full w-full" />

      {/* Controles 2.5D limpios Material / Alcaldía */}
      <aside className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-center gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            title="Acercar"
            aria-label="Acercar mapa"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[36px] sm:min-w-[36px]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            title="Alejar"
            aria-label="Alejar mapa"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border-t border-navy-100 text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[36px] sm:min-w-[36px]"
          >
            −
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              const m = mapRef.current;
              if (m) m.easeTo({ pitch: Math.min(70, m.getPitch() + 15), duration: 350 });
            }}
            title="Inclinar vista 2.5D"
            aria-label="Inclinar vista 2.5D"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => {
              const m = mapRef.current;
              if (m) m.easeTo({ pitch: Math.max(0, m.getPitch() - 15), duration: 350 });
            }}
            title="Aplanar vista 2D"
            aria-label="Aplanar vista 2D"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border-t border-navy-100 text-xs font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            2D
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetCamera}
          title="Restablecer Norte y vista"
          aria-label="Restablecer Norte y vista"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-navy-100 bg-white/95 shadow-md backdrop-blur-md transition hover:bg-navy-50 sm:min-h-[40px] sm:min-w-[40px]"
        >
          <svg
            ref={compassNeedleRef}
            className="h-5 w-5 transition-transform duration-100"
            viewBox="0 0 24 24"
            fill="none"
          >
            <polygon points="12,3 15,12 12,10.5 9,12" fill="#ef4444" />
            <polygon points="12,21 15,12 12,13.5 9,12" fill="#142334" />
            <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
          </svg>
        </button>
      </aside>

      <MapLegend
        mode={mode}
        baseStyle={baseStyle}
        onChangeBaseStyle={setBaseStyle}
        showVegetation={showVegetation}
        onToggleVegetation={() => setShowVegetation((prev) => !prev)}
        isOfflineFallback={isOfflineFallback}
      />
    </div>
  );
}
