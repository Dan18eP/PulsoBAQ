import {
  W1_FISICA,
  W2_SOCIAL,
  classifyRiskLevel,
} from "../risk/ley1523-engine.js";
import type {
  OfficialMeasure,
  RiskLevel,
  ThreatType,
} from "../risk/types.js";
import {
  MEASURE_RESIDUAL_FACTORS,
  type CostoReferenciaItem,
  type HogarPlanItem,
  type InmueblePlanItem,
  type MeasureCounts,
  type MitigationSimulationResult,
  type SimulationMode,
  type SimulationSnapshot,
  type ZonaCatalogItem,
  type ZonePreventionPlan,
} from "./types.js";

const DEFAULT_COSTO_REUBICACION_VIV = 135_000_000;
const DEFAULT_COSTO_MEJORAMIENTO_VIV = 28_000_000;
const DEFAULT_COSTO_VISITA_TECNICA = 350_000;

export const COSTING_ASSUMPTIONS: readonly string[] = [
  "Costeo unitario basado exclusivamente en cantidades observables por inmueble: viviendas en REUBICAR, viviendas en MITIGAR y construcciones 2026 sin visita técnica.",
  "Obras lineales o de área (muros de contención/ml, canalización/ml, drenaje/ml, limpieza de cauce/ml y franjas cortafuego/ha) no se cuantifican en el presupuesto por falta de longitudes o áreas de diseño en el sample oficial.",
  "Las acciones de comunicación comunitaria (COMUNICAR) y monitoreo no tienen rubro unitario en costos_referencia.csv y se asumen cubiertas con capacidad operativa institucional.",
];

export const COSTING_LIMITATIONS: readonly string[] = [
  "Los valores en COP representan estimaciones unitarias de vivienda y visita técnica sobre datos sintéticos; requieren presupuesto detallado de ingeniería para obras civiles lineales.",
  "El modo fase_48h excluye reubicaciones y mejoramientos estructurales (solo aplica vigilancia e información operativa); la fase_estructural excluye acciones operativas de 48h.",
];

function emptyMeasureCounts(): MeasureCounts {
  return {
    REUBICAR: 0,
    MITIGAR: 0,
    VIGILAR: 0,
    COMUNICAR: 0,
  };
}

function resolveUnitCost(
  costos: readonly CostoReferenciaItem[],
  keyword: string,
  fallback: number,
): number {
  const match = costos.find((c) =>
    c.intervencion.toLowerCase().includes(keyword.toLowerCase()),
  );
  return match ? match.costoReferenciaCop : fallback;
}

export function resolveAppliedMeasureForItem(
  item: Pick<
    InmueblePlanItem,
    "medidaRecomendada" | "anioConstruccionAprox" | "sinVisitaTecnica"
  >,
  mode: SimulationMode,
): OfficialMeasure | null {
  const recommended = item.medidaRecomendada;
  const horizon = MEASURE_RESIDUAL_FACTORS[recommended].horizon;

  if (mode === "fase_48h") {
    if (
      recommended === "VIGILAR" ||
      (item.anioConstruccionAprox === 2026 && item.sinVisitaTecnica)
    ) {
      return "VIGILAR";
    }
    return "COMUNICAR";
  }

  if (mode === "fase_estructural") {
    return horizon === "estructural" ? recommended : null;
  }

  return recommended;
}

export function applyResidualMeasure(
  inmueble: InmueblePlanItem,
  measure: OfficialMeasure,
): {
  scoreAmenaza: number;
  vulnFisica: number;
  vulnSocial: number;
  exposicionFactor: number;
  puntaje: number;
  nivel: RiskLevel;
} {
  const factors = MEASURE_RESIDUAL_FACTORS[measure];
  const a = inmueble.scoreAmenaza * factors.factorA;
  const vf = inmueble.vulnFisica * factors.factorVF;
  const vs = inmueble.vulnSocial * factors.factorVS;
  const e = inmueble.exposicionFactor * factors.factorE;

  const bruto = a * (W1_FISICA * vf + W2_SOCIAL * vs) * e;
  const puntaje = Math.min(100, Math.max(0, Math.round(bruto * 100)));
  return {
    scoreAmenaza: a,
    vulnFisica: vf,
    vulnSocial: vs,
    exposicionFactor: e,
    puntaje,
    nivel: classifyRiskLevel(puntaje),
  };
}

