import { computeFeatureCenter } from "./geoFilter.ts";
import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONPolygon,
  ZonaAmenazaCollection,
} from "./types.ts";

export type UrbanCommonKind =
  | "prado_vecinal"
  | "cancha_multiple"
  | "plazoleta_comun"
  | "piscina_conjunto"
  | "pergola_punto_encuentro";

export interface UrbanCommonProperties {
  id: string;
  id_zona: string;
  nombre: string;
  tipo: UrbanCommonKind;
  color: string;
  base_m: number;
  altura_m: number;
  resumen: string;
}

export type UrbanCommonsCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon,
  UrbanCommonProperties
>;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rectPoly(
  lon: number,
  lat: number,
  halfW: number,
  halfH: number,
  angleRad = 0,
): GeoJSONPolygon {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const corners: Array<[number, number]> = [
    [-halfW, -halfH],
    [halfW, -halfH],
    [halfW, halfH],
    [-halfW, halfH],
    [-halfW, -halfH],
  ];
  return {
    type: "Polygon",
    coordinates: [
      corners.map(([dx, dy]) => [
        Number((lon + dx * cos - dy * sin).toFixed(6)),
        Number((lat + dx * sin + dy * cos).toFixed(6)),
      ]),
    ],
  };
}

function extractPoints(coords: unknown): number[][] {
  const pts: number[][] = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (typeof node[0] === "number" && typeof node[1] === "number") {
      pts.push([node[0], node[1]]);
      return;
    }
    node.forEach(walk);
  };
  walk(coords);
  return pts;
}

/**
 * Genera zonas comunes, prados verdes vecinales, canchas múltiples, plazoletas,
 * espejos de agua/piscinas de conjuntos y puntos de encuentro comunitarios
 * alrededor de cada una de las 14 zonas monitoreadas, sin inventar PII.
 */
export function buildUrbanCommonsGeoJson(
  zonas: ZonaAmenazaCollection,
): UrbanCommonsCollection {
  const features: Array<GeoJSONFeature<GeoJSONPolygon, UrbanCommonProperties>> = [];
  const seenZones = new Set<string>();

  for (const feat of zonas.features) {
    const props = feat.properties;
    if (props.elemento !== "zona" || seenZones.has(props.id_zona)) continue;
    seenZones.add(props.id_zona);

    const pts = extractPoints(feat.geometry.coordinates);
    const center = computeFeatureCenter(pts);
    if (!center) continue;

    const rand = mulberry32(hashId(`commons-${props.id_zona}`));
    const angle = (rand() - 0.5) * 0.45;

    // 1. Prado verde barrial (elimina áreas grises planas junto a cada sector)
    const parkLon = center[0] + (rand() > 0.5 ? 1 : -1) * 0.00085;
    const parkLat = center[1] + (rand() > 0.5 ? 1 : -1) * 0.00062;
    features.push({
      type: "Feature",
      id: `${props.id_zona}-prado-1`,
      properties: {
        id: `${props.id_zona}-prado-1`,
        id_zona: props.id_zona,
        nombre: `Parque Vecinal · ${props.barrios}`,
        tipo: "prado_vecinal",
        color: "#86cc76",
        base_m: 0,
        altura_m: 0.25,
        resumen: `Zona verde vecinal y área libre de amortiguamiento en ${props.nombre_zona}.`,
      },
      geometry: rectPoly(parkLon, parkLat, 0.00028, 0.0002, angle),
    });

    // 2. Plazoleta común + punto de encuentro comunitario (prevención y evacuación)
    const plazaLon = center[0] - (parkLon - center[0]) * 0.85;
    const plazaLat = center[1] + (rand() - 0.5) * 0.0005;
    features.push({
      type: "Feature",
      id: `${props.id_zona}-plazoleta`,
      properties: {
        id: `${props.id_zona}-plazoleta`,
        id_zona: props.id_zona,
        nombre: `Plazoleta y Punto de Encuentro · ${props.id_zona}`,
        tipo: "plazoleta_comun",
        color: "#e2d9c8",
        base_m: 0,
        altura_m: 0.35,
        resumen: `Punto de encuentro comunitario en zona alta para evacuación preventiva de ${props.barrios}.`,
      },
      geometry: rectPoly(plazaLon, plazaLat, 0.00018, 0.00015, angle),
    });

    features.push({
      type: "Feature",
      id: `${props.id_zona}-pergola`,
      properties: {
        id: `${props.id_zona}-pergola`,
        id_zona: props.id_zona,
        nombre: `Kiosco Comunitario · ${props.id_zona}`,
        tipo: "pergola_punto_encuentro",
        color: "#279b48",
        base_m: 0.35,
        altura_m: 3.4,
        resumen: `Equipamiento comunitario de coordinación vecinal y vigías en ${props.nombre_zona}.`,
      },
      geometry: rectPoly(plazaLon, plazaLat, 0.00007, 0.00007, angle),
    });

    // 3. Cancha múltiple barrial dentro del parque vecinal
    features.push({
      type: "Feature",
      id: `${props.id_zona}-cancha`,
      properties: {
        id: `${props.id_zona}-cancha`,
        id_zona: props.id_zona,
        nombre: `Cancha Múltiple · ${props.barrios}`,
        tipo: "cancha_multiple",
        color: "#2563eb",
        base_m: 0.25,
        altura_m: 0.45,
        resumen: `Cancha deportiva comunitaria en ${props.barrios} (${props.localidad}).`,
      },
      geometry: rectPoly(parkLon + 0.00004, parkLat - 0.00003, 0.00014, 0.00008, angle),
    });

    // 4. Piscina / espejo de agua en zona común residencial
    const poolLon = parkLon - 0.00016;
    const poolLat = parkLat + 0.00011;
    features.push({
      type: "Feature",
      id: `${props.id_zona}-piscina`,
      properties: {
        id: `${props.id_zona}-piscina`,
        id_zona: props.id_zona,
        nombre: `Zona Común Acuática · ${props.barrios}`,
        tipo: "piscina_conjunto",
        color: "#38bdf8",
        base_m: 0.2,
        altura_m: 0.5,
        resumen: `Espejo de agua / piscina de zona común residencial en ${props.barrios}.`,
      },
      geometry: rectPoly(poolLon, poolLat, 0.000075, 0.000048, angle),
    });
  }

  return { type: "FeatureCollection", features };
}
