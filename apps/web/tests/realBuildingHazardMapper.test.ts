import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRealBuildingsCollection,
  classifyRealBuildingsHazard,
  distanceMeters,
  type RawRenderedBuilding,
} from "../src/components/map/realBuildingHazardMapper.ts";
import type { HazardHotspotCollection } from "../src/components/map/threatSimulationEngine.ts";
import type { ZonaAmenazaCollection } from "../src/components/map/types.ts";

function makeHouseFootprint(lon: number, lat: number, halfDeg = 0.00005): RawRenderedBuilding["geometry"] {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon - halfDeg, lat - halfDeg],
        [lon + halfDeg, lat - halfDeg],
        [lon + halfDeg, lat + halfDeg],
        [lon - halfDeg, lat + halfDeg],
        [lon - halfDeg, lat - halfDeg],
      ],
    ],
  };
}

const MOCK_ZONAS: ZonaAmenazaCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "ZI-01-alta",
      properties: {
        id_zona: "ZI-01",
        nombre_zona: "Inundación San Isidro",
        tipo_amenaza: "inundacion",
        fuente: "Arroyo",
        localidad: "Suroriente",
        barrios: "San Isidro",
        umbral_lluvia_mm_h: 25,
        nivel_amenaza: "alta",
        elemento: "zona",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [-74.781, 10.968],
            [-74.779, 10.968],
            [-74.779, 10.97],
            [-74.781, 10.97],
            [-74.781, 10.968],
          ],
        ],
      },
    },
  ],
};

const MOCK_HOTSPOTS: HazardHotspotCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      id: "spot-1",
      properties: {
        id: "spot-1",
        id_zona: "ZI-01",
        nombre_zona: "Inundación San Isidro",
        barrios: "San Isidro",
        tipo_amenaza: "inundacion",
        intensidad: 0.95,
        rango_label: "Crítico",
        radio_px: 24,
        causa: "Déficit de alcantarillado pluvial",
        resumen_fisico: "Punto bajo sin alcantarillado",
        umbral_lluvia_mm_h: 25,
      },
      geometry: {
        type: "Point",
        coordinates: [-74.78, 10.969],
      },
    },
  ],
};

test("classifyRealBuildingsHazard gradúa intensidad continua sobre edificios OSM reales y descarta lejanos", () => {
  const houseAtFocus: RawRenderedBuilding = {
    id: 101,
    geometry: makeHouseFootprint(-74.78, 10.969),
    properties: { render_height: 14 },
  };
  const houseInsideCorner: RawRenderedBuilding = {
    id: 102,
    geometry: makeHouseFootprint(-74.78085, 10.96815),
    properties: { render_height: 7 },
  };
  // ~22 metros afuera del borde norte (10.97 + 0.00020)
  const houseFringe: RawRenderedBuilding = {
    id: 103,
    geometry: makeHouseFootprint(-74.78, 10.9702),
    properties: {},
  };
  // ~500 metros lejos: no debe colorearse
  const houseFarAway: RawRenderedBuilding = {
    id: 104,
    geometry: makeHouseFootprint(-74.774, 10.974),
    properties: { render_height: 12 },
  };

  assert.ok(distanceMeters([-74.78, 10.97], [-74.78, 10.9702]) < 30);

  const features = classifyRealBuildingsHazard({
    buildings: [houseAtFocus, houseInsideCorner, houseFringe, houseFarAway],
    zonas: MOCK_ZONAS,
    hotspots: [MOCK_HOTSPOTS],
    intensity: "critico",
  });

  const col = buildRealBuildingsCollection(features);
  assert.equal(col.features.length, 3, "Solo las 3 viviendas afectadas o en franja deben colorearse");

  const [fFocus, fCorner, fFringe] = col.features;
  assert.ok(
    fFocus.properties.intensidad > fCorner.properties.intensidad,
    "La vivienda en el foco directo debe tener mayor saturación que la de esquina",
  );
  assert.ok(
    fCorner.properties.intensidad > fFringe.properties.intensidad,
    "La vivienda dentro del polígono debe tener mayor saturación que la franja exterior",
  );
  assert.equal(fFocus.properties.altura_m, 14.22);
  assert.equal(fCorner.properties.altura_m, 7.22);
  assert.equal(fFringe.properties.altura_m, 10.22);

  // Ley 1581: cero PII en propiedades emitidas
  const forbiddenKeys = ["propietario", "telefono", "cedula", "documento", "direccion", "correo"];
  for (const feat of col.features) {
    assert.match(feat.properties.resumen_fisico, /^Simulación ilustrativa/);
    assert.match(feat.properties.resumen_fisico, /no es diagnóstico predial ni pronóstico/);
    assert.doesNotMatch(feat.properties.resumen_fisico, /lámina potencial|Exposición física \d+%|Susceptibilidad en ladera \d+%/);
    const keys = Object.keys(feat.properties).map((k) => k.toLowerCase());
    for (const bad of forbiddenKeys) {
      assert.ok(!keys.some((k) => k.includes(bad)), `No debe exponer clave PII: ${bad}`);
    }
  }
});

test("classifyRealBuildingsHazard deduplica edificios en bordes de tesela y atenúa zonas mitigadas", () => {
  const houseA: RawRenderedBuilding = {
    id: 201,
    geometry: makeHouseFootprint(-74.78, 10.969),
    properties: { render_height: 9 },
  };
  const houseDuplicateTile: RawRenderedBuilding = {
    id: 201,
    geometry: makeHouseFootprint(-74.780001, 10.969001),
    properties: { render_height: 9 },
  };

  const base = classifyRealBuildingsHazard({
    buildings: [houseA, houseDuplicateTile],
    zonas: MOCK_ZONAS,
    hotspots: [MOCK_HOTSPOTS],
    intensity: "critico",
  });
  assert.equal(base.length, 1, "Debe deduplicar el mismo edificio partido entre teselas");

  const mitigated = classifyRealBuildingsHazard({
    buildings: [houseA],
    zonas: MOCK_ZONAS,
    hotspots: [MOCK_HOTSPOTS],
    intensity: "critico",
    mitigatedZoneIds: new Set(["ZI-01"]),
  });
  assert.equal(mitigated.length, 1);
  assert.ok(
    mitigated[0].properties.intensidad < base[0].properties.intensidad,
    "La mitigación Ley 1523 debe reducir la intensidad sobre la vivienda real",
  );
  assert.ok(mitigated[0].properties.resumen_fisico.includes("Mitigado"));
});

test("classifyRealBuildingsHazard desenrolla MultiPolygons de teselas vectoriales por vivienda individual", () => {
  const outsideRing = makeHouseFootprint(-74.774, 10.974).coordinates;
  const insideRing = makeHouseFootprint(-74.78, 10.969).coordinates;
  const multiBuilding: RawRenderedBuilding = {
    id: 999,
    geometry: {
      type: "MultiPolygon",
      coordinates: [outsideRing, insideRing],
    },
    properties: { render_height: 8 },
  };

  const features = classifyRealBuildingsHazard({
    buildings: [multiBuilding],
    zonas: MOCK_ZONAS,
    hotspots: [MOCK_HOTSPOTS],
    intensity: "critico",
  });
  assert.equal(features.length, 1, "Debe colorear la vivienda interior aunque la primera del MultiPolygon esté afuera");
});
