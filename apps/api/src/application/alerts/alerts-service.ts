import { createHash } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import {
  createQvacLocalBridge,
  type QvacLocalBridge,
} from "../../infrastructure/ai/qvacLocalBridge.js";
import { env } from "../../infrastructure/config/env.js";
import { db } from "../../infrastructure/db/index.js";
import {
  estacionesLluvia,
  hogares,
  inmuebles,
  lluviaHoraria,
  notificacionesLog,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";
import {
  createFzapAdapter,
  maskWhatsappTarget,
  type FzapAdapter,
} from "../../infrastructure/messaging/fzapAdapter.js";
import {
  maskPhoneForLog,
  mapProviderStateToDeliveryLifecycle,
  resolveTestRecipient,
  smsAdapter,
  type DeliveryLifecycleState,
  type SmsAdapter,
} from "../../infrastructure/messaging/smsAdapter.js";
import {
  createTelegramNotifier,
  type TelegramNotifier,
} from "../../infrastructure/messaging/telegramNotify.js";

export type AlertChannel = "SMS" | "TELEGRAM" | "WHATSAPP" | "MULTICANAL";
export type SingleAlertChannel = "SMS" | "TELEGRAM" | "WHATSAPP";

const DEDUPE_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_VIGENCIA_MINUTOS = 60;

export class CampaignExpiredError extends Error {
  constructor(message = "Alerta vencida: no se envían notificaciones fuera de vigencia.") {
    super(message);
    this.name = "CampaignExpiredError";
  }
}

export class InvalidCampaignError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCampaignError";
  }
}

export interface RainThresholdEvent {
  id_alerta: string;
  id_zona: string;
  nombre_zona: string;
  id_estacion: string;
  nombre_estacion: string;
  fecha_hora: string;
  lluvia_mm: number;
  umbral_lluvia_mm_h: number;
  exceso_mm: number;
  severidad: "ALERTA_ROJA" | "ALERTA_NARANJA";
  hogares_zona_total: number;
  hogares_habilitados_ley1581: number;
}

export interface DispatchCampaignInput {
  id_zona: string;
  canal: AlertChannel;
  mensaje: string;
  idempotency_key?: string;
  expires_at?: string;
  vigencia_minutos?: number;
}

export interface ChannelDispatchOutcome {
  id_registro: number;
  id_campana: string;
  canal: SingleAlertChannel;
  estado: DeliveryLifecycleState;
  provider: "android_gateway" | "twilio" | "simulated" | "telegram" | "fzap";
  provider_message_id: string | null;
  destinatario_prueba: string;
  simulado: boolean;
  deduplicado: boolean;
  expires_at: string | null;
  error?: string;
}

export interface DispatchCampaignResult {
  id_campana: string;
  timestamp: string;
  id_zona: string;
  nombre_zona: string;
  canal: AlertChannel;
  hogares_zona_total: number;
  hogares_notificados: number;
  hogares_elegibles: number;
  sms_prueba_aceptados: number;
  telegram_prueba_aceptados: number;
  whatsapp_prueba_aceptados?: number;
  hogares_excluidos: number;
  solo_acepta_notificaciones_true: true;
  destinatario_prueba: string;
  mensaje: string;
  estado: DeliveryLifecycleState;
  provider: "android_gateway" | "twilio" | "simulated" | "telegram" | "fzap" | "multicanal";
  provider_message_id: string;
  simulado: boolean;
  deduplicado: boolean;
  vigencia_hasta: string;
  resultados_canales: ChannelDispatchOutcome[];
  error?: string;
}

