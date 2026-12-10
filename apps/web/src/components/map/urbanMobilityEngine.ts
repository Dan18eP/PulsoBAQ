import type { ViewportBounds } from "./geoFilter.ts";
import type {
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  GeoJSONPoint,
  GeoJSONPolygon,
  ZonaAmenazaCollection,
} from "./types.ts";

export const MOBILITY_MIN_ZOOM = 14.2;
export const MAX_VEHICLES_IN_VIEWPORT = 24;
export const MAX_PEDESTRIANS_IN_VIEWPORT = 32;

export type VehicleKind = "transmetro" | "taxi" | "particular";

export interface MobilityPath {
  id: string;
  nombre: string;
  coords: Array<[number, number]>;
  kind: "arterial" | "local" | "pedestrian";
  cumLengths: number[];
  totalLength: number;
}

export interface VehicleAgent {
  id: string;
  pathIndex: number;
  kind: VehicleKind;
  color: string;
  progress: number;
  direction: 1 | -1;
  speedPerSec: number;
  lengthDeg: number;
  widthDeg: number;
  heightM: number;
  roadName: string;
  cautionArroyo: boolean;
}

export interface PedestrianAgent {
  id: string;
  pathIndex: number;
  progress: number;
  direction: 1 | -1;
  speedPerSec: number;
  sideOffsetDeg: number;
  color: string;
  roadName: string;
  cautionArroyo: boolean;
}

export interface MobilitySimulationState {
  paths: MobilityPath[];
  vehicles: VehicleAgent[];
  pedestrians: PedestrianAgent[];
}

export interface VehicleFeatureProperties {
  id: string;
  tipo: VehicleKind;
  via: string;
  color: string;
  altura_m: number;
  precaucion_arroyo: boolean;
  aviso: string;
}

export interface PedestrianFeatureProperties {
  id: string;
  via: string;
  color: string;
  precaucion_arroyo: boolean;
  aviso: string;
}

export type VehicleCollection = GeoJSONFeatureCollection<
  GeoJSONPolygon,
  VehicleFeatureProperties
>;
export type PedestrianCollection = GeoJSONFeatureCollection<
  GeoJSONPoint,
  PedestrianFeatureProperties
>;

/**
 * Red vial y paseos peatonales reales de Barranquilla (respaldo determinista
 * para vista Satelital Esri y modo Offline donde no hay capas vectoriales OSM).
 */
export const BARRANQUILLA_CORE_CORRIDORS: ReadonlyArray<{
  id: string;
  nombre: string;
  kind: "arterial" | "local" | "pedestrian";
  coords: Array<[number, number]>;
}> = [
  {
    id: "av-murillo",
    nombre: "Av. Murillo (Calle 45 · Transmetro)",
    kind: "arterial",
    coords: [
      [-74.8345, 10.9465],
      [-74.8225, 10.9555],
      [-74.8095, 10.9652],
      [-74.7972, 10.9746],
      [-74.7852, 10.9818],
    ],
  },
  {
    id: "cra-46-olaya",
    nombre: "Carrera 46 (Av. Olaya Herrera)",
    kind: "arterial",
    coords: [
      [-74.7825, 10.9808],
      [-74.7924, 10.9896],
      [-74.8035, 10.9968],
      [-74.8154, 11.0046],
      [-74.8292, 11.0135],
    ],
  },
  {
    id: "calle-72",
    nombre: "Calle 72 (Av. John F. Kennedy)",
    kind: "arterial",
    coords: [
      [-74.8285, 10.9788],
      [-74.8165, 10.9862],
      [-74.8042, 10.9941],
      [-74.7918, 11.0014],
      [-74.7815, 11.0068],
    ],
  },
  {
    id: "calle-84",
    nombre: "Calle 84 (Corredor Arroyo La 84)",
    kind: "arterial",
    coords: [
      [-74.8355, 10.9905],
      [-74.8241, 10.9985],
      [-74.8118, 11.0056],
      [-74.7992, 11.0124],
    ],
  },
  {
    id: "cra-43",
    nombre: "Carrera 43",
    kind: "arterial",
    coords: [
      [-74.7832, 10.9794],
      [-74.7946, 10.9875],
      [-74.8062, 10.9949],
      [-74.8184, 11.0022],
    ],
  },
  {
    id: "cra-38",
    nombre: "Carrera 38",
    kind: "local",
    coords: [
      [-74.7895, 10.9742],
      [-74.8018, 10.9814],
      [-74.8148, 10.9886],
      [-74.8282, 10.9958],
    ],
  },
  {
    id: "via-40",
    nombre: "Vía 40",
    kind: "arterial",
    coords: [
      [-74.7752, 10.9882],
      [-74.7812, 10.9986],
      [-74.7885, 11.0094],
      [-74.7968, 11.0195],
      [-74.8085, 11.0298],
    ],
  },
  {
    id: "av-cordialidad",
    nombre: "Av. La Cordialidad",
    kind: "arterial",
    coords: [
      [-74.8415, 10.9498],
      [-74.8294, 10.9574],
      [-74.8172, 10.9648],
      [-74.8038, 10.9722],
      [-74.7914, 10.9788],
    ],
  },
  {
    id: "circunvalar-occidente",
    nombre: "Av. Circunvalar (Tramo Suroccidente)",
    kind: "arterial",
    coords: [
      [-74.8388, 10.9385],
      [-74.8412, 10.9548],
      [-74.8438, 10.9725],
      [-74.8442, 10.9904],
      [-74.8405, 11.0085],
    ],
  },
  {
    id: "paseo-bolivar",
    nombre: "Paseo Bolívar (Sendero Peatonal)",
    kind: "pedestrian",
    coords: [
      [-74.7768, 10.9792],
      [-74.7775, 10.9833],
      [-74.7782, 10.9871],
    ],
  },
  {
    id: "gran-malecon-peatonal",
    nombre: "Gran Malecón del Río (Andén Peatonal)",
    kind: "pedestrian",
    coords: [
      [-74.7758, 10.9984],
      [-74.7784, 11.0063],
      [-74.7818, 11.0138],
    ],
  },
  {
    id: "alameda-suri",
    nombre: "Alameda Parque Surí Salcedo",
    kind: "pedestrian",
    coords: [
      [-74.8054, 10.9936],
      [-74.8042, 10.9941],
      [-74.8031, 10.9945],
    ],
  },
  {
    id: "sector-suroccidente-local",
    nombre: "Corredor Vecinal Suroccidente",
    kind: "local",
    coords: [
      [-74.8358, 10.9702],
      [-74.8299, 10.9756],
      [-74.8235, 10.9798],
    ],
  },
];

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

