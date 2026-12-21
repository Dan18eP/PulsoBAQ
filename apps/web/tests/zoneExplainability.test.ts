import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasForbiddenPiiKeys,
  VERIFIED_PUBLIC_ZONES,
} from "../src/features/consulta/verifiedPublicData.ts";
import {
  buildZoneExplainability,
  VERIFIED_PUBLIC_VULNERABLES_CRITICOS,
} from "../src/features/consulta/zoneExplainability.ts";

test("buildZoneExplainability genera métricas válidas y 0 PII por Ley 1581", () => {
  assert.equal(VERIFIED_PUBLIC_VULNERABLES_CRITICOS, 160);

  for (const zone of VERIFIED_PUBLIC_ZONES) {
    const exp = buildZoneExplainability(zone);
    assert.equal(exp.id_zona, zone.id_zona);
    assert.ok(exp.indice_riesgo >= 0 && exp.indice_riesgo <= 100);
    assert.ok(exp.amenaza_pct >= 0 && exp.amenaza_pct <= 100);
    assert.ok(exp.vuln_fisica_pct >= 0 && exp.vuln_fisica_pct <= 100);
    assert.ok(exp.vuln_social_pct >= 0 && exp.vuln_social_pct <= 100);
    assert.equal(exp.detalles_ley1523.length, 3);
    assert.equal(hasForbiddenPiiKeys(exp), false);
  }
});
