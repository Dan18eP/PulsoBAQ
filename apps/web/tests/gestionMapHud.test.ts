import assert from "node:assert/strict";
import test from "node:test";
import { riskMapScopeData } from "../src/components/map/RiskMapHud.tsx";
import { buildInmuebleMapGeoJson } from "../src/features/gestion/inmuebleMapGeoJson.ts";
import { FALLBACK_INMUEBLES_SAMPLE } from "../src/features/gestion/types.ts";

test("El mapa distingue población crítica de población vulnerable y conserva la huella del predio", () => {
  const base = FALLBACK_INMUEBLES_SAMPLE[0];
  const collection = buildInmuebleMapGeoJson([
    { ...base, id_inmueble: "CR-1", nivel_riesgo: "CRITICO", num_personas: 8, personas_vulnerables: 3, geometry_geojson: null },
    { ...base, id_inmueble: "CR-2", nivel_riesgo: "CRITICO", num_personas: 4, personas_vulnerables: 0 },
    { ...base, id_inmueble: "AL-1", nivel_riesgo: "ALTO", num_personas: 6, personas_vulnerables: 4 },
  ]);

  const scope = riskMapScopeData(collection);
  assert.equal(scope.critical.length, 2);
  assert.equal(scope.criticalPeople, 12);
  assert.equal(scope.vulnerablePeople, 3);
  assert.deepEqual(scope.vulnerable.map((feature) => feature.id), ["CR-1"]);

  const footprint = collection.features[0].geometry;
  assert.equal(footprint.type, "Polygon");
  if (footprint.type !== "Polygon") return;
  const [longitude, latitude] = footprint.coordinates[0][0];
  assert.ok(Math.abs(longitude - base.longitud) < 0.001);
  assert.ok(Math.abs(latitude - base.latitud) < 0.001);
});
