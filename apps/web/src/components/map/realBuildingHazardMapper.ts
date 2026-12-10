import type {
  AffectedBuildingCollection,
  AffectedBuildingProperties,
  HazardHotspotCollection,
} from "./threatSimulationEngine.ts";
import type {
  GeoJSONFeature,
  GeoJSONMultiPolygon,
  GeoJSONPolygon,
  SimulatorIntensity,
  TipoAmenaza,
  ZonaAmenazaCollection,
  ZonaAmenazaProperties,
} from "./types.ts";

export interface RawRenderedBuilding {
  id?: string | number;
  geometry: GeoJSONPolygon | GeoJSONMultiPolygon;
  properties?: Record<string, unknown> | null;
}

const METERS_PER_DEG_LAT = 110_574;
const METERS_PER_DEG_LON_BAQ = 109_280; // cos(10.98°) * 111_320

const INTENSITY_MULTIPLIER: Record<SimulatorIntensity, number> = {
  moderado: 0.72,
  alerta: 0.9,
  critico: 1.05,
};

export function distanceMeters(a: [number, number], b: [number, number]): number {
  const dx = (a[0] - b[0]) * METERS_PER_DEG_LON_BAQ;
  const dy = (a[1] - b[1]) * METERS_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

function pointInRing(pt: [number, number], ring: number[][]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(pt: [number, number], rings: number[][][]): boolean {
  if (rings.length === 0 || !pointInRing(pt, rings[0])) return false;
  for (let h = 1; h < rings.length; h += 1) {
    if (pointInRing(pt, rings[h])) return false;
  }
  return true;
}

export function pointInZonaGeometry(
  pt: [number, number],
  geometry: ZonaAmenazaCollection["features"][number]["geometry"],
): boolean {
  if (geometry.type === "Polygon") {
    return pointInPolygonCoords(pt, geometry.coordinates);
  }
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates.some((poly) => pointInPolygonCoords(pt, poly));
  }
  return false;
}

function computeRingCentroid(ring: number[][]): [number, number] | null {
  if (!ring || ring.length < 3) return null;
  let sumLon = 0;
  let sumLat = 0;
  let count = 0;
  const limit =
    ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.length - 1
      : ring.length;
  for (let i = 0; i < limit; i += 1) {
    if (typeof ring[i][0] === "number" && typeof ring[i][1] === "number") {
      sumLon += ring[i][0];
      sumLat += ring[i][1];
      count += 1;
    }
  }
  if (count === 0) return null;
  return [sumLon / count, sumLat / count];
}

function pointToSegmentDistanceM(
  pt: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const px = (pt[0] - a[0]) * METERS_PER_DEG_LON_BAQ;
  const py = (pt[1] - a[1]) * METERS_PER_DEG_LAT;
  const vx = (b[0] - a[0]) * METERS_PER_DEG_LON_BAQ;
  const vy = (b[1] - a[1]) * METERS_PER_DEG_LAT;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return Math.hypot(px, py);
  const t = Math.max(0, Math.min(1, (px * vx + py * vy) / lenSq));
  return Math.hypot(px - t * vx, py - t * vy);
}

function minDistanceToPolygonEdgesM(
  pt: [number, number],
  geometry: ZonaAmenazaCollection["features"][number]["geometry"],
): number {
  let minD = Infinity;
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  for (const rings of polygons) {
    for (const ring of rings) {
      for (let i = 0; i < ring.length - 1; i += 1) {
        const a = ring[i];
        const b = ring[i + 1];
        if (
          typeof a?.[0] === "number" &&
          typeof a?.[1] === "number" &&
          typeof b?.[0] === "number" &&
          typeof b?.[1] === "number"
        ) {
          const d = pointToSegmentDistanceM(pt, [a[0], a[1]], [b[0], b[1]]);
          if (d < minD) minD = d;
        }
      }
    }
  }
  return minD;
}

/**
 * Expande sutilmente (~15 cm) los vértices exteriores del polígono real de OSM
 * respecto a su centroide para envolver el edificio base sin z-fighting WebGL.
 */
function expandRingSlightly(
  ring: number[][],
  centroid: [number, number],
  epsDeg = 0.0000015,
): number[][] {
  return ring.map((coord) => {
    const dx = coord[0] - centroid[0];
    const dy = coord[1] - centroid[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) return [coord[0], coord[1]];
    return [
      Number((coord[0] + (dx / len) * epsDeg).toFixed(7)),
      Number((coord[1] + (dy / len) * epsDeg).toFixed(7)),
    ];
  });
}

function classifyRangoLabel(
  intensidad: number,
): AffectedBuildingProperties["rango_label"] {
  if (intensidad >= 0.8) return "Crítico";
  if (intensidad >= 0.58) return "Severo";
  if (intensidad >= 0.36) return "Moderado";
  return "Leve";
}

function describeRealBuildingImpact(
  tipo: TipoAmenaza,
  rango: AffectedBuildingProperties["rango_label"],
  intensidad: number,
  distM: number,
  isMitigated: boolean,
): string {
  const pct = Math.round(intensidad * 100);
  const distTxt = distM < 5 ? "en foco directo" : `a ~${Math.round(distM)} m del foco`;
  const prefix = isMitigated ? "Mitigado (Ley 1523) · " : "";
  if (tipo === "inundacion") {
    const lamina = (0.15 + intensidad * 1.35).toFixed(2);
    return `${prefix}Exposición física ${pct}% (${rango}, ${distTxt}) · lámina potencial ~${lamina} m por déficit de drenaje`;
  }
  if (tipo === "incendio_forestal") {
    return `${prefix}Exposición térmica ${pct}% (${rango}, ${distTxt}) · radiación por interfaz vegetal seca`;
  }
  return `${prefix}Susceptibilidad en ladera ${pct}% (${rango}, ${distTxt}) · empuje/asentamiento de talud`;
}

/**
 * Mapea directamente las edificaciones reales visibles (OpenStreetMap / OpenFreeMap)
 * asignándoles intensidad continua de afectación [0.18..1.00] sin inventar bloques falsos.
 */
export function classifyRealBuildingsHazard(options: {
  buildings: readonly RawRenderedBuilding[];
  zonas: ZonaAmenazaCollection;
  hotspots?: readonly HazardHotspotCollection[];
  intensity?: SimulatorIntensity;
  filterAmenaza?: TipoAmenaza;
  focusedZonaId?: string | null;
  isolateSingleZone?: boolean;
  mitigatedZoneIds?: ReadonlySet<string>;
}): GeoJSONFeature<GeoJSONPolygon, AffectedBuildingProperties>[] {
  const {
    buildings,
    zonas,
    hotspots = [],
    intensity = "alerta",
    filterAmenaza,
    focusedZonaId,
    isolateSingleZone = false,
    mitigatedZoneIds,
  } = options;

  if (buildings.length === 0 || zonas.features.length === 0) return [];

  const activeZonaFeatures = zonas.features.filter((f) => {
    if (f.properties.elemento !== "zona") return false;
    if (filterAmenaza && f.properties.tipo_amenaza !== filterAmenaza) return false;
    if (isolateSingleZone && focusedZonaId && f.properties.id_zona !== focusedZonaId) {
      return false;
    }
    return true;
  });

  if (activeZonaFeatures.length === 0) return [];

  const hotspotPoints: Array<{
    coord: [number, number];
    id_zona: string;
    tipo_amenaza: TipoAmenaza;
    intensidad: number;
  }> = [];

  for (const col of hotspots) {
    for (const h of col.features) {
      if (filterAmenaza && h.properties.tipo_amenaza !== filterAmenaza) continue;
      if (isolateSingleZone && focusedZonaId && h.properties.id_zona !== focusedZonaId) {
        continue;
      }
      const c = h.geometry.coordinates;
      if (typeof c[0] === "number" && typeof c[1] === "number") {
        hotspotPoints.push({
          coord: [c[0], c[1]],
          id_zona: h.properties.id_zona,
          tipo_amenaza: h.properties.tipo_amenaza,
          intensidad: h.properties.intensidad,
        });
      }
    }
  }

  const zoneMetaById = new Map<string, ZonaAmenazaProperties>();
  for (const zf of activeZonaFeatures) {
    if (!zoneMetaById.has(zf.properties.id_zona)) {
      zoneMetaById.set(zf.properties.id_zona, zf.properties);
    }
  }

  const mult = INTENSITY_MULTIPLIER[intensity];
  const seenCentroids = new Set<string>();
  const output: Array<GeoJSONFeature<GeoJSONPolygon, AffectedBuildingProperties>> = [];

  for (let idx = 0; idx < buildings.length; idx += 1) {
    const b = buildings[idx];
    if (!b?.geometry) continue;

    // OpenMapTiles puede agrupar múltiples edificaciones de una tesela en un MultiPolygon:
    // desenrollamos cada polígono individual para calcular su propio centroide, contención e intensidad.
    const polygons: number[][][][] =
      b.geometry.type === "Polygon" ? [b.geometry.coordinates] : b.geometry.coordinates;

    for (let p = 0; p < polygons.length; p += 1) {
      const rings = polygons[p];
      if (!rings || rings.length === 0 || rings[0].length < 4) continue;

      const centroid = computeRingCentroid(rings[0]);
      if (!centroid) continue;

      // Deduplica edificios que aparecen en dos tiles adyacentes
      const dedupKey = `${centroid[0].toFixed(5)}:${centroid[1].toFixed(5)}`;
      if (seenCentroids.has(dedupKey)) continue;

      // 1. Verificar contención exacta en polígonos de amenaza y distancia al borde
      let matchedZona: ZonaAmenazaProperties | null = null;
      let bestPolygonBase = 0;
      let nearestBorderM = Infinity;
      let nearestBorderZona: ZonaAmenazaProperties | null = null;
      let nearestHighBorderM = Infinity;

      for (const zf of activeZonaFeatures) {
        if (pointInZonaGeometry(centroid, zf.geometry)) {
          const base =
            zf.properties.nivel_amenaza === "alta"
              ? 0.78
              : zf.properties.nivel_amenaza === "media"
                ? 0.48
                : 0.32;
          if (base > bestPolygonBase) {
            bestPolygonBase = base;
            matchedZona = zf.properties;
          }
        } else {
          const dBorder = minDistanceToPolygonEdgesM(centroid, zf.geometry);
          if (dBorder < nearestBorderM) {
            nearestBorderM = dBorder;
            nearestBorderZona = zf.properties;
          }
          if (zf.properties.nivel_amenaza === "alta" && dBorder < nearestHighBorderM) {
            nearestHighBorderM = dBorder;
          }
        }
      }

      // 2. Distancia exacta en metros al foco físico más cercano (anegamiento, fuego o socavón)
      let minFocusDistM = Infinity;
      let nearestHotspotZonaId: string | null = null;
      let nearestHotspotBoost = 0;
      for (const hp of hotspotPoints) {
        const d = distanceMeters(centroid, hp.coord);
        if (d < minFocusDistM) {
          minFocusDistM = d;
          nearestHotspotZonaId = hp.id_zona;
          nearestHotspotBoost = hp.intensidad;
        }
      }

      let targetZona: ZonaAmenazaProperties | null = matchedZona;
      let rawScore = bestPolygonBase;

      if (!targetZona) {
        // Franja suave de transición (~52 m inundación/ladera, ~98 m radiación térmica en incendio interfaz vegetal)
        const maxBorderFringeM =
          nearestBorderZona?.tipo_amenaza === "incendio_forestal" ? 98 : 52;
        const maxFocusFringeM =
          nearestBorderZona?.tipo_amenaza === "incendio_forestal" ? 125 : 88;
        if (minFocusDistM <= maxFocusFringeM && nearestHotspotZonaId) {
          targetZona = zoneMetaById.get(nearestHotspotZonaId) ?? nearestBorderZona;
          rawScore =
            (1 - minFocusDistM / (maxFocusFringeM + 12)) *
            0.68 *
            Math.max(0.7, nearestHotspotBoost);
        } else if (nearestBorderM <= maxBorderFringeM && nearestBorderZona) {
          targetZona = nearestBorderZona;
          rawScore = (1 - nearestBorderM / (maxBorderFringeM + 12)) * 0.44;
        }
      } else {
        if (rawScore < 0.75 && nearestHighBorderM <= 35) {
          rawScore = Math.max(rawScore, 0.48 + (1 - nearestHighBorderM / 35) * 0.22);
        }
        if (minFocusDistM <= 95) {
          // Dentro del polígono: graduar más saturado cuanto más cerca esté del foco crítico
          const proximityBoost = (1 - minFocusDistM / 95) * 0.28;
          rawScore = Math.min(1, rawScore + proximityBoost);
        }
      }

      if (!targetZona || rawScore < 0.16) continue;

      seenCentroids.add(dedupKey);

      const isMitigated = Boolean(mitigatedZoneIds?.has(targetZona.id_zona));
      const effectiveMult = isMitigated ? mult * 0.32 : mult;
      const finalIntensity = Number(
        Math.max(0.18, Math.min(1, rawScore * effectiveMult)).toFixed(2),
      );
      const rango = classifyRangoLabel(finalIntensity);

      // Misma regla exacta de altura que contextBuildings3d para cubrir el 100% del volumen sin techo gris
      const rawH = b.properties?.render_height ?? b.properties?.height;
      const osmHeight =
        rawH != null && Number.isFinite(Number(rawH)) ? Math.max(6, Number(rawH)) : 10;
      const alturaM = Number((osmHeight + 0.22).toFixed(2));

      const effectiveDistM = Number.isFinite(minFocusDistM)
        ? minFocusDistM
        : Number.isFinite(nearestBorderM)
          ? nearestBorderM
          : 20;
      const resumen = describeRealBuildingImpact(
        targetZona.tipo_amenaza,
        rango,
        finalIntensity,
        effectiveDistM,
        isMitigated,
      );

      const expandedOuter = expandRingSlightly(rings[0], centroid);
      const polyGeom: GeoJSONPolygon = {
        type: "Polygon",
        coordinates: [expandedOuter, ...rings.slice(1)],
      };

      output.push({
        type: "Feature",
        id: `real-bld-${targetZona.id_zona}-${output.length}`,
        properties: {
          id: `real-bld-${targetZona.id_zona}-${output.length}`,
          id_zona: targetZona.id_zona,
          nombre_zona: targetZona.nombre_zona,
          localidad: targetZona.localidad,
          barrios: targetZona.barrios,
          tipo_amenaza: targetZona.tipo_amenaza,
          umbral_lluvia_mm_h: targetZona.umbral_lluvia_mm_h,
          intensidad: finalIntensity,
          rango_label: rango,
          altura_m: alturaM,
          resumen_fisico: resumen,
        },
        geometry: polyGeom,
      });

      if (output.length >= 4500) break;
    }

    if (output.length >= 4500) break;
  }

  return output;
}

export function buildRealBuildingsCollection(
  features: GeoJSONFeature<GeoJSONPolygon, AffectedBuildingProperties>[],
): AffectedBuildingCollection {
  return {
    type: "FeatureCollection",
    features,
  };
}
