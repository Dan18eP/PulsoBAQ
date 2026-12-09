import type {
  FactorExplicativo,
  InmuebleRiskAssessment,
  InmuebleRiskInput,
  OfficialMeasure,
  RankedInmuebleItem,
  RiskLevel,
} from "./types.js";

export const W1_FISICA = 0.55;
export const W2_SOCIAL = 0.45;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Calcula el sub-índice de Amenaza en [0, 1] usando nivel_amenaza,
 * distancia/pendiente específica de la amenaza y eventos previos.
 */
export function computeThreatIndex(input: InmuebleRiskInput): number {
  const nivel = normalizeText(input.nivelAmenaza);
  let base = 0.42;
  if (nivel === "alta") base = 0.82;
  else if (nivel === "media") base = 0.56;
  else if (nivel === "baja") base = 0.28;

  const amenaza = normalizeText(input.tipoAmenaza);
  let spatialBoost = 0;

  if (amenaza === "inundacion" && input.distanciaCauceM != null) {
    if (input.distanciaCauceM <= 25) spatialBoost += 0.14;
    else if (input.distanciaCauceM <= 60) spatialBoost += 0.08;
    else if (input.distanciaCauceM <= 120) spatialBoost += 0.03;
  } else if (amenaza === "deslizamiento" && input.pendienteTerrenoPct != null) {
    if (input.pendienteTerrenoPct >= 30) spatialBoost += 0.14;
    else if (input.pendienteTerrenoPct >= 18) spatialBoost += 0.08;
    else if (input.pendienteTerrenoPct >= 10) spatialBoost += 0.03;
  } else if (
    amenaza === "incendio_forestal" &&
    input.distanciaVegetacionM != null
  ) {
    if (input.distanciaVegetacionM <= 30) spatialBoost += 0.14;
    else if (input.distanciaVegetacionM <= 80) spatialBoost += 0.08;
    else if (input.distanciaVegetacionM <= 150) spatialBoost += 0.03;
  }

  const eventBoost = Math.min(0.12, Math.max(0, input.eventosPrevios) * 0.04);
  return round2(clamp(base + spatialBoost + eventBoost, 0.05, 1.0));
}

/**
 * Calcula la Vulnerabilidad Física en [0, 1] a partir de material,
 * estado estructural, ocupación y obras de protección.
 */
export function computePhysicalVulnerability(input: InmuebleRiskInput): number {
  const material = normalizeText(input.materialPredominante);
  let materialScore = 0.35;
  if (
    material.includes("recuperad") ||
    material.includes("desecho") ||
    material.includes("zinc") ||
    material.includes("plastico")
  ) {
    materialScore = 0.88;
  } else if (material.includes("bahareque") || material.includes("madera")) {
    materialScore = 0.72;
  } else if (material.includes("adobe") || material.includes("tapia")) {
    materialScore = 0.62;
  } else if (
    material.includes("ladrillo") ||
    material.includes("bloque") ||
    material.includes("concreto")
  ) {
    materialScore = 0.28;
  }

  const estado = normalizeText(input.estadoEstructural);
  let estadoScore = 0.45;
  if (estado === "malo") estadoScore = 0.92;
  else if (estado === "regular") estadoScore = 0.56;
  else if (estado === "bueno") estadoScore = 0.22;

  const ocupacion = normalizeText(input.tipoOcupacion);
  const ocupacionBoost = ocupacion === "informal" ? 0.12 : 0;

  const amenaza = normalizeText(input.tipoAmenaza);
  let infraBoost = 0;
  if (!input.tieneAlcantarillado) {
    infraBoost += amenaza === "inundacion" ? 0.12 : 0.05;
  }
  if (amenaza === "deslizamiento" && input.tieneMuroContencion === false) {
    infraBoost += 0.12;
  }

  const base = 0.48 * materialScore + 0.52 * estadoScore;
  return round2(clamp(base + ocupacionBoost + infraBoost, 0.05, 1.0));
}

/**
 * Calcula la Vulnerabilidad Social en [0, 1] ponderando menores de 5 años,
 * adultos mayores, personas con discapacidad y tenencia/ocupación informal.
 */
export function computeSocialVulnerability(input: InmuebleRiskInput): number {
  const totalPersonas = Math.max(1, input.numPersonas);
  const menores = Math.max(0, input.menores5);
  const mayores = Math.max(0, input.adultosMayores);
  const discapacidad = Math.max(0, input.personasDiscapacidad);

  const vulnerableRatio = clamp(
    (menores * 1.15 + mayores * 1.15 + discapacidad * 1.35) / totalPersonas,
    0,
    1.2,
  );

  let score = 0.25 + vulnerableRatio * 0.48;
  if (menores > 0) score += 0.06;
  if (mayores > 0) score += 0.06;
  if (discapacidad > 0) score += 0.09;
  if (normalizeText(input.tipoOcupacion) === "informal") score += 0.1;

  return round2(clamp(score, 0.1, 1.0));
}

/**
 * Calcula el factor de Exposición en [0.60, 1.35] (o 0.0 si el predio es reubicado).
 */
