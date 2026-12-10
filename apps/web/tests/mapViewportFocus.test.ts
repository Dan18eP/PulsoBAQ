import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildZoneMarkerPoints,
  filterFeaturesInBounds,
  filterZonasForViewport,
  resolveFocusedZoneId,
  type ViewportBounds,
} from "../src/components/map/geoFilter.ts";
import {
  BARRANQUILLA_CITY_DETAILS_GEOJSON,
  BARRANQUILLA_VEGETATION_GEOJSON,
} from "../src/components/map/vegetationGeoJson.ts";
import { VERIFIED_ZONAS_GEOJSON } from "../src/features/consulta/verifiedZonasGeoJson.ts";

const ALTO_BONITO_BOUNDS: ViewportBounds = {
  west: -74.838,
  south: 10.97,
  east: -74.82,
  north: 10.985,
};

test("resolveFocusedZoneId y filterZonasForViewport aíslan únicamente la zona visible en foco", () => {
  const focusId = resolveFocusedZoneId(
    VERIFIED_ZONAS_GEOJSON,
    [-74.8299, 10.976],
    null,
  );
  assert.equal(focusId, "ZD-01");

  const isolated = filterZonasForViewport(
    VERIFIED_ZONAS_GEOJSON,
    ALTO_BONITO_BOUNDS,
    focusId,
    true,
  );
  assert.ok(isolated.features.length > 0);
  assert.ok(isolated.features.every((f) => f.properties.id_zona === "ZD-01"));

  const pins = buildZoneMarkerPoints(isolated);
  assert.ok(pins.features.length >= 1);
  assert.ok(pins.features.every((p) => p.properties.id_zona === "ZD-01"));
});

test("escena urbana contiene árboles multi-nivel, parques, piscinas, bancas, cercas y clínicas dentro del viewport", () => {
  const vegVisible = filterFeaturesInBounds(
    BARRANQUILLA_VEGETATION_GEOJSON,
    ALTO_BONITO_BOUNDS,
  );
  const cityVisible = filterFeaturesInBounds(
    BARRANQUILLA_CITY_DETAILS_GEOJSON,
    ALTO_BONITO_BOUNDS,
  );

  const vegLayers = new Set(vegVisible.features.map((f) => f.properties.capa));
  assert.ok(vegLayers.has("parque_base"));
  assert.ok(vegLayers.has("tronco"));
  assert.ok(vegLayers.has("copa_baja"));
  assert.ok(vegLayers.has("copa_alta"));

  const cityKinds = new Set(cityVisible.features.map((f) => f.properties.tipo));
  assert.ok(cityKinds.has("zona_comun"));
  assert.ok(cityKinds.has("piscina_agua"));
  assert.ok(cityKinds.has("banca_asiento"));
  assert.ok(cityKinds.has("cerca_linea"));
  assert.ok(cityKinds.has("cerca_poste"));
  assert.ok(cityKinds.has("clinica"));
  assert.ok(cityKinds.has("clinica_cruz"));

  // Culling descarta el resto de la ciudad fuera de Alto Bonito
  assert.ok(vegVisible.features.length < BARRANQUILLA_VEGETATION_GEOJSON.features.length);
  assert.ok(cityVisible.features.length < BARRANQUILLA_CITY_DETAILS_GEOJSON.features.length);
});
