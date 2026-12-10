import { readFile } from "node:fs/promises";
import type { NearestFireStation } from "../../infrastructure/db/familia-schema.js";

export type { NearestFireStation };

export interface FireStationRecord {
  nombre: string;
  latitud: number;
  longitud: number;
  direccion: string | null;
  telefonos: string | null;
}

export type EmergencyThreatType = "incendio" | "inundacion" | "deslizamiento";
export type EmergencyPriorityLevel = "CRITICA" | "ALTA" | "MEDIA";

export interface EmergencyPriorityInput {
  threatType: EmergencyThreatType | string;
  adultos_mayores?: number;
  menores_5?: number;
  personas_discapacidad?: number;
  movilidad_reducida?: number;
  requiere_apoyo_medico?: boolean;
  territorialRiskLevel?: string | null;
  corroborated?: boolean;
  verifiedFamilia?: boolean;
}

export interface EmergencyPriorityResult {
  priorityScore: number;
  priorityLevel: EmergencyPriorityLevel;
  factors: string[];
}

interface BomberosGeoJson {
  type?: string;
  features?: Array<{
    geometry?: {
      type?: string;
      coordinates?: unknown;
    };
    properties?: {
      nombre?: unknown;
      direccion?: unknown;
      telefonos?: unknown;
    };
  }>;
}

const BOMBEROS_GEOJSON_URL = new URL(
  "../../../../../data/open_data/bomberos.geojson",
  import.meta.url,
);

const EARTH_RADIUS_KM = 6371;
const MAX_RESCUE_NOTE_LENGTH = 240;

let cachedFireStations: FireStationRecord[] | null = null;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function cleanOptionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function resetFireStationsCache(): void {
  cachedFireStations = null;
}

export async function loadFireStations(): Promise<FireStationRecord[]> {
  if (cachedFireStations) {
    return cachedFireStations;
  }

  const raw = await readFile(BOMBEROS_GEOJSON_URL, "utf8");
  const parsed = JSON.parse(raw) as BomberosGeoJson;
  const features = Array.isArray(parsed.features) ? parsed.features : [];

  const stations: FireStationRecord[] = [];
  for (const feature of features) {
    const coords = feature.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;

    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const nombre = cleanOptionalText(feature.properties?.nombre);
    if (!nombre) continue;

    stations.push({
      nombre,
      latitud: lat,
      longitud: lon,
      direccion: cleanOptionalText(feature.properties?.direccion),
      telefonos: cleanOptionalText(feature.properties?.telefonos),
    });
  }

  if (stations.length === 0) {
    throw new Error("No se encontraron estaciones de bomberos validas en bomberos.geojson.");
  }

  cachedFireStations = stations;
  return stations;
}

export function computeHaversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export async function findNearestFireStation(
  lat: number,
  lon: number,
  stations?: readonly FireStationRecord[],
): Promise<NearestFireStation> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("Coordenadas invalidas para ubicar estacion de bomberos.");
  }

  const list = stations ? [...stations] : await loadFireStations();
  if (list.length === 0) {
    throw new Error("No hay estaciones de bomberos disponibles.");
  }

  let bestStation = list[0];
  let bestDistanceKm = computeHaversineKm(
    lat,
    lon,
    bestStation.latitud,
    bestStation.longitud,
  );

  for (let i = 1; i < list.length; i += 1) {
    const candidate = list[i];
    const distKm = computeHaversineKm(
      lat,
      lon,
      candidate.latitud,
      candidate.longitud,
    );
    if (distKm < bestDistanceKm) {
      bestDistanceKm = distKm;
      bestStation = candidate;
    }
  }

  return {
    nombre: bestStation.nombre,
    distancia_km: Math.round(bestDistanceKm * 100) / 100,
    latitud: bestStation.latitud,
    longitud: bestStation.longitud,
  };
}

