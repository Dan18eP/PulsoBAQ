import { apiFetch } from "../../lib/api";

export const participationLabels = { ciudadano: "Ciudadano", conductor: "Conductor", comercio_cctv: "Comercio con cámara" };
export const threatLabels = { inundacion: "Inundación o arroyo", deslizamiento: "Deslizamiento", incendio: "Incendio" };
export type Participation = keyof typeof participationLabels;
export type Threat = keyof typeof threatLabels;
export type Decision = "approved" | "rejected";
export type Review = "confirmed" | "dismissed";
export type DeviceStatus = "active" | "paused" | "revoked";
export type PriorityTier = "critica" | "alta" | "estandar";
export interface Application {
  id: string;
  email: string;
  participation: Participation;
  zoneId?: string | null;
  canCollaborate24h?: boolean;
  priorityScore?: number;
  priorityTier?: PriorityTier;
  priorityRationale?: string | null;
  status: "pending" | Decision;
  userId?: string | null;
}
export interface Device { id: string; name: string; zoneId: string; status: DeviceStatus | "pending"; lastSeenAt?: string | null; lastDetectionAt?: string | null; }
export interface Report { id?: string; eventId: string; threatType: Threat; zoneId: string; occurredAt: string; origin: "manual" | "edge"; status: "pending" | Review; description?: string; }
export interface IncentiveModelSummary {
  modelVersion: string;
  availabilityBase: {
    activeDevicesCount: number;
    streakDays: number;
    contributionDaysCount: number;
    ratePerActiveDayPdemo: number;
    estimatedBasePdemo: number;
  };
  corroborationBonus: {
    corroboratedReportsCount: number;
    ratePerCorroboratedPdemo: number;
    estimatedBonusPdemo: number;
  };
  totalEstimatedPdemo: number;
  policyNote: string;
}
export interface Dashboard {
  devices: Device[];
  reports: Report[];
  activeCameras: number;
  streak: number;
  contributionDays: string[];
  lastAlert: { title?: string; message?: string; zoneId?: string; publishedAt?: string } | null;
  rewards: { pending?: string | number; paid?: string | number; items?: { reportId: string; txHash: string | null; amountMicrounits: number; status: "pending" | "paid" }[] };
  incentiveModel?: IncentiveModelSummary;
}
export type DeliveryStatus = "simulated" | "dispatching" | "accepted" | "not_configured" | "failed";
export interface Operation {
  warning: {
    priority: "alta" | "revision" | "sin_senal";
    corroborated: boolean;
    evolution: "persistente" | "sin_serie";
    forecast: { source: string; validAt: string; probability: number } | null;
    proposeMitigation: boolean;
  };
  operation: { officialId?: string | null; verification?: string | null; activatedAt?: string | null; publishedAt?: string | null; deliveryStatus?: DeliveryStatus | null } | null;
  officials: { id: string; name: string }[];
  planAvailable: boolean;
}
export type OperationAction = { action: "assign"; officialId: string } | { action: "activate" } | { action: "publish" };
export interface FieldTask { reportId: string; zoneId: string; threatType: Threat; assignedAt: string; verification: string | null; }
type Code = { code: string; expiresAt: string };
const base = "/api/vigia";
const management = "/api/gestion/vigias";
const post = <T,>(path: string, data: object, method = "POST") => apiFetch<T>(path, { method, body: JSON.stringify(data) });
export const vigiaApi = {
  apply: (
    email: string,
    participation: Participation,
    zoneId?: string,
    canCollaborate24h?: boolean,
  ) =>
    post(base + "/solicitudes", {
      email,
      participation,
      ...(zoneId ? { zoneId } : {}),
      ...(canCollaborate24h ? { canCollaborate24h: true } : {}),
    }),
  enroll: (token: string, name: string, password: string) => post(base + "/alta", { token, name, password }),
  dashboard: () => apiFetch<Dashboard>(base + "/dashboard"),
  report: (data: { eventId: string; threatType: Threat; zoneId?: string; latitude?: number; longitude?: number; description?: string }) =>
    post<{ report: Report }>(base + "/reportes", { version: 1, ...data }),
  pair: (name: string, zoneId: string) => post<Code>(base + "/dispositivos", { name, zoneId }),
  rotate: (id: string) => post<Code>(base + "/dispositivos/" + encodeURIComponent(id) + "/codigo", {}),
  deviceStatus: (id: string, status: DeviceStatus) => post(base + "/dispositivos/" + encodeURIComponent(id), { status }, "PATCH"),
  applications: () => apiFetch<{ items: Application[] }>(management + "/solicitudes"),
  decide: (id: string, decision: Decision) =>
    post<{ token: string | null; expiresAt: string | null }>(management + "/solicitudes/" + encodeURIComponent(id), { decision }, "PATCH"),
  operation: (id: string) => apiFetch<Operation>(management + "/reportes/" + encodeURIComponent(id) + "/operacion"),
  updateOperation: (id: string, command: OperationAction) => post<{ operation: Operation["operation"]; delivery?: DeliveryStatus }>(management + "/reportes/" + encodeURIComponent(id) + "/operacion", command),
  fieldTasks: () => apiFetch<{ items: FieldTask[] }>("/api/campo/vigias"),
  verify: (id: string, verification: string) => post("/api/campo/vigias/" + encodeURIComponent(id), { verification }, "PATCH"),
  queue: () => apiFetch<{ items: Report[] }>(management + "/reportes"),
  review: (id: string, status: Review) =>
    post(management + "/reportes/" + encodeURIComponent(id), { status }, "PATCH"),
};
