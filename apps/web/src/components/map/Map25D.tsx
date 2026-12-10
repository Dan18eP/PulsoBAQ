import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  type GeoJSONSource,
  type LayerSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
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
} from "./styles";
import type {
  Inmueble25DProperties,
  Map25DBaseStyle,
  Map25DProps,
  ZonaAmenazaProperties,
} from "./types";

const ZONAS_SOURCE_ID = "pulsobq-zonas";
const INMUEBLES_SOURCE_ID = "pulsobq-inmuebles";

const LAYER_IDS = {
  contextBuildings3d: "pulsobq-context-buildings-3d",
  zonasFill: "pulsobq-zonas-fill",
  zonasOutline: "pulsobq-zonas-outline",
  caucesLine: "pulsobq-cauces-line",
  inmueblesExtrusion: "pulsobq-inmuebles-extrusion",
  inmuebles2026Highlight: "pulsobq-inmuebles-2026-highlight",
} as const;

export function Map25D({
  mode,
  zonasGeoJson,
  inmueblesGeoJson,
  filters,
  simulationState,
  contextLayers,
  selectedInmuebleId,
  selectedZonaId,
  defaultBaseStyle = "liberty",
  darkMode = true,
  height = "100%",
  className = "",
  onSelectZona,
  onSelectInmueble,
}: Map25DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const compassNeedleRef = useRef<SVGSVGElement | null>(null);

  const [baseStyle, setBaseStyle] = useState<Map25DBaseStyle>(defaultBaseStyle);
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

  const applyDomainLayers = useCallback(
    (map: MapLibreMap) => {
      if (!map.isStyleLoaded()) return;

      const style = map.getStyle();
      let buildingSourceId: string | undefined;
      let buildingSourceLayer: string | undefined;
      let insertBeforeId: string | undefined;

      style?.layers?.forEach((layer: LayerSpecification) => {
        const lWithSource = layer as { source?: string; "source-layer"?: string };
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

      // Edificios contextuales 2.5D neutros (adaptado de VíaQuilla, sin semáforos)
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
            minzoom: 14.0,
            filter: ["!", ["has", "hide_3d"]],
            paint: {
              "fill-extrusion-color": darkMode ? "#172236" : "#cbd5e1",
              "fill-extrusion-height": [
                "interpolate",
                ["linear"],
                ["zoom"],
                14.0,
                0,
                15.0,
                ["max", 6, ["coalesce", ["get", "render_height"], 10]],
              ],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.45,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getSource(ZONAS_SOURCE_ID)) {
        map.addSource(ZONAS_SOURCE_ID, {
          type: "geojson",
          data: activeZonas,
          promoteId: "id_zona",
        });
      } else {
        (map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource).setData(activeZonas);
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
                0.38,
                ["==", ["get", "nivel_amenaza"], "alta"],
                0.24,
                0.14,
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
                "#38bdf8",
                "deslizamiento",
                "#fbbf24",
                "incendio_forestal",
                "#f87171",
                "#94a3b8",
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
              "line-color": "#38bdf8",
              "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 5],
              "line-dasharray": [2, 1.5],
              "line-opacity": 0.9,
            },
          },
          insertBeforeId,
        );
      }

      if (mode !== "consulta" && activeInmuebles) {
        if (!map.getSource(INMUEBLES_SOURCE_ID)) {
          map.addSource(INMUEBLES_SOURCE_ID, {
            type: "geojson",
            data: activeInmuebles,
            promoteId: "id_inmueble",
          });
        } else {
          (map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource).setData(activeInmuebles);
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
                0.9,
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
              "line-color": "#fbbf24",
              "line-width": 2.5,
            },
          });
        }
      } else {
        // Garantía Ley 1581: remover capas/fuente de predios si se cambia a 'consulta'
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
    [activeZonas, activeInmuebles, darkMode, filters, mode, selectedZonaId],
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
      pitch: mode === "consulta" ? 20 : DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      minZoom: 11,
      maxZoom: 20,
      canvasContextAttributes: { antialias: true },
    });

    mapRef.current = map;

    let styleReady = false;
    let fallbackApplied = startOffline;
    const applyOfflineFallback = () => {
      if (!styleReady && !fallbackApplied && baseStyle === "liberty") {
        fallbackApplied = true;
        setIsOfflineFallback(true);
        map.setStyle(createOfflineBarranquillaStyle(darkMode));
      }
    };

    const styleTimeout = window.setTimeout(applyOfflineFallback, 2400);

    map.on("style.load", () => {
      styleReady = true;
      window.clearTimeout(styleTimeout);
      applyDomainLayers(map);
    });

    map.on("error", () => {
      if (!styleReady) applyOfflineFallback();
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
      window.clearTimeout(styleTimeout);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // Inicialización única del mapa; los cambios de props se sincronizan en efectos dedicados.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronización de estilo base (Vectorial OpenFreeMap vs Satelital Esri)
  const isFirstStyleRender = useRef(true);
  useEffect(() => {
    if (isFirstStyleRender.current) {
      isFirstStyleRender.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;

    setIsOfflineFallback(false);
    map.setStyle(
      baseStyle === "satellite" ? ESRI_SATELLITE_STYLE : OPENFREEMAP_LIBERTY_STYLE,
    );
  }, [baseStyle]);

  // Sincronización de datos GeoJSON, filtros y modo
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

  const contextIdsRef = useRef<string[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = mode === "gestion" ? contextLayers ?? [] : [];
    const syncContext = () => {
      const desiredIds = layers.map((layer) => `pulsobq-open-${layer.id}`);
      for (const id of contextIdsRef.current) {
        if (desiredIds.includes(id)) continue;
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
      for (const layer of layers) {
        const id = `pulsobq-open-${layer.id}`;
        if (!map.getSource(id)) map.addSource(id, { type: "geojson", data: layer.url });
        if (map.getLayer(id)) continue;
        map.addLayer(layer.type === "line" ? {
          id, source: id, type: "line",
          paint: { "line-color": layer.color, "line-width": 3 },
        } : {
          id, source: id, type: "circle",
          paint: {
            "circle-color": layer.color, "circle-radius": 6,
            "circle-stroke-color": "#0f172a", "circle-stroke-width": 2,
          },
        });
      }
      contextIdsRef.current = desiredIds;
    };
    if (map.isStyleLoaded()) syncContext();
    else map.once("idle", syncContext);
    map.on("style.load", syncContext);
    return () => {
      map.off("idle", syncContext);
      map.off("style.load", syncContext);
    };
  }, [contextLayers, mode]);

  // Sincronización en vivo vía feature-state (Simulador Antes vs. Después + Selección)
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
      pitch: mode === "consulta" ? 20 : DEFAULT_CAMERA.pitch,
      bearing: DEFAULT_CAMERA.bearing,
      duration: 500,
    });
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 ${className}`}
      style={{ height }}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Controles 2.5D táctiles (>=44px en móvil, adaptados de VíaQuilla sin semáforos) */}
      <aside className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-center gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/90 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            title="Acercar"
            aria-label="Acercar mapa"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-base font-bold text-slate-100 transition hover:bg-slate-800 sm:min-h-[36px] sm:min-w-[36px]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            title="Alejar"
            aria-label="Alejar mapa"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border-t border-slate-800 text-base font-bold text-slate-100 transition hover:bg-slate-800 sm:min-h-[36px] sm:min-w-[36px]"
          >
            −
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/90 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              const m = mapRef.current;
              if (m) m.easeTo({ pitch: Math.min(70, m.getPitch() + 15), duration: 350 });
            }}
            title="Inclinar vista 2.5D"
            aria-label="Inclinar vista 2.5D"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-xs font-semibold text-slate-200 transition hover:bg-slate-800 sm:min-h-[34px] sm:min-w-[36px]"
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
            className="flex min-h-[44px] min-w-[44px] items-center justify-center border-t border-slate-800 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 sm:min-h-[34px] sm:min-w-[36px]"
          >
            2D
          </button>
        </div>

        <button
          type="button"
          onClick={handleResetCamera}
          title="Restablecer Norte y vista"
          aria-label="Restablecer Norte y vista"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-slate-700/80 bg-slate-900/90 shadow-lg backdrop-blur-md transition hover:bg-slate-800 sm:min-h-[40px] sm:min-w-[40px]"
        >
          <svg
            ref={compassNeedleRef}
            className="h-5 w-5 transition-transform duration-100"
            viewBox="0 0 24 24"
            fill="none"
          >
            <polygon points="12,3 15,12 12,10.5 9,12" fill="#ef4444" />
            <polygon points="12,21 15,12 12,13.5 9,12" fill="#e2e8f0" />
            <circle cx="12" cy="12" r="1.5" fill="#0f172a" />
          </svg>
        </button>
      </aside>

      <MapLegend
        mode={mode}
        baseStyle={baseStyle}
        onChangeBaseStyle={setBaseStyle}
        isOfflineFallback={isOfflineFallback}
      />
    </div>
  );
}