function buildPath(
  id: string,
  nombre: string,
  kind: MobilityPath["kind"],
  coords: Array<[number, number]>,
): MobilityPath | null {
  if (coords.length < 2) return null;
  const cumLengths: number[] = [0];
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const dx = coords[i][0] - coords[i - 1][0];
    const dy = coords[i][1] - coords[i - 1][1];
    total += Math.hypot(dx, dy);
    cumLengths.push(total);
  }
  if (total < 0.00035) return null;
  return { id, nombre, kind, coords, cumLengths, totalLength: total };
}

function pathIntersectsBounds(coords: Array<[number, number]>, bounds: ViewportBounds): boolean {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return !(
    maxLon < bounds.west ||
    minLon > bounds.east ||
    maxLat < bounds.south ||
    minLat > bounds.north
  );
}

function isNearFloodZone(
  coords: Array<[number, number]>,
  floodCentroids: Array<[number, number]>,
): boolean {
  if (floodCentroids.length === 0) return false;
  for (const [lon, lat] of coords) {
    for (const [flon, flat] of floodCentroids) {
      if (Math.hypot(lon - flon, lat - flat) < 0.0065) {
        return true;
      }
    }
  }
  return false;
}

function extractFloodCentroids(zonas?: ZonaAmenazaCollection | null): Array<[number, number]> {
  if (!zonas) return [];
  const out: Array<[number, number]> = [];
  for (const feat of zonas.features) {
    if (feat.properties.tipo_amenaza !== "inundacion") continue;
    let sumLon = 0;
    let sumLat = 0;
    let count = 0;
    const walk = (node: unknown) => {
      if (!Array.isArray(node)) return;
      if (typeof node[0] === "number" && typeof node[1] === "number") {
        sumLon += node[0];
        sumLat += node[1];
        count += 1;
        return;
      }
      node.forEach(walk);
    };
    walk(feat.geometry.coordinates);
    if (count > 0) out.push([sumLon / count, sumLat / count]);
  }
  return out;
}

/**
 * Construye el estado determinista de vehículos y peatones únicamente para las vías
 * visibles dentro de `bounds`, respetando el presupuesto máximo de rendimiento.
 */
