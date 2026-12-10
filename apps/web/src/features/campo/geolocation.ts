import type { VisitaInput } from './types.ts';

export interface FieldGpsCoords {
  lat: number;
  lon: number;
  accuracyM?: number;
}

export function roundCoord(value: number): number {
  return Math.round(value * 100_000) / 100_000;
}

export function isWithinBarranquilla(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 10.85 &&
    lat <= 11.12 &&
    lon >= -74.92 &&
    lon <= -74.7
  );
}

/**
 * Extiende el payload base de HU-07 con coordenadas opcionales redondeadas
 * solo si están dentro del área metropolitana de Barranquilla.
 */
export function buildVisitPayloadWithOptionalGps(
  base: VisitaInput,
  gps: FieldGpsCoords | null,
): VisitaInput & { latitud_campo?: number; longitud_campo?: number } {
  if (!gps || !isWithinBarranquilla(gps.lat, gps.lon)) {
    return base;
  }
  return {
    ...base,
    latitud_campo: roundCoord(gps.lat),
    longitud_campo: roundCoord(gps.lon),
  };
}

export function requestFieldPosition(timeoutMs = 8000): Promise<FieldGpsCoords | null> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        if (!isWithinBarranquilla(lat, lon)) {
          resolve(null);
          return;
        }
        resolve({
          lat: roundCoord(lat),
          lon: roundCoord(lon),
          accuracyM: Math.round(pos.coords.accuracy),
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}
