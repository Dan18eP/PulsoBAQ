import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  computeEmergencyPriority,
  findNearestFireStation,
  validateLey1581RescueNote,
  type EmergencyPriorityLevel,
  type EmergencyThreatType,
  type NearestFireStation,
} from "../../domain/emergency/triage.js";
import { assessInmuebleRisk } from "../../domain/risk/ley1523-engine.js";
import {
  hashPin,
  isValidPin,
  verifyPin,
} from "../../infrastructure/auth/familiaSession.js";
import { db } from "../../infrastructure/db/index.js";
import type { HouseholdEmergencySnapshot } from "../../infrastructure/db/familia-schema.js";
import {
  emergencyIncidents,
  familiaAccounts,
  hogares,
  inmuebles,
  vigiaReports,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";
import { createFzapAdapter } from "../../infrastructure/messaging/fzapAdapter.js";
import { createTelegramNotifier } from "../../infrastructure/messaging/telegramNotify.js";

const BARRANQUILLA_BOUNDS = {
  minLat: 10.85,
  maxLat: 11.12,
  minLon: -74.95,
  maxLon: -74.7,
} as const;

const CORROBORATION_WINDOW_MS = 15 * 60 * 1000;
const NEIGHBORHOOD_RADIUS_DEG = 0.002;
const VALID_THREAT_TYPES = new Set<EmergencyThreatType>([
  "incendio",
  "inundacion",
  "deslizamiento",
]);
const VALID_INCIDENT_STATUSES = new Set(["open", "dispatched", "resolved"]);
const VALID_CHANNELS = new Set([
  "WhatsApp",
  "SMS",
  "Llamada",
  "Visita presencial",
  "Telegram",
]);

const RISK_LEVEL_RANK: Record<string, number> = {
  BAJO: 1,
  MODERADO: 2,
  ALTO: 3,
  CRITICO: 4,
};

export class EmergencyServiceError extends Error {
  constructor(
    readonly status: 400 | 401 | 404 | 409 | 503,
    message: string,
  ) {
    super(message);
    this.name = "EmergencyServiceError";
  }
}

export interface FamiliaProfilePatch {
  num_personas?: number;
  menores_5?: number;
  adultos_mayores?: number;
  personas_discapacidad?: number;
  movilidad_reducida?: number;
  requiere_apoyo_medico?: boolean;
  mascotas?: number;
  notas_rescate?: string | null;
  acepta_notificaciones?: boolean;
  canal_contacto_preferido?: string | null;
}

export interface ActivateFichaInput {
  ficha_codigo: string;
  pin: string;
  habeas_data_accepted: boolean;
  profile?: FamiliaProfilePatch;
}

export interface RegisterNewFamiliaInput {
  pin: string;
  habeas_data_accepted: boolean;
  id_zona: string;
  barrio: string;
  direccion_aprox: string;
  latitude?: number | null;
  longitude?: number | null;
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida?: number;
  requiere_apoyo_medico?: boolean;
  mascotas?: number;
  notas_rescate?: string | null;
  acepta_notificaciones?: boolean;
  canal_contacto_preferido?: string | null;
}

export interface FamiliaProfileDto {
  ficha_codigo: string;
  id_hogar: string;
  id_inmueble: string;
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrio: string;
  direccion_aprox: string;
  latitud: number;
  longitud: number;
  tipo_amenaza: string;
  nivel_riesgo: string;
  medida_recomendada: string;
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida: number;
  requiere_apoyo_medico: boolean;
  mascotas: number;
  notas_rescate: string | null;
  acepta_notificaciones: boolean;
  canal_contacto_preferido: string | null;
  habeas_data_accepted_at: string;
}

export interface CreatePanicIncidentInput {
  threat_type: EmergencyThreatType;
  confirmed: boolean;
  ficha_codigo?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  id_zona?: string | null;
  note?: string | null;
}

export interface EmergencyIncidentDto {
  id: string;
  threat_type: string;
  source: string;
  ficha_codigo: string | null;
  id_inmueble: string | null;
  id_zona: string;
  barrio: string | null;
  latitude: number;
  longitude: number;
  priority_score: number;
  priority_level: EmergencyPriorityLevel | string;
  priority_factors: string[];
  household_snapshot: HouseholdEmergencySnapshot | null;
  nearest_fire_station: NearestFireStation | null;
  corroborated: boolean;
  status: string;
  dispatch_channel: string | null;
  dispatch_message_id: string | null;
  dispatched_by: string | null;
  dispatched_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface EmergencyService {
  activateExistingFicha(input: ActivateFichaInput): Promise<FamiliaProfileDto>;
  registerNewFamilia(input: RegisterNewFamiliaInput): Promise<FamiliaProfileDto>;
  loginFamilia(ficha_codigo: string, pin: string): Promise<FamiliaProfileDto>;
  getFamiliaProfile(ficha_codigo: string): Promise<FamiliaProfileDto | null>;
  updateFamiliaProfile(
    ficha_codigo: string,
    patch: FamiliaProfilePatch,
  ): Promise<FamiliaProfileDto>;
  createPanicIncident(
    input: CreatePanicIncidentInput,
  ): Promise<EmergencyIncidentDto>;
  listEmergencyIncidents(status?: string): Promise<EmergencyIncidentDto[]>;
  updateEmergencyIncidentStatus(
    id: string,
    status: "dispatched" | "resolved",
    actorUserId: string,
  ): Promise<EmergencyIncidentDto>;
}

function isValidBarranquillaCoords(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= BARRANQUILLA_BOUNDS.minLat &&
    lat <= BARRANQUILLA_BOUNDS.maxLat &&
    lon >= BARRANQUILLA_BOUNDS.minLon &&
    lon <= BARRANQUILLA_BOUNDS.maxLon
  );
}

function parseNonNegInt(value: unknown, fieldName: string, min = 0): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > 50
  ) {
    throw new EmergencyServiceError(
      400,
      `El campo ${fieldName} debe ser un entero entre ${min} y 50.`,
    );
  }
  return value;
}

