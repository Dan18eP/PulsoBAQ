import { readFile } from "node:fs/promises";
import {
  findNearestStation,
  type FireStationFeature,
  type NearestStationSummary,
  type Reader,
} from "../open-data/compromised-zones.js";

const BOMBEROS_FILE = new URL("../../../../../data/open_data/bomberos.geojson", import.meta.url);

export type ApplicantPriorityTier = "critica" | "alta" | "estandar";

export interface ApplicantPriorityInput {
  participation: string;
  zoneId?: string | null;
  zoneCriticalCount: number;
  zoneHighCount: number;
  canCollaborate24h: boolean;
}

export interface ApplicantPriorityResult {
  priorityScore: number;
  priorityTier: ApplicantPriorityTier;
  priorityRationale: string;
}

export interface TwoLayerIncentiveInput {
  activeDevicesCount: number;
  streakDays: number;
  contributionDaysCount: number;
  corroboratedReportsCount: number;
}

export interface TwoLayerIncentiveSummary {
  modelVersion: "two-layer-uptime-v1";
  availabilityBase: {
    activeDevicesCount: number;
    streakDays: number;
    contributionDaysCount: number;
    ratePerActiveDayPdemo: 0.05;
    estimatedBasePdemo: number;
  };
  corroborationBonus: {
    corroboratedReportsCount: number;
    ratePerCorroboratedPdemo: 0.15;
    estimatedBonusPdemo: number;
  };
  totalEstimatedPdemo: number;
  policyNote: string;
}

const PARTICIPATION_POINTS: Record<string, number> = {
  comercio_cctv: 25,
  conductor: 12,
  ciudadano: 8,
};

export function evaluateApplicantPriority(
  input: ApplicantPriorityInput,
): ApplicantPriorityResult {
  const criticalCount = Math.max(0, Math.floor(input.zoneCriticalCount || 0));
  const highCount = Math.max(0, Math.floor(input.zoneHighCount || 0));
  const participationPoints = PARTICIPATION_POINTS[input.participation] ?? 0;
  const availabilityPoints = input.canCollaborate24h ? 15 : 0;
  const criticalZonePoints =
    criticalCount > 0 ? Math.min(45, 20 + criticalCount * 5) : 0;
  const highZonePoints = highCount > 0 ? 20 : 0;

  const priorityScore = Math.min(
    100,
    participationPoints + availabilityPoints + criticalZonePoints + highZonePoints,
  );

  const priorityTier: ApplicantPriorityTier =
    priorityScore >= 70 ? "critica" : priorityScore >= 40 ? "alta" : "estandar";

  const factors: string[] = [];
  if (participationPoints > 0) {
    factors.push(`Modalidad ${input.participation} (+${participationPoints})`);
  }
  if (input.canCollaborate24h) {
    factors.push("Disponibilidad 24h (+15)");
  }
  if (input.zoneId) {
    if (criticalZonePoints > 0) {
      factors.push(`Zona ${input.zoneId} con ${criticalCount} criticos (+${criticalZonePoints})`);
    }
    if (highZonePoints > 0) {
      factors.push(`Zona ${input.zoneId} con ${highCount} altos (+${highZonePoints})`);
    }
    if (criticalZonePoints === 0 && highZonePoints === 0) {
      factors.push(`Zona ${input.zoneId} sin inmuebles criticos o altos (+0)`);
    }
  } else {
    factors.push("Sin zona prioritaria seleccionada (+0)");
  }

  return {
    priorityScore,
    priorityTier,
    priorityRationale: factors.join("; "),
  };
}

export function buildTwoLayerIncentiveSummary(
  input: TwoLayerIncentiveInput,
): TwoLayerIncentiveSummary {
  const activeDevicesCount = Math.max(0, Math.floor(input.activeDevicesCount || 0));
  const streakDays = Math.max(0, Math.floor(input.streakDays || 0));
  const contributionDaysCount = Math.max(0, Math.floor(input.contributionDaysCount || 0));
  const corroboratedReportsCount = Math.max(0, Math.floor(input.corroboratedReportsCount || 0));

  const ratePerActiveDayPdemo = 0.05 as const;
  const ratePerCorroboratedPdemo = 0.15 as const;

  const effectiveActiveDays =
    activeDevicesCount > 0
      ? Math.max(contributionDaysCount, streakDays, 1)
      : contributionDaysCount;
  const estimatedBasePdemo = Number((effectiveActiveDays * ratePerActiveDayPdemo).toFixed(2));
  const estimatedBonusPdemo = Number(
    (corroboratedReportsCount * ratePerCorroboratedPdemo).toFixed(2),
  );
  const totalEstimatedPdemo = Number((estimatedBasePdemo + estimatedBonusPdemo).toFixed(2));

  return {
    modelVersion: "two-layer-uptime-v1",
    availabilityBase: {
      activeDevicesCount,
      streakDays,
      contributionDaysCount,
      ratePerActiveDayPdemo,
      estimatedBasePdemo,
    },
    corroborationBonus: {
      corroboratedReportsCount,
      ratePerCorroboratedPdemo,
      estimatedBonusPdemo,
    },
    totalEstimatedPdemo,
    policyNote:
      "Modelo en dos capas (entorno demo pDEMO): Capa 1 compensa disponibilidad y racha operativa aun sin emergencias; Capa 2 otorga bono por reportes corroborados por Gestion o multiples nodos, sin incentivar falsas alarmas.",
  };
}

let cachedStations: FireStationFeature[] | undefined;

export async function findNearestFireStation(
  latitude: number,
  longitude: number,
  read?: Reader,
): Promise<NearestStationSummary | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  let stations = read ? undefined : cachedStations;
  if (!stations) {
    try {
      const raw = read
        ? await read("bomberos.geojson")
        : await readFile(BOMBEROS_FILE, "utf8");
      const parsed = JSON.parse(raw) as {
        features?: Array<{
          properties?: Record<string, unknown>;
          geometry?: { coordinates?: unknown };
        }>;
      };
      stations = [];
      for (const feat of parsed.features ?? []) {
        const coords = feat.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        stations.push({
          nombre:
            typeof feat.properties?.nombre === "string"
              ? feat.properties.nombre.trim()
              : "Estacion Bomberos",
          direccion:
            typeof feat.properties?.direccion === "string"
              ? feat.properties.direccion.trim()
              : null,
          barrio:
            typeof feat.properties?.nombre_barrio === "string"
              ? feat.properties.nombre_barrio.trim()
              : null,
          localidad:
            typeof feat.properties?.localidad === "string"
              ? feat.properties.localidad.trim()
              : null,
          latitud: lat,
          longitud: lon,
        });
      }
      if (!read) cachedStations = stations;
    } catch {
      return null;
    }
  }
  return findNearestStation(latitude, longitude, stations);
}