export interface NotificationLogDto {
  id: number;
  id_zona: string;
  canal: string;
  destinatario_prueba: string | null;
  mensaje: string;
  estado: string;
  provider: string | null;
  provider_message_id: string | null;
  expires_at: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export interface OutboxRecord {
  id: number;
  idZona: string;
  canal: string;
  destinatarioPrueba: string | null;
  mensaje: string;
  estado: string;
  provider: string | null;
  providerMessageId: string | null;
  idempotencyKey: string | null;
  errorDetalle: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AlertsRepository {
  getRainDataset(): Promise<{
    zonas: Array<{ idZona: string; nombreZona: string; umbralLluviaMmH: number | null }>;
    estaciones: Array<{ idEstacion: string; nombre: string; zonasCubiertasJson: string[] }>;
    lecturas: Array<{ id: number; idEstacion: string; fechaHora: string; lluviaMm: number }>;
    hogares: Array<{ idZona: string; aceptaNotificaciones: boolean }>;
  }>;
  getZoneConsentSummary(idZona: string): Promise<{
    zona: { idZona: string; nombreZona: string } | null;
    totalHogares: number;
    elegiblesCount: number;
  }>;
  findActiveByIdempotencyKey(key: string): Promise<OutboxRecord | null>;
  createPendingOutbox(input: {
    idZona: string;
    canal: SingleAlertChannel;
    destinatarioPrueba: string;
    mensaje: string;
    idempotencyKey: string;
    expiresAt: Date;
  }): Promise<OutboxRecord>;
  updateOutboxResult(
    id: number,
    patch: {
      estado: DeliveryLifecycleState;
      provider: string;
      providerMessageId: string | null;
      destinatarioPrueba: string;
      errorDetalle?: string | null;
    },
  ): Promise<OutboxRecord | null>;
  findLogById(id: number): Promise<OutboxRecord | null>;
  findLogByProviderMessageId(providerMessageId: string): Promise<OutboxRecord | null>;
  listLogs(limit: number): Promise<OutboxRecord[]>;
}

export interface ZonaRainMeta {
  idZona: string;
  nombreZona: string;
  umbralLluviaMmH: number | null;
}

export interface EstacionRainMeta {
  idEstacion: string;
  nombre: string;
  zonasCubiertas: string[];
}

export interface LluviaHorariaSample {
  id: number;
  idEstacion: string;
  fechaHora: string;
  lluviaMm: number;
}

export interface ZoneHogaresConsentStats {
  total: number;
  habilitados: number;
}

export function evaluateRainAlerts(
  zonas: readonly ZonaRainMeta[],
  estaciones: readonly EstacionRainMeta[],
  lecturas: readonly LluviaHorariaSample[],
  hogaresStatsByZona: ReadonlyMap<string, ZoneHogaresConsentStats>,
  limit = 100,
): RainThresholdEvent[] {
  const zonaById = new Map(zonas.map((z) => [z.idZona, z]));
  const estacionById = new Map(estaciones.map((e) => [e.idEstacion, e]));
  const events: RainThresholdEvent[] = [];

  for (const row of lecturas) {
    const estacion = estacionById.get(row.idEstacion);
    if (!estacion) continue;

    for (const idZona of estacion.zonasCubiertas) {
      const zona = zonaById.get(idZona);
      if (!zona || zona.umbralLluviaMmH == null) continue;
      if (row.lluviaMm <= zona.umbralLluviaMmH) continue;

      const exceso =
        Math.round((row.lluviaMm - zona.umbralLluviaMmH) * 10) / 10;
      const severidad =
        exceso >= 10 || row.lluviaMm >= zona.umbralLluviaMmH * 1.3
          ? "ALERTA_ROJA"
          : "ALERTA_NARANJA";

      const stats = hogaresStatsByZona.get(idZona) ?? {
        total: 0,
        habilitados: 0,
      };

      events.push({
        id_alerta: `RAIN-${idZona}-${estacion.idEstacion}-${row.id}`,
        id_zona: idZona,
        nombre_zona: zona.nombreZona,
        id_estacion: estacion.idEstacion,
        nombre_estacion: estacion.nombre,
        fecha_hora: row.fechaHora,
        lluvia_mm: Math.round(row.lluviaMm * 10) / 10,
        umbral_lluvia_mm_h: zona.umbralLluviaMmH,
        exceso_mm: exceso,
        severidad,
        hogares_zona_total: stats.total,
        hogares_habilitados_ley1581: stats.habilitados,
      });
    }
  }

  events.sort((a, b) => {
    if (b.exceso_mm !== a.exceso_mm) return b.exceso_mm - a.exceso_mm;
    return b.fecha_hora.localeCompare(a.fecha_hora);
  });

  return events.slice(0, limit);
}

const drizzleAlertsRepository: AlertsRepository = {
  async getRainDataset() {
    const [zonaRows, estacionRows, lecturaRows, hogarRows] = await Promise.all([
      db.select().from(zonasAmenaza),
      db.select().from(estacionesLluvia),
      db.select().from(lluviaHoraria),
      db
        .select({
          idZona: inmuebles.idZona,
          aceptaNotificaciones: hogares.aceptaNotificaciones,
        })
        .from(hogares)
        .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble)),
    ]);

    return {
      zonas: zonaRows,
      estaciones: estacionRows,
      lecturas: lecturaRows,
      hogares: hogarRows,
    };
  },