function countZoneMeasures(items: readonly InmueblePlanItem[]): MeasureCounts {
  const counts = emptyMeasureCounts();
  for (const item of items) {
    counts[item.medidaRecomendada] += 1;
  }
  return counts;
}

function selectZonePrimaryMeasure(
  items: readonly InmueblePlanItem[],
  counts: MeasureCounts,
): {
  principal: OfficialMeasure;
  complementarias: OfficialMeasure[];
} {
  const reubicarCount = counts.REUBICAR;
  const mitigarCount = counts.MITIGAR;
  const obras2026SinVisita = items.filter(
    (i) => i.anioConstruccionAprox === 2026 && i.sinVisitaTecnica,
  ).length;

  let principal: OfficialMeasure = "COMUNICAR";
  if (reubicarCount >= 2 || (reubicarCount > 0 && reubicarCount >= mitigarCount)) {
    principal = "REUBICAR";
  } else if (mitigarCount > 0 || items.some((i) => i.puntajeRiesgo >= 70)) {
    principal = "MITIGAR";
  } else if (
    counts.VIGILAR > 0 ||
    obras2026SinVisita > 0 ||
    items.some((i) => i.puntajeRiesgo >= 50)
  ) {
    principal = "VIGILAR";
  }

  const complementarias: OfficialMeasure[] = [];
  if (principal !== "REUBICAR" && reubicarCount > 0) {
    complementarias.push("REUBICAR");
  }
  if (principal !== "MITIGAR" && mitigarCount > 0) {
    complementarias.push("MITIGAR");
  }
  if (
    principal !== "VIGILAR" &&
    (counts.VIGILAR > 0 || obras2026SinVisita > 0)
  ) {
    complementarias.push("VIGILAR");
  }
  if (principal !== "COMUNICAR") {
    complementarias.push("COMUNICAR");
  }

  return { principal, complementarias };
}

function buildZoneActions(
  amenaza: ThreatType,
  counts: MeasureCounts,
  obras2026SinVisita: number,
  hogaresNotificables: number,
): string[] {
  const actions: string[] = [];

  if (counts.REUBICAR > 0) {
    actions.push(
      `Priorizar reubicación VIP/VIS de ${counts.REUBICAR} predio(s) con medida REUBICAR (factorE = 0).`,
    );
  }
  if (counts.MITIGAR > 0) {
    if (amenaza === "inundacion") {
      actions.push(
        `Ejecutar mejoramiento estructural en ${counts.MITIGAR} vivienda(s) (plan mixto) y definir cantidades de canalización/limpieza de cauce en diseño.`,
      );
    } else if (amenaza === "deslizamiento") {
      actions.push(
        `Ejecutar mejoramiento estructural en ${counts.MITIGAR} vivienda(s) (plan mixto) y dimensionar metros lineales de muro y drenaje en ladera.`,
      );
    } else {
      actions.push(
        `Ejecutar mejoramiento de cerramientos en ${counts.MITIGAR} vivienda(s) (plan mixto) y dimensionar hectáreas de franja cortafuego.`,
      );
    }
  }
  if (counts.VIGILAR > 0 && obras2026SinVisita === 0) {
    actions.push(
      `Mantener vigilancia y monitoreo contra umbral de lluvia en ${counts.VIGILAR} predio(s).`,
    );
  }

  if (obras2026SinVisita > 0) {
    actions.push(
      `Inspeccionar ${obras2026SinVisita} construcciones 2026 sin visita técnica registrada.`,
    );
  }

  actions.push(
    `Activar alerta preventiva Ley 1581 hacia ${hogaresNotificables} hogares con consentimiento.`,
  );

  return actions;
}

function buildSnapshot(
  items: readonly InmueblePlanItem[],
  levelsOverride?: Map<string, RiskLevel>,
): SimulationSnapshot {
  const snap: SimulationSnapshot = {
    criticos: 0,
    altos: 0,
    moderados: 0,
    bajos: 0,
    personas_critico: 0,
    menores_5_critico: 0,
    adultos_mayores_critico: 0,
    discapacidad_critico: 0,
  };

  for (const item of items) {
    const nivel = levelsOverride?.get(item.idInmueble) ?? item.nivelRiesgo;
    if (nivel === "CRITICO") {
      snap.criticos += 1;
      snap.personas_critico += item.numPersonas;
      snap.menores_5_critico += item.menores5;
      snap.adultos_mayores_critico += item.adultosMayores;
      snap.discapacidad_critico += item.personasDiscapacidad;
    } else if (nivel === "ALTO") {
      snap.altos += 1;
    } else if (nivel === "MODERADO") {
      snap.moderados += 1;
    } else {
      snap.bajos += 1;
    }
  }

  return snap;
}

