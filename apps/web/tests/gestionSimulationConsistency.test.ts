import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, isAuthError } from "../src/lib/api.ts";
import {
  applySimulationToInmuebles,
  computeLocalSimulationResult,
  deriveBaselineKpisFromInmuebles,
  fetchZonesPreventionPlan,
  simulatePreventionPlan,
  VERIFIED_14_ZONE_PLANS,
} from "../src/features/gestion/planApi.ts";
import {
  downloadOfficialPrioritizationCsv,
  FALLBACK_INMUEBLES_SAMPLE,
  fetchAllMapInmuebles,
  fetchPrioritizedInmuebles,
  type InmueblePriorizadoDto,
} from "../src/features/gestion/types.ts";

function buildMixedZoneFixtures(): InmueblePriorizadoDto[] {
  const crit: InmueblePriorizadoDto = {
    ...FALLBACK_INMUEBLES_SAMPLE[0],
    id_inmueble: "INM-CRIT-90",
    id_zona: "ZD-02",
    puntaje_riesgo: 90,
    nivel_riesgo: "CRITICO",
    medida_recomendada: "REUBICAR",
    anio_construccion_aprox: 2018,
    construccion_nueva_2026: false,
    sin_visita_tecnica: false,
    num_personas: 5,
    menores_5: 2,
    adultos_mayores: 1,
    personas_discapacidad: 0,
  };
  const alt: InmueblePriorizadoDto = {
    ...FALLBACK_INMUEBLES_SAMPLE[2],
    id_inmueble: "INM-ALT-75",
    id_zona: "ZD-02",
    score_amenaza: 0.9,
    vuln_fisica: 0.78,
    vuln_social: 0.78,
    exposicion_factor: 1.07,
    puntaje_riesgo: 75,
    nivel_riesgo: "ALTO",
    medida_recomendada: "MITIGAR",
    anio_construccion_aprox: 2020,
    construccion_nueva_2026: false,
    sin_visita_tecnica: false,
    num_personas: 4,
    menores_5: 1,
    adultos_mayores: 0,
    personas_discapacidad: 0,
  };
  return [crit, alt];
}

test("Simulador frontend aplica intervenciones por predio, respeta planes mixtos y separa costos 48h vs estructural", () => {
  const items = buildMixedZoneFixtures();
  const zones = VERIFIED_14_ZONE_PLANS.filter((z) => z.id_zona === "ZD-02");

  const fullSim = computeLocalSimulationResult(items, zones, "plan_completo", []);
  assert.equal(fullSim.antes.criticos, 1);
  assert.equal(fullSim.antes.altos, 1);
  assert.equal(fullSim.costo_fase_48h_cop, 0);
  assert.equal(fullSim.costo_fase_estructural_cop, 163_000_000);
  assert.equal(fullSim.costo_total_plan_cop, 163_000_000);
  assert.deepEqual(fullSim.desglose_intervenciones, {
    REUBICAR: 1,
    MITIGAR: 1,
    VIGILAR: 0,
    COMUNICAR: 0,
  });

  const simMap = applySimulationToInmuebles(items, "plan_completo", new Set(["ZD-02"]), zones);
  const simCrit = simMap.find((i) => i.id_inmueble === "INM-CRIT-90")!;
  const simAlt = simMap.find((i) => i.id_inmueble === "INM-ALT-75")!;
  assert.equal(simCrit.exposicion_factor, 0);
  assert.ok(simAlt.exposicion_factor > 0, "MITIGAR no debe recibir factorE=0 aunque la zona sea REUBICAR");
  assert.ok(simAlt.puntaje_riesgo > 0);

  // Coincidencia exacta mapa vs resumen de simulación
  const mapCounts = deriveBaselineKpisFromInmuebles(simMap);
  assert.equal(mapCounts.por_nivel.CRITICO.inmuebles, fullSim.despues.criticos);
  assert.equal(mapCounts.por_nivel.ALTO.inmuebles, fullSim.despues.altos);
  assert.equal(mapCounts.por_nivel.MODERADO.inmuebles, fullSim.despues.moderados);
  assert.equal(mapCounts.por_nivel.BAJO.inmuebles, fullSim.despues.bajos);

  // Fase 48h nunca conserva el costo estructural ni aplica REUBICAR
  const sim48h = computeLocalSimulationResult(items, zones, "fase_48h", []);
  assert.equal(sim48h.costo_total_plan_cop, 0);
  assert.equal(sim48h.costo_fase_48h_cop, 0);
  assert.equal(sim48h.costo_fase_estructural_cop, 0);
  assert.equal(sim48h.desglose_intervenciones?.REUBICAR, 0);
});

test("Dataset vacio en frontend produce KPIs y simulacion en cero sin linea base ficticia de 910", () => {
  const kpis = deriveBaselineKpisFromInmuebles([]);
  assert.equal(kpis.total_inmuebles, 0);
  assert.equal(kpis.total_personas, 0);
  assert.equal(kpis.por_nivel.CRITICO.inmuebles, 0);

  const sim = computeLocalSimulationResult([], [], "plan_completo", []);
  assert.deepEqual(sim.zonas_activas, []);
  assert.equal(sim.antes.criticos, 0);
  assert.equal(sim.antes.bajos, 0);
  assert.equal(sim.despues.bajos, 0);
  assert.equal(sim.costo_total_plan_cop, 0);
});

test("deriveBaselineKpisFromInmuebles refleja cambios de PostgreSQL tras visita en campo", () => {
  const items = buildMixedZoneFixtures();
  const before = deriveBaselineKpisFromInmuebles(items);
  assert.equal(before.por_nivel.CRITICO.inmuebles, 1);
  assert.equal(before.por_nivel.CRITICO.personas_vulnerables, items[0].personas_vulnerables);
  assert.equal('menores_5' in before.por_nivel.CRITICO, false);

  const afterVisit: InmueblePriorizadoDto[] = [
    { ...items[0], puntaje_riesgo: 55, nivel_riesgo: "MODERADO" },
    items[1],
  ];
  const after = deriveBaselineKpisFromInmuebles(afterVisit);
  assert.equal(after.por_nivel.CRITICO.inmuebles, 0);
  assert.equal(after.por_nivel.CRITICO.personas_vulnerables, 0);
  assert.equal(after.por_nivel.MODERADO.inmuebles, 1);
});

test("Errores 401/403 nunca se convierten en fallback ni descargan CSV parcial como oficial", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "No autorizado" }, { status: 403 }),
  );

  await assert.rejects(fetchAllMapInmuebles(), (err) => isAuthError(err) && (err as ApiError).status === 403);
  await assert.rejects(fetchPrioritizedInmuebles({}), (err) => isAuthError(err));
  await assert.rejects(fetchZonesPreventionPlan(), (err) => isAuthError(err));
  await assert.rejects(
    simulatePreventionPlan(VERIFIED_14_ZONE_PLANS, "plan_completo", [], []),
    (err) => isAuthError(err),
  );
  await assert.rejects(
    downloadOfficialPrioritizationCsv(),
    (err) => isAuthError(err) && (err as ApiError).status === 403,
  );
});
