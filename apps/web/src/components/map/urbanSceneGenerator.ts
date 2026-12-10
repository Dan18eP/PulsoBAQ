import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONPolygon,
} from "./types.ts";

export interface VegetationPartProperties {
  id: string;
  nombre: string;
  capa: "parque_base" | "tronco" | "copa_baja" | "copa_media" | "copa_alta";
  altura_m: number;
  base_m: number;
  color: string;
  tono: "deep" | "mid" | "bright";
}

export type VegetationFeature = GeoJSONFeature<
  GeoJSONPolygon,
  VegetationPartProperties
>;
export type VegetationCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon,
  VegetationPartProperties
>;

/**
 * Parques y espacios verdes reales de Barranquilla (coordenadas verificadas con
 * OpenStreetMap/Nominatim). La escena urbana deja de inventar "zonas comunes",
 * piscinas y clínicas: solo aporta arbolado 2.5D sobre espacios públicos que
 * existen, para que el gemelo digital se lea como un mapa real de la ciudad.
 */
interface BarranquillaGreenSpace {
  id: string;
  nombre: string;
  lon: number;
  lat: number;
  rx: number;
  ry: number;
  trees: number;
  /** Semilla estable para que el arbolado no cambie entre renders. */
  seed: number;
  /** Tamaño relativo del arbolado (0.8 = joven, 1.3 = adulto). */
  scale?: number;
}