  async getZoneConsentSummary(idZona: string) {
    const [zona] = await db
      .select({ idZona: zonasAmenaza.idZona, nombreZona: zonasAmenaza.nombreZona })
      .from(zonasAmenaza)
      .where(eq(zonasAmenaza.idZona, idZona))
      .limit(1);

    if (!zona) {
      return { zona: null, totalHogares: 0, elegiblesCount: 0 };
    }

    const zoneHogares = await db
      .select({
        aceptaNotificaciones: hogares.aceptaNotificaciones,
      })
      .from(hogares)
      .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
      .where(eq(inmuebles.idZona, idZona));

    return {
      zona,
      totalHogares: zoneHogares.length,
      elegiblesCount: zoneHogares.filter((h) => h.aceptaNotificaciones === true).length,
    };
  },

  async findActiveByIdempotencyKey(key: string) {
    const [row] = await db
      .select()
      .from(notificacionesLog)
      .where(
        and(
          eq(notificacionesLog.idempotencyKey, key),
          ne(notificacionesLog.estado, "FALLIDO"),
        ),
      )
      .orderBy(desc(notificacionesLog.id))
      .limit(1);
    return row ?? null;
  },

  async createPendingOutbox(input) {
    const [row] = await db
      .insert(notificacionesLog)
      .values({
        idZona: input.idZona,
        canal: input.canal,
        destinatarioPrueba: input.destinatarioPrueba,
        mensaje: input.mensaje,
        estado: "PENDIENTE",
        provider: null,
        providerMessageId: null,
        idempotencyKey: input.idempotencyKey,
        expiresAt: input.expiresAt,
        updatedAt: new Date(),
      })
      .returning();
    return row;
  },

  async updateOutboxResult(id, patch) {
    const [row] = await db
      .update(notificacionesLog)
      .set({
        estado: patch.estado,
        provider: patch.provider,
        providerMessageId: patch.providerMessageId,
        destinatarioPrueba: patch.destinatarioPrueba,
        errorDetalle: patch.errorDetalle ?? null,
        updatedAt: new Date(),
      })
      .where(eq(notificacionesLog.id, id))
      .returning();
    return row ?? null;
  },

  async findLogById(id: number) {
    const [row] = await db
      .select()
      .from(notificacionesLog)
      .where(eq(notificacionesLog.id, id))
      .limit(1);
    return row ?? null;
  },

  async findLogByProviderMessageId(providerMessageId: string) {
    const [row] = await db
      .select()
      .from(notificacionesLog)
      .where(eq(notificacionesLog.providerMessageId, providerMessageId))
      .orderBy(desc(notificacionesLog.id))
      .limit(1);
    return row ?? null;
  },

  async listLogs(limit: number) {
    return db
      .select()
      .from(notificacionesLog)
      .orderBy(desc(notificacionesLog.id))
      .limit(Math.min(100, Math.max(1, limit)));
  },
};

function computeChannelIdempotencyKey(
  idZona: string,
  subChannel: SingleAlertChannel,
  message: string,
  explicitKey: string | undefined,
  nowMs: number,
): string {
  if (explicitKey?.trim()) {
    return `${explicitKey.trim()}:${subChannel}`;
  }
  const bucket = Math.floor(nowMs / DEDUPE_WINDOW_MS);
  const hash = createHash("sha256")
    .update(`${idZona}|${subChannel}|${message.trim()}`)
    .digest("hex")
    .slice(0, 16);
  return `${idZona}:${subChannel}:${bucket}:${hash}`;
}

