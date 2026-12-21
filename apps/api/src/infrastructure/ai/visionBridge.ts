import { env } from "../config/env.js";

export interface VisionExposureCount {
  pedestrians: number;
  vehicles: number;
}

export interface VisionAnalyzeResult {
  threat_type: string;
  confidence: number;
  exposure_count: VisionExposureCount;
  sensor_hash: string;
  signals: string[];
  inference_ms: number;
  raw_media_discarded: boolean;
}

export interface VisionBridge {
  isEnabled(): boolean;
  analyzeImage(
    imageBase64: string,
    zoneId?: string,
    deviceUuid?: string,
  ): Promise<VisionAnalyzeResult | null>;
}

const MAX_IMAGE_BASE64_CHARS = 5_500_000;

function isLoopbackOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "localhost" ||
        parsed.hostname === "::1") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function stripDataUrlPrefix(raw: string): string {
  const trimmed = raw.trim();
  const commaIdx = trimmed.indexOf(",");
  if (trimmed.startsWith("data:") && commaIdx > 0) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

export function createVisionBridge(
  config = {
    enabled: env.visionWorkerEnabled,
    url: env.visionWorkerUrl,
  },
  fetchImpl: typeof fetch = fetch,
): VisionBridge {
  const baseUrl = config.url.trim().replace(/\/+$/, "");
  const available = Boolean(config.enabled && baseUrl && isLoopbackOrigin(baseUrl));

  return {
    isEnabled() {
      return available;
    },

    async analyzeImage(imageBase64, zoneId = "CAMPO-ON-DEMAND", deviceUuid = "campo-tablet") {
      if (!available) return null;
      const cleanBase64 = stripDataUrlPrefix(imageBase64);
      if (!cleanBase64 || cleanBase64.length > MAX_IMAGE_BASE64_CHARS) {
        return null;
      }

      try {
        const res = await fetchImpl(`${baseUrl}/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image_base64: cleanBase64,
            zone_id: zoneId,
            device_uuid: deviceUuid,
          }),
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as Partial<VisionAnalyzeResult> | null;
        if (!data || typeof data.threat_type !== "string") {
          return null;
        }
        return {
          threat_type: data.threat_type,
          confidence: Number(data.confidence ?? 0),
          exposure_count: {
            pedestrians: Number(data.exposure_count?.pedestrians ?? 0),
            vehicles: Number(data.exposure_count?.vehicles ?? 0),
          },
          sensor_hash: typeof data.sensor_hash === "string" ? data.sensor_hash : "",
          signals: Array.isArray(data.signals)
            ? data.signals.filter((item): item is string => typeof item === "string")
            : [],
          inference_ms: Number(data.inference_ms ?? 0),
          raw_media_discarded: Boolean(data.raw_media_discarded ?? true),
        };
      } catch {
        return null;
      }
    },
  };
}