function validateChannel(channel: unknown): string | null {
  if (channel === null || channel === undefined || channel === "") return null;
  if (typeof channel !== "string" || !VALID_CHANNELS.has(channel.trim())) {
    throw new EmergencyServiceError(400, "Canal de contacto preferido invalido.");
  }
  return channel.trim();
}

function validateSafeNoteOrThrow(note: string | null | undefined): string | null {
  try {
    return validateLey1581RescueNote(note);
  } catch (err) {
    throw new EmergencyServiceError(
      400,
      err instanceof Error ? err.message : "Nota de rescate invalida.",
    );
  }
}

function sanitizeShortText(value: unknown, fieldName: string, maxLen = 120): string {
  if (typeof value !== "string") {
    throw new EmergencyServiceError(400, `${fieldName} es obligatorio.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new EmergencyServiceError(400, `${fieldName} es obligatorio.`);
  }
  if (/\d{8,}/.test(trimmed)) {
    throw new EmergencyServiceError(
      400,
      `Por Ley 1581, no incluyas telefonos ni documentos en ${fieldName}.`,
    );
  }
  return trimmed.slice(0, maxLen);
}

function mapIncidentRowToDto(
  row: typeof emergencyIncidents.$inferSelect,
): EmergencyIncidentDto {
  return {
    id: row.id,
    threat_type: row.threatType,
    source: row.source,
    ficha_codigo: row.fichaCodigo,
    id_inmueble: row.idInmueble,
    id_zona: row.idZona,
    barrio: row.barrio,
    latitude: row.latitude,
    longitude: row.longitude,
    priority_score: row.priorityScore,
    priority_level: row.priorityLevel,
    priority_factors: row.priorityFactorsJson,
    household_snapshot: row.householdSnapshotJson,
    nearest_fire_station: row.nearestFireStationJson,
    corroborated: row.corroborated,
    status: row.status,
    dispatch_channel: row.dispatchChannel,
    dispatch_message_id: row.dispatchMessageId,
    dispatched_by: row.dispatchedBy,
    dispatched_at: row.dispatchedAt ? row.dispatchedAt.toISOString() : null,
    resolved_by: row.resolvedBy,
    resolved_at: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
  };
}

function buildAnonymizedDispatchText(params: {
  incidentId: string;
  threatType: string;
  priorityLevel: string;
  priorityScore: number;
  idZona: string;
  barrio: string | null;
  lat: number;
  lon: number;
  nearestStation: NearestFireStation | null;
  snapshot: HouseholdEmergencySnapshot | null;
  corroborated: boolean;
}): string {
  const parts = [
    `[PULSOBQ EMERGENCIA ${params.priorityLevel}]`,
    `ID: ${params.incidentId}`,
    `Amenaza: ${params.threatType.toUpperCase()}`,
    `Prioridad: ${params.priorityScore}/100`,
    `Zona: ${params.idZona}${params.barrio ? ` (${params.barrio})` : ""}`,
    `Coords: ${params.lat.toFixed(5)}, ${params.lon.toFixed(5)}`,
  ];

  if (params.nearestStation) {
    parts.push(
      `Bomberos cercanos: ${params.nearestStation.nombre} (${params.nearestStation.distancia_km} km)`,
    );
  }

  if (params.snapshot) {
    const vulnSummary: string[] = [];
    if (params.snapshot.num_personas > 0) {
      vulnSummary.push(`personas=${params.snapshot.num_personas}`);
    }
    if (params.snapshot.menores_5 > 0) {
      vulnSummary.push(`menores_5=${params.snapshot.menores_5}`);
    }
    if (params.snapshot.adultos_mayores > 0) {
      vulnSummary.push(`adultos_mayores=${params.snapshot.adultos_mayores}`);
    }
    if (params.snapshot.personas_discapacidad > 0) {
      vulnSummary.push(`discapacidad=${params.snapshot.personas_discapacidad}`);
    }
    if (params.snapshot.movilidad_reducida > 0) {
      vulnSummary.push(`movilidad_reducida=${params.snapshot.movilidad_reducida}`);
    }
    if (params.snapshot.requiere_apoyo_medico) {
      vulnSummary.push("apoyo_medico=SI");
    }
    if (params.snapshot.mascotas > 0) {
      vulnSummary.push(`mascotas=${params.snapshot.mascotas}`);
    }
    if (vulnSummary.length > 0) {
      parts.push(`Hogar: ${vulnSummary.join(", ")}`);
    }
    if (params.snapshot.notas_rescate) {
      parts.push(`Nota rescate: ${params.snapshot.notas_rescate}`);
    }
  }

  if (params.corroborated) {
    parts.push("Estado: Corroborado por reportes recientes en la zona");
  }

  return parts.join(" | ");
}

async function resolveZoneCentroid(
  idZona: string,
): Promise<{ lat: number; lon: number; barrio: string | null } | null> {
  const rows = await db
    .select({
      latitud: inmuebles.latitud,
      longitud: inmuebles.longitud,
      barrio: inmuebles.barrio,
    })
    .from(inmuebles)
    .where(eq(inmuebles.idZona, idZona));

  if (rows.length === 0) return null;

  const latSum = rows.reduce((acc, r) => acc + r.latitud, 0);
  const lonSum = rows.reduce((acc, r) => acc + r.longitud, 0);
  return {
    lat: latSum / rows.length,
    lon: lonSum / rows.length,
    barrio: rows[0]?.barrio ?? null,
  };
}

async function loadFamiliaProfileRow(
  fichaCodigo: string,
): Promise<FamiliaProfileDto | null> {
  const [row] = await db
    .select({
      fichaCodigo: familiaAccounts.fichaCodigo,
      idHogar: familiaAccounts.idHogar,
      idInmueble: inmuebles.idInmueble,
      idZona: inmuebles.idZona,
      nombreZona: zonasAmenaza.nombreZona,
      localidad: inmuebles.localidad,
      barrio: inmuebles.barrio,
      direccionAprox: inmuebles.direccionAprox,
      latitud: inmuebles.latitud,
      longitud: inmuebles.longitud,
      tipoAmenaza: inmuebles.tipoAmenaza,
      nivelRiesgo: inmuebles.nivelRiesgo,
      medidaRecomendada: inmuebles.medidaRecomendada,
      numPersonas: hogares.numPersonas,
      menores5: hogares.menores5,
      adultosMayores: hogares.adultosMayores,
      personasDiscapacidad: hogares.personasDiscapacidad,
      movilidadReducida: familiaAccounts.movilidadReducida,
      requiereApoyoMedico: familiaAccounts.requiereApoyoMedico,
      mascotas: familiaAccounts.mascotas,
      notasRescate: familiaAccounts.notasRescate,
      aceptaNotificaciones: hogares.aceptaNotificaciones,
      canalContactoPreferido: hogares.canalContactoPreferido,
      habeasDataAcceptedAt: familiaAccounts.habeasDataAcceptedAt,
    })
    .from(familiaAccounts)
    .innerJoin(hogares, eq(familiaAccounts.idHogar, hogares.idHogar))
    .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
    .innerJoin(zonasAmenaza, eq(inmuebles.idZona, zonasAmenaza.idZona))
    .where(eq(familiaAccounts.fichaCodigo, fichaCodigo))
    .limit(1);

  if (!row) return null;

  return {
    ficha_codigo: row.fichaCodigo,
    id_hogar: row.idHogar,
    id_inmueble: row.idInmueble,
    id_zona: row.idZona,
    nombre_zona: row.nombreZona,
    localidad: row.localidad,
    barrio: row.barrio,
    direccion_aprox: row.direccionAprox,
    latitud: row.latitud,
    longitud: row.longitud,
    tipo_amenaza: row.tipoAmenaza,
    nivel_riesgo: row.nivelRiesgo,
    medida_recomendada: row.medidaRecomendada,
    num_personas: row.numPersonas,
    menores_5: row.menores5,
    adultos_mayores: row.adultosMayores,
    personas_discapacidad: row.personasDiscapacidad,
    movilidad_reducida: row.movilidadReducida,
    requiere_apoyo_medico: row.requiereApoyoMedico,
    mascotas: row.mascotas,
    notas_rescate: row.notasRescate,
    acepta_notificaciones: row.aceptaNotificaciones,
    canal_contacto_preferido: row.canalContactoPreferido,
    habeas_data_accepted_at: row.habeasDataAcceptedAt.toISOString(),
  };
}

async function dispatchIncidentAlertsNonBlocking(
  incidentId: string,
  alertText: string,
  priorityLevel: EmergencyPriorityLevel,
): Promise<void> {
  const fzap = createFzapAdapter();
  const telegram = createTelegramNotifier();

  const tasks: Array<
    Promise<{ channel: string; messageId: string } | null>
  > = [];

  tasks.push(
    fzap
      .sendTestAlert(alertText)
      .then((res) =>
        res.status === "accepted"
          ? { channel: "whatsapp", messageId: res.messageId }
          : null,
      )
      .catch(() => null),
  );

  if (priorityLevel === "CRITICA") {
    tasks.push(
      fzap
        .sendCommunityGroupBroadcast(alertText)
        .then((res) =>
          res.status === "accepted"
            ? { channel: "whatsapp_grupo", messageId: res.messageId }
            : null,
        )
        .catch(() => null),
    );
  }

  tasks.push(
    telegram
      .sendTestAlert(alertText)
      .then((res) =>
        res.status === "accepted"
          ? { channel: "telegram", messageId: res.messageId }
          : null,
      )
      .catch(() => null),
  );

  const settled = await Promise.all(tasks);
  const accepted = settled.filter(
    (item): item is { channel: string; messageId: string } => item !== null,
  );
  if (accepted.length === 0) return;

  const dispatchChannel = accepted.map((a) => a.channel).join("+");
  const dispatchMessageId = accepted.map((a) => a.messageId).join(",");

  await db
    .update(emergencyIncidents)
    .set({
      dispatchChannel,
      dispatchMessageId,
    })
    .where(eq(emergencyIncidents.id, incidentId))
    .catch(() => null);
}

export const emergencyService: EmergencyService = {
  async activateExistingFicha(
    input: ActivateFichaInput,
  ): Promise<FamiliaProfileDto> {
    const fichaCodigo =
      typeof input.ficha_codigo === "string" ? input.ficha_codigo.trim() : "";
    if (!fichaCodigo) {
      throw new EmergencyServiceError(400, "ficha_codigo es obligatorio.");
    }
    if (input.habeas_data_accepted !== true) {
      throw new EmergencyServiceError(
        400,
        "Debes aceptar el aviso de privacidad Ley 1581 de 2012.",
      );
    }
    if (!isValidPin(input.pin)) {
      throw new EmergencyServiceError(
        400,
        "El PIN debe tener entre 4 y 8 digitos numericos.",
      );
    }

    const patch = input.profile;
    const validatedNote =
      patch && patch.notas_rescate !== undefined
        ? validateSafeNoteOrThrow(patch.notas_rescate)
        : undefined;
    const validatedChannel =
      patch && patch.canal_contacto_preferido !== undefined
        ? validateChannel(patch.canal_contacto_preferido)
        : undefined;

    const numPersonas =
      patch?.num_personas !== undefined
        ? parseNonNegInt(patch.num_personas, "num_personas", 1)
        : undefined;
    const menores5 =
      patch?.menores_5 !== undefined
        ? parseNonNegInt(patch.menores_5, "menores_5")
        : undefined;
    const adultosMayores =
      patch?.adultos_mayores !== undefined
        ? parseNonNegInt(patch.adultos_mayores, "adultos_mayores")
        : undefined;
    const personasDiscapacidad =
      patch?.personas_discapacidad !== undefined
        ? parseNonNegInt(patch.personas_discapacidad, "personas_discapacidad")
        : undefined;
    const movilidadReducida =
      patch?.movilidad_reducida !== undefined
        ? parseNonNegInt(patch.movilidad_reducida, "movilidad_reducida")
        : 0;
    const mascotas =
      patch?.mascotas !== undefined
        ? parseNonNegInt(patch.mascotas, "mascotas")
        : 0;
    const requiereApoyoMedico = patch?.requiere_apoyo_medico === true;

    const pinHash = hashPin(input.pin);

    await db.transaction(async (tx) => {
      const [hogar] = await tx
        .select()
        .from(hogares)
        .where(eq(hogares.fichaCodigo, fichaCodigo))
        .limit(1);

      if (!hogar) {
        throw new EmergencyServiceError(404, "Codigo de ficha no encontrado.");
      }

      const [existing] = await tx
        .select({ fichaCodigo: familiaAccounts.fichaCodigo })
        .from(familiaAccounts)
        .where(eq(familiaAccounts.fichaCodigo, fichaCodigo))
        .limit(1);

      if (existing) {
        throw new EmergencyServiceError(
          409,
          "Esta ficha ya fue activada. Inicia sesion con tu PIN.",
        );
      }

      if (
        numPersonas !== undefined ||
        menores5 !== undefined ||
        adultosMayores !== undefined ||
        personasDiscapacidad !== undefined ||
        patch?.acepta_notificaciones !== undefined ||
        validatedChannel !== undefined
      ) {
        await tx
          .update(hogares)
          .set({
            ...(numPersonas !== undefined ? { numPersonas } : {}),
            ...(menores5 !== undefined ? { menores5 } : {}),
            ...(adultosMayores !== undefined ? { adultosMayores } : {}),
            ...(personasDiscapacidad !== undefined
              ? { personasDiscapacidad }
              : {}),
            ...(typeof patch?.acepta_notificaciones === "boolean"
              ? { aceptaNotificaciones: patch.acepta_notificaciones }
              : {}),
            ...(validatedChannel !== undefined
              ? { canalContactoPreferido: validatedChannel }
              : {}),
          })
          .where(eq(hogares.idHogar, hogar.idHogar));
      }

      await tx.insert(familiaAccounts).values({
        fichaCodigo,
        idHogar: hogar.idHogar,
        pinHash,
        habeasDataAcceptedAt: new Date(),
        movilidadReducida,
        requiereApoyoMedico,
        mascotas,
        notasRescate: validatedNote ?? null,
      });
    });

    const profile = await loadFamiliaProfileRow(fichaCodigo);
    if (!profile) {
      throw new EmergencyServiceError(503, "No se pudo cargar el perfil activado.");
    }
    return profile;
  },

  async registerNewFamilia(
    input: RegisterNewFamiliaInput,
  ): Promise<FamiliaProfileDto> {
    if (input.habeas_data_accepted !== true) {
      throw new EmergencyServiceError(
        400,
        "Debes aceptar el aviso de privacidad Ley 1581 de 2012.",
      );
    }
    if (!isValidPin(input.pin)) {
      throw new EmergencyServiceError(
        400,
        "El PIN debe tener entre 4 y 8 digitos numericos.",
      );
    }

    const idZona =
      typeof input.id_zona === "string" ? input.id_zona.trim() : "";
    if (!idZona) {
      throw new EmergencyServiceError(400, "id_zona es obligatorio.");
    }

    const barrio = sanitizeShortText(input.barrio, "barrio", 80);
    const direccionAprox = sanitizeShortText(
      input.direccion_aprox,
      "direccion_aprox",
      140,
    );

    const numPersonas = parseNonNegInt(input.num_personas, "num_personas", 1);
    const menores5 = parseNonNegInt(input.menores_5, "menores_5");
    const adultosMayores = parseNonNegInt(
      input.adultos_mayores,
      "adultos_mayores",
    );
    const personasDiscapacidad = parseNonNegInt(
      input.personas_discapacidad,
      "personas_discapacidad",
    );
    const movilidadReducida =
      input.movilidad_reducida !== undefined
        ? parseNonNegInt(input.movilidad_reducida, "movilidad_reducida")
        : 0;
    const mascotas =
      input.mascotas !== undefined
        ? parseNonNegInt(input.mascotas, "mascotas")
        : 0;
    const requiereApoyoMedico = input.requiere_apoyo_medico === true;
    const notasRescate = validateSafeNoteOrThrow(input.notas_rescate);
    const canalContacto = validateChannel(input.canal_contacto_preferido);
    const aceptaNotificaciones = input.acepta_notificaciones === true;

    const [zona] = await db
      .select()
      .from(zonasAmenaza)
      .where(eq(zonasAmenaza.idZona, idZona))
      .limit(1);

    if (!zona) {
      throw new EmergencyServiceError(404, "Zona territorial no encontrada.");
    }

    let lat: number;
    let lon: number;
    if (input.latitude != null || input.longitude != null) {
      if (!isValidBarranquillaCoords(input.latitude, input.longitude)) {
        throw new EmergencyServiceError(
          400,
          "Las coordenadas deben estar dentro de Barranquilla (lat 10.85..11.12, lon -74.95..-74.70).",
        );
      }
      lat = input.latitude as number;
      lon = input.longitude as number;
    } else {
      const centroid = await resolveZoneCentroid(idZona);
      if (!centroid) {
        throw new EmergencyServiceError(
          400,
          "No fue posible resolver coordenadas de referencia para la zona; envia latitud y longitud.",
        );
      }
      lat = centroid.lat;
      lon = centroid.lon;
    }

    const idInmueble = `INM-FAM-${randomBytes(4).toString("hex").toUpperCase()}`;
    const idHogar = `HOG-FAM-${randomBytes(4).toString("hex").toUpperCase()}`;
    const fichaCodigo = `FAM-${idZona}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const pinHash = hashPin(input.pin);

    const assessment = assessInmuebleRisk({
      idInmueble,
      idZona,
      tipoAmenaza: zona.tipoAmenaza,
      nivelAmenaza: "media",
      tipoOcupacion: "Residencial",
      materialPredominante: "Ladrillo / Bloque",
      estadoEstructural: "Regular",
      tieneAlcantarillado: true,
      eventosPrevios: 0,
      anioConstruccionAprox: new Date().getUTCFullYear(),
      sinVisitaTecnica: true,
      numHogares: 1,
      numPersonas,
      menores5,
      adultosMayores,
      personasDiscapacidad,
    });

    await db.transaction(async (tx) => {
      await tx.insert(inmuebles).values({
        idInmueble,
        direccionAprox,
        barrio,
        localidad: zona.localidad,
        latitud: lat,
        longitud: lon,
        idZona,
        tipoAmenaza: zona.tipoAmenaza,
        nivelAmenaza: "media",
        uso: "Residencial",
        tipoOcupacion: "Residencial",
        materialPredominante: "Ladrillo / Bloque",
        estadoEstructural: "Regular",
        tieneAlcantarillado: true,
        numHogares: 1,
        numPersonas,
        menores5,
        adultosMayores,
        personasDiscapacidad,
        sinVisitaTecnica: true,
        scoreAmenaza: assessment.scoreAmenaza,
        vulnFisica: assessment.vulnFisica,
        vulnSocial: assessment.vulnSocial,
        exposicionFactor: assessment.exposicionFactor,
        puntajeRiesgo: assessment.puntajeRiesgo,
        nivelRiesgo: assessment.nivelRiesgo,
        medidaRecomendada: assessment.medidaRecomendada,
        factoresExplicativosJson: assessment.factoresExplicativos,
      });

      await tx.insert(hogares).values({
        idHogar,
        idInmueble,
        numPersonas,
        menores5,
        adultosMayores,
        personasDiscapacidad,
        canalContactoPreferido: canalContacto,
        aceptaNotificaciones,
        fichaCodigo,
      });

      await tx.insert(familiaAccounts).values({
        fichaCodigo,
        idHogar,
        pinHash,
        habeasDataAcceptedAt: new Date(),
        movilidadReducida,
        requiereApoyoMedico,
        mascotas,
        notasRescate,
      });
    });

    const profile = await loadFamiliaProfileRow(fichaCodigo);
    if (!profile) {
      throw new EmergencyServiceError(
        503,
        "No se pudo recuperar el perfil familiar registrado.",
      );
    }
    return profile;
  },

  async loginFamilia(
    ficha_codigo: string,
    pin: string,
  ): Promise<FamiliaProfileDto> {
    const cleanFicha =
      typeof ficha_codigo === "string" ? ficha_codigo.trim() : "";
    if (!cleanFicha || !isValidPin(pin)) {
      throw new EmergencyServiceError(401, "Codigo de ficha o PIN invalido.");
    }

    const [account] = await db
      .select({
        fichaCodigo: familiaAccounts.fichaCodigo,
        pinHash: familiaAccounts.pinHash,
      })
      .from(familiaAccounts)
      .where(eq(familiaAccounts.fichaCodigo, cleanFicha))
      .limit(1);

    if (!account || !verifyPin(pin, account.pinHash)) {
      throw new EmergencyServiceError(401, "Codigo de ficha o PIN invalido.");
    }

    const profile = await loadFamiliaProfileRow(cleanFicha);
    if (!profile) {
      throw new EmergencyServiceError(404, "Perfil familiar no encontrado.");
    }
    return profile;
  },

  async getFamiliaProfile(
    ficha_codigo: string,
  ): Promise<FamiliaProfileDto | null> {
    const cleanFicha =
      typeof ficha_codigo === "string" ? ficha_codigo.trim() : "";
    if (!cleanFicha) return null;
    return loadFamiliaProfileRow(cleanFicha);
  },

  async updateFamiliaProfile(
    ficha_codigo: string,
    patch: FamiliaProfilePatch,
  ): Promise<FamiliaProfileDto> {
    const cleanFicha =
      typeof ficha_codigo === "string" ? ficha_codigo.trim() : "";
    if (!cleanFicha) {
      throw new EmergencyServiceError(401, "Sesion familiar invalida.");
    }

    const numPersonas =
      patch.num_personas !== undefined
        ? parseNonNegInt(patch.num_personas, "num_personas", 1)
        : undefined;
    const menores5 =
      patch.menores_5 !== undefined
        ? parseNonNegInt(patch.menores_5, "menores_5")
        : undefined;
    const adultosMayores =
      patch.adultos_mayores !== undefined
        ? parseNonNegInt(patch.adultos_mayores, "adultos_mayores")
        : undefined;
    const personasDiscapacidad =
      patch.personas_discapacidad !== undefined
        ? parseNonNegInt(patch.personas_discapacidad, "personas_discapacidad")
        : undefined;
    const movilidadReducida =
      patch.movilidad_reducida !== undefined
        ? parseNonNegInt(patch.movilidad_reducida, "movilidad_reducida")
        : undefined;
    const mascotas =
      patch.mascotas !== undefined
        ? parseNonNegInt(patch.mascotas, "mascotas")
        : undefined;
    const requiereApoyoMedico =
      typeof patch.requiere_apoyo_medico === "boolean"
        ? patch.requiere_apoyo_medico
        : undefined;
    const aceptaNotificaciones =
      typeof patch.acepta_notificaciones === "boolean"
        ? patch.acepta_notificaciones
        : undefined;
    const notasRescate =
      patch.notas_rescate !== undefined
        ? validateSafeNoteOrThrow(patch.notas_rescate)
        : undefined;
    const canalContacto =
      patch.canal_contacto_preferido !== undefined
        ? validateChannel(patch.canal_contacto_preferido)
        : undefined;

    await db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(familiaAccounts)
        .where(eq(familiaAccounts.fichaCodigo, cleanFicha))
        .limit(1);

      if (!account) {
        throw new EmergencyServiceError(404, "Cuenta familiar no encontrada.");
      }

      if (
        numPersonas !== undefined ||
        menores5 !== undefined ||
        adultosMayores !== undefined ||
        personasDiscapacidad !== undefined ||
        aceptaNotificaciones !== undefined ||
        canalContacto !== undefined
      ) {
        await tx
          .update(hogares)
          .set({
            ...(numPersonas !== undefined ? { numPersonas } : {}),
            ...(menores5 !== undefined ? { menores5 } : {}),
            ...(adultosMayores !== undefined ? { adultosMayores } : {}),
            ...(personasDiscapacidad !== undefined
              ? { personasDiscapacidad }
              : {}),
            ...(aceptaNotificaciones !== undefined
              ? { aceptaNotificaciones }
              : {}),
            ...(canalContacto !== undefined
              ? { canalContactoPreferido: canalContacto }
              : {}),
          })
          .where(eq(hogares.idHogar, account.idHogar));
      }

      await tx
        .update(familiaAccounts)
        .set({
          ...(movilidadReducida !== undefined ? { movilidadReducida } : {}),
          ...(requiereApoyoMedico !== undefined
            ? { requiereApoyoMedico }
            : {}),
          ...(mascotas !== undefined ? { mascotas } : {}),
          ...(notasRescate !== undefined ? { notasRescate } : {}),
          updatedAt: new Date(),
        })
        .where(eq(familiaAccounts.fichaCodigo, cleanFicha));
    });

    const updated = await loadFamiliaProfileRow(cleanFicha);
    if (!updated) {
      throw new EmergencyServiceError(404, "Perfil familiar no encontrado.");
    }
    return updated;
  },

  async createPanicIncident(
    input: CreatePanicIncidentInput,
  ): Promise<EmergencyIncidentDto> {
    if (input.confirmed !== true) {
      throw new EmergencyServiceError(
        400,
        "Debes confirmar explicitamente la emergencia antes de enviarla.",
      );
    }

    const threatType =
      typeof input.threat_type === "string"
        ? (input.threat_type.trim().toLowerCase() as EmergencyThreatType)
        : ("" as EmergencyThreatType);
    if (!VALID_THREAT_TYPES.has(threatType)) {
      throw new EmergencyServiceError(
        400,
        "threat_type invalido. Usa: incendio, inundacion o deslizamiento.",
      );
    }

    const validatedNote = validateSafeNoteOrThrow(input.note);
    const cleanFicha =
      typeof input.ficha_codigo === "string" && input.ficha_codigo.trim()
        ? input.ficha_codigo.trim()
        : null;

    let source = "visitante_publico";
    let idInmueble: string | null = null;
    let idZona = "";
    let barrio: string | null = null;
    let latitude = 0;
    let longitude = 0;
    let territorialRiskLevel: string | null = null;
    let householdSnapshot: HouseholdEmergencySnapshot | null = null;

    if (cleanFicha) {
      const [row] = await db
        .select({
          fichaCodigo: familiaAccounts.fichaCodigo,
          idInmueble: inmuebles.idInmueble,
          idZona: inmuebles.idZona,
          barrio: inmuebles.barrio,
          latitud: inmuebles.latitud,
          longitud: inmuebles.longitud,
          nivelRiesgo: inmuebles.nivelRiesgo,
          numPersonas: hogares.numPersonas,
          menores5: hogares.menores5,
          adultosMayores: hogares.adultosMayores,
          personasDiscapacidad: hogares.personasDiscapacidad,
          movilidadReducida: familiaAccounts.movilidadReducida,
          requiereApoyoMedico: familiaAccounts.requiereApoyoMedico,
          mascotas: familiaAccounts.mascotas,
          notasRescate: familiaAccounts.notasRescate,
        })
        .from(familiaAccounts)
        .innerJoin(hogares, eq(familiaAccounts.idHogar, hogares.idHogar))
        .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
        .where(eq(familiaAccounts.fichaCodigo, cleanFicha))
        .limit(1);

      if (!row) {
        throw new EmergencyServiceError(404, "Ficha familiar no encontrada.");
      }

      source = "familia_registrada";
      idInmueble = row.idInmueble;
      idZona = row.idZona;
      barrio = row.barrio;
      latitude = row.latitud;
      longitude = row.longitud;
      territorialRiskLevel = row.nivelRiesgo;
      householdSnapshot = {
        num_personas: row.numPersonas,
        menores_5: row.menores5,
        adultos_mayores: row.adultosMayores,
        personas_discapacidad: row.personasDiscapacidad,
        movilidad_reducida: row.movilidadReducida,
        requiere_apoyo_medico: row.requiereApoyoMedico,
        mascotas: row.mascotas,
        notas_rescate: validatedNote ?? row.notasRescate ?? null,
      };
    } else {
      const requestedZona =
        typeof input.id_zona === "string" && input.id_zona.trim()
          ? input.id_zona.trim()
          : null;

      if (requestedZona) {
        const [zona] = await db
          .select({ idZona: zonasAmenaza.idZona })
          .from(zonasAmenaza)
          .where(eq(zonasAmenaza.idZona, requestedZona))
          .limit(1);
        if (!zona) {
          throw new EmergencyServiceError(404, "Zona territorial no encontrada.");
        }
        idZona = zona.idZona;
      }

      if (input.latitude != null || input.longitude != null) {
        if (!isValidBarranquillaCoords(input.latitude, input.longitude)) {
          throw new EmergencyServiceError(
            400,
            "Coordenadas fuera de Barranquilla (lat 10.85..11.12, lon -74.95..-74.70).",
          );
        }
        latitude = input.latitude as number;
        longitude = input.longitude as number;
      } else {
        if (!idZona) {
          throw new EmergencyServiceError(
            400,
            "Envia coordenadas GPS o selecciona una zona territorial.",
          );
        }
        const centroid = await resolveZoneCentroid(idZona);
        if (!centroid) {
          throw new EmergencyServiceError(
            400,
            "La zona no tiene centroide de referencia; envia tu ubicacion GPS.",
          );
        }
        latitude = centroid.lat;
        longitude = centroid.lon;
        barrio = centroid.barrio;
      }

      const nearbyRows = await db
        .select({
          idZona: inmuebles.idZona,
          barrio: inmuebles.barrio,
          latitud: inmuebles.latitud,
          longitud: inmuebles.longitud,
          nivelRiesgo: inmuebles.nivelRiesgo,
        })
        .from(inmuebles)
        .where(
          and(
            sql`abs(${inmuebles.latitud} - ${latitude}) <= ${NEIGHBORHOOD_RADIUS_DEG}`,
            sql`abs(${inmuebles.longitud} - ${longitude}) <= ${NEIGHBORHOOD_RADIUS_DEG}`,
          ),
        );

      if (nearbyRows.length > 0) {
        let bestRank = 0;
        let closestDistSq = Number.POSITIVE_INFINITY;
        let closestRow = nearbyRows[0];

        for (const r of nearbyRows) {
          const rank = RISK_LEVEL_RANK[r.nivelRiesgo.toUpperCase()] ?? 0;
          if (rank > bestRank) {
            bestRank = rank;
            territorialRiskLevel = r.nivelRiesgo;
          }
          const dSq =
            (r.latitud - latitude) ** 2 + (r.longitud - longitude) ** 2;
          if (dSq < closestDistSq) {
            closestDistSq = dSq;
            closestRow = r;
          }
        }

        if (!idZona) {
          idZona = closestRow.idZona;
        }
        if (!barrio) {
          barrio = closestRow.barrio;
        }
      } else if (!idZona) {
        const allInmuebles = await db
          .select({
            idZona: inmuebles.idZona,
            barrio: inmuebles.barrio,
            latitud: inmuebles.latitud,
            longitud: inmuebles.longitud,
          })
          .from(inmuebles);

        if (allInmuebles.length === 0) {
          throw new EmergencyServiceError(
            400,
            "Debes especificar id_zona cuando no hay predios de referencia cercanos.",
          );
        }

        let closest = allInmuebles[0];
        let minDistSq = Number.POSITIVE_INFINITY;
        for (const row of allInmuebles) {
          const dSq =
            (row.latitud - latitude) ** 2 + (row.longitud - longitude) ** 2;
          if (dSq < minDistSq) {
            minDistSq = dSq;
            closest = row;
          }
        }
        idZona = closest.idZona;
        barrio = closest.barrio;
      }

      if (validatedNote) {
        householdSnapshot = {
          num_personas: 0,
          menores_5: 0,
          adultos_mayores: 0,
          personas_discapacidad: 0,
          movilidad_reducida: 0,
          requiere_apoyo_medico: false,
          mascotas: 0,
          notas_rescate: validatedNote,
        };
      }
    }

    const windowStart = new Date(Date.now() - CORROBORATION_WINDOW_MS);
    const [recentVigias, recentEmergencies] = await Promise.all([
      db
        .select({ id: vigiaReports.id })
        .from(vigiaReports)
        .where(
          and(
            eq(vigiaReports.zoneId, idZona),
            gte(vigiaReports.createdAt, windowStart),
          ),
        )
        .limit(1),
      db
        .select({ id: emergencyIncidents.id })
        .from(emergencyIncidents)
        .where(
          and(
            eq(emergencyIncidents.idZona, idZona),
            gte(emergencyIncidents.createdAt, windowStart),
          ),
        )
        .limit(1),
    ]);

    const corroborated = recentVigias.length > 0 || recentEmergencies.length > 0;

    const priority = computeEmergencyPriority({
      threatType,
      adultos_mayores: householdSnapshot?.adultos_mayores ?? 0,
      menores_5: householdSnapshot?.menores_5 ?? 0,
      personas_discapacidad: householdSnapshot?.personas_discapacidad ?? 0,
      movilidad_reducida: householdSnapshot?.movilidad_reducida ?? 0,
      requiere_apoyo_medico: householdSnapshot?.requiere_apoyo_medico ?? false,
      territorialRiskLevel,
      corroborated,
      verifiedFamilia: Boolean(cleanFicha),
    });

    const nearestFireStation = await findNearestFireStation(
      latitude,
      longitude,
    ).catch(() => null);

    const incidentId = `EMG-${randomUUID()}`;
    const [inserted] = await db
      .insert(emergencyIncidents)
      .values({
        id: incidentId,
        threatType,
        source,
        fichaCodigo: cleanFicha,
        idInmueble,
        idZona,
        barrio,
        latitude,
        longitude,
        priorityScore: priority.priorityScore,
        priorityLevel: priority.priorityLevel,
        priorityFactorsJson: priority.factors,
        householdSnapshotJson: householdSnapshot,
        nearestFireStationJson: nearestFireStation,
        corroborated,
        status: "open",
      })
      .returning();

    const alertText = buildAnonymizedDispatchText({
      incidentId,
      threatType,
      priorityLevel: priority.priorityLevel,
      priorityScore: priority.priorityScore,
      idZona,
      barrio,
      lat: latitude,
      lon: longitude,
      nearestStation: nearestFireStation,
      snapshot: householdSnapshot,
      corroborated,
    });

    await dispatchIncidentAlertsNonBlocking(
      incidentId,
      alertText,
      priority.priorityLevel,
    ).catch(() => null);

    const [refreshed] = await db
      .select()
      .from(emergencyIncidents)
      .where(eq(emergencyIncidents.id, incidentId))
      .limit(1);

    return mapIncidentRowToDto(refreshed ?? inserted);
  },

  async listEmergencyIncidents(
    status?: string,
  ): Promise<EmergencyIncidentDto[]> {
    const cleanStatus =
      typeof status === "string" && status.trim() ? status.trim() : undefined;
    if (cleanStatus && !VALID_INCIDENT_STATUSES.has(cleanStatus)) {
      throw new EmergencyServiceError(
        400,
        "Estado invalido. Usa: open, dispatched o resolved.",
      );
    }

    const rows = await db
      .select()
      .from(emergencyIncidents)
      .where(cleanStatus ? eq(emergencyIncidents.status, cleanStatus) : undefined)
      .orderBy(
        desc(emergencyIncidents.priorityScore),
        desc(emergencyIncidents.createdAt),
      );

    return rows.map(mapIncidentRowToDto);
  },

  async updateEmergencyIncidentStatus(
    id: string,
    status: "dispatched" | "resolved",
    actorUserId: string,
  ): Promise<EmergencyIncidentDto> {
    const cleanId = typeof id === "string" ? id.trim() : "";
    if (!cleanId) {
      throw new EmergencyServiceError(400, "ID de incidente invalido.");
    }
    if (status !== "dispatched" && status !== "resolved") {
      throw new EmergencyServiceError(
        400,
        "Estado destino invalido. Usa: dispatched o resolved.",
      );
    }

    const [existing] = await db
      .select()
      .from(emergencyIncidents)
      .where(eq(emergencyIncidents.id, cleanId))
      .limit(1);

    if (!existing) {
      throw new EmergencyServiceError(404, "Incidente no encontrado.");
    }

    const now = new Date();
    const [updated] = await db
      .update(emergencyIncidents)
      .set(
        status === "dispatched"
          ? {
              status: "dispatched",
              dispatchedBy: actorUserId,
              dispatchedAt: now,
            }
          : {
              status: "resolved",
              resolvedBy: actorUserId,
              resolvedAt: now,
            },
      )
      .where(eq(emergencyIncidents.id, cleanId))
      .returning();

    return mapIncidentRowToDto(updated);
  },
};
