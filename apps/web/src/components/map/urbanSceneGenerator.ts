import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONLineString,
  GeoJSONPolygon,
} from "./types.ts";

export interface VegetationPartProperties {
  id: string;
  nombre: string;
  capa: "parque_base" | "sendero" | "tronco" | "copa_baja" | "copa_alta";
  altura_m: number;
  base_m: number;
  color: string;
}

export type CityElementKind =
  | "rio"
  | "zona_comun"
  | "quiosco"
  | "piscina_borde"
  | "piscina_agua"
  | "banca_asiento"
  | "banca_espaldar"
  | "cerca_linea"
  | "cerca_poste"
  | "clinica"
  | "clinica_cruz"
  | "estructura_publica"
  | "poste";

export interface CityDetailProperties {
  id: string;
  nombre: string;
  tipo: CityElementKind;
  altura_m: number;
  base_m: number;
  color: string;
}

export type VegetationFeature = GeoJSONFeature<GeoJSONPolygon, VegetationPartProperties>;
export type VegetationCollection = GeoJSONFeatureCollection<GeoJSONPolygon, VegetationPartProperties>;

export type CityDetailFeature = GeoJSONFeature<
  GeoJSONPolygon | GeoJSONLineString,
  CityDetailProperties
>;
export type CityDetailCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon | GeoJSONLineString,
  CityDetailProperties