export function validateLey1581RescueNote(
  note: string | null | undefined,
): string | null {
  if (note === null || note === undefined) return null;
  if (typeof note !== "string") {
    throw new Error("La nota de rescate debe ser texto.");
  }

  const trimmed = note.trim();
  if (!trimmed) return null;

  if (/\d{8,}/.test(trimmed)) {
    throw new Error(
      "Por Ley 1581, no incluyas telefonos ni numeros de documento (8 o mas digitos) en la nota.",
    );
  }

  if (/\b(?:c[eé]dula|c\.?\s*c\.?)\b[\s:#.\-]*\d{4,}/i.test(trimmed)) {
    throw new Error(
      "Por Ley 1581, no incluyas numeros de cedula en la nota de rescate.",
    );
  }

  if (/\b\d{1,3}(?:[.\-]\d{3}){2,}\b/.test(trimmed)) {
    throw new Error(
      "Por Ley 1581, no incluyas documentos ni identificadores numericos en la nota.",
    );
  }

  if (/\b(?:\+?57[\s.-]?)?3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(trimmed)) {
    throw new Error(
      "Por Ley 1581, no incluyas numeros telefonicos personales en la nota.",
    );
  }

  return trimmed.slice(0, MAX_RESCUE_NOTE_LENGTH).trim();
}

function clampNonNegInt(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

export function computeEmergencyPriority(
  input: EmergencyPriorityInput,
): EmergencyPriorityResult {
  const factors: string[] = [];
  const threat = input.threatType.trim().toLowerCase();

  let baseThreat = 30;
  if (threat === "incendio") {
    baseThreat = 45;
    factors.push("Urgencia base por incendio (+45)");
  } else if (threat === "deslizamiento") {
    baseThreat = 36;
    factors.push("Urgencia base por deslizamiento (+36)");
  } else if (threat === "inundacion") {
    baseThreat = 32;
    factors.push("Urgencia base por inundacion (+32)");
  } else {
    factors.push(`Urgencia base por evento ${threat || "emergencia"} (+30)`);
  }

  const adultosMayores = clampNonNegInt(input.adultos_mayores);
  const menores5 = clampNonNegInt(input.menores_5);
  const discapacidad = clampNonNegInt(input.personas_discapacidad);
  const movilidadReducida = clampNonNegInt(input.movilidad_reducida);
  const requiereApoyoMedico = input.requiere_apoyo_medico === true;

  let vulnPoints = 0;
  if (adultosMayores > 0) {
    vulnPoints += Math.min(12, adultosMayores * 6);
    factors.push(`Adultos mayores en el hogar: ${adultosMayores}`);
  }
  if (menores5 > 0) {
    vulnPoints += Math.min(12, menores5 * 6);
    factors.push(`Menores de 5 anos en el hogar: ${menores5}`);
  }
  if (discapacidad > 0) {
    vulnPoints += Math.min(14, discapacidad * 8);
    factors.push(`Personas con discapacidad en el hogar: ${discapacidad}`);
  }
  if (movilidadReducida > 0) {
    vulnPoints += Math.min(14, movilidadReducida * 8);
    factors.push(`Personas con movilidad reducida: ${movilidadReducida}`);
  }
  if (requiereApoyoMedico) {
    vulnPoints += 10;
    factors.push("Requiere apoyo medico prioritario");
  }
  const cappedVulnPoints = Math.min(35, vulnPoints);

  const riskLevel = (input.territorialRiskLevel ?? "").trim().toUpperCase();
  let territorialPoints = 0;
  if (riskLevel === "CRITICO") {
    territorialPoints = 15;
    factors.push("Entorno en nivel de riesgo territorial CRITICO (+15)");
  } else if (riskLevel === "ALTO") {
    territorialPoints = 10;
    factors.push("Entorno en nivel de riesgo territorial ALTO (+10)");
  } else if (riskLevel === "MODERADO") {
    territorialPoints = 5;
    factors.push("Entorno en nivel de riesgo territorial MODERADO (+5)");
  }

  let signalPoints = 0;
  if (input.corroborated) {
    signalPoints += 10;
    factors.push("Corroboracion territorial reciente en los ultimos 15 minutos (+10)");
  }
  if (input.verifiedFamilia) {
    signalPoints += 5;
    factors.push("Hogar autenticado en modulo Familia (+5)");
  }

  const totalRaw = baseThreat + cappedVulnPoints + territorialPoints + signalPoints;
  const priorityScore = Math.max(0, Math.min(100, Math.round(totalRaw)));

  let priorityLevel: EmergencyPriorityLevel = "MEDIA";
  if (priorityScore >= 75) {
    priorityLevel = "CRITICA";
  } else if (priorityScore >= 50) {
    priorityLevel = "ALTA";
  }

  return {
    priorityScore,
    priorityLevel,
    factors,
  };
}
