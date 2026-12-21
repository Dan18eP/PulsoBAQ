import assert from "node:assert/strict";
import { test } from "node:test";
import { buildThreatSimulationScene } from "../src/components/map/threatSimulationEngine.ts";
import {
  DEFAULT_TERRAIN_EXAGGERATION,
  resolveTerrainSpec,
  TERRAIN_DEM_SOURCE,
  TERRAIN_SOURCE_ID,
} from "../src/components/map/styles.ts";
import { hasForbiddenPiiKeys } from "../src/features/consulta/verifiedPublicData.ts";
import { VERIFIED_ZONAS_GEOJSON } from "../src/features/consulta/verifiedZonasGeoJson.ts";

test("TERRAIN_DEM_SOURCE y resolveTerrainSpec configuran terreno-mapzen en 2.5D y null en 2D/offline", () => {
  assert.equal(TERRAIN_SOURCE_ID, "terreno-mapzen");
  assert.equal(TERRAIN_DEM_SOURCE.type, "raster-dem");
  assert.equal(TERRAIN_DEM_SOURCE.encoding, "terrarium");
  assert.equal(TERRAIN_DEM_SOURCE.maxzoom, 15);
  assert.equal(DEFAULT_TERRAIN_EXAGGERATION, 2.5);

  assert.deepEqual(
    resolveTerrainSpec({
      viewDimension: "2.5d",
      showTerrain: true,
      isOfflineFallback: false,
    }),
    { source: "terreno-mapzen", exaggeration: 2.5 },
  );

  assert.equal(
    resolveTerrainSpec({
      viewDimension: "2d",
      showTerrain: true,
      isOfflineFallback: false,
    }),
    null,
  );

  assert.equal(
    resolveTerrainSpec({
      viewDimension: "2.5d",
      showTerrain: true,
      isOfflineFallback: true,
    }),
    null,
  );
});

test("buildThreatSimulationScene genera afectación graduada sobre viviendas, agua, fuego en cubiertas y baches/grietas sin PII", () => {
  const scene = buildThreatSimulationScene(VERIFIED_ZONAS_GEOJSON, "critico");

  assert.ok(scene.affectedBuildings.features.length > 100);
  const intensities = scene.affectedBuildings.features.map((f) => f.properties.intensidad);
  const minI = Math.min(...intensities);
  const maxI = Math.max(...intensities);
  assert.ok(minI >= 0.18 && maxI <= 1 && minI < maxI);

  // Inundación: agua + ondas
  assert.ok(scene.floodPolygons.features.length > 0);
  assert.ok(scene.floodRipples.features.length > 0);

  // Incendio: fuego posicionado sobre cubierta de viviendas (base_m > 0)
  assert.ok(scene.fireVolumes.features.length > 0);
  assert.ok(scene.fireVolumes.features.every((f) => f.properties.base_m >= 3));

  // Deslizamiento: baches y grietas en la tierra
  assert.ok(scene.landslidePits.features.length > 0);
  assert.ok(scene.landslideCracks.features.length > 0);

  // Cumplimiento Ley 1581: cero PII en propiedades simuladas
  assert.equal(hasForbiddenPiiKeys(scene.affectedBuildings.features.slice(0, 10)), false);
});
