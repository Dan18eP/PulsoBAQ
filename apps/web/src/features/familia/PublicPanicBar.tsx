import { useState } from "react";
import { PulsoIcon, type PulsoIconName } from "../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../components/ui/PulsoIconBadge";
import type { BadgeTone } from "../../components/ui/iconBadgeTokens.ts";
import { requestFieldPosition, type FieldGpsCoords } from "../campo/geolocation.ts";
import type { PublicZoneAggregate } from "../consulta/types.ts";
import {
  triggerPublicPanic,
  type PanicThreatType,
  type PanicTriageResponse,
} from "./familiaApi.ts";

interface PublicPanicBarProps {
  zones: readonly PublicZoneAggregate[];
}

const PANIC_BUTTONS: Array<{
  type: PanicThreatType;
  label: string;
  icon: PulsoIconName;
  tone: BadgeTone;
  btnClass: string;
}> = [
  {
    type: "incendio",
    label: "Incendio",
    icon: "flame",
    tone: "red",
    btnClass:
      "border-red-200 bg-red-50 text-red-800 hover:border-red-400 hover:bg-red-100",
  },
  {
    type: "inundacion",
    label: "Inundación",
    icon: "droplets",
    tone: "sky",
    btnClass:
      "border-sky-200 bg-sky-50 text-sky-900 hover:border-sky-400 hover:bg-sky-100",
  },
  {
    type: "deslizamiento",
    label: "Deslizamiento",
    icon: "mountain",
    tone: "amber",
    btnClass:
      "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400 hover:bg-amber-100",
  },
];

function priorityBadgeStyle(level: string): string {
  const norm = level.toUpperCase();
  if (norm === "CRITICA" || norm === "CRITICO") {
    return "border-red-200 bg-red-100 text-red-800";
  }
  if (norm === "ALTA" || norm === "ALTO") {
    return "border-amber-200 bg-amber-100 text-amber-800";
  }
  return "border-sky-200 bg-sky-100 text-sky-800";
}

function formatDispatchStatus(res: PanicTriageResponse): string {
  const parts: string[] = [];
  if (res.notifications?.whatsapp) {
    parts.push(`WhatsApp: ${res.notifications.whatsapp}`);
  }
  if (res.notifications?.telegram) {
    parts.push(`Telegram: ${res.notifications.telegram}`);
  }
  if (parts.length > 0) return parts.join(" · ");
  if (res.dispatch_channel || res.notification_status) {
    return `${res.dispatch_channel ?? "Canal distrital"} · ${res.notification_status ?? "En cola"}`;
  }
  return "Registrado en sala operativa de emergencia";
}

