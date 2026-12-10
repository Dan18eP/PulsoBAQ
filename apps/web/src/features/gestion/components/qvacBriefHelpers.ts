import { formatCopCurrency } from "../planApi.ts";
import type { ZonePreventionPlan } from "../planTypes.ts";
import { formatThreatLabel } from "../types.ts";

export interface BriefFetchResult {
  text: string;
  mode: "qvac_live" | "deterministic_fallback";
  modelLabel?: string;
}

export function buildDeterministicZoneBrief(zone: ZonePreventionPlan): string {
  const medidasComp =
    zone.medidas_complementarias.length > 0
      ? ` (+ ${zone.medidas_complementarias.join(", ")})`
      : "";
  const vulnAntes =
    zone.menores_5_critico_antes +
    zone.adultos_mayores_critico_antes +
    zone.discapacidad_critico_antes;
  const vulnDespues =
    zone.menores_5_critico_despues +
    zone.adultos_mayores_critico_despues +
    zone.discapacidad_critico_despues;

  return [
    `RESUMEN EJECUTIVO (DATOS SINTÉTICOS) — ZONA ${zone.id_zona} (${zone.nombre_zona})`,
    `• Prioridad territorial: Orden #${zone.orden_intervencion} (${zone.localidad} · Barrios: ${zone.barrios.join(", ")})`,
    `• Amenaza dominante: ${formatThreatLabel(zone.tipo_amenaza)}${zone.umbral_lluvia_mm_h != null ? ` (umbral lluvia: ${zone.umbral_lluvia_mm_h} mm/h)` : ""}`,
    `• Medida oficial Ley 1523: ${zone.medida_principal}${medidasComp}`,
    `• Cobertura y exposición crítica antes: ${zone.inmuebles_total} inmuebles (${zone.personas_total} personas). En nivel CRÍTICO: ${zone.inmuebles_criticos_antes} inmuebles (${zone.personas_critico_antes} personas; ${zone.menores_5_critico_antes} menores <5a, ${zone.adultos_mayores_critico_antes} adultos 60+, ${zone.discapacidad_critico_antes} con discapacidad — ${vulnAntes} vulnerables priorizados).`,
    `• Meta de reducción modelada: Baja de ${zone.inmuebles_criticos_antes} a ${zone.inmuebles_criticos_despues} inmuebles críticos (−${zone.inmuebles_criticos_mitigados} predios salen de riesgo crítico). Residual en crítico después del plan: ${vulnDespues} personas vulnerables (${zone.menores_5_critico_despues} <5a, ${zone.adultos_mayores_critico_despues} 60+, ${zone.discapacidad_critico_despues} discapacidad).`,
    `• Justificación técnica: ${zone.porque_explicable.join("; ")}.`,
    `• Acciones operativas y Habeas Data (Ley 1581): ${zone.acciones_concretas[0] ?? "Intervención priorizada"}. Obras 2026 sin visita: ${zone.obras_2026_sin_visita}. Hogares habilitados (acepta_notificaciones=True): ${zone.hogares_acepta_notificaciones}/${zone.hogares_total}.`,
    `• Viabilidad financiera (costos_referencia.csv): Plan recomendado ${formatCopCurrency(zone.costo_plan_recomendado_cop)} (Mitigar: ${formatCopCurrency(zone.costo_mitigar_cop)} vs. Reubicar: ${formatCopCurrency(zone.costo_reubicar_cop)}).`,
  ].join("\n");
}