const GREEN_SPACES: BarranquillaGreenSpace[] = [
  {
    id: "parque-suri-salcedo",
    nombre: "Parque Surí Salcedo",
    lon: -74.8042663,
    lat: 10.9940916,
    rx: 0.00072,
    ry: 0.00052,
    trees: 14,
    seed: 11,
    scale: 1.15,
  },
  {
    id: "parque-sagrado-corazon",
    nombre: "Parque del Sagrado Corazón",
    lon: -74.8181115,
    lat: 10.9935946,
    rx: 0.00058,
    ry: 0.00046,
    trees: 11,
    seed: 17,
  },
  {
    id: "parque-fundadores",
    nombre: "Parque de los Fundadores",
    lon: -74.7933106,
    lat: 10.9944942,
    rx: 0.00052,
    ry: 0.0004,
    trees: 9,
    seed: 23,
    scale: 0.95,
  },
  {
    id: "parque-venezuela",
    nombre: "Parque Venezuela",
    lon: -74.8241723,
    lat: 11.0014556,
    rx: 0.00066,
    ry: 0.00048,
    trees: 12,
    seed: 29,
    scale: 1.1,
  },
  {
    id: "plaza-de-la-paz",
    nombre: "Plaza de la Paz",
    lon: -74.789011,
    lat: 10.9880233,
    rx: 0.00052,
    ry: 0.00046,
    trees: 8,
    seed: 31,
    scale: 0.9,
  },
  {
    id: "parque-11-noviembre",
    nombre: "Parque 11 de Noviembre",
    lon: -74.7903421,
    lat: 10.9935396,
    rx: 0.00044,
    ry: 0.00038,
    trees: 8,
    seed: 37,
  },
  {
    id: "parque-washington",
    nombre: "Parque Washington",
    lon: -74.8109886,
    lat: 11.0054873,
    rx: 0.00055,
    ry: 0.0004,
    trees: 9,
    seed: 41,
    scale: 1.05,
  },
  {
    id: "parque-cultural-caribe",
    nombre: "Parque Cultural del Caribe",
    lon: -74.7780092,
    lat: 10.9863828,
    rx: 0.00046,
    ry: 0.00036,
    trees: 7,
    seed: 43,
  },
  {
    id: "paseo-bolivar",
    nombre: "Paseo Bolívar",
    lon: -74.7775292,
    lat: 10.9833247,
    rx: 0.00042,
    ry: 0.00052,
    trees: 7,
    seed: 47,
    scale: 0.85,
  },
  {
    id: "plaza-san-nicolas",
    nombre: "Plaza San Nicolás",
    lon: -74.7774402,
    lat: 10.9797812,
    rx: 0.0004,
    ry: 0.00036,
    trees: 6,
    seed: 53,
    scale: 0.85,
  },
  {
    id: "parque-los-andes",
    nombre: "Parque Los Andes",
    lon: -74.8036237,
    lat: 10.9750152,
    rx: 0.0005,
    ry: 0.00038,
    trees: 8,
    seed: 59,
  },
  {
    id: "parque-el-golf",
    nombre: "Parque El Golf",
    lon: -74.8102716,
    lat: 11.0114088,
    rx: 0.00072,
    ry: 0.00048,
    trees: 13,
    seed: 61,
    scale: 1.1,
  },
  {
    id: "parque-metropolitano",
    nombre: "Parque Metropolitano",
    lon: -74.8008687,
    lat: 10.9245444,
    rx: 0.0011,
    ry: 0.0007,
    trees: 16,
    seed: 67,
    scale: 1.2,
  },
  {
    id: "jardin-botanico",
    nombre: "Jardín Botánico de Barranquilla",
    lon: -74.7972702,
    lat: 10.9509796,
    rx: 0.00095,
    ry: 0.00062,
    trees: 16,
    seed: 71,
    scale: 1.15,
  },
  {
    id: "gran-malecon",
    nombre: "Gran Malecón del Río",
    lon: -74.7784515,
    lat: 11.0062652,
    rx: 0.0007,
    ry: 0.00105,
    trees: 12,
    seed: 73,
    scale: 0.95,
  },
  {
    id: "cienaga-mallorquin",
    nombre: "Ecoparque Ciénaga de Mallorquín",
    lon: -74.8501089,
    lat: 11.0460294,
    rx: 0.0016,
    ry: 0.0009,
    trees: 18,
    seed: 79,
    scale: 1.25,
  },
  {
    id: "alameda-del-rio",
    nombre: "Parque Alameda del Río",
    lon: -74.8439776,
    lat: 10.9906058,
    rx: 0.0006,
    ry: 0.00042,
    trees: 9,
    seed: 83,
  },
  {
    id: "bosque-suroccidente",
    nombre: "Bosque Urbano Suroccidente",
    lon: -74.8328,
    lat: 10.9522,
    rx: 0.00085,
    ry: 0.00062,
    trees: 14,
    seed: 89,
    scale: 1.15,
  },
  {
    id: "ronda-arroyo-leon",
    nombre: "Ronda Verde Arroyo León",
    lon: -74.8398,
    lat: 10.9752,
    rx: 0.00072,
    ry: 0.00055,
    trees: 12,
    seed: 97,
  },
  {
    id: "corredor-suroriente",
    nombre: "Corredor Verde San Isidro",
    lon: -74.7762,
    lat: 10.9642,
    rx: 0.00078,
    ry: 0.00052,
    trees: 12,
    seed: 101,
  },
  {
    id: "parque-las-nieves",
    nombre: "Parque Las Nieves",
    lon: -74.7826,
    lat: 10.9645,
    rx: 0.00058,
    ry: 0.00046,
    trees: 10,
    seed: 103,
  },
  {
    id: "parque-almendra",
    nombre: "Parque Almendra Tropical",
    lon: -74.7865,
    lat: 10.9742,
    rx: 0.00054,
    ry: 0.00044,
    trees: 9,
    seed: 107,
  },
  {
    id: "parque-calancala",
    nombre: "Parque Calancala",
    lon: -74.8128,
    lat: 10.9625,
    rx: 0.0007,
    ry: 0.00048,
    trees: 11,
    seed: 109,
    scale: 1.05,
  },
  {
    id: "parque-karl-parrish",
    nombre: "Parque Karl C. Parrish",
    lon: -74.8012,
    lat: 11.0031,
    rx: 0.00052,
    ry: 0.00042,
    trees: 10,
    seed: 113,
    scale: 1.05,
  },
  {
    id: "parque-ezequiel-rosado",
    nombre: "Parque Ezequiel Rosado",
    lon: -74.8142,
    lat: 11.0079,
    rx: 0.00056,
    ry: 0.00042,
    trees: 10,
    seed: 127,
  },
  {
    id: "bulevar-buenavista",
    nombre: "Bulevar Verde Buenavista",
    lon: -74.8286,
    lat: 11.0138,
    rx: 0.00078,
    ry: 0.00048,
    trees: 13,
    seed: 131,
    scale: 1.1,
  },
  {
    id: "corredor-barrio-abajo",
    nombre: "Corredor Verde Barrio Abajo",
    lon: -74.7878,
    lat: 10.9905,
    rx: 0.00054,
    ry: 0.0004,
    trees: 9,
    seed: 137,
  },
  {
    id: "parque-bosques-del-norte",
    nombre: "Parque Bosques del Norte",
    lon: -74.8214,
    lat: 11.0094,
    rx: 0.0007,
    ry: 0.0005,
    trees: 14,
    seed: 139,
    scale: 1.15,
  },
];