>;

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
        [Number((lon - halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
        [Number((lon + halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
        [Number((lon + halfW).toFixed(6)), Number((lat + halfH).toFixed(6))],
        [Number((lon - halfW).toFixed(6)), Number((lat + halfH).toFixed(6))],
        [Number((lon - halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
      ],
    ],
  };
}

function circlePoly(
  lon: number,
  lat: number,
  rLon: number,
  rLat: number,
  sides = 8,
): GeoJSONPolygon {
  const coords: number[][] = [];
  for (let i = 0; i <= sides; i++) {
    const a = ((Math.PI * 2) / sides) * i;
    coords.push([
      Number((lon + Math.cos(a) * rLon).toFixed(6)),
      Number((lat + Math.sin(a) * rLat).toFixed(6)),
    ]);
  }
  return { type: "Polygon", coordinates: [coords] };
}

function rectRingCoords(
  lon: number,
  lat: number,
  halfW: number,
  halfH: number,
): number[][] {
  return [
    [Number((lon - halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
    [Number((lon + halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
    [Number((lon + halfW).toFixed(6)), Number((lat + halfH).toFixed(6))],
    [Number((lon - halfW).toFixed(6)), Number((lat + halfH).toFixed(6))],
    [Number((lon - halfW).toFixed(6)), Number((lat - halfH).toFixed(6))],
  ];
}

function appendTreeParts(
  out: VegetationFeature[],
  id: string,
  nombre: string,
  lon: number,
  lat: number,
  scale = 1,
) {
  const shade = id.length % 2 === 0;
  out.push(
    {
      type: "Feature",
      id: `${id}-tronco`,
      properties: {
        id: `${id}-tronco`,
        nombre,
        capa: "tronco",
        base_m: 0,
        altura_m: 3.1 * scale,
        color: "#78350f",
      },
      geometry: circlePoly(lon, lat, 0.000018 * scale, 0.000018 * scale, 6),
    },
    {
      type: "Feature",
      id: `${id}-copa-baja`,
      properties: {
        id: `${id}-copa-baja`,
        nombre,
        capa: "copa_baja",
        base_m: 2.6 * scale,
        altura_m: 6.2 * scale,
        color: shade ? "#15803d" : "#166534",
      },
      geometry: circlePoly(lon, lat, 0.000068 * scale, 0.000064 * scale, 8),
    },
    {
      type: "Feature",
      id: `${id}-copa-alta`,
      properties: {
        id: `${id}-copa-alta`,
        nombre,
        capa: "copa_alta",
        base_m: 5.8 * scale,
        altura_m: 8.8 * scale,
        color: shade ? "#22c55e" : "#4ade80",
      },
      geometry: circlePoly(lon, lat, 0.000044 * scale, 0.000042 * scale, 8),
    },
  );
}

function appendFencePerimeter(
  out: CityDetailFeature[],
  prefix: string,
  nombre: string,
  lon: number,
  lat: number,
  halfW: number,
  halfH: number,
) {
  const corners = rectRingCoords(lon, lat, halfW, halfH);
  out.push({
    type: "Feature",
    id: `${prefix}-cerca`,
    properties: {
      id: `${prefix}-cerca`,
      nombre: `Cerca perimetral · ${nombre}`,
      tipo: "cerca_linea",
      base_m: 0,
      altura_m: 1.5,
      color: "#334155",
    },
    geometry: { type: "LineString", coordinates: corners },
  });

  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[i + 1];
    for (const t of [0, 0.5]) {
      out.push({
        type: "Feature",
        id: `${prefix}-poste-${i}-${t}`,
        properties: {
          id: `${prefix}-poste-${i}-${t}`,
          nombre: `Poste cerca · ${nombre}`,
          tipo: "cerca_poste",
          base_m: 0,
          altura_m: 1.7,
          color: "#475569",
        },
        geometry: rectPoly(
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          0.000012,
          0.000012,
        ),
      });
    }
  }
}

function appendBench(
  out: CityDetailFeature[],
  id: string,
  nombre: string,
  lon: number,
  lat: number,
  horizontal = true,
) {
  const sw = horizontal ? 0.000045 : 0.000018;
  const sh = horizontal ? 0.000018 : 0.000045;
  out.push(
    {
      type: "Feature",
      id: `${id}-asiento`,
      properties: {
        id: `${id}-asiento`,
        nombre: `Banca · ${nombre}`,
        tipo: "banca_asiento",
        base_m: 0.3,
        altura_m: 0.65,
        color: "#b45309",
      },
      geometry: rectPoly(lon, lat, sw, sh),
    },
    {
      type: "Feature",
      id: `${id}-espaldar`,
      properties: {
        id: `${id}-espaldar`,
        nombre: `Banca · ${nombre}`,
        tipo: "banca_espaldar",
        base_m: 0.65,
        altura_m: 1.05,
        color: "#78350f",
      },
      geometry: rectPoly(
        horizontal ? lon : lon - 0.00001,
        horizontal ? lat + 0.00001 : lat,
        horizontal ? sw : 0.000007,
        horizontal ? 0.000007 : sh,
      ),
    },
  );
}

function appendPool(
  out: CityDetailFeature[],
  id: string,
  nombre: string,
  lon: number,
  lat: number,
  halfW = 0.00024,
  halfH = 0.00016,
) {
  out.push(
    {
      type: "Feature",
      id: `${id}-borde`,
      properties: {
        id: `${id}-borde`,
        nombre,
        tipo: "piscina_borde",
        base_m: 0,
        altura_m: 0.45,
        color: "#e2e8f0",
      },
      geometry: rectPoly(lon, lat, halfW * 1.18, halfH * 1.2),
    },
    {
      type: "Feature",
      id: `${id}-agua`,
      properties: {
        id: `${id}-agua`,
        nombre,
        tipo: "piscina_agua",
        base_m: 0.46,
        altura_m: 0.55,
        color: "#06b6d4",
      },
      geometry: rectPoly(lon, lat, halfW, halfH),
    },
  );
}

function appendClinic(
  out: CityDetailFeature[],
  id: string,
  nombre: string,
  lon: number,
  lat: number,
  altura = 18,
) {
  out.push(
    {
      type: "Feature",
      id: `${id}-bloque`,
      properties: {
        id: `${id}-bloque`,
        nombre,
        tipo: "clinica",
        base_m: 0,
        altura_m: altura,
        color: "#f8fafc",
      },
      geometry: rectPoly(lon, lat, 0.00032, 0.00024),
    },
    {
      type: "Feature",
      id: `${id}-cruz-h`,
      properties: {
        id: `${id}-cruz-h`,
        nombre,
        tipo: "clinica_cruz",
        base_m: altura,
        altura_m: altura + 0.7,
        color: "#dc2626",
      },
      geometry: rectPoly(lon, lat, 0.00012, 0.000035),
    },
    {
      type: "Feature",
      id: `${id}-cruz-v`,
      properties: {
        id: `${id}-cruz-v`,
        nombre,
        tipo: "clinica_cruz",
        base_m: altura,
        altura_m: altura + 0.7,
        color: "#dc2626",
      },
      geometry: rectPoly(lon, lat, 0.00004, 0.00011),
    },
  );
  appendFencePerimeter(out, `${id}-recinto`, nombre, lon, lat, 0.00042, 0.00033);
}

interface NeighborhoodAnchor {
  id: string;
  label: string;
  lon: number;
  lat: number;
  withPool: boolean;
  clinicName: string;
}

/**
 * Núcleos urbanos anclados cerca de las 14 zonas de amenaza e hitos de Barranquilla,
 * garantizando parques, árboles, zonas comunes, bancas, cercas, piscinas y clínicas
 * en cualquier sector que el usuario enfoque, filtrados por viewport culling.
 */
const URBAN_ANCHORS: NeighborhoodAnchor[] = [
  { id: "zd01", label: "Parque Alto Bonito", lon: -74.8286, lat: 10.9772, withPool: true, clinicName: "PASO Alto Bonito" },
  { id: "zd02", label: "Parque Loma Verde", lon: -74.8184, lat: 10.9582, withPool: false, clinicName: "Clínica CAMINO Bosque de María" },
  { id: "zd03", label: "Zona Común Los Pinos", lon: -74.8414, lat: 10.9442, withPool: true, clinicName: "Centro Médico Los Pinos" },
  { id: "zd04", label: "Parque Nueva Vida", lon: -74.8171, lat: 10.9377, withPool: false, clinicName: "Clínica Murillo Sur" },
  { id: "zd05", label: "Alameda Las Palmas", lon: -74.8315, lat: 10.9542, withPool: true, clinicName: "IPS Las Palmas" },
  { id: "zi01", label: "Parque San Isidro", lon: -74.7741, lat: 10.9652, withPool: true, clinicName: "Clínica San Isidro" },
  { id: "zi02", label: "Plaza El Carmen", lon: -74.7839, lat: 10.9888, withPool: true, clinicName: "Clínica La Asunción" },
  { id: "zi03", label: "Parque Santa Inés", lon: -74.7871, lat: 10.9771, withPool: false, clinicName: "Hospital General de Barranquilla" },
  { id: "zi04", label: "Parque Los Almendros", lon: -74.8101, lat: 10.9477, withPool: true, clinicName: "Clínica Los Almendros" },
  { id: "zi05", label: "Zona Común Villa Paraíso", lon: -74.8273, lat: 10.9357, withPool: false, clinicName: "PASO Villa Paraíso" },
  { id: "zi06", label: "Parque Puerto Nuevo", lon: -74.8564, lat: 11.0348, withPool: true, clinicName: "Clínica Portoazul Norte" },
  { id: "zi07", label: "Parque Las Garzas", lon: -74.8189, lat: 11.0369, withPool: false, clinicName: "Centro de Salud Las Garzas" },
  { id: "zf01", label: "Ecoparque Villa Linda", lon: -74.8455, lat: 10.9263, withPool: true, clinicName: "PASO Suroccidente" },
  { id: "zf02", label: "Parque Humedal Norte", lon: -74.8365, lat: 11.0482, withPool: false, clinicName: "Clínica General del Norte" },
];

export function buildUrbanSceneData(): {
  vegetation: VegetationCollection;
  cityDetails: CityDetailCollection;
} {
  const vegFeatures: VegetationFeature[] = [];
  const cityFeatures: CityDetailFeature[] = [];

  for (const a of URBAN_ANCHORS) {
    // 1. Parque + sendero peatonal + zona común + quiosco
    vegFeatures.push(
      {
        type: "Feature",
        id: `${a.id}-parque-cesped`,
        properties: {
          id: `${a.id}-parque-cesped`,
          nombre: a.label,
          capa: "parque_base",
          base_m: 0,
          altura_m: 0.1,
          color: "#86efac",
        },
        geometry: rectPoly(a.lon, a.lat, 0.00072, 0.00054),
      },
      {
        type: "Feature",
        id: `${a.id}-parque-sendero`,
        properties: {
          id: `${a.id}-parque-sendero`,
          nombre: `Sendero · ${a.label}`,
          capa: "sendero",
          base_m: 0,
          altura_m: 0.15,
          color: "#f1f5f9",
        },
        geometry: rectPoly(a.lon, a.lat, 0.00064, 0.00009),
      },
    );

    cityFeatures.push(
      {
        type: "Feature",
        id: `${a.id}-zona-comun`,
        properties: {
          id: `${a.id}-zona-comun`,
          nombre: `Zona común · ${a.label}`,
          tipo: "zona_comun",
          base_m: 0,
          altura_m: 0.25,
          color: "#e2e8f0",
        },
        geometry: rectPoly(a.lon - 0.0009, a.lat - 0.0003, 0.00038, 0.00028),
      },
      {
        type: "Feature",
        id: `${a.id}-quiosco`,
        properties: {
          id: `${a.id}-quiosco`,
          nombre: `Pérgola comunitaria · ${a.label}`,
          tipo: "quiosco",
          base_m: 2.2,
          altura_m: 3.4,
          color: "#b45309",
        },
        geometry: rectPoly(a.lon - 0.0009, a.lat - 0.0003, 0.00012, 0.0001),
      },
    );

    // 2. Árboles multi-capa alrededor del parque y bordes verdes
    const treeOffsets: Array<[number, number, number]> = [
      [-0.00052, 0.00034, 1.05],
      [-0.00018, 0.00036, 0.92],
      [0.00018, 0.00035, 1.1],
      [0.00052, 0.00032, 0.95],
      [-0.00048, -0.00032, 1.0],
      [-0.0001, -0.00034, 0.88],
      [0.00025, -0.00033, 1.05],
      [0.00054, -0.00028, 0.94],
      [-0.00125, -0.00012, 0.9],
      [-0.00118, -0.00052, 1.0],
    ];
    treeOffsets.forEach(([dx, dy, sc], idx) => {
      appendTreeParts(
        vegFeatures,
        `${a.id}-tree-${idx}`,
        `Árbol urbano · ${a.label}`,
        a.lon + dx,
        a.lat + dy,
        sc,
      );
    });

    // 3. Bancas y cerca del parque
    appendBench(cityFeatures, `${a.id}-banca-1`, a.label, a.lon - 0.00028, a.lat + 0.00013, true);
    appendBench(cityFeatures, `${a.id}-banca-2`, a.label, a.lon + 0.00026, a.lat - 0.00013, true);
    appendFencePerimeter(cityFeatures, `${a.id}-parque`, a.label, a.lon, a.lat, 0.00074, 0.00056);

    // 4. Piscina recreativa/común del sector
    if (a.withPool) {
      appendPool(
        cityFeatures,
        `${a.id}-piscina`,
        `Piscina zona común · ${a.label}`,
        a.lon + 0.00095,
        a.lat + 0.00028,
      );
    }

    // 5. Clínica / centro médico cercano con cruz médica y cerca
    appendClinic(
      cityFeatures,
      `${a.id}-clinica`,
      a.clinicName,
      a.lon + 0.00105,
      a.lat - 0.00048,
      16,
    );

    // 6. Luminarias a lo largo del sendero
    for (const dx of [-0.00055, 0, 0.00055]) {
      cityFeatures.push({
        type: "Feature",
        id: `${a.id}-poste-${dx}`,
        properties: {
          id: `${a.id}-poste-${dx}`,
          nombre: `Luminaria LED · ${a.label}`,
          tipo: "poste",
          base_m: 0,
          altura_m: 8.5,
          color: "#64748b",
        },
        geometry: rectPoly(a.lon + dx, a.lat + 0.00011, 0.000014, 0.000014),
      });
    }
  }

  // Hitos hídricos y edificios institucionales emblemáticos de Barranquilla
  cityFeatures.push(
    {
      type: "Feature",
      id: "rio-magdalena-brazo",
      properties: {
        id: "rio-magdalena-brazo",
        nombre: "Río Magdalena — Ribera Distrital",
        tipo: "rio",
        base_m: 0,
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
      id: "pub-alcaldia-paseo-bolivar",
      properties: {
        id: "pub-alcaldia-paseo-bolivar",
        nombre: "Alcaldía Distrital — Paseo Bolívar",
        tipo: "estructura_publica",
        base_m: 0,
        altura_m: 26,
        color: "#142334",
      },
      geometry: rectPoly(-74.7798, 10.9802, 0.00042, 0.0003),
    },
    {
      type: "Feature",
      id: "pub-estadio-metropolitano",
      properties: {
        id: "pub-estadio-metropolitano",
        nombre: "Estadio Metropolitano Roberto Meléndez",
        tipo: "estructura_publica",
        base_m: 0,
        altura_m: 24,
        color: "#1e3a5f",
      },
      geometry: rectPoly(-74.8005, 10.9268, 0.00075, 0.00062),
    },
    {
      type: "Feature",
      id: "pub-bomberos-centro",
      properties: {
        id: "pub-bomberos-centro",
        nombre: "Estación de Bomberos Central",
        tipo: "estructura_publica",
        base_m: 0,
        altura_m: 13,
        color: "#b91c1c",
      },
      geometry: rectPoly(-74.7895, 10.9765, 0.00024, 0.0002),
    },
  );
  appendPool(cityFeatures, "piscina-eduardo-movilla", "Complejo Acuático Eduardo Movilla", -74.8015, 10.9965, 0.00036, 0.00024);

  return {
    vegetation: { type: "FeatureCollection", features: vegFeatures },
    cityDetails: { type: "FeatureCollection", features: cityFeatures },
  };
}
