import assert from "node:assert/strict";
import test from "node:test";
import {
  BARRANQUILLA_DISTRICT_RING,
  BARRANQUILLA_EXTERIOR_MASK_GEOJSON,
  BARRANQUILLA_JURISDICTION_GEOJSON,
  BARRANQUILLA_LOCALITIES_GEOJSON,
} from "../src/components/map/barranquillaJurisdiction.ts";
import {
  BARRANQUILLA_MAX_BOUNDS,
  computeF4MapCameraForZoom,
  ESRI_SATELLITE_STYLE,
  F4_FULL_3D_ZOOM,
  F4_TRANSITION_START_ZOOM,
  MAX_SATELLITE_ZOOM,
  MAX_VECTOR_ZOOM,
} from "../src/components/map/styles.ts";
import { buildThreatSimulationScene } from "../src/components/map/threatSimulationEngine.ts";
import { SAMPLE_ZONAS_MOCK } from "../src/components/map/sampleMock.ts";
import { buildUrbanCommonsGeoJson } from "../src/components/map/urbanCommonsGenerator.ts";
import {
  buildMobilityState,
  MAX_PEDESTRIANS_IN_VIEWPORT,
  MAX_VEHICLES_IN_VIEWPORT,
  stepMobilityState,
} from "../src/components/map/urbanMobilityEngine.ts";
import { fetchPublicSummary } from "../src/features/consulta/consultaApi.ts";
import { refreshNotificationDeliveryStatus } from "../src/features/gestion/planApi.ts";

test("ESRI_SATELLITE_STYLE evita pantalla blanca con maxzoom=17 en fuente y tope seguro 18.2", () => {
  const src = ESRI_SATELLITE_STYLE.sources["esri-world-imagery"] as {
    type: string;
    maxzoom?: number;
  };
  assert.equal(src.type, "raster");
  assert.equal(src.maxzoom, 17);

  const bgLayer = ESRI_SATELLITE_STYLE.layers.find((l) => l.id === "esri-satellite-bg");
  const rasterLayer = ESRI_SATELLITE_STYLE.layers.find(
    (l) => l.id === "esri-satellite-base",
  ) as { maxzoom?: number } | undefined;

  assert.ok(bgLayer, "Debe existir fondo oscuro debajo de las teselas satelitales");
  assert.ok(rasterLayer, "Debe existir capa raster satelital");
  assert.ok((rasterLayer.maxzoom ?? 22) >= 22, "No debe apagar la capa satelital en zoom 19");
  assert.ok(MAX_SATELLITE_ZOOM < MAX_VECTOR_ZOOM);
  assert.equal(MAX_SATELLITE_ZOOM, 18.2);
  assert.ok(BARRANQUILLA_MAX_BOUNDS[0][0] < BARRANQUILLA_MAX_BOUNDS[1][0]);
  assert.ok(BARRANQUILLA_MAX_BOUNDS[0][1] < BARRANQUILLA_MAX_BOUNDS[1][1]);
});

test("barranquillaJurisdiction define perímetro distrital cerrado, máscara exterior y 5 localidades POT", () => {
  const first = BARRANQUILLA_DISTRICT_RING[0];
  const last = BARRANQUILLA_DISTRICT_RING[BARRANQUILLA_DISTRICT_RING.length - 1];
  assert.deepEqual(first, last, "El anillo jurisdiccional debe estar cerrado");
  assert.equal(BARRANQUILLA_JURISDICTION_GEOJSON.features.length, 1);
  assert.equal(BARRANQUILLA_EXTERIOR_MASK_GEOJSON.features[0].geometry.coordinates.length, 2);
  assert.equal(BARRANQUILLA_LOCALITIES_GEOJSON.features.length, 5);

  const nombres = BARRANQUILLA_LOCALITIES_GEOJSON.features.map((f) => f.properties.nombre);
  assert.ok(nombres.some((n) => n.includes("Riomar")));
  assert.ok(nombres.some((n) => n.includes("Norte - Centro")));
  assert.ok(nombres.some((n) => n.includes("Suroccidente")));
  assert.ok(nombres.some((n) => n.includes("Suroriente")));
  assert.ok(nombres.some((n) => n.includes("Metropolitana")));
});

test("urbanMobilityEngine respeta presupuesto máximo, viewport culling y precaución en arroyos", () => {
  const centerBounds = {
    west: -74.835,
    south: 10.955,
    east: -74.775,
    north: 11.015,
  };
  const state = buildMobilityState({
    bounds: centerBounds,
    zonas: SAMPLE_ZONAS_MOCK,
    seed: 2026,
  });

  assert.ok(state.paths.length > 0, "Debe cargar corredores viales reales en Barranquilla");
  assert.ok(state.vehicles.length > 0 && state.vehicles.length <= MAX_VEHICLES_IN_VIEWPORT);
  assert.ok(state.pedestrians.length > 0 && state.pedestrians.length <= MAX_PEDESTRIANS_IN_VIEWPORT);

  const frame0 = stepMobilityState(state, 0);
  const frame1 = stepMobilityState(state, 0.2);

  assert.equal(frame0.vehicles.features.length, state.vehicles.length);
  assert.equal(frame0.pedestrians.features.length, state.pedestrians.length);

  // Confirmar que los agentes se desplazan al avanzar deltaSec
  const movedVehicle = frame0.vehicles.features[0].geometry.coordinates[0][0];
  const nextVehicle = frame1.vehicles.features[0].geometry.coordinates[0][0];
  assert.notDeepEqual(movedVehicle, nextVehicle);

  // Fuera de Barranquilla el viewport culling no genera agentes innecesarios
  const outsideState = buildMobilityState({
    bounds: { west: -75.5, south: 10.2, east: -75.3, north: 10.4 },
    zonas: SAMPLE_ZONAS_MOCK,
  });
  assert.equal(outsideState.vehicles.length, 0);
  assert.equal(outsideState.pedestrians.length, 0);
});

