import { apiFetch } from "../../lib/api.ts";
import type {
  FichaPreferenceUpdate,
  PreferredContactChannel,
  PublicFichaResponse,
  PublicOpenRainAlert,
  PublicSummaryResponse,
} from "./types.ts";
import {
  DEMO_PUBLIC_FICHAS,
  hasForbiddenPiiKeys,
  VERIFIED_PUBLIC_SUMMARY,
} from "./verifiedPublicData.ts";

export type PublicAlertsFetchResult = {
  alerts: PublicOpenRainAlert[];
  status: "ok" | "unavailable";
};

export async function fetchPublicSummary(): Promise<{
  summary: PublicSummaryResponse;
  isLiveApi: boolean;
  emptyDatabase?: boolean;
}> {
  try {
    const data = await apiFetch<PublicSummaryResponse>("/api/public/summary");
    const hasSeededData =
      Boolean(data) &&
      Array.isArray(data.zonas) &&
      data.zonas.length > 0 &&
      (data.totales?.zonas ?? 0) > 0 &&
      (data.totales?.inmuebles ?? 0) > 0;

    if (hasSeededData && !hasForbiddenPiiKeys(data)) {
      return { summary: data, isLiveApi: true };
    }
    return {
      summary: VERIFIED_PUBLIC_SUMMARY,
      isLiveApi: false,
      emptyDatabase: Boolean(data && Array.isArray(data.zonas) && data.zonas.length === 0),
    };
  } catch {
    return { summary: VERIFIED_PUBLIC_SUMMARY, isLiveApi: false };
  }
}

export async function fetchActivePublicAlerts(): Promise<PublicAlertsFetchResult> {
  try {
    const data = await apiFetch<{ alertas_activas?: PublicOpenRainAlert[] }>(
      "/api/public/alerts",
    );
    if (data && Array.isArray(data.alertas_activas) && !hasForbiddenPiiKeys(data)) {
      return { alerts: data.alertas_activas, status: "ok" };
    }
    return { alerts: [], status: "unavailable" };
  } catch {
    return { alerts: [], status: "unavailable" };
  }
}

export async function fetchPublicFicha(codigoRaw: string): Promise<{
  ficha: PublicFichaResponse;
  source: "api" | "demo";
}> {
  // Conservamos mayúsculas y minúsculas exactas: la API de HU-06 distingue el caso.
  const trimmed = codigoRaw.trim();
  if (!trimmed) {
    throw new Error("Ingresa un código de ficha válido.");
  }

  try {
    const apiFicha = await apiFetch<PublicFichaResponse>(
      `/api/public/ficha/${encodeURIComponent(trimmed)}`,
    );
    if (hasForbiddenPiiKeys(apiFicha)) {
      throw new Error(
        "Respuesta bloqueada por control preventivo Ley 1581 (contiene PII).",
      );
    }
    return {
      ficha: {
        ...apiFicha,
        ficha_codigo: apiFicha.ficha_codigo ?? trimmed,
      },
      source: "api",
    };
  } catch (err) {
    const demoFicha = DEMO_PUBLIC_FICHAS[trimmed];
    if (demoFicha) {
      return { ficha: demoFicha, source: "demo" };
    }
    throw err instanceof Error
      ? err
      : new Error("Código de ficha no encontrado.");
  }
}

export async function updateFichaPreferences(
  codigoRaw: string,
  update: FichaPreferenceUpdate,
): Promise<{
  acepta_notificaciones: boolean;
  canal_contacto_preferido: PreferredContactChannel;
}> {
  const trimmed = codigoRaw.trim();
  if (!trimmed) {
    throw new Error("Código de ficha inválido para guardar preferencias.");
  }

  return apiFetch<{
    acepta_notificaciones: boolean;
    canal_contacto_preferido: PreferredContactChannel;
  }>(`/api/public/ficha/${encodeURIComponent(trimmed)}/preferences`, {
    method: "PATCH",
    body: JSON.stringify(update),
  });
}
