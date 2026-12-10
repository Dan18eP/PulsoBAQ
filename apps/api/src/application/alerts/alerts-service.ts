import { desc, eq } from "drizzle-orm";
import { db } from "../../infrastructure/db/index.js";
import { createTelegramNotifier, type TelegramNotifier } from "../../infrastructure/messaging/telegramNotify.js";
import {
  estacionesLluvia,
  hogares,
  inmuebles,
  lluviaHoraria,
  notificacionesLog,
  zonasAmenaza,
} from "../../infrastructure/db/schema.js";
import {
  maskPhoneForLog,
  resolveTestRecipient,
  smsAdapter,
  type SmsAdapter,
} from "../../infrastructure/messaging/smsAdapter.js";

export type AlertChannel = "SMS" | "TELEGRAM" | "MULTICANAL";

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
  hogares_excluidos: number;
  solo_acepta_notificaciones_true: true;
  destinatario_prueba: string;
  mensaje: string;
  estado: "ENVIADO_API" | "SIMULADO_AUDITADO" | "ERROR_ENVIO";
  provider: "android_gateway" | "twilio" | "simulated" | "telegram";
  provider_message_id: string;
  error?: string;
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

export interface AlertsService {
  getRainThresholdAlerts(): Promise<{ alerts: RainThresholdEvent[] }>;
  dispatchZoneAlertCampaign(
    input: DispatchCampaignInput,
  ): Promise<DispatchCampaignResult | null>;
  listNotificationLogs(limit?: number): Promise<
    Array<{
      id: number;
      id_zona: string;
      canal: string;
      destinatario_prueba: string | null;
      mensaje: string;
      estado: string;
      provider_message_id: string | null;
      created_at: string;
    }>
  >;
}

export function createAlertsService(
  adapter: SmsAdapter = smsAdapter,
  telegram: TelegramNotifier = createTelegramNotifier(),
): AlertsService {
  return {
    async getRainThresholdAlerts(): Promise<{ alerts: RainThresholdEvent[] }> {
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

      const statsByZona = new Map<string, ZoneHogaresConsentStats>();
      for (const h of hogarRows) {
        const entry = statsByZona.get(h.idZona) ?? { total: 0, habilitados: 0 };
        entry.total += 1;
        if (h.aceptaNotificaciones) entry.habilitados += 1;
        statsByZona.set(h.idZona, entry);
      }

      const alerts = evaluateRainAlerts(
        zonaRows.map((z) => ({
          idZona: z.idZona,
          nombreZona: z.nombreZona,
          umbralLluviaMmH: z.umbralLluviaMmH,
        })),
        estacionRows.map((e) => ({
          idEstacion: e.idEstacion,
          nombre: e.nombre,
          zonasCubiertas: e.zonasCubiertasJson,
        })),
        lecturaRows.map((l) => ({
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
      const [zona] = await db
        .select()
        .from(zonasAmenaza)
        .where(eq(zonasAmenaza.idZona, input.id_zona))
        .limit(1);

      if (!zona) return null;

      // Filtro estricto Ley 1581: solo hogares con acepta_notificaciones = true
      const zoneHogares = await db
        .select({
          idHogar: hogares.idHogar,
          aceptaNotificaciones: hogares.aceptaNotificaciones,
        })
        .from(hogares)
        .innerJoin(inmuebles, eq(hogares.idInmueble, inmuebles.idInmueble))
        .where(eq(inmuebles.idZona, input.id_zona));

      const totalHogares = zoneHogares.length;
      const hogaresNotificables = zoneHogares.filter(
        (h) => h.aceptaNotificaciones === true,
      );
      const elegiblesCount = hogaresNotificables.length;
      const excluidosCount = totalHogares - elegiblesCount;

      const resolvedRecipient = resolveTestRecipient();
      const shouldSendSms =
        elegiblesCount > 0 &&
        (input.canal === "SMS" || input.canal === "MULTICANAL");

      let estado: DispatchCampaignResult["estado"] = "SIMULADO_AUDITADO";
      let provider: DispatchCampaignResult["provider"] = "simulated";
      let providerMessageId = `CMP-${Date.now().toString(36).toUpperCase()}`;
      let destinatarioLog = resolvedRecipient
        ? maskPhoneForLog(resolvedRecipient)
        : "No configurado";
      let errorMsg: string | undefined;

      if (shouldSendSms) {
        const smsRes = await adapter.sendTestSms({
          body: `[PulsoBQ · ${zona.idZona} ${zona.nombreZona}] ${input.mensaje.trim()} (${elegiblesCount} hogares habilitados Ley 1581)`,
        });
        provider = smsRes.provider;
        providerMessageId = smsRes.messageId;
        destinatarioLog = smsRes.to;
        if (!smsRes.ok) {
          estado = "ERROR_ENVIO";
          errorMsg = smsRes.error;
        } else if (smsRes.provider !== "simulated") {
          estado = "ENVIADO_API";
        } else {
          estado = "SIMULADO_AUDITADO";
        }
      } else if (input.canal === "TELEGRAM") {
        destinatarioLog = "Chat Telegram de prueba";
        if (elegiblesCount > 0) {
          provider = "telegram";
          const telegramResult = await telegram.sendTestAlert(
            `[PulsoBQ · Prueba · ${zona.idZona}] ${input.mensaje.trim()}`,
          );
          if (telegramResult.status === "accepted") {
            estado = "ENVIADO_API";
            providerMessageId = telegramResult.messageId;
          } else {
            estado = "ERROR_ENVIO";
            errorMsg = telegramResult.status === "not_configured"
              ? "No hay un chat de prueba autorizado configurado en el servidor."
              : "No se pudo confirmar el envío por Telegram; consulta la bitácora antes de reintentar.";
          }
        }
      }

      const [logRow] = await db
        .insert(notificacionesLog)
        .values({
          idZona: zona.idZona,
          canal: input.canal,
          destinatarioPrueba: destinatarioLog,
          mensaje: input.mensaje.trim(),
          estado,
          providerMessageId,
        })
        .returning();

      return {
        id_campana: `CMP-${logRow.id}`,
        timestamp: logRow.createdAt.toISOString(),
        id_zona: zona.idZona,
        nombre_zona: zona.nombreZona,
        canal: input.canal,
        hogares_zona_total: totalHogares,
        hogares_notificados: 0,
        hogares_elegibles: elegiblesCount,
        sms_prueba_aceptados: estado === "ENVIADO_API" && provider !== "telegram" ? 1 : 0,
        telegram_prueba_aceptados: estado === "ENVIADO_API" && provider === "telegram" ? 1 : 0,
        hogares_excluidos: excluidosCount,
        solo_acepta_notificaciones_true: true,
        destinatario_prueba: destinatarioLog,
        mensaje: input.mensaje.trim(),
        estado,
        provider,
        provider_message_id: providerMessageId,
        ...(errorMsg ? { error: errorMsg } : {}),
      };
    },

    async listNotificationLogs(limit = 30) {
      const rows = await db
        .select()
        .from(notificacionesLog)
        .orderBy(desc(notificacionesLog.id))
        .limit(Math.min(100, Math.max(1, limit)));

      return rows.map((r) => ({
        id: r.id,
        id_zona: r.idZona,
        canal: r.canal,
        destinatario_prueba: r.destinatarioPrueba,
        mensaje: r.mensaje,
        estado: r.estado,
        provider_message_id: r.providerMessageId,
        created_at: r.createdAt.toISOString(),
      }));
    },
  };
}

export const alertsService = createAlertsService();