test("buildThreatSimulationScene atenúa inundación en zonas mitigadas por el simulador Ley 1523", () => {
  const floodZone = SAMPLE_ZONAS_MOCK.features.find(
    (f) => f.properties.tipo_amenaza === "inundacion",
  );
  assert.ok(floodZone, "Debe existir zona de inundación en SAMPLE_ZONAS_MOCK");

  const baseScene = buildThreatSimulationScene(SAMPLE_ZONAS_MOCK, "critico");
  const mitigatedScene = buildThreatSimulationScene(
    SAMPLE_ZONAS_MOCK,
    "critico",
    undefined,
    new Set([floodZone.properties.id_zona]),
  );

  const baseFloodInZone = baseScene.floodPolygons.features.filter(
    (f) => f.properties.id_zona === floodZone.properties.id_zona,
  );
  const mitigatedFloodInZone = mitigatedScene.floodPolygons.features.filter(
    (f) => f.properties.id_zona === floodZone.properties.id_zona,
  );

  assert.ok(baseFloodInZone.length > 0);
  assert.equal(mitigatedFloodInZone.length, 0);
});

test("refreshNotificationDeliveryStatus consulta POST /api/gestion/alerts/:id/refresh-status", async () => {
  const originalFetch = globalThis.fetch;
  let calledUrl = "";
  let calledMethod = "";

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calledUrl = String(input);
    calledMethod = init?.method ?? "GET";
    return new Response(
      JSON.stringify({
        estado: "ENTREGADO",
        provider_message_id: "smsgate-991",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  try {
    const res = await refreshNotificationDeliveryStatus("CMP-42");
    assert.equal(calledMethod, "POST");
    assert.ok(calledUrl.endsWith("/api/gestion/alerts/42/refresh-status"));
    assert.equal(res.estado, "ENTREGADO");
    assert.equal(res.provider_message_id, "smsgate-991");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("computeF4MapCameraForZoom mantiene 2D plano lejos y ladea progresivamente hasta 58° en 2.5D", () => {
  const far = computeF4MapCameraForZoom(12.6);
  assert.equal(far.is3DActive, false);
  assert.equal(far.pitch, 0);
  assert.equal(far.bearing, 0);

  const mid = computeF4MapCameraForZoom((F4_TRANSITION_START_ZOOM + F4_FULL_3D_ZOOM) / 2);
  assert.equal(mid.is3DActive, true);
  assert.ok(mid.pitch >= 24 && mid.pitch < 58);
  assert.ok(mid.bearing < 0);

  const close = computeF4MapCameraForZoom(16.5);
  assert.equal(close.is3DActive, true);
  assert.equal(close.pitch, 58);
  assert.equal(close.bearing, -18);
});

test("buildUrbanCommonsGeoJson genera zonas comunes y prados verdes en cada zona monitoreada", () => {
  const commons = buildUrbanCommonsGeoJson(SAMPLE_ZONAS_MOCK);
  assert.ok(commons.features.length > 0);
  const tipos = new Set(commons.features.map((f) => f.properties.tipo));
  assert.ok(tipos.has("prado_vecinal"));
  assert.ok(tipos.has("cancha_multiple"));
  assert.ok(tipos.has("plazoleta_comun"));
  assert.ok(tipos.has("piscina_conjunto"));
  assert.ok(tipos.has("pergola_punto_encuentro"));
});

test("fetchPublicSummary evita mostrar 0-0-0 si la BD local aún no tiene seed", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        totales: { zonas: 0, barrios: 0, inmuebles: 0, criticos: 0, altos: 0, moderados: 0, bajos: 0 },
        zonas: [],
        barrios: [],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;

  try {
    const res = await fetchPublicSummary();
    assert.equal(res.isLiveApi, false);
    assert.equal(res.emptyDatabase, true);
    assert.equal(res.summary.totales.zonas, 14);
    assert.equal(res.summary.totales.inmuebles, 910);
    assert.equal(res.summary.totales.criticos, 21);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("buildThreatSimulationScene genera focos GPU realistas (anegamiento sin alcantarillado, fuego y socavones)", () => {
  const scene = buildThreatSimulationScene(SAMPLE_ZONAS_MOCK, "critico");
  assert.ok(scene.floodHotspots.features.length > 0);
  assert.ok(
    scene.floodHotspots.features.every((f) =>
      f.properties.causa.toLowerCase().includes("alcantarillado"),
    ),
  );
  assert.ok(scene.fireHotspots.features.length > 0);
  assert.ok(scene.landslideHotspots.features.length > 0);
  const slideRadii = new Set(scene.landslideHotspots.features.map((f) => f.properties.radio_px));
  assert.ok(slideRadii.size >= 3, "Los socavones/baches deben tener múltiples tamaños realistas");
});
