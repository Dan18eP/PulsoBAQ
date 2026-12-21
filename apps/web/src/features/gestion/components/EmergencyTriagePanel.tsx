import { useCallback, useEffect, useMemo, useState } from "react";
import { PulsoIcon, type PulsoIconName } from "../../../components/ui/PulsoIcon";
import { PulsoIconBadge } from "../../../components/ui/PulsoIconBadge";
import {
  threatVisual,
  type BadgeTone,
} from "../../../components/ui/iconBadgeTokens.ts";
import { apiFetch, isAuthError } from "../../../lib/api.ts";

export type EmergencyStatusFilter = "all" | "open" | "dispatched" | "resolved";
export type EmergencyStatus = "open" | "dispatched" | "resolved";

export interface EmergencyHouseholdSnapshot {
  num_personas: number;
  menores_5: number;
  adultos_mayores: number;
  personas_discapacidad: number;
  movilidad_reducida: number;
  requiere_apoyo_medico: boolean;
  mascotas: number;
  notas_rescate?: string | null;
}

export interface EmergencyFireStation {
  nombre: string;
  distancia_km: number;
}

export interface EmergencyIncidentItem {
  id: string;
  threat_type: string;
  source: string;
  ficha_codigo: string | null;
  id_zona: string;
  barrio: string | null;
  latitude: number;
  longitude: number;
  priority_score: number;
  priority_level: string;
  priority_factors: string[];
  household_snapshot: EmergencyHouseholdSnapshot | null;
  nearest_fire_station: EmergencyFireStation | null;
  corroborated: boolean;
  status: EmergencyStatus | string;
  dispatch_channel: string | null;
  dispatch_message_id: string | null;
  dispatched_by: string | null;
  dispatched_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

function normalizeIncident(raw: Record<string, unknown>): EmergencyIncidentItem {
  const householdRaw = (raw.household_snapshot ??
    raw.household_snapshot_json ??
    raw.householdSnapshotJson ??
    null) as Record<string, unknown> | null;
  const stationRaw = (raw.nearest_fire_station ??
    raw.nearest_fire_station_json ??
    raw.nearestFireStationJson ??
    null) as Record<string, unknown> | null;
  const factorsRaw =
    raw.priority_factors ??
    raw.priority_factors_json ??
    raw.priorityFactorsJson ??
    [];

  return {
    id: String(raw.id ?? ""),
    threat_type: String(raw.threat_type ?? raw.threatType ?? ""),
    source: String(raw.source ?? "ciudadano_gps"),
    ficha_codigo:
      typeof (raw.ficha_codigo ?? raw.fichaCodigo) === "string"
        ? String(raw.ficha_codigo ?? raw.fichaCodigo)
        : null,
    id_zona: String(raw.id_zona ?? raw.idZona ?? ""),
    barrio: typeof raw.barrio === "string" ? raw.barrio : null,
    latitude: Number(raw.latitude ?? 0),
    longitude: Number(raw.longitude ?? 0),
    priority_score: Number(raw.priority_score ?? raw.priorityScore ?? 0),
    priority_level: String(
      raw.priority_level ?? raw.priorityLevel ?? "MEDIA",
    ).toUpperCase(),
    priority_factors: Array.isArray(factorsRaw) ? factorsRaw.map(String) : [],
    household_snapshot: householdRaw
      ? {
          num_personas: Number(householdRaw.num_personas ?? 0),
          menores_5: Number(householdRaw.menores_5 ?? 0),
          adultos_mayores: Number(householdRaw.adultos_mayores ?? 0),
          personas_discapacidad: Number(householdRaw.personas_discapacidad ?? 0),
          movilidad_reducida: Number(householdRaw.movilidad_reducida ?? 0),
          requiere_apoyo_medico: Boolean(householdRaw.requiere_apoyo_medico),
          mascotas: Number(householdRaw.mascotas ?? 0),
          notas_rescate:
            typeof householdRaw.notas_rescate === "string"
              ? householdRaw.notas_rescate
              : null,
        }
      : null,
    nearest_fire_station:
      stationRaw && typeof stationRaw.nombre === "string"
        ? {
            nombre: stationRaw.nombre,
            distancia_km: Number(stationRaw.distancia_km ?? 0),
          }
        : null,
    corroborated: Boolean(raw.corroborated),
    status: String(raw.status ?? "open").toLowerCase(),
    dispatch_channel:
      typeof (raw.dispatch_channel ?? raw.dispatchChannel) === "string"
        ? String(raw.dispatch_channel ?? raw.dispatchChannel)
        : null,
    dispatch_message_id:
      typeof (raw.dispatch_message_id ?? raw.dispatchMessageId) === "string"
        ? String(raw.dispatch_message_id ?? raw.dispatchMessageId)
        : null,
    dispatched_by:
      typeof (raw.dispatched_by ?? raw.dispatchedBy) === "string"
        ? String(raw.dispatched_by ?? raw.dispatchedBy)
        : null,
    dispatched_at:
      typeof (raw.dispatched_at ?? raw.dispatchedAt) === "string"
        ? String(raw.dispatched_at ?? raw.dispatchedAt)
        : null,
    resolved_by:
      typeof (raw.resolved_by ?? raw.resolvedBy) === "string"
        ? String(raw.resolved_by ?? raw.resolvedBy)
        : null,
    resolved_at:
      typeof (raw.resolved_at ?? raw.resolvedAt) === "string"
        ? String(raw.resolved_at ?? raw.resolvedAt)
        : null,
    created_at: String(raw.created_at ?? raw.createdAt ?? ""),
  };
}

function resolveThreatMeta(tipo: string): {
  icon: PulsoIconName;
  tone: BadgeTone;
  label: string;
} {
  if (tipo === "incendio") {
    return { icon: "flame", tone: "red", label: "Incendio" };
  }
  return threatVisual(tipo);
}

function priorityBadgeClasses(level: string): string {
  const norm = level.toUpperCase();
  if (norm === "CRITICA" || norm === "CRITICO") {
    return "border-red-200 bg-red-100 text-red-800";
  }
  if (norm === "ALTA" || norm === "ALTO") {
    return "border-amber-200 bg-amber-100 text-amber-800";
  }
  return "border-sky-200 bg-sky-100 text-sky-800";
}

function sourceBadgeMeta(source: string): { label: string; classes: string } {
  const norm = source.toLowerCase();
  if (norm.includes("familia")) {
    return {
      label: "Familia PIN",
      classes: "bg-navy-50 text-navy-700 ring-1 ring-navy-200",
    };
  }
  if (norm.includes("edge") || norm.includes("comercio")) {
    return {
      label: "Comercio Edge",
      classes: "bg-green-50 text-green-800 ring-1 ring-green-200",
    };
  }
  return {
    label: "Ciudadano GPS",
    classes: "bg-sky-50 text-sky-800 ring-1 ring-sky-200",
  };
}

function statusBadgeMeta(status: string): { label: string; classes: string } {
  switch (status) {
    case "dispatched":
      return {
        label: "Despachado",
        classes: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
      };
    case "resolved":
      return {
        label: "Resuelto",
        classes: "bg-green-50 text-green-800 ring-1 ring-green-200",
      };
    default:
      return {
        label: "Abierto",
        classes: "bg-red-50 text-red-800 ring-1 ring-red-200",
      };
  }
}

export function EmergencyTriagePanel() {
  const [incidents, setIncidents] = useState<EmergencyIncidentItem[]>([]);
  const [statusFilter, setStatusFilter] =
    useState<EmergencyStatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadEmergencies = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<unknown>("/api/gestion/emergencies", {
        cache: "no-store",
      });
      const list = Array.isArray(res)
        ? res
        : Array.isArray((res as { incidents?: unknown }).incidents)
          ? (res as { incidents: unknown[] }).incidents
          : Array.isArray((res as { items?: unknown }).items)
            ? (res as { items: unknown[] }).items
            : Array.isArray((res as { emergencies?: unknown }).emergencies)
              ? (res as { emergencies: unknown[] }).emergencies
              : [];
      setIncidents(
        list
          .filter((item): item is Record<string, unknown> =>
            Boolean(item && typeof item === "object"),
          )
          .map(normalizeIncident),
      );
    } catch (err) {
      setIncidents([]);
      if (isAuthError(err)) {
        setErrorMsg(
          "Sesión sin autorización de gestor para consultar emergencias activas.",
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las emergencias desde el servidor.",
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEmergencies();
  }, [loadEmergencies]);

  const handleUpdateStatus = async (
    id: string,
    status: "dispatched" | "resolved",
  ) => {
    setUpdatingId(id);
    setErrorMsg(null);
    setActionFeedback(null);
    try {
      const updatedRaw = await apiFetch<unknown>(
        `/api/gestion/emergencies/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      const inner = (
        updatedRaw &&
        typeof updatedRaw === "object" &&
        "incident" in updatedRaw
          ? (updatedRaw as { incident: Record<string, unknown> }).incident
          : updatedRaw
      ) as Record<string, unknown> | null;

      if (inner && typeof inner === "object" && inner.id) {
        const normalized = normalizeIncident(inner);
        setIncidents((prev) =>
          prev.map((item) => (item.id === id ? normalized : item)),
        );
      } else {
        await loadEmergencies();
      }
      setActionFeedback(
        status === "dispatched"
          ? `Incidente ${id} marcado como despachado.`
          : `Incidente ${id} marcado como resuelto.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado del incidente.",
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = useMemo(() => {
    return {
      all: incidents.length,
      open: incidents.filter((i) => i.status === "open").length,
      dispatched: incidents.filter((i) => i.status === "dispatched").length,
      resolved: incidents.filter((i) => i.status === "resolved").length,
    };
  }, [incidents]);

  const filteredIncidents = useMemo(() => {
    const base =
      statusFilter === "all"
        ? incidents
        : incidents.filter((i) => i.status === statusFilter);
    return [...base].sort((a, b) => b.priority_score - a.priority_score);
  }, [incidents, statusFilter]);

  return (
    <section
      aria-labelledby="emergency-triage-title"
      className="card-alcaldia space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <PulsoIconBadge
            icon="siren"
            tone="red"
            variant="solid"
            size="lg"
          />
          <div>
            <span className="badge-clean bg-red-50 text-red-700">
              Sala de Crisis · Triaje de Emergencias
            </span>
            <h2
              id="emergency-triage-title"
              className="mt-1 font-display text-lg font-bold text-navy-600"
            >
              Cola Priorizada de Alertas de Pánico y Rescate
            </h2>
            <p className="text-xs text-ink-soft">
              Ordenada por puntaje de vulnerabilidad, proximidad a bomberos y
              perfil familiar bajo Ley 1581.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadEmergencies()}
          disabled={loading}
          className="btn-pulso btn-pulso-outline"
        >
          <PulsoIcon name="activity" className="h-4 w-4" />
          {loading ? "Actualizando..." : "Actualizar Cola"}
        </button>
      </div>

      {/* Filtro de estado */}
      <div
        role="tablist"
        aria-label="Filtrar emergencias por estado"
        className="flex flex-wrap gap-2 border-b border-navy-100 pb-3"
      >
        {(
          [
            { id: "all", label: `Todas (${counts.all})` },
            { id: "open", label: `Abiertas (${counts.open})` },
            { id: "dispatched", label: `Despachadas (${counts.dispatched})` },
            { id: "resolved", label: `Resueltas (${counts.resolved})` },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition ${
                active
                  ? "bg-navy-600 text-white"
                  : "border border-navy-100 bg-[#f8f9fa] text-navy-600 hover:bg-navy-50"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {actionFeedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-xs font-semibold text-green-800"
        >
          <PulsoIcon name="checkCircle" className="h-4 w-4 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700"
        >
          <PulsoIcon name="alertTriangle" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading && incidents.length === 0 ? (
        <p role="status" className="text-xs text-ink-soft">
          Cargando emergencias reportadas...
        </p>
      ) : filteredIncidents.length === 0 ? (
        <div className="rounded-xl border border-navy-100 bg-[#f8f9fa] p-4 text-xs text-ink-soft">
          No hay incidentes en el estado seleccionado.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredIncidents.map((inc) => {
            const tMeta = resolveThreatMeta(inc.threat_type);
            const srcBadge = sourceBadgeMeta(inc.source);
            const stBadge = statusBadgeMeta(inc.status);
            const isUpdating = updatingId === inc.id;

            return (
              <article
                key={inc.id}
                className="rounded-2xl border border-navy-100 bg-[#f8f9fa] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <PulsoIconBadge
                      icon={tMeta.icon}
                      tone={tMeta.tone}
                      variant="solid"
                      size="md"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-navy-600">
                          {inc.id}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${priorityBadgeClasses(
                            inc.priority_level,
                          )}`}
                        >
                          {inc.priority_level} ({inc.priority_score}/100)
                        </span>
                        <span className={`badge-clean text-[10px] ${srcBadge.classes}`}>
                          {srcBadge.label}
                        </span>
                        <span className={`badge-clean text-[10px] ${stBadge.classes}`}>
                          {stBadge.label}
                        </span>
                        {inc.corroborated && (
                          <span className="badge-clean bg-green-100 text-green-800 text-[10px]">
                            Corroborado
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1 font-display text-sm font-bold text-navy-600">
                        {tMeta.label} · Zona {inc.id_zona}
                        {inc.barrio ? ` · ${inc.barrio}` : ""}
                      </h3>
                      <p className="text-[11px] text-ink-soft">
                        {inc.ficha_codigo
                          ? `Ficha ${inc.ficha_codigo} · `
                          : ""}
                        {inc.created_at
                          ? new Date(inc.created_at).toLocaleString("es-CO")
                          : "Fecha pendiente"}
                      </p>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div className="flex flex-wrap gap-2">
                    {inc.status === "open" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          void handleUpdateStatus(inc.id, "dispatched")
                        }
                        className="btn-pulso btn-pulso-primary min-h-[36px] px-3 text-[11px]"
                      >
                        <PulsoIcon name="radio" className="h-3.5 w-3.5" />
                        {isUpdating ? "Actualizando..." : "Despachar Unidad"}
                      </button>
                    )}
                    {inc.status !== "resolved" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          void handleUpdateStatus(inc.id, "resolved")
                        }
                        className="btn-pulso btn-pulso-tonal min-h-[36px] px-3 text-[11px]"
                      >
                        <PulsoIcon name="checkCircle" className="h-3.5 w-3.5" />
                        Marcar Resuelto
                      </button>
                    )}
                  </div>
                </div>

                {/* Perfil de hogar (pills) */}
                {inc.household_snapshot && (
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-navy-100 bg-white p-2.5 text-[11px]">
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Personas: {inc.household_snapshot.num_personas}
                    </span>
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Menores &lt;5: {inc.household_snapshot.menores_5}
                    </span>
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Adultos mayores: {inc.household_snapshot.adultos_mayores}
                    </span>
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Discapacidad:{" "}
                      {inc.household_snapshot.personas_discapacidad}
                    </span>
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Mov. reducida: {inc.household_snapshot.movilidad_reducida}
                    </span>
                    <span className="badge-clean bg-navy-50 text-navy-700">
                      Mascotas: {inc.household_snapshot.mascotas}
                    </span>
                    {inc.household_snapshot.requiere_apoyo_medico && (
                      <span className="badge-clean bg-red-100 text-red-800">
                        Apoyo médico / oxígeno
                      </span>
                    )}
                    {inc.household_snapshot.notas_rescate && (
                      <span className="w-full pt-1 text-[11px] text-ink-soft">
                        <strong>Notas de rescate:</strong>{" "}
                        {inc.household_snapshot.notas_rescate}
                      </span>
                    )}
                  </div>
                )}

                {/* Estación bomberos + Estado de despacho */}
                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-navy-100 bg-white p-2.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Estación de Bomberos Cercana
                    </span>
                    <strong className="mt-0.5 block text-navy-600">
                      {inc.nearest_fire_station
                        ? `${inc.nearest_fire_station.nombre} · ${inc.nearest_fire_station.distancia_km.toFixed(2)} km`
                        : "No disponible"}
                    </strong>
                  </div>

                  <div className="rounded-xl border border-navy-100 bg-white p-2.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Canal y Estado de Despacho
                    </span>
                    <strong className="mt-0.5 block text-navy-600">
                      {inc.dispatch_channel
                        ? `${inc.dispatch_channel}${inc.dispatch_message_id ? ` · ID ${inc.dispatch_message_id}` : ""}`
                        : "Sin canal externo registrado"}
                    </strong>
                  </div>
                </div>

                {inc.priority_factors.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {inc.priority_factors.map((f) => (
                      <span
                        key={f}
                        className="badge-clean bg-white text-[10px] text-ink-soft ring-1 ring-navy-100"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