interface CriticalExitStats {
  inmuebles: number;
  personas: number;
  menores5: number;
  adultosMayores: number;
  discapacidad: number;
}

/**
 * Compara cada inmueble antes vs. después y suma únicamente los predios
 * que salen de CRITICO, aunque otros inmuebles entren a CRITICO.
 */
function countExitingCritical(
  items: readonly InmueblePlanItem[],
  afterLevels: ReadonlyMap<string, RiskLevel>,
): CriticalExitStats {
  const stats: CriticalExitStats = {
    inmuebles: 0,
    personas: 0,
    menores5: 0,
    adultosMayores: 0,
    discapacidad: 0,
  };

  for (const item of items) {
    const afterNivel = afterLevels.get(item.idInmueble) ?? item.nivelRiesgo;
    if (item.nivelRiesgo === "CRITICO" && afterNivel !== "CRITICO") {
      stats.inmuebles += 1;
      stats.personas += item.numPersonas;
      stats.menores5 += item.menores5;
      stats.adultosMayores += item.adultosMayores;
      stats.discapacidad += item.personasDiscapacidad;
    }
  }

  return stats;
}

export function buildZonePreventionPlans(
  inmuebles: readonly InmueblePlanItem[],
  zonas: readonly ZonaCatalogItem[],
  hogares: readonly HogarPlanItem[],
  costos: readonly CostoReferenciaItem[],
): ZonePreventionPlan[] {
  const costoReubicarViv = resolveUnitCost(
    costos,
    "reubicacion",
    DEFAULT_COSTO_REUBICACION_VIV,
  );
  const costoMejoramientoViv = resolveUnitCost(
    costos,
    "mejoramiento",
    DEFAULT_COSTO_MEJORAMIENTO_VIV,
  );
  const costoVisita = resolveUnitCost(
    costos,
    "visita",
    DEFAULT_COSTO_VISITA_TECNICA,
  );

  const hogaresByInmueble = new Map<string, HogarPlanItem[]>();
  for (const h of hogares) {
    const list = hogaresByInmueble.get(h.idInmueble) ?? [];
    list.push(h);
    hogaresByInmueble.set(h.idInmueble, list);
  }

  const inmueblesByZona = new Map<string, InmueblePlanItem[]>();
  for (const inm of inmuebles) {
    const list = inmueblesByZona.get(inm.idZona) ?? [];
    list.push(inm);
    inmueblesByZona.set(inm.idZona, list);
  }

  const rawPlans = zonas.map((zona) => {
    const items = inmueblesByZona.get(zona.idZona) ?? [];
    const measureCounts = countZoneMeasures(items);
    const { principal, complementarias } = selectZonePrimaryMeasure(
      items,
      measureCounts,
    );
    const snapAntes = buildSnapshot(items);

    const afterLevels = new Map<string, RiskLevel>();
    for (const item of items) {
      const targetMeasure =
        resolveAppliedMeasureForItem(item, "plan_completo") ??
        item.medidaRecomendada;
      afterLevels.set(
        item.idInmueble,
        applyResidualMeasure(item, targetMeasure).nivel,
      );
    }
    const snapDespues = buildSnapshot(items, afterLevels);
    const zoneExits = countExitingCritical(items, afterLevels);

    const obras2026SinVisita = items.filter(
      (i) => i.anioConstruccionAprox === 2026 && i.sinVisitaTecnica,
    ).length;

    let hogaresTotal = 0;
    let hogaresAceptaNotif = 0;
    for (const item of items) {
      const hs = hogaresByInmueble.get(item.idInmueble) ?? [];
      hogaresTotal += hs.length;
      hogaresAceptaNotif += hs.filter((h) => h.aceptaNotificaciones).length;
    }

    const structuralItemsCount =
      measureCounts.REUBICAR + measureCounts.MITIGAR;
    const costoFase48hCop = obras2026SinVisita * costoVisita;
    const costoFaseEstructuralCop =
      measureCounts.REUBICAR * costoReubicarViv +
      measureCounts.MITIGAR * costoMejoramientoViv;
    const costoPlanRecomendadoCop = costoFaseEstructuralCop + costoFase48hCop;

    const costoMitigarCop =
      structuralItemsCount * costoMejoramientoViv + costoFase48hCop;
    const costoReubicarCop = structuralItemsCount * costoReubicarViv;

    const avgPuntaje =
      items.length > 0
        ? Math.round(
            (items.reduce((acc, i) => acc + i.puntajeRiesgo, 0) /
              items.length) *
              10,
          ) / 10
        : 0;

    const priorityScore = Math.round(
      snapAntes.criticos * 12 +
        (snapAntes.menores_5_critico +
          snapAntes.adultos_mayores_critico +
          snapAntes.discapacidad_critico) *
          4 +
        avgPuntaje,
    );

    const porqueExplicable: string[] = [
      `${snapAntes.criticos} inmuebles CRITICO y ${snapAntes.altos} ALTO de ${items.length} predios evaluados.`,
      `Plan mixto por predio: ${measureCounts.REUBICAR} REUBICAR, ${measureCounts.MITIGAR} MITIGAR, ${measureCounts.VIGILAR} VIGILAR, ${measureCounts.COMUNICAR} COMUNICAR.`,
      `Población vulnerable en crítico: ${snapAntes.menores_5_critico} menores_5, ${snapAntes.adultos_mayores_critico} adultos_mayores, ${snapAntes.discapacidad_critico} discapacidad.`,
    ];
    if (obras2026SinVisita > 0) {
      porqueExplicable.push(
        `${obras2026SinVisita} construcciones 2026 sin visita técnica requieren control inmediato.`,
      );
    }

    const barrios =
      zona.barrios.length > 0
        ? zona.barrios
        : Array.from(new Set(items.map((i) => i.barrio))).sort();

    return {
      id_zona: zona.idZona,
      nombre_zona: zona.nombreZona,
      localidad: zona.localidad,
      barrios,
      orden_intervencion: 0,
      priority_score: priorityScore,
      tipo_amenaza: zona.tipoAmenaza as ThreatType,
      medida_principal: principal,
      medidas_complementarias: complementarias,
      intervenciones_por_medida: measureCounts,
      porque_explicable: porqueExplicable,
      acciones_concretas: buildZoneActions(
        zona.tipoAmenaza as ThreatType,
        measureCounts,
        obras2026SinVisita,
        hogaresAceptaNotif,
      ),
      inmuebles_total: items.length,
      inmuebles_altos_antes: snapAntes.altos,
      inmuebles_moderados_antes: snapAntes.moderados,
      inmuebles_bajos_antes: snapAntes.bajos,
      inmuebles_criticos_antes: snapAntes.criticos,
      inmuebles_criticos_despues: snapDespues.criticos,
      inmuebles_criticos_mitigados: zoneExits.inmuebles,
      personas_total: items.reduce((acc, i) => acc + i.numPersonas, 0),
      personas_critico_antes: snapAntes.personas_critico,
      menores_5_critico_antes: snapAntes.menores_5_critico,
      menores_5_critico_despues: snapDespues.menores_5_critico,
      adultos_mayores_critico_antes: snapAntes.adultos_mayores_critico,
      adultos_mayores_critico_despues: snapDespues.adultos_mayores_critico,
      discapacidad_critico_antes: snapAntes.discapacidad_critico,
      discapacidad_critico_despues: snapDespues.discapacidad_critico,
      obras_2026_sin_visita: obras2026SinVisita,
      hogares_total: hogaresTotal,
      hogares_acepta_notificaciones: hogaresAceptaNotif,
      costo_mitigar_cop: costoMitigarCop,
      costo_reubicar_cop: costoReubicarCop,
      costo_fase_48h_cop: costoFase48hCop,
      costo_fase_estructural_cop: costoFaseEstructuralCop,
      costo_plan_recomendado_cop: costoPlanRecomendadoCop,
      supuestos_costeo: [...COSTING_ASSUMPTIONS],
      umbral_lluvia_mm_h: zona.umbralLluviaMmH,
      _avgPuntaje: avgPuntaje,
    };
  });

  rawPlans.sort((a, b) => {
    if (b.inmuebles_criticos_antes !== a.inmuebles_criticos_antes) {
      return b.inmuebles_criticos_antes - a.inmuebles_criticos_antes;
    }
    const vulnA =
      a.menores_5_critico_antes +
      a.adultos_mayores_critico_antes +
      a.discapacidad_critico_antes;
    const vulnB =
      b.menores_5_critico_antes +
      b.adultos_mayores_critico_antes +
      b.discapacidad_critico_antes;
    if (vulnB !== vulnA) return vulnB - vulnA;
    if (b._avgPuntaje !== a._avgPuntaje) return b._avgPuntaje - a._avgPuntaje;
    return a.id_zona.localeCompare(b.id_zona);
  });

  return rawPlans.map(({ _avgPuntaje: _ignored, ...plan }, index) => ({
    ...plan,
    orden_intervencion: index + 1,
  }));
}

