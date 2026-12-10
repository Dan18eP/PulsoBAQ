import assert from "node:assert/strict";
import test from "node:test";
import { VERIFIED_14_ZONE_PLANS } from "../src/features/gestion/planApi.ts";
import {
  buildDeterministicTop3Brief,
  buildDeterministicZoneBrief,
  createLatestBriefController,
} from "../src/features/gestion/components/qvacBriefHelpers.ts";

test("Resumen determinista refleja poblacion vulnerable residual distinta de cero sin afirmar cero ficticio", () => {
  const zoneWithResidual = {
    ...VERIFIED_14_ZONE_PLANS[0],
    inmuebles_criticos_antes: 4,
    inmuebles_criticos_despues: 1,
    inmuebles_criticos_mitigados: 3,
    personas_vulnerables_total: 14,
    personas_vulnerables_critico_antes: 14,
    personas_vulnerables_critico_despues: 4,
    k_anonimato_critico_suprimido: false,
  };

  const singleBrief = buildDeterministicZoneBrief(zoneWithResidual);
  assert.equal(singleBrief.includes("0 personas vulnerables en condición crítica"), false);
  assert.ok(singleBrief.includes("Residual en crítico después del plan: 4 personas vulnerables"));
  assert.ok(singleBrief.includes("de 4 a 1 inmuebles críticos"));

  const top3Brief = buildDeterministicTop3Brief([
    zoneWithResidual,
    ...VERIFIED_14_ZONE_PLANS.slice(1, 3).map((zone) => ({
      ...zone,
      personas_vulnerables_critico_antes: 0,
      personas_vulnerables_critico_despues: 0,
      k_anonimato_critico_suprimido: false,
    })),
  ]);
  assert.equal(top3Brief.includes("100 %"), false);
  assert.ok(top3Brief.includes("4 vulnerables residuales en crítico"));
});

test("createLatestBriefController cancela peticiones anteriores y descarta respuestas fuera de orden", () => {
  const controller = createLatestBriefController();
  const reqZoneA = controller.begin();
  assert.equal(reqZoneA.signal.aborted, false);
  assert.equal(controller.isCurrent(reqZoneA.token), true);

  const reqZoneB = controller.begin();
  // Al cambiar de zona, la petición previa de Zona A queda abortada e invalidada
  assert.equal(reqZoneA.signal.aborted, true);
  assert.equal(controller.isCurrent(reqZoneA.token), false);
  assert.equal(reqZoneB.signal.aborted, false);
  assert.equal(controller.isCurrent(reqZoneB.token), true);
});

test("Resumen determinista conserva la supresión por k-anonimato", () => {
  const zone = {
    ...VERIFIED_14_ZONE_PLANS[0],
    personas_vulnerables_critico_antes: null,
    personas_vulnerables_critico_despues: null,
    k_anonimato_critico_suprimido: true,
  };
  assert.match(buildDeterministicZoneBrief(zone), /Residual en crítico después del plan: dato suprimido/);
  assert.match(buildDeterministicTop3Brief([zone]), /residual vulnerable parcial por k-anonimato/);
});
