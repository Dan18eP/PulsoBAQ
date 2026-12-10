import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  type GeoJSONSource,
  type LayerSpecification,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  buildZoneMarkerPoints,
  computeFeatureCenter,
  filterFeaturesInBounds,
  filterZonasForViewport,
  resolveFocusedZoneId,
  type ViewportBounds,
} from "./geoFilter";
import { MapLegend } from "./MapLegend";
import { SAMPLE_INMUEBLES_MOCK, SAMPLE_ZONAS_MOCK } from "./sampleMock";
import {
  buildCriticalRedZonaFilter,
  buildInmueblesFilter,
  buildZonasFilter,
  createOfflineBarranquillaStyle,
  DEFAULT_CAMERA,
  ESRI_SATELLITE_STYLE,
  EXTRUSION_HEIGHT_EXPR,
  OPENFREEMAP_LIBERTY_STYLE,
  RISK_COLOR_EXPR,
} from "./styles";
import type {
  Inmueble25DProperties,
  Map25DBaseStyle,
  Map25DProps,
  ZonaAmenazaProperties,
} from "./types";
import {
  BARRANQUILLA_CITY_DETAILS_GEOJSON,
  BARRANQUILLA_VEGETATION_GEOJSON,
} from "./vegetationGeoJson";

const ZONAS_SOURCE_ID = "pulsobq-zonas";
const ZONA_PINS_SOURCE_ID = "pulsobq-zona-pins";
const INMUEBLES_SOURCE_ID = "pulsobq-inmuebles";
const VEGETATION_SOURCE_ID = "pulsobq-vegetation";
const CITY_DETAILS_SOURCE_ID = "pulsobq-city-details";

const LAYER_IDS = {
  contextBuildings2d: "pulsobq-context-buildings-2d",
  contextBuildings3d: "pulsobq-context-buildings-3d",
  vegetationParkFill: "pulsobq-vegetation-park-fill",
  vegetationCanopy2d: "pulsobq-vegetation-canopy-2d",
  vegetationTrees3d: "pulsobq-vegetation-trees-3d",
  cityRiverFill: "pulsobq-city-river-fill",
  cityRiverLine: "pulsobq-city-river-line",
  cityPoolsAndCommonFill: "pulsobq-city-pools-common-fill",
  cityFenceLine: "pulsobq-city-fence-line",
  cityClinics2d: "pulsobq-city-clinics-2d",
  cityFurniture3d: "pulsobq-city-furniture-3d",
  cityBuildings3d: "pulsobq-city-buildings-3d",
  zonasFill: "pulsobq-zonas-fill",
  zonasOutline: "pulsobq-zonas-outline",
  zonasCriticalRedHalo: "pulsobq-zonas-red-halo",
  zonasCriticalRedLine: "pulsobq-zonas-red-line",
  caucesLine: "pulsobq-cauces-line",
  zonasAlertPins: "pulsobq-zonas-alert-pins",
  inmuebles2d: "pulsobq-inmuebles-2d",
  inmueblesExtrusion: "pulsobq-inmuebles-extrusion",
  inmuebles2026Highlight: "pulsobq-inmuebles-2026-highlight",
} as const;

type ViewDimension = "2.5d" | "2d";

function getMapViewportBounds(map: MapLibreMap): ViewportBounds {
  const b = map.getBounds();
  return {
    west: b.getWest(),
    south: b.getSouth(),
    east: b.getEast(),
    north: b.getNorth(),
  };
}

