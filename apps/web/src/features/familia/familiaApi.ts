import { apiFetch } from "../../lib/api.ts";
import type {
  PreferredContactChannel,
  PublicSemaforo,
} from "../consulta/types.ts";

export type PanicThreatType = "incendio" | "inundacion" | "deslizamiento";

export interface FamiliaLoginPayload {
  ficha_codigo: string;
  pin: string;
}

export interface FamiliaActivatePayload {
  ficha_codigo: string;
  pin: string;
  habeas_data_accepted: true;
}

export interface FamiliaUpdatePayload {
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida: number;
  requiere_apoyo_medico: boolean;
  mascotas: number;
  notas_rescate: string | null;
  acepta_notificaciones: boolean;
  canal_contacto_preferido: PreferredContactChannel;
}

export interface FamiliaRegisterPayload extends FamiliaUpdatePayload {
  pin: string;
  habeas_data_accepted: true;
  id_zona: string;
  barrio: string;
  direccion_aprox: string;
  latitude?: number;
  longitude?: number;
}

export interface FamiliaProfile {
  ficha_codigo: string;
  id_zona: string;
  nombre_zona: string;
  barrio: string;
  localidad: string;
  direccion_aprox: string | null;
  tipo_amenaza: string;
  semaforo?: PublicSemaforo;
  nivel_riesgo?: string;
  puntaje_riesgo?: number;
  medida_recomendada?: string;
  que_hacer?: string[];
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida: number;
  requiere_apoyo_medico: boolean;
  mascotas: number;
  notas_rescate: string | null;
  acepta_notificaciones: boolean;
  canal_contacto_preferido: PreferredContactChannel;
  habeas_data_accepted_at?: string | null;
}

export interface PublicPanicPayload {
  threat_type: PanicThreatType;
  confirmed: true;
  ficha_codigo?: string;
  latitude?: number;
  longitude?: number;
  id_zona?: string;
  note?: string;
}

export interface NearestFireStationInfo {
  nombre: string;
  distancia_km: number;
  latitud?: number;
  longitud?: number;
}

export interface PanicNotificationStatus {
  whatsapp?: string | null;
  telegram?: string | null;
  channel?: string | null;
  status?: string | null;
}

export interface PanicTriageResponse {
  id: string;
  folio: string;
  threat_type: PanicThreatType | string;
  source: string;
  id_zona: string;
  barrio: string | null;
  priority_score: number;
  priority_level: string;
  priority_factors: string[];
  nearest_fire_station: NearestFireStationInfo | null;
  dispatch_channel: string | null;
  dispatch_message_id: string | null;
  notification_status: string | null;
  notifications: PanicNotificationStatus | null;
  corroborated: boolean;
  status: string;
  created_at: string | null;
}

function normalizeChannel(raw: unknown): PreferredContactChannel {
  if (
    raw === "WhatsApp" ||
    raw === "SMS" ||
    raw === "Llamada" ||
    raw === "Visita presencial"
  ) {
    return raw;
  }
  return "WhatsApp";
}