export function PublicPanicBar({ zones }: PublicPanicBarProps) {
  const [selectedThreat, setSelectedThreat] =
    useState<PanicThreatType | null>(null);
  const [gps, setGps] = useState<FieldGpsCoords | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [fallbackZonaId, setFallbackZonaId] = useState(zones[0]?.id_zona ?? "");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PanicTriageResponse | null>(null);

  const captureGps = () => {
    setGpsLoading(true);
    setGpsNotice(null);
    void requestFieldPosition(6000)
      .then((coords) => {
        if (!coords) {
          setGps(null);
          setGpsNotice(
            "GPS no disponible o fuera de Barranquilla. Selecciona la zona donde ocurre la emergencia.",
          );
        } else {
          setGps(coords);
          setGpsNotice(
            `Ubicación GPS confirmada: ${coords.lat}, ${coords.lon}`,
          );
        }
      })
      .finally(() => {
        setGpsLoading(false);
      });
  };

  const openModal = (threat: PanicThreatType) => {
    setSelectedThreat(threat);
    setErrorMsg(null);
    setNote("");
    if (!fallbackZonaId && zones[0]?.id_zona) {
      setFallbackZonaId(zones[0].id_zona);
    }
    captureGps();
  };

  const handleConfirm = async () => {
    if (!selectedThreat) return;
    if (!gps && !fallbackZonaId) {
      setErrorMsg(
        "Se requiere ubicación GPS o seleccionar una zona para despachar el reporte.",
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const response = await triggerPublicPanic({
        threat_type: selectedThreat,
        confirmed: true,
        ...(gps
          ? { latitude: gps.lat, longitude: gps.lon }
          : { id_zona: fallbackZonaId }),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setResult(response);
      setSelectedThreat(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Error al enviar la alerta ciudadana. Llama de inmediato al 119 o 123.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeMeta = PANIC_BUTTONS.find((b) => b.type === selectedThreat);

  return (
    <section
      aria-label="Barra ciudadana de emergencia inmediata"
      className="card-alcaldia border-red-200 bg-white"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <PulsoIconBadge
            icon="siren"
            tone="red"
            variant="solid"
            size="md"
          />
          <div>
            <span className="badge-clean bg-red-50 text-red-700">
              Emergencia en Curso · Atención Distrital
            </span>
            <h2 className="mt-1 font-display text-base font-bold text-navy-600">
              Reportar Emergencia Inmediata (Botón de Pánico Ciudadano)
            </h2>
            <p className="text-xs text-ink-soft">
              Solicita atención prioritaria con confirmación en 2 pasos,
              geolocalización y estación de bomberos más cercana.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:w-auto">
          {PANIC_BUTTONS.map((btn) => (
            <button
              key={btn.type}
              type="button"
              onClick={() => openModal(btn.type)}
              className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition active:scale-[0.98] ${btn.btnClass}`}
            >
              <PulsoIcon name={btn.icon} className="h-4 w-4" />
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Respuesta real del triaje ciudadano */}
      {result && (
        <div
          role="status"
          className="mt-4 space-y-3 rounded-2xl border border-green-300 bg-[#f8f9fa] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PulsoIconBadge
                icon="checkCircle"
                tone="green"
                variant="solid"
                size="sm"
              />
              <div>
                <p className="text-xs font-bold text-navy-600">
                  Incidente Registrado · Folio {result.folio}
                </p>
                <p className="text-[11px] text-ink-soft">
                  Zona {result.id_zona}
                  {result.barrio ? ` · ${result.barrio}` : ""}
                </p>
              </div>
            </div>

            <span
              className={`rounded-full border px-3 py-1 text-xs font-bold ${priorityBadgeStyle(
                result.priority_level,
              )}`}
            >
              Prioridad {result.priority_level} ({result.priority_score}/100)
            </span>
          </div>

          <div className="grid gap-2.5 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-navy-100 bg-white p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                Estación de Bomberos Más Cercana
              </span>
              <strong className="mt-0.5 block text-navy-600">
                {result.nearest_fire_station
                  ? `${result.nearest_fire_station.nombre} (${result.nearest_fire_station.distancia_km.toFixed(2)} km)`
                  : "Pendiente de asignación"}
              </strong>
            </div>
            <div className="rounded-xl border border-navy-100 bg-white p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                Notificación Operativa
              </span>
              <strong className="mt-0.5 block text-navy-600">
                {formatDispatchStatus(result)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="tel:119"
              className="btn-pulso bg-red-600 text-white hover:bg-red-700"
            >
              <PulsoIcon name="phone" className="h-4 w-4" />
              Llamar Bomberos 119
            </a>
            <a
              href="tel:123"
              className="btn-pulso btn-pulso-outline"
            >
              <PulsoIcon name="phone" className="h-4 w-4" />
              Llamar 123
            </a>
          </div>
        </div>
      )}

      {/* Modal de confirmación 2 pasos */}
      {selectedThreat && activeMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-panic-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-700/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <PulsoIconBadge
                  icon={activeMeta.icon}
                  tone={activeMeta.tone}
                  variant="solid"
                  size="md"
                />
                <div>
                  <span className="badge-clean bg-red-50 text-red-700">
                    Confirmación en 2 pasos · Emergencia Pública
                  </span>
                  <h3
                    id="public-panic-modal-title"
                    className="mt-1 font-display text-lg font-bold text-navy-600"
                  >
                    Confirmar Reporte de {activeMeta.label}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedThreat(null)}
                aria-label="Cerrar diálogo de emergencia"
                className="rounded-lg p-1.5 text-ink-soft hover:bg-navy-50"
              >
                <PulsoIcon name="x" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-navy-100 bg-[#f8f9fa] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-navy-600">
                  {gpsLoading
                    ? "Capturando ubicación GPS en Barranquilla..."
                    : gpsNotice ?? "Ubicación pendiente."}
                </span>
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={captureGps}
                  className="btn-pulso btn-pulso-outline min-h-[34px] px-3 py-1 text-[11px]"
                >
                  <PulsoIcon name="compass" className="h-3.5 w-3.5" />
                  Reintentar GPS
                </button>
              </div>

              {!gps && (
                <label className="block pt-1 text-xs font-semibold text-navy-600">
                  Zona de la emergencia (respaldo sin GPS)
                  <select
                    value={fallbackZonaId}
                    onChange={(e) => setFallbackZonaId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
                  >
                    {zones.map((z) => (
                      <option key={z.id_zona} value={z.id_zona}>
                        {z.id_zona} · {z.nombre_zona}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <label className="block text-xs font-semibold text-navy-600">
              Breve descripción de la situación (opcional · sin datos personales)
              <input
                type="text"
                maxLength={160}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ej. Arroyo creciendo rápido en la esquina / humo visible"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-navy-200 bg-white px-3 text-xs text-navy-600"
              />
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                <p className="font-semibold">{errorMsg}</p>
                <div className="flex flex-wrap gap-3">
                  <a href="tel:119" className="font-bold underline">
                    Llamar Bomberos 119
                  </a>
                  <a href="tel:123" className="font-bold underline">
                    Llamar Emergencias 123
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSelectedThreat(null)}
                className="btn-pulso btn-pulso-outline"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirm()}
                className="btn-pulso bg-red-600 text-white shadow-sm hover:bg-red-700"
              >
                <PulsoIcon name="siren" className="h-4 w-4" />
                {submitting
                  ? "Enviando..."
                  : "Confirmar Alerta Prioritaria"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
