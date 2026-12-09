import type { GeoJSONFeatureCollection, GeoJSONPolygon } from "./types.ts";

export interface VegetationProperties {
  id: string;
  nombre: string;
  tipo: "parque" | "humedal" | "corredor_arroyo" | "bosque_urbano";
  altura_m: number;
  tono: "deep" | "mid" | "bright";
}

function makeHexCanopy(
  lon: number,
  lat: number,
  radiusLon: number,
  radiusLat: number,
): GeoJSONPolygon {
  const coords: number[][] = [];
  for (let i = 0; i <= 6; i++) {
    const angle = (Math.PI / 3) * i;
    coords.push([
      Number((lon + Math.cos(angle) * radiusLon).toFixed(6)),
      Number((lat + Math.sin(angle) * radiusLat).toFixed(6)),
    ]);
  }
  return { type: "Polygon", coordinates: [coords] };
}

function makeParkPatch(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): GeoJSONPolygon {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ],
  };
}

const CANOPY_SEEDS: Array<{
  id: string;
  nombre: string;
  tipo: VegetationProperties["tipo"];
  lon: number;
  lat: number;
  rLon: number;
  rLat: number;
  altura_m: number;
  tono: VegetationProperties["tono"];
}> = [
  // Corredores verdes y parques urbanos principales de Barranquilla
  { id: "veg-gran-malecon-1", nombre: "Bosque Urbano Gran Malecón", tipo: "parque", lon: -74.783, lat: 11.012, rLon: 0.0022, rLat: 0.0018, altura_m: 6.5, tono: "deep" },
  { id: "veg-gran-malecon-2", nombre: "Franja Verde Ribera", tipo: "corredor_arroyo", lon: -74.779, lat: 10.998, rLon: 0.0019, rLat: 0.0021, altura_m: 5.5, tono: "mid" },
  { id: "veg-mallorquin", nombre: "Ecosistema Manglar Mallorquín", tipo: "humedal", lon: -74.828, lat: 11.036, rLon: 0.0055, rLat: 0.0032, altura_m: 7.5, tono: "deep" },
  { id: "veg-venezuela", nombre: "Parque Venezuela", tipo: "parque", lon: -74.824, lat: 11.004, rLon: 0.0018, rLat: 0.0015, altura_m: 5.8, tono: "bright" },
  { id: "veg-sagrado-corazon", nombre: "Parque Sagrado Corazón", tipo: "parque", lon: -74.812, lat: 10.995, rLon: 0.0017, rLat: 0.0015, altura_m: 6.0, tono: "mid" },
  { id: "veg-jardin-botanico", nombre: "Jardín Botánico La Victoria", tipo: "bosque_urbano", lon: -74.806, lat: 10.952, rLon: 0.0024, rLat: 0.0020, altura_m: 7.2, tono: "deep" },
  { id: "veg-sur-1", nombre: "Arboleda San Isidro", tipo: "corredor_arroyo", lon: -74.824, lat: 10.961, rLon: 0.0014, rLat: 0.0012, altura_m: 4.8, tono: "mid" },
  { id: "veg-sur-2", nombre: "Corredor Verde La Esperanza", tipo: "corredor_arroyo", lon: -74.820, lat: 10.957, rLon: 0.0015, rLat: 0.0012, altura_m: 4.5, tono: "bright" },
  { id: "veg-ladera-1", nombre: "Cobertura Vegetal Alto Bonito", tipo: "bosque_urbano", lon: -74.842, lat: 10.973, rLon: 0.0018, rLat: 0.0015, altura_m: 6.2, tono: "deep" },
  { id: "veg-ladera-2", nombre: "Talud Vegetado Loma Verde", tipo: "bosque_urbano", lon: -74.848, lat: 10.965, rLon: 0.0016, rLat: 0.0014, altura_m: 5.2, tono: "mid" },
  { id: "veg-suroccidente-1", nombre: "Parque Metropolitano Suroccidente", tipo: "parque", lon: -74.835, lat: 10.946, rLon: 0.0021, rLat: 0.0018, altura_m: 5.8, tono: "bright" },
  { id: "veg-zf01-a", nombre: "Borde Vegetal Villa Linda", tipo: "bosque_urbano", lon: -74.855, lat: 10.955, rLon: 0.0022, rLat: 0.0017, altura_m: 6.8, tono: "deep" },
  { id: "veg-zf02-a", nombre: "Humedal Norte Cobertura", tipo: "humedal", lon: -74.817, lat: 11.012, rLon: 0.0023, rLat: 0.0019, altura_m: 6.4, tono: "mid" },
  { id: "veg-ribera-sur", nombre: "Ronda Verde Río Suroriente", tipo: "corredor_arroyo", lon: -74.775, lat: 10.948, rLon: 0.0020, rLat: 0.0024, altura_m: 5.6, tono: "deep" },
];

export const BARRANQUILLA_VEGETATION_GEOJSON: GeoJSONFeatureCollection<
  GeoJSONPolygon,
  VegetationProperties
> = {
  type: "FeatureCollection",
  features: [
    // Franja base de ronda hídrica / parques para evitar fondos planos
    {
      type: "Feature",
      id: "veg-base-ribera",
      properties: {
        id: "veg-base-ribera",
        nombre: "Corredor Ecológico Río Magdalena",
        tipo: "humedal",
        altura_m: 4.2,
        tono: "mid",
      },
      geometry: makeParkPatch(-74.778, 10.93, -74.769, 11.02),
    },
    ...CANOPY_SEEDS.map((seed) => ({
      type: "Feature" as const,
      id: seed.id,
      properties: {
        id: seed.id,
        nombre: seed.nombre,
        tipo: seed.tipo,
        altura_m: seed.altura_m,
        tono: seed.tono,
      },
      geometry: makeHexCanopy(seed.lon, seed.lat, seed.rLon, seed.rLat),
    })),
  ],
};
