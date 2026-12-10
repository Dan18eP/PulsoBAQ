import { readFile } from "node:fs/promises";
import { alertsService } from "../../application/alerts/alerts-service.js";
import { gestionPlanService } from "../../application/plan/plan-service.js";
import { publicPortalService } from "../../application/plan/public-service.js";
import type { QvacTool } from "./qvacClient.js";

const guideUrl = new URL("../../../../../data/clean/guia_ciudadana_amenazas.json", import.meta.url);
const threatTypes = ["inundacion", "deslizamiento", "incendio_forestal"] as const;
export type GuideThreat = typeof threatTypes[number];
type GuidePhase = "antes" | "durante" | "despues";
type Guide = { amenazas: Record<GuideThreat, Record<GuidePhase, string[]>> };

const normalize = (value: string) =>
  value.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export class InvalidAssistantQuery extends Error {}

function readText(value: unknown, limit: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit) {
    throw new InvalidAssistantQuery("Parámetro ausente o inválido.");
  }
  return value.trim();
}

export function zoneId(value: unknown): string {
  const id = readText(value, 5).toUpperCase();
  if (!/^Z[IDF]-\d{2}$/.test(id)) throw new InvalidAssistantQuery("Código de zona inválido.");
  return id;
}

export async function consultarRiesgoBarrio(barrio: unknown) {
  const key = normalize(readText(barrio, 80));
  const { barrios } = await publicPortalService.getPublicSummary();
  return barrios.filter((entry) => normalize(entry.barrio) === key);
}

export async function consultarAlertasZona(zona: unknown) {
  const id = zoneId(zona);
  const { alerts } = await alertsService.getRainThresholdAlerts();
  return {
    historico: true,
    alertas: alerts.filter((entry) => entry.id_zona === id).slice(0, 5)
      .map(({ id_zona, fecha_hora, lluvia_mm, umbral_lluvia_mm_h, severidad }) => ({
        id_zona, fecha_hora, lluvia_mm, umbral_lluvia_mm_h, severidad,
      })),
  };
}

export async function guiaQueHacer(amenaza: unknown, fase: unknown = "durante") {
  if (!threatTypes.some((type) => type === amenaza) ||
    (fase !== "antes" && fase !== "durante" && fase !== "despues")) {
    throw new InvalidAssistantQuery("Amenaza o fase inválida.");
  }
  const guide = JSON.parse(await readFile(guideUrl, "utf8")) as Guide;
  return guide.amenazas[amenaza as GuideThreat][fase];
}

export async function resumenPlanZona(zona: string | null) {
  const { zones } = await gestionPlanService.getZonesPlan();
  return (zona ? zones.filter((entry) => entry.id_zona === zona) : zones.slice(0, 3))
    .map((entry) => ({
      id_zona: entry.id_zona,
      nombre_zona: entry.nombre_zona,
      orden_intervencion: entry.orden_intervencion,
      medida_principal: entry.medida_principal,
      porque_explicable: entry.porque_explicable,
      inmuebles_criticos_antes: entry.inmuebles_criticos_antes,
      inmuebles_criticos_mitigados: entry.inmuebles_criticos_mitigados,
      costo_mitigar_cop: entry.costo_mitigar_cop,
      costo_reubicar_cop: entry.costo_reubicar_cop,
    }));
}

export const planQvacTool: QvacTool = {
  type: "function",
  function: {
    name: "resumen_plan_zona",
    description: "Consulta los agregados del plan para la selección autorizada por Gestión.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};