function resolveExpiryDate(
  input: DispatchCampaignInput,
  nowMs: number,
): Date {
  if (input.expires_at !== undefined) {
    const parsed = new Date(input.expires_at);
    if (Number.isNaN(parsed.getTime())) {
      throw new InvalidCampaignError("expires_at inválido (usa formato ISO-8601).");
    }
    if (parsed.getTime() <= nowMs) {
      throw new CampaignExpiredError();
    }
    return parsed;
  }

  const minutes = input.vigencia_minutos ?? DEFAULT_VIGENCIA_MINUTOS;
  if (!Number.isFinite(minutes) || minutes <= 0) {
    throw new CampaignExpiredError();
  }
  return new Date(nowMs + minutes * 60_000);
}

function mapOutboxToLogDto(r: OutboxRecord): NotificationLogDto {
  return {
    id: r.id,
    id_zona: r.idZona,
    canal: r.canal,
    destinatario_prueba: r.destinatarioPrueba,
    mensaje: r.mensaje,
    estado: r.estado,
    provider: r.provider,
    provider_message_id: r.providerMessageId,
    expires_at: r.expiresAt ? r.expiresAt.toISOString() : null,
    error: r.errorDetalle,
    created_at: r.createdAt.toISOString(),
    updated_at: r.updatedAt.toISOString(),
  };
}

export interface AlertsService {
  getRainThresholdAlerts(): Promise<{ alerts: RainThresholdEvent[] }>;
  dispatchZoneAlertCampaign(
    input: DispatchCampaignInput,
  ): Promise<DispatchCampaignResult | null>;
  refreshNotificationStatus(id: number): Promise<NotificationLogDto | null>;
  processSmsGatewayWebhook(payload: {
    event?: string;
    payload?: { id?: string; state?: string; error?: string };
    id?: string;
    state?: string;
  }): Promise<NotificationLogDto | null>;
  listNotificationLogs(limit?: number): Promise<NotificationLogDto[]>;
}

