import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildZoneMarkerPoints,
  filterFeaturesInBounds,
  filterZonasForViewport,
  resolveFocusedZoneId,
  type ViewportBounds,
} from "../src/components/map/geoFilter.ts";
import { BARRANQUILLA_VEGETATION_GEOJSON } from "../src/components/map/vegetationGeoJson.ts";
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

test("el arbolado 2.5D se recorta al viewport y conserva los parques reales", () => {
  const SURI_SALCEDO_BOUNDS: ViewportBounds = {
    west: -74.807,
    south: 10.991,
    east: -74.801,
    north: 10.997,
  };

  const vegVisible = filterFeaturesInBounds(
    BARRANQUILLA_VEGETATION_GEOJSON,
    SURI_SALCEDO_BOUNDS,
  );

  const vegLayers = new Set(vegVisible.features.map((f) => f.properties.capa));
  assert.ok(vegLayers.has("parque_base"));
  assert.ok(vegLayers.has("tronco"));
  assert.ok(vegLayers.has("copa_baja"));
  assert.ok(vegLayers.has("copa_media"));
  assert.ok(vegLayers.has("copa_alta"));
  assert.ok(
    vegVisible.features.some((f) =>
      f.properties.nombre.includes("Parque Surí Salcedo"),
    ),
  );

  // Culling descarta el arbolado del resto de la ciudad.
  assert.ok(
    vegVisible.features.length < BARRANQUILLA_VEGETATION_GEOJSON.features.length,
  );
});