export function computeExposureFactor(input: InmuebleRiskInput): number {
  if (input.reubicado) return 0.0;

  const personas = Math.max(0, input.numPersonas);
  const hogares = Math.max(1, input.numHogares);

  let factor = 0.72 + Math.min(0.32, personas * 0.05) + Math.min(0.16, (hogares - 1) * 0.08);
  if (input.anioConstruccionAprox === 2026 && input.sinVisitaTecnica) {
    factor += 0.15;
  }

  return round2(clamp(factor, 0.6, 1.35));
}

/**
 * Clasifica el puntaje 0-100 en los 4 niveles oficiales de riesgo.
 */
export function classifyRiskLevel(puntaje: number): RiskLevel {
  if (puntaje >= 85) return "CRITICO";
  if (puntaje >= 70) return "ALTO";
  if (puntaje >= 40) return "MODERADO";
  return "BAJO";
}

/**
 * Árbol de decisión transparente para asignar la medida oficial recomendada.
 */
export function assignMeasure(
  input: InmuebleRiskInput,
  puntaje: number,
): OfficialMeasure {
  const nivelAmenaza = normalizeText(input.nivelAmenaza);
  const ocupacion = normalizeText(input.tipoOcupacion);
  const estado = normalizeText(input.estadoEstructural);

  const extremePhysicalCondition =
    estado === "malo" ||
    (input.distanciaCauceM != null && input.distanciaCauceM <= 25) ||
    (input.pendienteTerrenoPct != null && input.pendienteTerrenoPct >= 30);

  if (
    puntaje >= 85 &&
    nivelAmenaza === "alta" &&
    ocupacion === "informal" &&
    extremePhysicalCondition
  ) {
    return "REUBICAR";
  }

  if (puntaje >= 70) {
    return "MITIGAR";
  }

  if (
    (input.anioConstruccionAprox === 2026 && input.sinVisitaTecnica) ||
    puntaje >= 50
  ) {
    return "VIGILAR";
  }

  return "COMUNICAR";
}

/**
 * Construye la lista explicable de factores que elevaron el puntaje del predio.
 */
export function buildExplanatoryFactors(
  input: InmuebleRiskInput,
): FactorExplicativo[] {
  const candidates: Array<FactorExplicativo & { weight: number }> = [];
  const amenaza = normalizeText(input.tipoAmenaza);
  const nivelAmenaza = normalizeText(input.nivelAmenaza);
  const material = normalizeText(input.materialPredominante);
  const estado = normalizeText(input.estadoEstructural);

  if (nivelAmenaza === "alta") {
    candidates.push({
      factor: "nivel_amenaza alto en zona",
      componente: "amenaza",
      impacto: "+22 pts",
      weight: 22,
    });
  } else if (nivelAmenaza === "media") {
    candidates.push({
      factor: "nivel_amenaza medio en zona",
      componente: "amenaza",
      impacto: "+12 pts",
      weight: 12,
    });
  }

  if (amenaza === "inundacion" && input.distanciaCauceM != null && input.distanciaCauceM <= 25) {
    candidates.push({
      factor: `distancia_cauce_m <= 25 m (${input.distanciaCauceM} m)`,
      componente: "amenaza",
      impacto: "+18 pts",
      weight: 18,
    });
  } else if (amenaza === "inundacion" && input.distanciaCauceM != null && input.distanciaCauceM <= 60) {
    candidates.push({
      factor: `cercania a cauce (${input.distanciaCauceM} m)`,
      componente: "amenaza",
      impacto: "+10 pts",
      weight: 10,
    });
  }

  if (amenaza === "deslizamiento" && input.pendienteTerrenoPct != null && input.pendienteTerrenoPct >= 30) {
    candidates.push({
      factor: `pendiente_terreno_pct >= 30% (${input.pendienteTerrenoPct}%)`,
      componente: "amenaza",
      impacto: "+18 pts",
      weight: 18,
    });
  } else if (amenaza === "deslizamiento" && input.pendienteTerrenoPct != null && input.pendienteTerrenoPct >= 18) {
    candidates.push({
      factor: `pendiente pronunciada (${input.pendienteTerrenoPct}%)`,
      componente: "amenaza",
      impacto: "+10 pts",
      weight: 10,
    });
  }

  if (amenaza === "incendio_forestal" && input.distanciaVegetacionM != null && input.distanciaVegetacionM <= 30) {
    candidates.push({
      factor: `distancia_vegetacion_m <= 30 m (${input.distanciaVegetacionM} m)`,
      componente: "amenaza",
      impacto: "+18 pts",
      weight: 18,
    });
  }

  if (input.eventosPrevios > 0) {
    const pts = Math.min(14, input.eventosPrevios * 5);
    candidates.push({
      factor: `${input.eventosPrevios} eventos_previos registrados`,
      componente: "amenaza",
      impacto: `+${pts} pts`,
      weight: pts,
    });
  }

  if (
    material.includes("recuperad") ||
    material.includes("bahareque") ||
    material.includes("madera")
  ) {
    candidates.push({
      factor: `material_predominante vulnerable (${input.materialPredominante})`,
      componente: "vuln_fisica",
      impacto: "+16 pts",
      weight: 16,
    });
  }

  if (estado === "malo") {
    candidates.push({
      factor: "estado_estructural Malo",
      componente: "vuln_fisica",
      impacto: "+18 pts",
      weight: 18,
    });
  } else if (estado === "regular") {
    candidates.push({
      factor: "estado_estructural Regular",
      componente: "vuln_fisica",
      impacto: "+8 pts",
      weight: 8,
    });
  }

  if (!input.tieneAlcantarillado) {
    candidates.push({
      factor: "sin_alcantarillado",
      componente: "vuln_fisica",
      impacto: amenaza === "inundacion" ? "+12 pts" : "+6 pts",
      weight: amenaza === "inundacion" ? 12 : 6,
    });
  }

  if (amenaza === "deslizamiento" && input.tieneMuroContencion === false) {
    candidates.push({
      factor: "sin_muro_contencion en ladera",
      componente: "vuln_fisica",
      impacto: "+14 pts",
      weight: 14,
    });
  }

  if (normalizeText(input.tipoOcupacion) === "informal") {
    candidates.push({
      factor: "ocupacion Informal",
      componente: "vuln_fisica",
      impacto: "+10 pts",
      weight: 10,
    });
  }

  if (input.menores5 > 0) {
    const pts = Math.min(18, 8 + input.menores5 * 4);
    candidates.push({
      factor: `${input.menores5} menores_5 en el hogar`,
      componente: "vuln_social",
      impacto: `+${pts} pts`,
      weight: pts,
    });
  }

  if (input.adultosMayores > 0) {
    const pts = Math.min(18, 8 + input.adultosMayores * 4);
    candidates.push({
      factor: `${input.adultosMayores} adultos_mayores en el hogar`,
      componente: "vuln_social",
      impacto: `+${pts} pts`,
      weight: pts,
    });
  }

  if (input.personasDiscapacidad > 0) {
    const pts = Math.min(20, 10 + input.personasDiscapacidad * 5);
    candidates.push({
      factor: `${input.personasDiscapacidad} personas_discapacidad`,
      componente: "vuln_social",
      impacto: `+${pts} pts`,
      weight: pts,
    });
  }

  if (input.anioConstruccionAprox === 2026 && input.sinVisitaTecnica) {
    candidates.push({
      factor: "construccion_2026 sin visita tecnica",
      componente: "exposicion",
      impacto: "+11 pts",
      weight: 11,
    });
  }

  candidates.sort((a, b) => b.weight - a.weight);
  return candidates.map(({ factor, componente, impacto }) => ({
    factor,
    componente,
    impacto,
  }));
}

