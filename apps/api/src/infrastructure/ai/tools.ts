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

export interface ResumenPlanZonaItem {
  id_zona: string;
  nombre_zona: string;
  localidad: string;
  barrios: string[];
  orden_intervencion: number;
  tipo_amenaza: string;
  medida_principal: string;
  medidas_complementarias: string[];
  porque_explicable: string[];
  inmuebles_total: number;
  inmuebles_criticos_antes: number;
  inmuebles_criticos_despues: number;
  inmuebles_criticos_mitigados: number;
  personas_total: number;
  personas_critico_antes: number;
  menores_5_critico_antes: number;
  menores_5_critico_despues: number;
  adultos_mayores_critico_antes: number;
  adultos_mayores_critico_despues: number;
  discapacidad_critico_antes: number;
  discapacidad_critico_despues: number;
  vulnerables_critico_antes: number;
  vulnerables_critico_despues: number;
  obras_2026_sin_visita: number;
  hogares_total: number;
  hogares_acepta_notificaciones: number;
  costo_mitigar_cop: number;
  costo_reubicar_cop: number;
  costo_plan_recomendado_cop: number;
  umbral_lluvia_mm_h: number | null;
}

export async function resumenPlanZona(
  zona: string | null,
  planProvider: () => ReturnType<typeof gestionPlanService.getZonesPlan> = () =>
    gestionPlanService.getZonesPlan(),
): Promise<ResumenPlanZonaItem[]> {
  const { zones } = await planProvider();
  return (zona ? zones.filter((entry) => entry.id_zona === zona) : zones.slice(0, 3))
    .map((entry) => ({
      id_zona: entry.id_zona,
      nombre_zona: entry.nombre_zona,
      localidad: entry.localidad,
      barrios: entry.barrios,
      orden_intervencion: entry.orden_intervencion,
      tipo_amenaza: entry.tipo_amenaza,
      medida_principal: entry.medida_principal,
      medidas_complementarias: entry.medidas_complementarias,
      porque_explicable: entry.porque_explicable,
      inmuebles_total: entry.inmuebles_total,
      inmuebles_criticos_antes: entry.inmuebles_criticos_antes,
      inmuebles_criticos_despues: entry.inmuebles_criticos_despues,
      inmuebles_criticos_mitigados: entry.inmuebles_criticos_mitigados,
      personas_total: entry.personas_total,
      personas_critico_antes: entry.personas_critico_antes,
      menores_5_critico_antes: entry.menores_5_critico_antes,
      menores_5_critico_despues: entry.menores_5_critico_despues,
      adultos_mayores_critico_antes: entry.adultos_mayores_critico_antes,
      adultos_mayores_critico_despues: entry.adultos_mayores_critico_despues,
      discapacidad_critico_antes: entry.discapacidad_critico_antes,
      discapacidad_critico_despues: entry.discapacidad_critico_despues,
      vulnerables_critico_antes:
        entry.menores_5_critico_antes +
        entry.adultos_mayores_critico_antes +
        entry.discapacidad_critico_antes,
      vulnerables_critico_despues:
        entry.menores_5_critico_despues +
        entry.adultos_mayores_critico_despues +
        entry.discapacidad_critico_despues,
      obras_2026_sin_visita: entry.obras_2026_sin_visita,
      hogares_total: entry.hogares_total,
      hogares_acepta_notificaciones: entry.hogares_acepta_notificaciones,
      costo_mitigar_cop: entry.costo_mitigar_cop,
      costo_reubicar_cop: entry.costo_reubicar_cop,
      costo_plan_recomendado_cop: entry.costo_plan_recomendado_cop,
      umbral_lluvia_mm_h: entry.umbral_lluvia_mm_h,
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