export function buildMobilityState(options: {
  bounds: ViewportBounds;
  renderedRoads?: Array<{ id: string; nombre: string; kind: MobilityPath["kind"]; coords: Array<[number, number]> }>;
  zonas?: ZonaAmenazaCollection | null;
  seed?: number;
}): MobilitySimulationState {
  const { bounds, renderedRoads = [], zonas, seed = 2026 } = options;
  const rand = mulberry32(seed);
  const floodCentroids = extractFloodCentroids(zonas);

  const rawCandidates = [
    ...renderedRoads,
    ...BARRANQUILLA_CORE_CORRIDORS.filter((c) => pathIntersectsBounds(c.coords, bounds)),
  ];

  const dedup = new Map<string, MobilityPath>();
  for (const item of rawCandidates) {
    if (!pathIntersectsBounds(item.coords, bounds)) continue;
    const built = buildPath(item.id, item.nombre, item.kind, item.coords);
    if (!built) continue;
    const key = `${built.coords[0][0].toFixed(4)}:${built.coords[0][1].toFixed(4)}:${built.coords[built.coords.length - 1][0].toFixed(4)}`;
    if (!dedup.has(key)) {
      dedup.set(key, built);
    }
    if (dedup.size >= 40) break;
  }

  const paths = Array.from(dedup.values());
  if (paths.length === 0) {
    return { paths: [], vehicles: [], pedestrians: [] };
  }

  const roadPaths = paths
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.kind !== "pedestrian");
  const pedPaths = paths.map((p, idx) => ({ p, idx }));

  const vehicles: VehicleAgent[] = [];
  if (roadPaths.length > 0) {
    const vehicleTarget = Math.min(MAX_VEHICLES_IN_VIEWPORT, Math.max(8, roadPaths.length * 2));
    for (let i = 0; i < vehicleTarget; i += 1) {
      const slot = roadPaths[i % roadPaths.length];
      const caution = isNearFloodZone(slot.p.coords, floodCentroids);
      const roll = rand();
      const kind: VehicleKind =
        roll < 0.18 && slot.p.kind === "arterial"
          ? "transmetro"
          : roll < 0.54
            ? "taxi"
            : "particular";
      const color =
        kind === "transmetro"
          ? "#15803d"
          : kind === "taxi"
            ? "#facc15"
            : i % 2 === 0
              ? "#142334"
              : "#475569";

      const baseSpeed =
        kind === "transmetro" ? 0.00014 : kind === "taxi" ? 0.00018 : 0.00016;
      const effectiveSpeed = (caution ? baseSpeed * 0.55 : baseSpeed) / slot.p.totalLength;

      vehicles.push({
        id: `veh-${i}`,
        pathIndex: slot.idx,
        kind,
        color,
        progress: rand(),
        direction: rand() > 0.5 ? 1 : -1,
        speedPerSec: Math.min(0.18, Math.max(0.015, effectiveSpeed)),
        lengthDeg: kind === "transmetro" ? 0.000095 : 0.000044,
        widthDeg: kind === "transmetro" ? 0.000028 : 0.00002,
        heightM: kind === "transmetro" ? 2.8 : 1.55,
        roadName: slot.p.nombre,
        cautionArroyo: caution,
      });
    }
  }

  const pedestrians: PedestrianAgent[] = [];
  const pedTarget = Math.min(MAX_PEDESTRIANS_IN_VIEWPORT, Math.max(10, pedPaths.length * 2));
  const pedPalette = ["#0f766e", "#1d4ed8", "#b45309", "#142334", "#15803d"];
  for (let i = 0; i < pedTarget; i += 1) {
    const slot = pedPaths[i % pedPaths.length];
    const caution = isNearFloodZone(slot.p.coords, floodCentroids);
    const baseSpeed = (caution ? 0.000024 : 0.000036) / slot.p.totalLength;
    pedestrians.push({
      id: `ped-${i}`,
      pathIndex: slot.idx,
      progress: rand(),
      direction: rand() > 0.5 ? 1 : -1,
      speedPerSec: Math.min(0.06, Math.max(0.006, baseSpeed)),
      sideOffsetDeg:
        slot.p.kind === "pedestrian"
          ? (rand() - 0.5) * 0.000022
          : (i % 2 === 0 ? 1 : -1) * (0.000048 + rand() * 0.000018),
      color: pedPalette[i % pedPalette.length],
      roadName: slot.p.nombre,
      cautionArroyo: caution,
    });
  }

  return { paths, vehicles, pedestrians };
}

function samplePath(
  path: MobilityPath,
  progress: number,
  direction: 1 | -1,
): { lon: number; lat: number; angleRad: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const targetDist = clamped * path.totalLength;

  let segIdx = 0;
  for (let i = 1; i < path.cumLengths.length; i += 1) {
    if (path.cumLengths[i] >= targetDist) {
      segIdx = i - 1;
      break;
    }
    segIdx = i - 1;
  }

  const p0 = path.coords[segIdx];
  const p1 = path.coords[Math.min(segIdx + 1, path.coords.length - 1)];
  const segStart = path.cumLengths[segIdx];
  const segLen = Math.max(1e-9, path.cumLengths[segIdx + 1] - segStart);
  const localT = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));

  const lon = p0[0] + (p1[0] - p0[0]) * localT;
  const lat = p0[1] + (p1[1] - p0[1]) * localT;
  const dx = (p1[0] - p0[0]) * direction;
  const dy = (p1[1] - p0[1]) * direction;
  const angleRad = Math.atan2(dy, dx);
  return { lon, lat, angleRad };
}