export function buildDeterministicTop3Brief(
  zones: readonly ZonePreventionPlan[],
): string {
  if (zones.length === 0) {
    return "RESUMEN EJECUTIVO — Sin zonas disponibles para evaluar.";
  }

  const top3 = [...zones]
    .sort((a, b) => a.orden_intervencion - b.orden_intervencion)
    .slice(0, 3);

  const totalTerritorioCriticos = zones.reduce(
    (acc, z) => acc + z.inmuebles_criticos_antes,
    0,
  );
  const totalCriticosAntes = top3.reduce(
    (acc, z) => acc + z.inmuebles_criticos_antes,
    0,
  );
  const totalCriticosDespues = top3.reduce(
    (acc, z) => acc + z.inmuebles_criticos_despues,
    0,
  );
  const totalCriticosMitigados = top3.reduce(
    (acc, z) => acc + z.inmuebles_criticos_mitigados,
    0,
  );
  const totalPersonasCrit = top3.reduce(
    (acc, z) => acc + z.personas_critico_antes,
    0,
  );
  const totalM5Antes = top3.reduce((acc, z) => acc + z.menores_5_critico_antes, 0);
  const total60Antes = top3.reduce(
    (acc, z) => acc + z.adultos_mayores_critico_antes,
    0,
  );
  const totalDiscAntes = top3.reduce(
    (acc, z) => acc + z.discapacidad_critico_antes,
    0,
  );
  const totalM5Despues = top3.reduce((acc, z) => acc + z.menores_5_critico_despues, 0);
  const total60Despues = top3.reduce(
    (acc, z) => acc + z.adultos_mayores_critico_despues,
    0,
  );
  const totalDiscDespues = top3.reduce(
    (acc, z) => acc + z.discapacidad_critico_despues,
    0,
  );
  const totalVulnDespues = totalM5Despues + total60Despues + totalDiscDespues;
  const pctReduccion =
    totalCriticosAntes > 0
      ? Math.round((totalCriticosMitigados / totalCriticosAntes) * 100)
      : 0;
  const costoTop3 = top3.reduce(
    (acc, z) => acc + z.costo_plan_recomendado_cop,
    0,
  );

  const lines = [
    `RESUMEN EJECUTIVO (DATOS SINTÉTICOS) — TOP ${top3.length} ZONAS PRIORITARIAS (#1 a #${top3.length} · PulsoBQ)`,
    `• Impacto concentrado: Atender estas ${top3.length} zonas (${top3.map((z) => z.id_zona).join(", ")}) cubre ${totalCriticosAntes} de los ${totalTerritorioCriticos} inmuebles críticos del territorio (${totalPersonasCrit} personas en crítico: ${totalM5Antes} menores <5a, ${total60Antes} adultos 60+ y ${totalDiscAntes} personas con discapacidad).`,
    ...top3.map(
      (z) =>
        `  #${z.orden_intervencion} ${z.id_zona} (${z.nombre_zona} · ${formatThreatLabel(z.tipo_amenaza)}): Medida ${z.medida_principal} — críticos ${z.inmuebles_criticos_antes} -> ${z.inmuebles_criticos_despues} (${z.menores_5_critico_antes}->${z.menores_5_critico_despues} <5a, ${z.adultos_mayores_critico_antes}->${z.adultos_mayores_critico_despues} 60+, ${z.discapacidad_critico_antes}->${z.discapacidad_critico_despues} disc.) · Plan ${formatCopCurrency(z.costo_plan_recomendado_cop)}.`,
    ),
    `• Meta conjunta #1–#${top3.length}: Reducción de ${pctReduccion} % (${totalCriticosAntes} -> ${totalCriticosDespues}, −${totalCriticosMitigados} predios; ${totalVulnDespues} vulnerables residuales en crítico) con inversión combinada de ${formatCopCurrency(costoTop3)} y notificación preventiva estricta sobre acepta_notificaciones = True (Ley 1581).`,
  ];

  return lines.join("\n");
}

/**
 * Guardia secuencial + cancelación para evitar que respuestas tardías de una zona
 * anterior reemplacen el resumen de la selección vigente.
 */
export function createLatestBriefController() {
  let seq = 0;
  let activeAbort: AbortController | null = null;

  return {
    begin(): { token: number; signal: AbortSignal } {
      seq += 1;
      activeAbort?.abort();
      activeAbort = new AbortController();
      return { token: seq, signal: activeAbort.signal };
    },
    isCurrent(token: number): boolean {
      return token === seq;
    },
    abort() {
      seq += 1;
      activeAbort?.abort();
      activeAbort = null;
    },
  };
}
