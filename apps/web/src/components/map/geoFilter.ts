import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONLineString,
  GeoJSONMultiPolygon,
  GeoJSONPoint,
  GeoJSONPolygon,
  ZonaAmenazaCollection,
  ZonaAmenazaProperties,
} from "./types.ts";

export interface ViewportBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export function computeFeatureCenter(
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
  const sum = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]], [0, 0]);
  return [sum[0] / pts.length, sum[1] / pts.length];
}

export function featureIntersectsBounds(
  geometry: GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString | GeoJSONPoint,
  bounds: ViewportBounds,
): boolean {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  const visit = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (
      node.length >= 2 &&
      typeof node[0] === "number" &&
      typeof node[1] === "number"
    ) {
      if (node[0] < minLon) minLon = node[0];
      if (node[0] > maxLon) maxLon = node[0];
      if (node[1] < minLat) minLat = node[1];
      if (node[1] > maxLat) maxLat = node[1];
      return;
    }
    node.forEach(visit);
  };

  visit(geometry.coordinates);
  if (minLon === Infinity) return false;

  return (
    maxLon >= bounds.west &&
    minLon <= bounds.east &&
    maxLat >= bounds.south &&
    minLat <= bounds.north
  );
}

/**
 * Viewport culling estricto: retorna únicamente los features cuya caja envolvente
 * intersecta el rectángulo visible actual del mapa.
 */
export function filterFeaturesInBounds<
  G extends GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString | GeoJSONPoint,
  P,
>(
  collection: GeoJSONFeatureCollection<G, P>,
  bounds: ViewportBounds,
): GeoJSONFeatureCollection<G, P> {
  return {
    type: "FeatureCollection",
    features: collection.features.filter((f) =>
      featureIntersectsBounds(f.geometry, bounds),
    ),
  };
}

/**
 * Determina la única zona en foco dentro del viewport visible:
 * prioriza `selectedZonaId`; si no existe selección, toma la zona cuyo centro
 * esté más cercano al centro actual de cámara.
 */
export function resolveFocusedZoneId(
  zonas: ZonaAmenazaCollection,
  center: [number, number],
  selectedZonaId?: string | null,
): string | null {
  if (selectedZonaId) {
    const exists = zonas.features.some(
      (f) => f.properties.id_zona === selectedZonaId,
    );
    if (exists) return selectedZonaId;
  }

  let bestId: string | null = null;
  let bestDist = Infinity;

  for (const feat of zonas.features) {
    if (feat.properties.elemento !== "zona") continue;
    const c = computeFeatureCenter(feat.geometry.coordinates);
    if (!c) continue;
    const d2 = (c[0] - center[0]) ** 2 + (c[1] - center[1]) ** 2;
    if (d2 < bestDist) {
      bestDist = d2;
      bestId = feat.properties.id_zona;
    }
  }

  return bestId;
}

export function filterZonasForViewport(
  zonas: ZonaAmenazaCollection,
  bounds: ViewportBounds,
  focusedZonaId: string | null,
  isolateSingleZone: boolean,
): ZonaAmenazaCollection {
  const byFocus =
    isolateSingleZone && focusedZonaId
      ? {
          type: "FeatureCollection" as const,
          features: zonas.features.filter(
            (f) => f.properties.id_zona === focusedZonaId,
          ),
        }
      : zonas;

  return filterFeaturesInBounds(byFocus, bounds);
}

export interface ZoneMarkerProperties extends ZonaAmenazaProperties {
  alert_icon: "alert-pin-red" | "alert-pin-orange" | "alert-pin-yellow";
}

/** Genera un pin triangular de alerta en el centroide de cada polígono de zona visible. */
export function buildZoneMarkerPoints(
  visibleZonas: ZonaAmenazaCollection,
): GeoJSONFeatureCollection<GeoJSONPoint, ZoneMarkerProperties> {
  const seen = new Set<string>();
  const features: Array<GeoJSONFeature<GeoJSONPoint, ZoneMarkerProperties>> = [];

  for (const feat of visibleZonas.features) {
    if (feat.properties.elemento !== "zona") continue;
    const center = computeFeatureCenter(feat.geometry.coordinates);
    if (!center) continue;
    const key = `${feat.properties.id_zona}-${feat.properties.nivel_amenaza}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const isCritical =
      feat.properties.nivel_amenaza === "alta" ||
      (feat.properties.inmuebles_criticos ?? 0) > 0;
    const alert_icon = isCritical
      ? "alert-pin-red"
      : feat.properties.nivel_amenaza === "media"
        ? "alert-pin-orange"
        : "alert-pin-yellow";

    features.push({
      type: "Feature",
      id: `pin-${key}`,
      properties: { ...feat.properties, alert_icon },
      geometry: { type: "Point", coordinates: center },
    });
  }

  return { type: "FeatureCollection", features };
}
