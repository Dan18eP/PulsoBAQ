import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONLineString,
  GeoJSONMultiPolygon,
  GeoJSONPolygon,
} from "./types.ts";

export type CityElementKind =
  | "rio"
  | "piscina"
  | "estructura_publica"
  | "poste";

export interface CityDetailProperties {
  id: string;
  nombre: string;
  tipo: CityElementKind;
  altura_m: number;
  color: string;
}

export type CityDetailFeature = GeoJSONFeature<
  GeoJSONPolygon | GeoJSONLineString,
  CityDetailProperties
>;

export type CityDetailCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon | GeoJSONLineString,
  CityDetailProperties
>;

export interface ViewportBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

function rectPoly(
  lon: number,
  lat: number,
  halfW: number,
  halfH: number,
): GeoJSONPolygon {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon - halfW, lat - halfH],
        [lon + halfW, lat - halfH],
        [lon + halfW, lat + halfH],
        [lon - halfW, lat + halfH],
        [lon - halfW, lat - halfH],
      ],
    ],
  };
}

function makePolesAlongCorridor(
  prefix: string,
  start: [number, number],
  end: [number, number],
  count: number,
): CityDetailFeature[] {
  const poles: CityDetailFeature[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const lon = start[0] + (end[0] - start[0]) * t;
    const lat = start[1] + (end[1] - start[1]) * t;
    poles.push({
      type: "Feature",
      id: `${prefix}-${i}`,
      properties: {
        id: `${prefix}-${i}`,
        nombre: "Poste Luminaria LED Distrital",
        tipo: "poste",
        altura_m: 9.0,
        color: "#64748b",
      },
      geometry: rectPoly(lon, lat, 0.000014, 0.000014),
    });
  }
  return poles;
}

export const BARRANQUILLA_CITY_DETAILS_GEOJSON: CityDetailCollection = {
  type: "FeatureCollection",
  features: [
    // 1. Ríos y brazos hídricos urbanos
    {
      type: "Feature",
      id: "rio-magdalena-brazo",
      properties: {
        id: "rio-magdalena-brazo",
        nombre: "Río Magdalena — Ribera Distrital",
        tipo: "rio",
        altura_m: 0,
        color: "#60a5fa",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-74.769, 10.92],
            [-74.745, 10.92],
            [-74.745, 11.055],
            [-74.769, 11.055],
            [-74.773, 10.99],
            [-74.769, 10.92],
          ],
        ],
      },
    },
    {
      type: "Feature",
      id: "arroyo-leon-corredor",
      properties: {
        id: "arroyo-leon-corredor",
        nombre: "Arroyo León — Canalización",
        tipo: "rio",
        altura_m: 0,
        color: "#38bdf8",
      },
      geometry: {
        type: "LineString",
        coordinates: [
          [-74.848, 10.988],
          [-74.835, 10.995],
          [-74.822, 11.006],
          [-74.812, 11.022],
        ],
      },
    },

    // 2. Piscinas y complejos acuáticos
    {
      type: "Feature",
      id: "piscina-eduardo-movilla",
      properties: {
        id: "piscina-eduardo-movilla",
        nombre: "Complejo Acuático Eduardo Movilla",
        tipo: "piscina",
        altura_m: 0.4,
        color: "#06b6d4",
      },
      geometry: rectPoly(-74.8015, 10.9965, 0.00038, 0.00024),
    },
    {
      type: "Feature",
      id: "piscina-olimpica-sur",
      properties: {
        id: "piscina-olimpica-sur",
        nombre: "Piscina Recreativa Suroriente",
        tipo: "piscina",
        altura_m: 0.4,
        color: "#06b6d4",
      },
      geometry: rectPoly(-74.8142, 10.9535, 0.00026, 0.00018),
    },
    {
      type: "Feature",
      id: "piscina-country-norte",
      properties: {
        id: "piscina-country-norte",
        nombre: "Piscina Centro Deportivo Norte",
        tipo: "piscina",
        altura_m: 0.4,
        color: "#22d3ee",
      },
      geometry: rectPoly(-74.8105, 11.0075, 0.00024, 0.00016),
    },

    // 3. Estructuras públicas (Alcaldía, hospitales/PASO, colegios, bomberos, escenarios)
    {
      type: "Feature",
      id: "pub-alcaldia-paseo-bolivar",
      properties: {
        id: "pub-alcaldia-paseo-bolivar",
        nombre: "Alcaldía Distrital — Paseo Bolívar",
        tipo: "estructura_publica",
        altura_m: 26,
        color: "#142334",
      },
      geometry: rectPoly(-74.7798, 10.9802, 0.00045, 0.00032),
    },
    {
      type: "Feature",
      id: "pub-estadio-metropolitano",
      properties: {
        id: "pub-estadio-metropolitano",
        nombre: "Estadio Metropolitano Roberto Meléndez",
        tipo: "estructura_publica",
        altura_m: 24,
        color: "#1e3a5f",
      },
      geometry: rectPoly(-74.8005, 10.9268, 0.00085, 0.00072),
    },
    {
      type: "Feature",
      id: "pub-hospital-camino-bosque",
      properties: {
        id: "pub-hospital-camino-bosque",
        nombre: "CAMINO Bosque de María",
        tipo: "estructura_publica",
        altura_m: 16,
        color: "#0369a1",
      },
      geometry: rectPoly(-74.8185, 10.9612, 0.00035, 0.00025),
    },
    {
      type: "Feature",
      id: "pub-ied-alto-bonito",
      properties: {
        id: "pub-ied-alto-bonito",
        nombre: "I.E.D. Suroccidente",
        tipo: "estructura_publica",
        altura_m: 14,
        color: "#1e3a5f",
      },
      geometry: rectPoly(-74.8385, 10.9712, 0.00032, 0.00024),
    },
    {
      type: "Feature",
      id: "pub-bomberos-centro",
      properties: {
        id: "pub-bomberos-centro",
        nombre: "Estación de Bomberos Central",
        tipo: "estructura_publica",
        altura_m: 13,
        color: "#b91c1c",
      },
      geometry: rectPoly(-74.7895, 10.9765, 0.00026, 0.00022),
    },

    // 4. Postes y luminarias a lo largo de corredores viales
    ...makePolesAlongCorridor("poste-72", [-74.819, 10.996], [-74.795, 10.992], 12),
    ...makePolesAlongCorridor("poste-murillo", [-74.825, 10.958], [-74.788, 10.946], 12),
    ...makePolesAlongCorridor("poste-circunvalar", [-74.842, 10.962], [-74.825, 10.985], 10),
  ],
};

function featureIntersectsBounds(
  geometry: GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString,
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
 * Viewport culling estricto: filtra cualquier colección GeoJSON para retornar
 * ÚNICAMENTE los elementos que intersectan el rectángulo visible actual.
 */
export function filterFeaturesInBounds<
  G extends GeoJSONPolygon | GeoJSONMultiPolygon | GeoJSONLineString,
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
