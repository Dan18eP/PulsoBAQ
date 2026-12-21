import type {
  GeoJSONFeatureCollection,
  GeoJSONPoint,
  GeoJSONPolygon,
} from "./types.ts";

/**
 * Perímetro jurisdiccional oficial del Distrito Especial, Industrial y Portuario
 * de Barranquilla (envolvente simplificada a 30 vértices derivada de los 189 barrios
 * del POT en `data/open_data/barrios_pot.geojson`, Alcaldía de Barranquilla · CC BY-SA).
 */
export const BARRANQUILLA_DISTRICT_RING: number[][] = [
  [-74.90536, 10.95054],
  [-74.90528, 10.95035],
  [-74.90512, 10.9501],
  [-74.82934, 10.92183],
  [-74.82355, 10.92042],
  [-74.79915, 10.92129],
  [-74.75951, 10.94448],
  [-74.75928, 10.94489],
  [-74.75917, 10.94515],
  [-74.75911, 10.94532],
  [-74.75904, 10.94559],
  [-74.759, 10.94577],
  [-74.75899, 10.94586],
  [-74.75873, 10.94914],
  [-74.7587, 10.94968],
  [-74.75854, 10.95284],
  [-74.75851, 10.9613],
  [-74.75885, 10.97078],
  [-74.75892, 10.97203],
  [-74.75945, 10.97631],
  [-74.75975, 10.97802],
  [-74.75995, 10.97891],
  [-74.76055, 10.98095],
  [-74.76194, 10.98509],
  [-74.76652, 10.99316],
  [-74.76677, 10.99354],
  [-74.76737, 10.99442],
  [-74.85485, 11.10681],
  [-74.85533, 11.10661],
  [-74.90536, 10.95054],
];

const OUTER_WORLD_RING: number[][] = [
  [-75.3, 10.6],
  [-74.3, 10.6],
  [-74.3, 11.4],
  [-75.3, 11.4],
  [-75.3, 10.6],
];

export interface DistrictBoundaryProperties {
  id: string;
  nombre: string;
  tipo: "limite_distrital" | "mascara_exterior";
  fuente: string;
}

export interface LocalityLabelProperties {
  id: string;
  nombre: string;
  codigo: string;
  descripcion: string;
}

/**
 * Polígono jurisdiccional del Distrito de Barranquilla (para contorno doble institucional).
 */
export const BARRANQUILLA_JURISDICTION_GEOJSON: GeoJSONFeatureCollection<
  GeoJSONPolygon,
  DistrictBoundaryProperties
> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "baq-distrito-limite",
      properties: {
        id: "baq-distrito-limite",
        nombre: "Distrito de Barranquilla",
        tipo: "limite_distrital",
        fuente: "POT Barranquilla (Alcaldía Distrital)",
      },
      geometry: {
        type: "Polygon",
        coordinates: [BARRANQUILLA_DISTRICT_RING],
      },
    },
  ],
};

/**
 * Máscara exterior sutil fuera del perímetro de Barranquilla para destacar la jurisdicción
 * distrital frente a municipios vecinos (Soledad, Galapa, Puerto Colombia).
 */
export const BARRANQUILLA_EXTERIOR_MASK_GEOJSON: GeoJSONFeatureCollection<
  GeoJSONPolygon,
  DistrictBoundaryProperties
> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "baq-exterior-mask",
      properties: {
        id: "baq-exterior-mask",
        nombre: "Área externa al Distrito de Barranquilla",
        tipo: "mascara_exterior",
        fuente: "POT Barranquilla",
      },
      geometry: {
        type: "Polygon",
        coordinates: [OUTER_WORLD_RING, [...BARRANQUILLA_DISTRICT_RING].reverse()],
      },
    },
  ],
};

/**
 * Centroides oficiales de las 5 Localidades del Distrito de Barranquilla (POT).
 */
export const BARRANQUILLA_LOCALITIES_GEOJSON: GeoJSONFeatureCollection<
  GeoJSONPoint,
  LocalityLabelProperties
> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "loc-riomar",
      properties: {
        id: "loc-riomar",
        nombre: "Localidad Riomar",
        codigo: "LOC-01",
        descripcion: "Borde norte, Ciénaga de Mallorquín y franja residencial norte",
      },
      geometry: { type: "Point", coordinates: [-74.82075, 11.02374] },
    },
    {
      type: "Feature",
      id: "loc-norte-centro",
      properties: {
        id: "loc-norte-centro",
        nombre: "Norte - Centro Histórico",
        codigo: "LOC-02",
        descripcion: "Centro histórico, Malecón del Río y corredores principales",
      },
      geometry: { type: "Point", coordinates: [-74.80339, 10.99796] },
    },
    {
      type: "Feature",
      id: "loc-suroccidente",
      properties: {
        id: "loc-suroccidente",
        nombre: "Localidad Suroccidente",
        codigo: "LOC-03",
        descripcion: "Laderas occidentales y cuencas altas de arroyos",
      },
      geometry: { type: "Point", coordinates: [-74.82076, 10.96727] },
    },
    {
      type: "Feature",
      id: "loc-suroriente",
      properties: {
        id: "loc-suroriente",
        nombre: "Localidad Suroriente",
        codigo: "LOC-04",
        descripcion: "Sector suroriental y descarga hacia el Río Magdalena",
      },
      geometry: { type: "Point", coordinates: [-74.78405, 10.95068] },
    },
    {
      type: "Feature",
      id: "loc-metropolitana",
      properties: {
        id: "loc-metropolitana",
        nombre: "Localidad Metropolitana",
        codigo: "LOC-05",
        descripcion: "Borde sur limítrofe con Soledad y Estadio Metropolitano",
      },
      geometry: { type: "Point", coordinates: [-74.81253, 10.93844] },
    },
  ],
};