/**
 * Ejecuta la evaluación multiplicativa completa Ley 1523 para un inmueble.
 */
export function assessInmuebleRisk(
  input: InmuebleRiskInput,
): InmuebleRiskAssessment {
  const scoreAmenaza = computeThreatIndex(input);
  const vulnFisica = computePhysicalVulnerability(input);
  const vulnSocial = computeSocialVulnerability(input);
  const exposicionFactor = computeExposureFactor(input);

  const riesgoBruto =
    scoreAmenaza *
    (W1_FISICA * vulnFisica + W2_SOCIAL * vulnSocial) *
    exposicionFactor;

  const puntajeRiesgo = clamp(Math.round(riesgoBruto * 100), 0, 100);
  const nivelRiesgo = classifyRiskLevel(puntajeRiesgo);
  const medidaRecomendada = assignMeasure(input, puntajeRiesgo);
  const factoresExplicativos = buildExplanatoryFactors(input);

  return {
    scoreAmenaza,
    vulnFisica,
    vulnSocial,
    exposicionFactor,
    puntajeRiesgo,
    nivelRiesgo,
    medidaRecomendada,
    factoresExplicativos,
  };
}

/**
 * Ordena inmuebles de mayor a menor riesgo de forma determinista y asigna
 * `posicion_priorizacion` desde 1 hasta N.
 */
export function rankInmueblesByRisk<
  T extends {
    idInmueble: string;
    puntajeRiesgo: number;
    menores5: number;
    adultosMayores: number;
    personasDiscapacidad: number;
  },
>(items: readonly T[]): Array<RankedInmuebleItem<T>> {
  const decorated = items.map((item) => ({
    item,
    puntajeRiesgo: item.puntajeRiesgo,
    vulnerableCount:
      Math.max(0, item.menores5) +
      Math.max(0, item.adultosMayores) +
      Math.max(0, item.personasDiscapacidad),
    idInmueble: item.idInmueble,
  }));

  decorated.sort((a, b) => {
    if (b.puntajeRiesgo !== a.puntajeRiesgo) {
      return b.puntajeRiesgo - a.puntajeRiesgo;
    }
    if (b.vulnerableCount !== a.vulnerableCount) {
      return b.vulnerableCount - a.vulnerableCount;
    }
    return a.idInmueble.localeCompare(b.idInmueble);
  });

  return decorated.map((entry, idx) => ({
    ...entry,
    posicionPriorizacion: idx + 1,
  }));
}