const CANOPY_TONES = ["deep", "mid", "bright"] as const;
const CANOPY_COLORS: Record<"deep" | "mid" | "bright", string> = {
  deep: "#2f7d3a",
  mid: "#3f9a4b",
  bright: "#63bf6d",
};
const TRUNK_COLOR = "#7a5a3a";
const PARK_COLOR = "#79b86a";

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

function ellipseRing(
  lon: number,
  lat: number,
  rx: number,
  ry: number,
  steps = 20,
): number[][] {
  const ring: number[][] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    ring.push([lon + Math.cos(angle) * rx, lat + Math.sin(angle) * ry]);
  }
  ring.push([...ring[0]]);
  return ring;
}

function circlePoly(
  lon: number,
  lat: number,
  rx: number,
  ry: number,
  steps = 8,
): GeoJSONPolygon {
  return { type: "Polygon", coordinates: [ellipseRing(lon, lat, rx, ry, steps)] };
}

function polygonFeature(
  id: string,
  nombre: string,
  capa: VegetationPartProperties["capa"],
  lon: number,
  lat: number,
  rx: number,
  ry: number,
  base_m: number,
  altura_m: number,
  color: string,
  tono: VegetationPartProperties["tono"],
): VegetationFeature {
  return {
    type: "Feature",
    id,
    properties: { id, nombre, capa, base_m, altura_m, color, tono },
    geometry: circlePoly(lon, lat, rx, ry, capa === "tronco" ? 6 : 12),
  };
}

/**
 * Genera el arbolado 2.5D de Barranquilla: parque base + tronco + tres capas de
 * copa por árbol. El resultado imita la lectura volumétrica de f4map sin
 * inventar equipamientos urbanos que no existen en la ciudad.
 */
export function buildUrbanSceneData(): {
  vegetation: VegetationCollection;
} {
  const features: VegetationFeature[] = [];

  for (const space of GREEN_SPACES) {
    const random = mulberry32(space.seed);
    const scale = space.scale ?? 1;

    features.push({
      type: "Feature",
      id: `${space.id}-base`,
      properties: {
        id: `${space.id}-base`,
        nombre: space.nombre,
        capa: "parque_base",
        base_m: 0,
        altura_m: 0.12,
        color: PARK_COLOR,
        tono: "mid",
      },
      geometry: {
        type: "Polygon",
        coordinates: [ellipseRing(space.lon, space.lat, space.rx, space.ry, 28)],
      },
    });

    for (let i = 0; i < space.trees; i += 1) {
      // Distribución polar con jitter: evita el patrón de cuadrícula artificial.
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * 0.82;
      const lon = space.lon + Math.cos(angle) * space.rx * distance;
      const lat = space.lat + Math.sin(angle) * space.ry * distance;
      const treeScale = scale * (0.72 + random() * 0.5);
      const tone = CANOPY_TONES[i % CANOPY_TONES.length];
      const suffix = `${space.id}-tree-${i}`;

      features.push(
        polygonFeature(
          `${suffix}-tronco`,
          `Árbol · ${space.nombre}`,
          "tronco",
          lon,
          lat,
          0.000012 * treeScale,
          0.000012 * treeScale,
          0,
          4.8 * treeScale,
          TRUNK_COLOR,
          "deep",
        ),
        polygonFeature(
          `${suffix}-copa-baja`,
          `Copa baja · ${space.nombre}`,
          "copa_baja",
          lon,
          lat,
          0.000052 * treeScale,
          0.000048 * treeScale,
          2.1 * treeScale,
          3.6 * treeScale,
          CANOPY_COLORS[tone],
          tone,
        ),
        polygonFeature(
          `${suffix}-copa-media`,
          `Copa media · ${space.nombre}`,
          "copa_media",
          lon,
          lat,
          0.00004 * treeScale,
          0.000037 * treeScale,
          3.7 * treeScale,
          2.8 * treeScale,
          CANOPY_COLORS[tone === "deep" ? "mid" : "bright"],
          tone === "deep" ? "mid" : "bright",
        ),
        polygonFeature(
          `${suffix}-copa-alta`,
          `Copa alta · ${space.nombre}`,
          "copa_alta",
          lon,
          lat,
          0.000027 * treeScale,
          0.000025 * treeScale,
          5.3 * treeScale,
          2.2 * treeScale,
          CANOPY_COLORS[tone === "bright" ? "bright" : "mid"],
          tone === "bright" ? "bright" : "mid",
        ),
      );
    }
  }

  return {
    vegetation: { type: "FeatureCollection", features },
  };
}
