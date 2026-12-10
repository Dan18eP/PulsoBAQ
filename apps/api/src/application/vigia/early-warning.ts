export interface WarningSignal {
  origin: string;
  ownerId: string;
  status: string;
  threatType: string;
  occurredAt: Date;
  confidence: number | null;
}

export interface RainForecast {
  source: "Open-Meteo";
  validAt: string;
  probability: number;
}

export async function fetchVigiaForecast(latitude: number, longitude: number, now = new Date()): Promise<RainForecast | null> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: latitude.toFixed(3),
    longitude: longitude.toFixed(3),
    hourly: "precipitation_probability",
    timeformat: "unixtime",
    forecast_hours: "3",
  }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return null;
    const body = await response.json() as { hourly?: { time?: unknown; precipitation_probability?: unknown } };
    const time = body.hourly?.time;
    const chances = body.hourly?.precipitation_probability;
    if (!Array.isArray(time) || !Array.isArray(chances)) return null;

    const index = time.findIndex((seconds, i) => Number.isFinite(seconds) && seconds * 1000 > now.getTime() && Number.isFinite(chances[i]));
    const probability: unknown = chances[index];
    if (index < 0 || typeof probability !== "number" || probability < 0 || probability > 100) return null;
    return { source: "Open-Meteo", validAt: new Date(time[index]! * 1000).toISOString(), probability };
  } catch {
    return null;
  }
}

/** Evaluate same-zone signals from the selected environment only. */
export function evaluateVigiaWarning(signals: WarningSignal[], forecast: RainForecast | null, now = new Date()) {
  const recent = signals.filter((signal) => {
    const age = now.getTime() - signal.occurredAt.getTime();
    return signal.threatType === "inundacion" && signal.status !== "dismissed" && age >= 0 && age <= 15 * 60_000;
  });
  const devices = recent.filter((signal) => signal.origin === "edge" && (signal.confidence ?? 0) >= 0.8);
  const manuals = recent.filter((signal) => signal.origin === "manual");
  const corroborated = devices.some((device) => manuals.some((report) => report.ownerId !== device.ownerId));
  const observedTimes = new Set(devices.map((signal) => signal.occurredAt.getTime()));
  const evolution = observedTimes.size > 1 ? "persistente" : "sin_serie";
  const rainExpected = forecast !== null && forecast.probability >= 60;
  const priority = corroborated && (rainExpected || evolution === "persistente")
    ? "alta"
    : recent.length > 0 ? "revision" : "sin_senal";

  return { priority, corroborated, evolution, forecast, proposeMitigation: priority === "alta" };
}