export function simulateMitigationPlan(
  inmuebles: readonly InmueblePlanItem[],
  zones: readonly ZonePreventionPlan[],
  modo: SimulationMode,
  zonasSeleccionadas: readonly string[],
): MitigationSimulationResult {
  const knownZoneIds = new Set(zones.map((z) => z.id_zona));
  const activeZones =
    modo === "zonas_seleccionadas"
      ? Array.from(new Set(zonasSeleccionadas)).filter((id) =>
          knownZoneIds.has(id),
        )
      : zones.map((z) => z.id_zona);

  const activeSet = new Set(activeZones);

  const antes = buildSnapshot(inmuebles);
  const afterLevels = new Map<string, RiskLevel>();
  const desgloseIntervenciones = emptyMeasureCounts();

  for (const item of inmuebles) {
    if (!activeSet.has(item.idZona)) {
      afterLevels.set(item.idInmueble, item.nivelRiesgo);
      continue;
    }

    const applied = resolveAppliedMeasureForItem(item, modo);
    if (!applied) {
      afterLevels.set(item.idInmueble, item.nivelRiesgo);
      continue;
    }

    desgloseIntervenciones[applied] += 1;
    afterLevels.set(item.idInmueble, applyResidualMeasure(item, applied).nivel);
  }

  const despues = buildSnapshot(inmuebles, afterLevels);
  const exitStats = countExitingCritical(inmuebles, afterLevels);
  const selectedZones = zones.filter((z) => activeSet.has(z.id_zona));

  const costoFase48hCop =
    modo === "fase_estructural"
      ? 0
      : selectedZones.reduce((acc, z) => acc + z.costo_fase_48h_cop, 0);
  const costoFaseEstructuralCop =
    modo === "fase_48h"
      ? 0
      : selectedZones.reduce((acc, z) => acc + z.costo_fase_estructural_cop, 0);
  const costoTotalPlanCop = costoFase48hCop + costoFaseEstructuralCop;

  const costoMitigarAltCop =
    modo === "fase_48h"
      ? costoFase48hCop
      : selectedZones.reduce((acc, z) => acc + z.costo_mitigar_cop, 0);
  const costoReubicarAltCop =
    modo === "fase_48h"
      ? 0
      : selectedZones.reduce((acc, z) => acc + z.costo_reubicar_cop, 0);

  return {
    modo,
    zonas_activas: activeZones,
    antes,
    despues,
    desglose_intervenciones: desgloseIntervenciones,
    inmuebles_criticos_bajan_nivel: exitStats.inmuebles,
    personas_salen_de_critico: exitStats.personas,
    menores_5_protegidos: exitStats.menores5,
    adultos_mayores_protegidos: exitStats.adultosMayores,
    discapacidad_protegidos: exitStats.discapacidad,
    costo_total_plan_cop: costoTotalPlanCop,
    costo_fase_48h_cop: costoFase48hCop,
    costo_fase_estructural_cop: costoFaseEstructuralCop,
    costo_mitigar_alternativo_cop: costoMitigarAltCop,
    costo_reubicar_alternativo_cop: costoReubicarAltCop,
    supuestos_costeo: [...COSTING_ASSUMPTIONS],
    limitaciones: [...COSTING_LIMITATIONS],
  };
}