function toNonNegInt(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function normalizeFamiliaProfile(raw: unknown): FamiliaProfile {
  const root = (raw ?? {}) as Record<string, unknown>;
  const inner = (
    root.familia ??
    root.profile ??
    root.hogar ??
    root
  ) as Record<string, unknown>;

  return {
    ficha_codigo: String(inner.ficha_codigo ?? root.ficha_codigo ?? ""),
    id_zona: String(inner.id_zona ?? ""),
    nombre_zona: String(inner.nombre_zona ?? inner.id_zona ?? ""),
    barrio: String(inner.barrio ?? ""),
    localidad: String(inner.localidad ?? ""),
    direccion_aprox:
      typeof inner.direccion_aprox === "string" ? inner.direccion_aprox : null,
    tipo_amenaza: String(inner.tipo_amenaza ?? ""),
    semaforo:
      typeof inner.semaforo === "string"
        ? (inner.semaforo as PublicSemaforo)
        : undefined,
    nivel_riesgo:
      typeof inner.nivel_riesgo === "string" ? inner.nivel_riesgo : undefined,
    puntaje_riesgo:
      typeof inner.puntaje_riesgo === "number"
        ? inner.puntaje_riesgo
        : undefined,
    medida_recomendada:
      typeof inner.medida_recomendada === "string"
        ? inner.medida_recomendada
        : undefined,
    que_hacer: Array.isArray(inner.que_hacer)
      ? inner.que_hacer.map(String)
      : undefined,
    num_personas: toNonNegInt(inner.num_personas, 1),
    menores_5: toNonNegInt(inner.menores_5, 0),
    adultos_mayores: toNonNegInt(inner.adultos_mayores, 0),
    personas_discapacidad: toNonNegInt(inner.personas_discapacidad, 0),
    movilidad_reducida: toNonNegInt(inner.movilidad_reducida, 0),
    requiere_apoyo_medico: Boolean(inner.requiere_apoyo_medico),
    mascotas: toNonNegInt(inner.mascotas, 0),
    notas_rescate:
      typeof inner.notas_rescate === "string" ? inner.notas_rescate : null,
    acepta_notificaciones: Boolean(inner.acepta_notificaciones),
    canal_contacto_preferido: normalizeChannel(inner.canal_contacto_preferido),
    habeas_data_accepted_at:
      typeof inner.habeas_data_accepted_at === "string"
        ? inner.habeas_data_accepted_at
        : null,
  };
}

function normalizePanicResponse(raw: unknown): PanicTriageResponse {
  const root = (raw ?? {}) as Record<string, unknown>;
  const inc = (root.incident ?? root) as Record<string, unknown>;
  const stationRaw = (inc.nearest_fire_station ??
    inc.nearestFireStation ??
    root.nearest_fire_station ??
    null) as Record<string, unknown> | null;
  const notificationsRaw = (inc.notifications ??
    root.notifications ??
    null) as Record<string, unknown> | null;

  const id = String(inc.id ?? root.id ?? inc.folio ?? root.folio ?? "");
  const folio = String(inc.folio ?? root.folio ?? id);

  return {
    id,
    folio,
    threat_type: String(inc.threat_type ?? root.threat_type ?? ""),
    source: String(inc.source ?? root.source ?? "public"),
    id_zona: String(inc.id_zona ?? root.id_zona ?? ""),
    barrio:
      typeof (inc.barrio ?? root.barrio) === "string"
        ? String(inc.barrio ?? root.barrio)
        : null,
    priority_score: Number(inc.priority_score ?? root.priority_score ?? 0),
    priority_level: String(
      inc.priority_level ?? root.priority_level ?? "ALTA",
    ),
    priority_factors: Array.isArray(
      inc.priority_factors ?? inc.priority_factors_json,
    )
      ? ((inc.priority_factors ?? inc.priority_factors_json) as unknown[]).map(
          String,
        )
      : [],
    nearest_fire_station:
      stationRaw && typeof stationRaw.nombre === "string"
        ? {
            nombre: stationRaw.nombre,
            distancia_km: Number(stationRaw.distancia_km ?? 0),
            latitud:
              typeof stationRaw.latitud === "number"
                ? stationRaw.latitud
                : undefined,
            longitud:
              typeof stationRaw.longitud === "number"
                ? stationRaw.longitud
                : undefined,
          }
        : null,
    dispatch_channel:
      typeof (inc.dispatch_channel ?? root.dispatch_channel) === "string"
        ? String(inc.dispatch_channel ?? root.dispatch_channel)
        : null,
    dispatch_message_id:
      typeof (inc.dispatch_message_id ?? root.dispatch_message_id) === "string"
        ? String(inc.dispatch_message_id ?? root.dispatch_message_id)
        : null,
    notification_status:
      typeof (inc.notification_status ?? root.notification_status) === "string"
        ? String(inc.notification_status ?? root.notification_status)
        : null,
    notifications: notificationsRaw
      ? {
          whatsapp:
            typeof notificationsRaw.whatsapp === "string"
              ? notificationsRaw.whatsapp
              : null,
          telegram:
            typeof notificationsRaw.telegram === "string"
              ? notificationsRaw.telegram
              : null,
          channel:
            typeof notificationsRaw.channel === "string"
              ? notificationsRaw.channel
              : null,
          status:
            typeof notificationsRaw.status === "string"
              ? notificationsRaw.status
              : null,
        }
      : null,
    corroborated: Boolean(inc.corroborated ?? root.corroborated),
    status: String(inc.status ?? root.status ?? "open"),
    created_at:
      typeof (inc.created_at ?? root.created_at) === "string"
        ? String(inc.created_at ?? root.created_at)
        : null,
  };
}

export async function loginFamilia(
  payload: FamiliaLoginPayload,
): Promise<FamiliaProfile> {
  const data = await apiFetch<unknown>("/api/familia/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeFamiliaProfile(data);
}

export async function activateFamilia(
  payload: FamiliaActivatePayload,
): Promise<FamiliaProfile> {
  const data = await apiFetch<unknown>("/api/familia/activate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeFamiliaProfile(data);
}

export async function registerFamilia(
  payload: FamiliaRegisterPayload,
): Promise<FamiliaProfile> {
  const data = await apiFetch<unknown>("/api/familia/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizeFamiliaProfile(data);
}

export async function getFamiliaMe(): Promise<FamiliaProfile> {
  const data = await apiFetch<unknown>("/api/familia/me", {
    cache: "no-store",
  });
  return normalizeFamiliaProfile(data);
}

export async function updateFamiliaMe(
  payload: FamiliaUpdatePayload,
): Promise<FamiliaProfile> {
  const data = await apiFetch<unknown>("/api/familia/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return normalizeFamiliaProfile(data);
}

export async function logoutFamilia(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>("/api/familia/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function triggerPublicPanic(
  payload: PublicPanicPayload,
): Promise<PanicTriageResponse> {
  const data = await apiFetch<unknown>("/api/public/emergency/panic", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return normalizePanicResponse(data);
}
