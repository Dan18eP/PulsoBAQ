import { apiFetch } from "../../lib/api";
import type {
  FichaPreferenceUpdate,
  PreferredContactChannel,
  PublicFichaResponse,
  PublicSummaryResponse,
} from "./types";
import {
  DEMO_PUBLIC_FICHAS,
  hasForbiddenPiiKeys,
  VERIFIED_PUBLIC_SUMMARY,
} from "./verifiedPublicData";

const PREF_STORAGE_PREFIX = "pulsobq:ficha-pref:";

interface StoredFichaPref extends FichaPreferenceUpdate {
  updatedAt: string;
}

function readStoredPreference(codigo: string): StoredFichaPref | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      `${PREF_STORAGE_PREFIX}${codigo.toUpperCase()}`,
    );
    if (!raw) return null;
    return JSON.parse(raw) as StoredFichaPref;
  } catch {
    return null;
  }
}

function writeStoredPreference(
  codigo: string,
  pref: FichaPreferenceUpdate,
): StoredFichaPref {
  const entry: StoredFichaPref = {
    ...pref,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        `${PREF_STORAGE_PREFIX}${codigo.toUpperCase()}`,
        JSON.stringify(entry),
      );
    } catch {
      // Ignorar cuota localStorage en modo incógnito restringido
    }
  }
  return entry;
}

function mergeSavedPreferences(ficha: PublicFichaResponse): PublicFichaResponse {
  const saved = readStoredPreference(ficha.ficha_codigo);
  if (!saved) return ficha;
  return {
    ...ficha,
    acepta_notificaciones: saved.acepta_notificaciones,
    canal_contacto_preferido: saved.canal_contacto_preferido,
  };
}

export async function fetchPublicSummary(): Promise<{
  summary: PublicSummaryResponse;
  isLiveApi: boolean;
}> {
  try {
    const data = await apiFetch<PublicSummaryResponse>("/api/public/summary");
    if (data && Array.isArray(data.zonas) && !hasForbiddenPiiKeys(data)) {
      return { summary: data, isLiveApi: true };
    }
    return { summary: VERIFIED_PUBLIC_SUMMARY, isLiveApi: false };
  } catch {
    return { summary: VERIFIED_PUBLIC_SUMMARY, isLiveApi: false };
  }
}

export async function fetchPublicFicha(codigoRaw: string): Promise<{
  ficha: PublicFichaResponse;
  source: "api" | "demo";
}> {
  const normalized = codigoRaw.trim().toUpperCase();
  if (!normalized) {
    throw new Error("Ingresa un código de ficha válido.");
  }

  try {
    const apiFicha = await apiFetch<PublicFichaResponse>(
      `/api/public/ficha/${encodeURIComponent(normalized)}`,
    );
    if (hasForbiddenPiiKeys(apiFicha)) {
      throw new Error(
        "Respuesta bloqueada por control preventivo Ley 1581 (contiene PII).",
      );
    }
    return { ficha: mergeSavedPreferences(apiFicha), source: "api" };
  } catch (err) {
    const demoFicha = DEMO_PUBLIC_FICHAS[normalized];
    if (demoFicha) {
      return { ficha: mergeSavedPreferences(demoFicha), source: "demo" };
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
  persistedVia: "api" | "local_habeas_data";
  updatedAt: string;
}> {
  const normalized = codigoRaw.trim().toUpperCase();
  const savedLocal = writeStoredPreference(normalized, update);

  try {
    await apiFetch(`/api/public/ficha/${encodeURIComponent(normalized)}/preferences`, {
      method: "PATCH",
      body: JSON.stringify(update),
    });
    return {
      ...update,
      persistedVia: "api",
      updatedAt: savedLocal.updatedAt,
    };
  } catch {
    return {
      ...update,
      persistedVia: "local_habeas_data",
      updatedAt: savedLocal.updatedAt,
    };
  }
}
