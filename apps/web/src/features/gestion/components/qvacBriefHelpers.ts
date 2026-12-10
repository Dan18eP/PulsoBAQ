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
  const vulnAntes = zone.personas_vulnerables_critico_antes;
  const vulnDespues = zone.personas_vulnerables_critico_despues;
  const residual = zone.k_anonimato_critico_suprimido || vulnDespues == null
    ? "dato suprimido por k-anonimato"
    : vulnDespues + " personas vulnerables (agregado Ley 1581)";

  return [
    `RESUMEN EJECUTIVO (DATOS SINTÉTICOS) — ZONA ${zone.id_zona} (${zone.nombre_zona})`,
    `• Prioridad territorial: Orden #${zone.orden_intervencion} (${zone.localidad} · Barrios: ${zone.barrios.join(", ")})`,
    `• Amenaza dominante: ${formatThreatLabel(zone.tipo_amenaza)}${zone.umbral_lluvia_mm_h != null ? ` (umbral lluvia: ${zone.umbral_lluvia_mm_h} mm/h)` : ""}`,
    `• Medida oficial Ley 1523: ${zone.medida_principal}${medidasComp}`,
    `• Cobertura y exposición crítica antes: ${zone.inmuebles_total} inmuebles (${zone.personas_total} personas). En nivel CRÍTICO: ${zone.inmuebles_criticos_antes} inmuebles (${zone.personas_critico_antes} personas; ${zone.k_anonimato_critico_suprimido || vulnAntes == null ? "suprimida por k-anonimato (k < 3)" : `${vulnAntes} vulnerables priorizados`}).`,
    `• Meta de reducción modelada: Baja de ${zone.inmuebles_criticos_antes} a ${zone.inmuebles_criticos_despues} inmuebles críticos (−${zone.inmuebles_criticos_mitigados} predios salen de riesgo crítico). Residual en crítico después del plan: ${residual}.`,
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
  const totalVulnAntes = top3.reduce((acc, z) => acc + (z.personas_vulnerables_critico_antes ?? 0), 0);
  const totalVulnDespues = top3.reduce((acc, z) => acc + (z.personas_vulnerables_critico_despues ?? 0), 0);
  const hasSuppressed = top3.some((zone) =>
    zone.k_anonimato_critico_suprimido ||
    zone.personas_vulnerables_critico_antes == null ||
    zone.personas_vulnerables_critico_despues == null,
  );
  const beforeVulnerability = hasSuppressed ? "agregado vulnerable parcial por k-anonimato" : totalVulnAntes + " personas vulnerables priorizadas";
  const afterVulnerability = hasSuppressed ? "residual vulnerable parcial por k-anonimato" : totalVulnDespues + " vulnerables residuales en crítico";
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
    `• Impacto concentrado: Atender estas ${top3.length} zonas (${top3.map((z) => z.id_zona).join(", ")}) cubre ${totalCriticosAntes} de los ${totalTerritorioCriticos} inmuebles críticos del territorio (${totalPersonasCrit} personas en crítico y ${beforeVulnerability}).`,
    ...top3.map(
      (z) =>
        `  #${z.orden_intervencion} ${z.id_zona} (${z.nombre_zona} · ${formatThreatLabel(z.tipo_amenaza)}): Medida ${z.medida_principal} — críticos ${z.inmuebles_criticos_antes} -> ${z.inmuebles_criticos_despues} (${z.k_anonimato_critico_suprimido ? "k<3" : `${z.personas_vulnerables_critico_antes ?? 0}->${z.personas_vulnerables_critico_despues ?? 0} vuln.`}) · Plan ${formatCopCurrency(z.costo_plan_recomendado_cop)}.`,
    ),
    `• Meta conjunta #1–#${top3.length}: Reducción de ${pctReduccion} % (${totalCriticosAntes} -> ${totalCriticosDespues}, −${totalCriticosMitigados} predios; ${afterVulnerability}) con inversión combinada de ${formatCopCurrency(costoTop3)} y notificación preventiva estricta sobre acepta_notificaciones = True (Ley 1581).`,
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