function registerAlertPinImages(map: MapLibreMap) {
  const specs: Array<{
    id: "alert-pin-red" | "alert-pin-orange" | "alert-pin-yellow";
    bg: string;
    fg: string;
  }> = [
    { id: "alert-pin-red", bg: "#ef4444", fg: "#ffffff" },
    { id: "alert-pin-orange", bg: "#f97316", fg: "#ffffff" },
    { id: "alert-pin-yellow", bg: "#eab308", fg: "#142334" },
  ];

  for (const spec of specs) {
    if (map.hasImage(spec.id)) continue;
    const canvas = document.createElement("canvas");
    canvas.width = 36;
    canvas.height = 36;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    // Halo exterior blanco + círculo semáforo + triángulo de advertencia
    ctx.beginPath();
    ctx.arc(18, 18, 15, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(18, 18, 12.5, 0, Math.PI * 2);
    ctx.fillStyle = spec.bg;
    ctx.fill();

    // Triángulo alerta interno
    ctx.beginPath();
    ctx.moveTo(18, 10.5);
    ctx.lineTo(25, 23);
    ctx.lineTo(11, 23);
    ctx.closePath();
    ctx.strokeStyle = spec.fg;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Exclamación centrada
    ctx.fillStyle = spec.fg;
    ctx.fillRect(17.1, 14.2, 1.8, 4.5);
    ctx.beginPath();
    ctx.arc(18, 20.6, 1.05, 0, Math.PI * 2);
    ctx.fill();

    map.addImage(spec.id, ctx.getImageData(0, 0, 36, 36));
  }
}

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
  darkMode = false,
  height = "100%",
  className = "",
  onSelectZona,
  onSelectInmueble,
  defaultIsolateZone,
}: Map25DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const compassNeedleRef = useRef<SVGSVGElement | null>(null);

  const [baseStyle, setBaseStyle] = useState<Map25DBaseStyle>(defaultBaseStyle);
  const [viewDimension, setViewDimension] = useState<ViewDimension>("2.5d");
  const [showVegetation, setShowVegetation] = useState(true);
  const [isolateSingleZone, setIsolateSingleZone] = useState(
    defaultIsolateZone ?? mode === "consulta",
  );
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [focusedZonaId, setFocusedZonaId] = useState<string | null>(
    selectedZonaId ?? null,
  );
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
   * Viewport culling estricto + aislamiento de zona en foco:
   * solo envía a MapLibre las geometrías dentro de `map.getBounds()` y,
   * cuando `isolateSingleZone` está activo, únicamente la zona visible en foco.
   */
  const syncViewportSources = useCallback(
    (map: MapLibreMap) => {
      const bounds = getMapViewportBounds(map);
      const center = map.getCenter();
      const targetZonaId = resolveFocusedZoneId(
        activeZonas,
        [center.lng, center.lat],
        selectedZonaId,
      );
      setFocusedZonaId(targetZonaId);

      const vegSrc = map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource | undefined;
      if (vegSrc) {
        vegSrc.setData(filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds));
      }

      const citySrc = map.getSource(CITY_DETAILS_SOURCE_ID) as GeoJSONSource | undefined;
      if (citySrc) {
        citySrc.setData(filterFeaturesInBounds(BARRANQUILLA_CITY_DETAILS_GEOJSON, bounds));
      }

      const visibleZonas = filterZonasForViewport(
        activeZonas,
        bounds,
        targetZonaId,
        isolateSingleZone,
      );
      const zonasSrc = map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource | undefined;
      if (zonasSrc) {
        zonasSrc.setData(visibleZonas);
      }

      const pinsSrc = map.getSource(ZONA_PINS_SOURCE_ID) as GeoJSONSource | undefined;
      if (pinsSrc) {
        pinsSrc.setData(buildZoneMarkerPoints(visibleZonas));
      }

      if (mode !== "consulta" && activeInmuebles) {
        const inmSrc = map.getSource(INMUEBLES_SOURCE_ID) as GeoJSONSource | undefined;
        if (inmSrc) {
          inmSrc.setData(filterFeaturesInBounds(activeInmuebles, bounds));
        }
      }
    },
    [activeZonas, activeInmuebles, isolateSingleZone, mode, selectedZonaId],
  );

  const syncVisibilityForDimension = useCallback(
    (map: MapLibreMap, dim: ViewDimension, vegVisible: boolean) => {
      const is2D = dim === "2d";
      const toggle = (id: string, visible: boolean) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
        }
      };

      // Capas exclusivamente 2D (plantas planas) vs 2.5D (extrusiones reales)
      toggle(LAYER_IDS.contextBuildings2d, is2D);
      toggle(LAYER_IDS.contextBuildings3d, !is2D);
      toggle(LAYER_IDS.vegetationParkFill, vegVisible);
      toggle(LAYER_IDS.vegetationCanopy2d, vegVisible && is2D);
      toggle(LAYER_IDS.vegetationTrees3d, vegVisible && !is2D);
      toggle(LAYER_IDS.cityClinics2d, is2D);
      toggle(LAYER_IDS.cityBuildings3d, !is2D);
      toggle(LAYER_IDS.cityFurniture3d, !is2D);
      toggle(LAYER_IDS.inmuebles2d, is2D && mode !== "consulta");
      toggle(LAYER_IDS.inmueblesExtrusion, !is2D && mode !== "consulta");
    },
    [mode],
  );

  const applyDomainLayers = useCallback(
    (map: MapLibreMap) => {
      if (!map.isStyleLoaded()) return;

      registerAlertPinImages(map);

      const bounds = getMapViewportBounds(map);
      const center = map.getCenter();
      const targetZonaId = resolveFocusedZoneId(
        activeZonas,
        [center.lng, center.lat],
        selectedZonaId,
      );
      setFocusedZonaId(targetZonaId);

      const style = map.getStyle();
      let buildingSourceId: string | undefined;
      let buildingSourceLayer: string | undefined;
      let insertBeforeId: string | undefined;

      style?.layers?.forEach((layer: LayerSpecification) => {
        const lWithSource = layer as { source?: string; "source-layer"?: string };
        const lid = layer.id.toLowerCase();

        if (!darkMode && layer.type === "background") {
          try {
            map.setPaintProperty(layer.id, "background-color", "#eef3eb");
          } catch {
            // Capa externa no mutable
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
            map.setPaintProperty(layer.id, "fill-opacity", 0.88);
          } catch {
            // Capa externa no mutable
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
            // No mutable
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

      // Edificios contextuales OSM (planta 2D real + volumen 2.5D según modo activo)
      if (buildingSourceId && map.getSource(buildingSourceId)) {
        if (!map.getLayer(LAYER_IDS.contextBuildings2d)) {
          map.addLayer(
            {
              id: LAYER_IDS.contextBuildings2d,
              source: buildingSourceId,
              "source-layer": buildingSourceLayer,
              type: "fill",
              minzoom: 12.8,
              paint: {
                "fill-color": darkMode ? "#1e293b" : "#dce3ec",
                "fill-outline-color": darkMode ? "#334155" : "#b8c4d4",
                "fill-opacity": 0.72,
              },
            },
            insertBeforeId,
          );
        }

        if (!map.getLayer(LAYER_IDS.contextBuildings3d)) {
          map.addLayer(
            {
              id: LAYER_IDS.contextBuildings3d,
              source: buildingSourceId,
              "source-layer": buildingSourceLayer,
              type: "fill-extrusion",
              minzoom: 13.0,
              filter: ["!", ["has", "hide_3d"]],
              paint: {
                "fill-extrusion-color": darkMode ? "#1e293b" : "#dce3ec",
                "fill-extrusion-height": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  13.0,
                  0,
                  14.2,
                  ["max", 6, ["coalesce", ["get", "render_height"], 10]],
                ],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
                "fill-extrusion-vertical-gradient": true,
                "fill-extrusion-opacity": 0.52,
              },
            },
            insertBeforeId,
          );
        }
      }

      // 1. Vegetación real: parques, senderos, troncos y copas en dos alturas
      const visibleVeg = filterFeaturesInBounds(BARRANQUILLA_VEGETATION_GEOJSON, bounds);
      if (!map.getSource(VEGETATION_SOURCE_ID)) {
        map.addSource(VEGETATION_SOURCE_ID, { type: "geojson", data: visibleVeg });
      } else {
        (map.getSource(VEGETATION_SOURCE_ID) as GeoJSONSource).setData(visibleVeg);
      }

      if (!map.getLayer(LAYER_IDS.vegetationParkFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationParkFill,
            type: "fill",
            source: VEGETATION_SOURCE_ID,
            minzoom: 11.8,
            filter: ["in", ["get", "capa"], ["literal", ["parque_base", "sendero"]]],
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.9,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.vegetationCanopy2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationCanopy2d,
            type: "fill",
            source: VEGETATION_SOURCE_ID,
            minzoom: 12.2,
            filter: ["in", ["get", "capa"], ["literal", ["copa_baja", "copa_alta"]]],
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": 0.85,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.vegetationTrees3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.vegetationTrees3d,
            type: "fill-extrusion",
            source: VEGETATION_SOURCE_ID,
            minzoom: 12.0,
            filter: ["in", ["get", "capa"], ["literal", ["tronco", "copa_baja", "copa_alta"]]],
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 6],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.94,
            },
          },
          insertBeforeId,
        );
      }

      // 2. Equipamiento Urbano: ríos, piscinas, zonas comunes, cercas, bancas, clínicas y postes
      const visibleCity = filterFeaturesInBounds(BARRANQUILLA_CITY_DETAILS_GEOJSON, bounds);
      if (!map.getSource(CITY_DETAILS_SOURCE_ID)) {
        map.addSource(CITY_DETAILS_SOURCE_ID, { type: "geojson", data: visibleCity });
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
            paint: { "fill-color": "#93c5fd", "fill-opacity": 0.65 },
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

      if (!map.getLayer(LAYER_IDS.cityPoolsAndCommonFill)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityPoolsAndCommonFill,
            type: "fill",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 12.2,
            filter: ["in", ["get", "tipo"], ["literal", ["zona_comun", "piscina_agua"]]],
            paint: {
              "fill-color": ["get", "color"],
              "fill-outline-color": "#ffffff",
              "fill-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityFenceLine)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityFenceLine,
            type: "line",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 13.0,
            filter: ["==", ["get", "tipo"], "cerca_linea"],
            paint: {
              "line-color": "#334155",
              "line-width": 1.6,
              "line-dasharray": [2, 1],
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityClinics2d)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityClinics2d,
            type: "fill",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 12.0,
            filter: [
              "in",
              ["get", "tipo"],
              ["literal", ["clinica", "clinica_cruz", "estructura_publica", "quiosco"]],
            ],
            paint: {
              "fill-color": ["get", "color"],
              "fill-outline-color": "#0284c7",
              "fill-opacity": 0.92,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityFurniture3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityFurniture3d,
            type: "fill-extrusion",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 13.0,
            filter: [
              "in",
              ["get", "tipo"],
              [
                "literal",
                [
                  "piscina_borde",
                  "banca_asiento",
                  "banca_espaldar",
                  "cerca_poste",
                  "quiosco",
                  "poste",
                ],
              ],
            ],
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 1.5],
              "fill-extrusion-opacity": 0.95,
            },
          },
          insertBeforeId,
        );
      }

      if (!map.getLayer(LAYER_IDS.cityBuildings3d)) {
        map.addLayer(
          {
            id: LAYER_IDS.cityBuildings3d,
            type: "fill-extrusion",
            source: CITY_DETAILS_SOURCE_ID,
            minzoom: 11.8,
            filter: [
              "in",
              ["get", "tipo"],
              ["literal", ["clinica", "clinica_cruz", "estructura_publica"]],
            ],
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-base": ["coalesce", ["get", "base_m"], 0],
              "fill-extrusion-height": ["coalesce", ["get", "altura_m"], 16],
              "fill-extrusion-vertical-gradient": true,
              "fill-extrusion-opacity": 0.95,
            },
          },
          insertBeforeId,
        );
      }

      // 3. Zonas de Amenaza (solo zona en foco o viewport) + Línea Roja Crítica + Pines de Alerta
      const visibleZonas = filterZonasForViewport(
        activeZonas,
        bounds,
        targetZonaId,
        isolateSingleZone,
      );

      if (!map.getSource(ZONAS_SOURCE_ID)) {
        map.addSource(ZONAS_SOURCE_ID, {
          type: "geojson",
          data: visibleZonas,
          promoteId: "id_zona",
        });
      } else {
        (map.getSource(ZONAS_SOURCE_ID) as GeoJSONSource).setData(visibleZonas);
      }

      const visiblePins = buildZoneMarkerPoints(visibleZonas);
      if (!map.getSource(ZONA_PINS_SOURCE_ID)) {
        map.addSource(ZONA_PINS_SOURCE_ID, { type: "geojson", data: visiblePins });
      } else {
        (map.getSource(ZONA_PINS_SOURCE_ID) as GeoJSONSource).setData(visiblePins);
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
                "case",
                ["==", ["get", "nivel_amenaza"], "alta"],
                "#ef4444",
                ["==", ["get", "nivel_amenaza"], "media"],
                "#f97316",
                "#eab308",
              ],
              "fill-opacity": [
                "case",
                ["==", ["get", "id_zona"], targetZonaId ?? ""],
                0.34,
                ["==", ["get", "nivel_amenaza"], "alta"],
                0.28,
                0.2,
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
                "case",
                ["==", ["get", "nivel_amenaza"], "alta"],
                "#dc2626",
                ["==", ["get", "nivel_amenaza"], "media"],
                "#ea580c",
                "#ca8a04",
              ],
              "line-width": 1.6,
            },
          },
          insertBeforeId,
        );
      }

      // Línea Roja Crítica visible con halo claro sobre perímetro crítico / zona activa
      const redFilter = buildCriticalRedZonaFilter(filters);
      if (!map.getLayer(LAYER_IDS.zonasCriticalRedHalo)) {
        map.addLayer({
          id: LAYER_IDS.zonasCriticalRedHalo,
          type: "line",
          source: ZONAS_SOURCE_ID,
          filter: redFilter,
          paint: {
            "line-color": "#ffffff",
            "line-width": 4.8,
            "line-opacity": 0.78,
          },
        });
      }

      if (!map.getLayer(LAYER_IDS.zonasCriticalRedLine)) {
        map.addLayer({
          id: LAYER_IDS.zonasCriticalRedLine,
          type: "line",
          source: ZONAS_SOURCE_ID,
          filter: redFilter,
          paint: {
            "line-color": "#ef4444",
            "line-width": 2.6,
            "line-opacity": 0.98,
          },
        });
      }

      if (!map.getLayer(LAYER_IDS.caucesLine)) {
        map.addLayer({
          id: LAYER_IDS.caucesLine,
          type: "line",
          source: ZONAS_SOURCE_ID,
          filter: buildZonasFilter(filters, "cauce"),
          paint: {
            "line-color": "#0284c7",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 16, 5],
            "line-dasharray": [2, 1.5],
            "line-opacity": 0.92,
          },
        });
      }

      if (!map.getLayer(LAYER_IDS.zonasAlertPins)) {
        map.addLayer({
          id: LAYER_IDS.zonasAlertPins,
          type: "symbol",
          source: ZONA_PINS_SOURCE_ID,
          layout: {
            "icon-image": ["get", "alert_icon"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.78, 15, 0.95],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        });
      }

      // 4. Inmuebles (solo en 'gestion' y 'campo', nunca en 'consulta' por Ley 1581)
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

        if (!map.getLayer(LAYER_IDS.inmuebles2d)) {
          map.addLayer({
            id: LAYER_IDS.inmuebles2d,
            type: "fill",
            source: INMUEBLES_SOURCE_ID,
            ...(inmuebleFilter ? { filter: inmuebleFilter } : {}),
            paint: {
              "fill-color": RISK_COLOR_EXPR,
              "fill-outline-color": "#142334",
              "fill-opacity": 0.85,
            },
          });
        }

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
            paint: { "line-color": "#eab308", "line-width": 2.5 },
          });
        }
      } else {
        if (map.getLayer(LAYER_IDS.inmuebles2026Highlight)) {
          map.removeLayer(LAYER_IDS.inmuebles2026Highlight);
        }
        if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
          map.removeLayer(LAYER_IDS.inmueblesExtrusion);
        }
        if (map.getLayer(LAYER_IDS.inmuebles2d)) {
          map.removeLayer(LAYER_IDS.inmuebles2d);
        }
        if (map.getSource(INMUEBLES_SOURCE_ID)) {
          map.removeSource(INMUEBLES_SOURCE_ID);
        }
      }

      syncVisibilityForDimension(map, viewDimension, showVegetation);
    },
    [
      activeZonas,
      activeInmuebles,
      darkMode,
      filters,
      isolateSingleZone,
      mode,
      selectedZonaId,
      showVegetation,
      syncVisibilityForDimension,
      viewDimension,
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
      pitch: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.pitch,
      bearing: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.bearing,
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

    for (const lid of [LAYER_IDS.zonasFill, LAYER_IDS.zonasAlertPins]) {
      map.on("click", lid, handleZonaClick);
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }
    for (const lid of [LAYER_IDS.inmueblesExtrusion, LAYER_IDS.inmuebles2d]) {
      map.on("click", lid, handleInmuebleClick);
      map.on("mouseenter", lid, setPointerCursor);
      map.on("mouseleave", lid, resetCursor);
    }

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

  // Re-culling estricto + detección de zona en foco cada vez que se mueve el mapa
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

  // Cambio real entre 2.5D y 2D (bloquea o habilita rotación 3D y alterna capas planas/extruidas)
  const switchDimension = (next: ViewDimension) => {
    setViewDimension(next);
    const map = mapRef.current;
    if (!map) return;

    if (next === "2d") {
      map.setMaxPitch(0);
      map.dragRotate.disable();
      map.touchPitch.disable();
      map.easeTo({ pitch: 0, bearing: 0, duration: 380 });
    } else {
      map.setMaxPitch(70);
      map.dragRotate.enable();
      map.touchPitch.enable();
      map.easeTo({ pitch: 48, bearing: -15, duration: 420 });
    }

    if (map.isStyleLoaded()) {
      syncVisibilityForDimension(map, next, showVegetation);
    }
  };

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

  // Sincronización de filtros, modo 2D/2.5D, aislamiento y vegetación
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
    const redZonaFilter = buildCriticalRedZonaFilter(filters);
    if (map.getLayer(LAYER_IDS.zonasCriticalRedHalo)) {
      map.setFilter(LAYER_IDS.zonasCriticalRedHalo, redZonaFilter);
    }
    if (map.getLayer(LAYER_IDS.zonasCriticalRedLine)) {
      map.setFilter(LAYER_IDS.zonasCriticalRedLine, redZonaFilter);
    }
    if (map.getLayer(LAYER_IDS.caucesLine)) {
      map.setFilter(LAYER_IDS.caucesLine, buildZonasFilter(filters, "cauce"));
    }
    const inmFilter = buildInmueblesFilter(filters, mode) ?? null;
    if (map.getLayer(LAYER_IDS.inmueblesExtrusion)) {
      map.setFilter(LAYER_IDS.inmueblesExtrusion, inmFilter);
    }
    if (map.getLayer(LAYER_IDS.inmuebles2d)) {
      map.setFilter(LAYER_IDS.inmuebles2d, inmFilter);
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

  // Vuelo suave al seleccionar una zona desde tarjetas, alertas o panel explicativo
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
      zoom: Math.max(map.getZoom(), 14.3),
      pitch: viewDimension === "2d" ? 0 : 48,
      bearing: viewDimension === "2d" ? 0 : -15,
      duration: 650,
    });
  }, [selectedZonaId, activeZonas, viewDimension]);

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
      pitch: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.pitch,
      bearing: viewDimension === "2d" ? 0 : DEFAULT_CAMERA.bearing,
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

      {/* Pill superior izquierdo: aislamiento de zona visible en pantalla vs vista general */}
      <div className="pointer-events-auto absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-100 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-navy-600 shadow-sm backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {isolateSingleZone
            ? `Zona visible: ${focusedZonaId ?? "Foco"}`
            : "Mostrando 14 zonas"}
        </span>
        <button
          type="button"
          onClick={() => setIsolateSingleZone((prev) => !prev)}
          className="rounded-full border border-navy-100 bg-navy-600 px-3 py-1.5 text-[11px] font-semibold text-yellow-400 shadow-sm transition hover:bg-navy-500 active:scale-95"
        >
          {isolateSingleZone ? "Ver entorno (14)" : "Solo zona activa"}
        </button>
      </div>

      <div ref={containerRef} className="h-full w-full" />

      {/* Columna de controles derecha igual al mockup (+, −, 3D, 2D, Capas, Brújula) */}
      <aside className="pointer-events-auto absolute right-3 top-3 z-10 flex flex-col items-center gap-2">
        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            title="Acercar"
            aria-label="Acercar mapa"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            title="Alejar"
            aria-label="Alejar mapa"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center border-t border-navy-100 text-base font-bold text-navy-600 transition hover:bg-navy-50 sm:min-h-[34px] sm:min-w-[36px]"
          >
            −
          </button>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white/95 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => switchDimension("2.5d")}
            aria-pressed={viewDimension === "2.5d"}
            title="Vista volumétrica 2.5D / 3D"
            aria-label="Activar vista 3D"
            className={`flex min-h-[42px] min-w-[42px] items-center justify-center text-xs font-bold transition sm:min-h-[34px] sm:min-w-[36px] ${
              viewDimension === "2.5d"
                ? "bg-navy-600 text-yellow-400"
                : "text-navy-600 hover:bg-navy-50"
            }`}
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => switchDimension("2d")}
            aria-pressed={viewDimension === "2d"}
            title="Vista plana ortogonal 2D (sin extrusiones)"
            aria-label="Activar vista 2D"
            className={`flex min-h-[42px] min-w-[42px] items-center justify-center border-t border-navy-100 text-xs font-bold transition sm:min-h-[34px] sm:min-w-[36px] ${
              viewDimension === "2d"
                ? "bg-navy-600 text-yellow-400"
                : "text-navy-600 hover:bg-navy-50"
            }`}
          >
            2D
          </button>
        </div>

        <button
          type="button"
          onClick={() => setLayersMenuOpen((prev) => !prev)}
          aria-expanded={layersMenuOpen}
          title="Capas, vegetación y mapa satelital"
          aria-label="Opciones de capas"
          className={`flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-navy-100 shadow-md backdrop-blur-md transition sm:min-h-[36px] sm:min-w-[36px] ${
            layersMenuOpen
              ? "bg-navy-600 text-yellow-400"
              : "bg-white/95 text-navy-600 hover:bg-navy-50"
          }`}
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="12 2 2 7 12 12 22 7 12 2" />
            <polyline points="2 17 12 22 22 17" />
            <polyline points="2 12 12 17 22 12" />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleResetCamera}
          title="Restablecer Norte y vista"
          aria-label="Restablecer Norte y vista"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-full border border-navy-100 bg-white/95 shadow-md backdrop-blur-md transition hover:bg-navy-50 sm:min-h-[36px] sm:min-w-[36px]"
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
        isolateSingleZone={isolateSingleZone}
        onToggleIsolateZone={() => setIsolateSingleZone((prev) => !prev)}
        focusedZonaId={focusedZonaId}
        layersMenuOpen={layersMenuOpen}
        isOfflineFallback={isOfflineFallback}
      />
    </div>
  );
}