export function createAlertsService(
  adapter: SmsAdapter = smsAdapter,
  telegram: TelegramNotifier = createTelegramNotifier(),
  repo: AlertsRepository = drizzleAlertsRepository,
  clock: () => number = () => Date.now(),
  whatsapp: FzapAdapter = createFzapAdapter(),
  localBridge: QvacLocalBridge = createQvacLocalBridge(),
): AlertsService {
  return {
    async getRainThresholdAlerts(): Promise<{ alerts: RainThresholdEvent[] }> {
      const { zonas, estaciones, lecturas, hogares: hogarRows } =
        await repo.getRainDataset();

      const statsByZona = new Map<string, ZoneHogaresConsentStats>();
      for (const h of hogarRows) {
        const entry = statsByZona.get(h.idZona) ?? { total: 0, habilitados: 0 };
        entry.total += 1;
        if (h.aceptaNotificaciones) entry.habilitados += 1;
        statsByZona.set(h.idZona, entry);
      }

      const alerts = evaluateRainAlerts(
        zonas.map((z) => ({
          idZona: z.idZona,
          nombreZona: z.nombreZona,
          umbralLluviaMmH: z.umbralLluviaMmH,
        })),
        estaciones.map((e) => ({
          idEstacion: e.idEstacion,
          nombre: e.nombre,
          zonasCubiertas: e.zonasCubiertasJson,
        })),
        lecturas.map((l) => ({
          id: l.id,
          idEstacion: l.idEstacion,
          fechaHora: l.fechaHora,
          lluviaMm: l.lluviaMm,
        })),
        statsByZona,
      );

      return { alerts };
    },

    async dispatchZoneAlertCampaign(
      input: DispatchCampaignInput,
    ): Promise<DispatchCampaignResult | null> {
      const nowMs = clock();
      const expiresAt = resolveExpiryDate(input, nowMs);
      const trimmedMessage = input.mensaje.trim();
      if (!trimmedMessage) {
        throw new InvalidCampaignError("mensaje es obligatorio");
      }

      const { zona, totalHogares, elegiblesCount } =
        await repo.getZoneConsentSummary(input.id_zona);
      if (!zona) return null;

      const excluidosCount = totalHogares - elegiblesCount;
      const targetChannels: SingleAlertChannel[] =
        input.canal === "MULTICANAL"
          ? whatsapp.isConfigured()
            ? ["SMS", "TELEGRAM", "WHATSAPP"]
            : ["SMS", "TELEGRAM"]
          : [input.canal];

      const resolvedRecipient = resolveTestRecipient();
      const defaultSmsDest = resolvedRecipient
        ? maskPhoneForLog(resolvedRecipient)
        : "No configurado";
      const defaultWhatsappDest = env.whatsappTestRecipient.trim()
        ? maskWhatsappTarget(env.whatsappTestRecipient)
        : "WhatsApp de prueba (simulado)";

      const channelOutcomes: ChannelDispatchOutcome[] = [];

      for (const subChannel of targetChannels) {
        const key = computeChannelIdempotencyKey(
          zona.idZona,
          subChannel,
          trimmedMessage,
          input.idempotency_key,
          nowMs,
        );

        const existing = await repo.findActiveByIdempotencyKey(key);
        if (existing) {
          const existingProvider = (existing.provider ??
            "simulated") as ChannelDispatchOutcome["provider"];
          channelOutcomes.push({
            id_registro: existing.id,
            id_campana: `CMP-${existing.id}`,
            canal: subChannel,
            estado: existing.estado as DeliveryLifecycleState,
            provider: existingProvider,
            provider_message_id: existing.providerMessageId,
            destinatario_prueba:
              existing.destinatarioPrueba ??
              (subChannel === "SMS"
                ? defaultSmsDest
                : subChannel === "WHATSAPP"
                  ? defaultWhatsappDest
                  : "Chat Telegram de prueba"),
            simulado: existing.estado === "SIMULADO_AUDITADO",
            deduplicado: true,
            expires_at: existing.expiresAt ? existing.expiresAt.toISOString() : null,
            ...(existing.errorDetalle ? { error: existing.errorDetalle } : {}),
          });
          continue;
        }

        // Registrar intención durable PENDIENTE antes de invocar al proveedor
        const pendingRow = await repo.createPendingOutbox({
          idZona: zona.idZona,
          canal: subChannel,
          destinatarioPrueba:
            subChannel === "SMS"
              ? defaultSmsDest
              : subChannel === "WHATSAPP"
                ? defaultWhatsappDest
                : "Chat Telegram de prueba",
          mensaje: trimmedMessage,
          idempotencyKey: key,
          expiresAt,
        });

        let estado: DeliveryLifecycleState = "SIMULADO_AUDITADO";
        let provider: ChannelDispatchOutcome["provider"] = "simulated";
        let providerMessageId: string | null = `CMP-${pendingRow.id}`;
        let destinatarioLog = pendingRow.destinatarioPrueba ?? defaultSmsDest;
        let errorMsg: string | undefined;

        if (elegiblesCount <= 0) {
          estado = "FALLIDO";
          errorMsg =
            "0 hogares con acepta_notificaciones = True en la zona (Ley 1581).";
        } else if (subChannel === "SMS") {
          const smsRes = await adapter.sendTestSms({
            body: `[PulsoBQ · ${zona.idZona} ${zona.nombreZona}] ${trimmedMessage} (${elegiblesCount} hogares habilitados Ley 1581)`,
          });
          provider = smsRes.provider;
          providerMessageId = smsRes.messageId;
          destinatarioLog = smsRes.to;
          if (!smsRes.ok) {
            estado = "FALLIDO";
            errorMsg = smsRes.error ?? "Error al enviar SMS";
          } else if (smsRes.provider === "simulated") {
            estado = "SIMULADO_AUDITADO";
          } else {
            estado = smsRes.deliveryState;
          }
        } else if (subChannel === "WHATSAPP") {
          const alertText = `[PulsoBQ · ${zona.idZona} ${zona.nombreZona}] ${trimmedMessage} (${elegiblesCount} hogares habilitados Ley 1581)`;
          const audioWav = localBridge.isEnabled()
            ? await localBridge.synthesizeSpeech(alertText).catch(() => null)
            : null;
          const waTest = await whatsapp.sendTestAlert(alertText, audioWav);
          const waGroup = await whatsapp
            .sendCommunityGroupBroadcast(alertText, audioWav)
            .catch(() => ({ status: "not_configured" as const }));

          if (waTest.status === "accepted" || waGroup.status === "accepted") {
            provider = "fzap";
            estado = "ACEPTADO";
            providerMessageId =
              waTest.status === "accepted"
                ? waTest.messageId
                : waGroup.status === "accepted"
                  ? waGroup.messageId
                  : null;
            destinatarioLog =
              waGroup.status === "accepted" && waTest.status === "accepted"
                ? `${defaultWhatsappDest} + Grupo`
                : waGroup.status === "accepted"
                  ? "Grupo comunitario WhatsApp"
                  : defaultWhatsappDest;
          } else if (waTest.status === "not_configured" && waGroup.status === "not_configured") {
            provider = "simulated";
            estado = "SIMULADO_AUDITADO";
            destinatarioLog = "WhatsApp de prueba (simulado)";
          } else {
            provider = "fzap";
            estado = "FALLIDO";
            errorMsg =
              (waTest.status === "failed" ? waTest.error : undefined) ??
              "No se pudo confirmar envío por WhatsApp FZAP.";
          }
        } else {
          const telegramResult = await telegram.sendTestAlert(
            `[PulsoBQ · Prueba · ${zona.idZona}] ${trimmedMessage}`,
          );
          if (telegramResult.status === "accepted") {
            provider = "telegram";
            estado = "ACEPTADO";
            providerMessageId = telegramResult.messageId;
          } else if (telegramResult.status === "not_configured") {
            provider = "simulated";
            estado = "SIMULADO_AUDITADO";
            destinatarioLog = "Chat Telegram de prueba (simulado)";
          } else {
            provider = "telegram";
            estado = "FALLIDO";
            errorMsg =
              "No se pudo confirmar la aceptación por Telegram; consulta la bitácora.";
          }
        }

        await repo
          .updateOutboxResult(pendingRow.id, {
            estado,
            provider,
            providerMessageId,
            destinatarioPrueba: destinatarioLog,
            errorDetalle: errorMsg ?? null,
          })
          .catch(() => null);

        channelOutcomes.push({
          id_registro: pendingRow.id,
          id_campana: `CMP-${pendingRow.id}`,
          canal: subChannel,
          estado,
          provider,
          provider_message_id: providerMessageId,
          destinatario_prueba: destinatarioLog,
          simulado: estado === "SIMULADO_AUDITADO",
          deduplicado: false,
          expires_at: expiresAt.toISOString(),
          ...(errorMsg ? { error: errorMsg } : {}),
        });
      }

      const primary = channelOutcomes[0];
      const smsOutcome = channelOutcomes.find((o) => o.canal === "SMS");
      const tgOutcome = channelOutcomes.find((o) => o.canal === "TELEGRAM");
      const waOutcome = channelOutcomes.find((o) => o.canal === "WHATSAPP");

      const smsAccepted =
        smsOutcome &&
        (smsOutcome.estado === "ACEPTADO" ||
          smsOutcome.estado === "ENVIADO" ||
          smsOutcome.estado === "ENTREGADO")
          ? 1
          : 0;
      const tgAccepted =
        tgOutcome &&
        (tgOutcome.estado === "ACEPTADO" ||
          tgOutcome.estado === "ENVIADO" ||
          tgOutcome.estado === "ENTREGADO")
          ? 1
          : 0;
      const waAccepted =
        waOutcome &&
        (waOutcome.estado === "ACEPTADO" ||
          waOutcome.estado === "ENVIADO" ||
          waOutcome.estado === "ENTREGADO")
          ? 1
          : 0;

      const anyFailed = channelOutcomes.some((o) => o.estado === "FALLIDO");
      const anyAccepted = channelOutcomes.some(
        (o) =>
          o.estado === "ACEPTADO" ||
          o.estado === "ENVIADO" ||
          o.estado === "ENTREGADO",
      );
      const allDelivered = channelOutcomes.every((o) => o.estado === "ENTREGADO");
      const allSimulated = channelOutcomes.every(
        (o) => o.estado === "SIMULADO_AUDITADO",
      );

      let aggregateState: DeliveryLifecycleState = "ACEPTADO";
      if (allDelivered) aggregateState = "ENTREGADO";
      else if (allSimulated) aggregateState = "SIMULADO_AUDITADO";
      else if (anyFailed && !anyAccepted) aggregateState = "FALLIDO";
      else if (primary) aggregateState = primary.estado;

      const errors = channelOutcomes
        .map((o) => o.error)
        .filter((e): e is string => Boolean(e));

      return {
        id_campana: primary.id_campana,
        timestamp: new Date(nowMs).toISOString(),
        id_zona: zona.idZona,
        nombre_zona: zona.nombreZona,
        canal: input.canal,
        hogares_zona_total: totalHogares,
        hogares_notificados: 0,
        hogares_elegibles: elegiblesCount,
        sms_prueba_aceptados: smsAccepted,
        telegram_prueba_aceptados: tgAccepted,
        whatsapp_prueba_aceptados: waAccepted,
        hogares_excluidos: excluidosCount,
        solo_acepta_notificaciones_true: true,
        destinatario_prueba: channelOutcomes
          .map((o) => `${o.canal}: ${o.destinatario_prueba}`)
          .join(" | "),
        mensaje: trimmedMessage,
        estado: aggregateState,
        provider:
          input.canal === "MULTICANAL" ? "multicanal" : primary.provider,
        provider_message_id: primary.provider_message_id ?? primary.id_campana,
        simulado: allSimulated,
        deduplicado: channelOutcomes.every((o) => o.deduplicado),
        vigencia_hasta: expiresAt.toISOString(),
        resultados_canales: channelOutcomes,
        ...(errors.length > 0 ? { error: errors.join(" | ") } : {}),
      };
    },

    async refreshNotificationStatus(id: number) {
      const row = await repo.findLogById(id);
      if (!row) return null;
      if (
        row.canal !== "SMS" ||
        row.provider !== "android_gateway" ||
        !row.providerMessageId ||
        !adapter.getSmsStatus
      ) {
        return mapOutboxToLogDto(row);
      }

      const statusRes = await adapter.getSmsStatus(row.providerMessageId);
      if (!statusRes.ok) {
        return mapOutboxToLogDto(row);
      }

      const updated = await repo.updateOutboxResult(row.id, {
        estado: statusRes.deliveryState,
        provider: row.provider,
        providerMessageId: row.providerMessageId,
        destinatarioPrueba: row.destinatarioPrueba ?? "No configurado",
        errorDetalle: statusRes.error ?? null,
      });

      return mapOutboxToLogDto(updated ?? row);
    },

    async processSmsGatewayWebhook(payload) {
      const messageId = (payload.payload?.id ?? payload.id ?? "").trim();
      if (!messageId) return null;

      const row = await repo.findLogByProviderMessageId(messageId);
      if (!row) return null;

      const eventName = (payload.event ?? "").trim().toLowerCase();
      const rawState =
        payload.payload?.state ??
        payload.state ??
        (eventName === "sms:delivered"
          ? "Delivered"
          : eventName === "sms:sent"
            ? "Sent"
            : eventName === "sms:failed"
              ? "Failed"
              : undefined);

      if (!rawState) return mapOutboxToLogDto(row);

      const nextState = mapProviderStateToDeliveryLifecycle(rawState);
      const updated = await repo.updateOutboxResult(row.id, {
        estado: nextState,
        provider: row.provider ?? "android_gateway",
        providerMessageId: row.providerMessageId,
        destinatarioPrueba: row.destinatarioPrueba ?? "No configurado",
        errorDetalle: payload.payload?.error ?? null,
      });

      return mapOutboxToLogDto(updated ?? row);
    },

    async listNotificationLogs(limit = 30) {
      const rows = await repo.listLogs(limit);
      return rows.map(mapOutboxToLogDto);
    },
  };
}

export const alertsService = createAlertsService();