function orientedVehiclePolygon(
  lon: number,
  lat: number,
  halfLen: number,
  halfWid: number,
  angleRad: number,
): GeoJSONPolygon {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const corners: Array<[number, number]> = [
    [-halfLen, -halfWid],
    [halfLen, -halfWid],
    [halfLen, halfWid],
    [-halfLen, halfWid],
    [-halfLen, -halfWid],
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

/**
 * Avanza todos los agentes `deltaSec` segundos en O(N) y genera los GeoJSON livianos
 * para actualizar `GeoJSONSource.setData` sin reconstruir la red vial.
 */
export function stepMobilityState(
  state: MobilitySimulationState,
  deltaSec: number,
): { vehicles: VehicleCollection; pedestrians: PedestrianCollection } {
  const dt = Math.min(0.25, Math.max(0, deltaSec));

  const vehicleFeatures: Array<GeoJSONFeature<GeoJSONPolygon, VehicleFeatureProperties>> = [];
  for (const veh of state.vehicles) {
    const path = state.paths[veh.pathIndex];
    if (!path) continue;
    let next = veh.progress + veh.direction * veh.speedPerSec * dt;
    if (next >= 1) {
      next = 1 - (next - 1);
      veh.direction = -1;
    } else if (next <= 0) {
      next = Math.abs(next);
      veh.direction = 1;
    }
    veh.progress = Math.max(0, Math.min(1, next));

    const { lon, lat, angleRad } = samplePath(path, veh.progress, veh.direction);
    // Desplazamiento ligero al carril derecho según sentido de circulación
    const laneShift = 0.000018;
    const laneLon = lon + Math.sin(angleRad) * laneShift;
    const laneLat = lat - Math.cos(angleRad) * laneShift;

    vehicleFeatures.push({
      type: "Feature",
      id: veh.id,
      properties: {
        id: veh.id,
        tipo: veh.kind,
        via: veh.roadName,
        color: veh.color,
        altura_m: veh.heightM,
        precaucion_arroyo: veh.cautionArroyo,
        aviso: veh.cautionArroyo
          ? "Tramo próximo a arroyo o inundación: reducir velocidad y evitar cruces con escorrentía activa."
          : "Circulación vial normal monitoreada en corredor urbano de Barranquilla.",
      },
      geometry: orientedVehiclePolygon(
        laneLon,
        laneLat,
        veh.lengthDeg / 2,
        veh.widthDeg / 2,
        angleRad,
      ),
    });
  }

  const pedestrianFeatures: Array<GeoJSONFeature<GeoJSONPoint, PedestrianFeatureProperties>> = [];
  for (const ped of state.pedestrians) {
    const path = state.paths[ped.pathIndex];
    if (!path) continue;
    let next = ped.progress + ped.direction * ped.speedPerSec * dt;
    if (next >= 1) {
      next = 1 - (next - 1);
      ped.direction = -1;
    } else if (next <= 0) {
      next = Math.abs(next);
      ped.direction = 1;
    }
    ped.progress = Math.max(0, Math.min(1, next));

    const { lon, lat, angleRad } = samplePath(path, ped.progress, ped.direction);
    const sideLon = Number((lon - Math.sin(angleRad) * ped.sideOffsetDeg).toFixed(6));
    const sideLat = Number((lat + Math.cos(angleRad) * ped.sideOffsetDeg).toFixed(6));

    pedestrianFeatures.push({
      type: "Feature",
      id: ped.id,
      properties: {
        id: ped.id,
        via: ped.roadName,
        color: ped.color,
        precaucion_arroyo: ped.cautionArroyo,
        aviso: ped.cautionArroyo
          ? "Andén en sector con amenaza de arroyo: resguardarse en zona alta ante lluvia intensa."
          : "Tránsito peatonal en andén y espacio público de Barranquilla.",
      },
      geometry: {
        type: "Point",
        coordinates: [sideLon, sideLat],
      },
    });
  }

  return {
    vehicles: { type: "FeatureCollection", features: vehicleFeatures },
    pedestrians: { type: "FeatureCollection", features: pedestrianFeatures },
  };
}
