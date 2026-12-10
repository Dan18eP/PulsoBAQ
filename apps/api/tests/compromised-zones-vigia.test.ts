import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeCompromisedZones,
  type CompromisedZonesDbData,
} from "../src/application/open-data/compromised-zones.js";
import { createCompromisedZonesRoutes } from "../src/interfaces/routes/compromised-zones.js";
import {
  buildTwoLayerIncentiveSummary,
  evaluateApplicantPriority,
  findNearestFireStation,
} from "../src/application/vigia/eligibility.js";

const now = new Date("2026-12-10T18:00:00Z");

const emptyDb = async (): Promise<CompromisedZonesDbData> => ({
  zones: [],
  inmueblesByZone: [],
  inmueblesByBarrio: [],
  eventsByZone: [],
  vigiaByZone: [],
});

const sampleDb = async (): Promise<CompromisedZonesDbData> => ({
  zones: [
    {
      idZona: "ZI-01",
      nombreZona: "Inundacion San Isidro - La Esperanza",
      tipoAmenaza: "inundacion",
      localidad: "Suroriente",
      barrios: ["San Isidro", "La Esperanza"],
      umbralLluviaMmH: 20,
    },
    {
      idZona: "ZD-01",
      nombreZona: "Ladera Alto Bonito",
      tipoAmenaza: "deslizamiento",
      localidad: "Suroccidente",
      barrios: ["Me Quejo", "Carlos Meisel"],
      umbralLluviaMmH: 25,
    },
  ],
  inmueblesByZone: [
    { idZona: "ZI-01", totalInmuebles: 45, criticalCount: 12, highCount: 15, avgLat: 10.975, avgLon: -74.775 },
    { idZona: "ZD-01", totalInmuebles: 20, criticalCount: 3, highCount: 6, avgLat: 10.979, avgLon: -74.826 },
  ],
  inmueblesByBarrio: [
    { barrio: "San Isidro", totalInmuebles: 25, criticalCount: 8, highCount: 7 },
    { barrio: "Me Quejo", totalInmuebles: 20, criticalCount: 3, highCount: 6 },
  ],
  eventsByZone: [
    { idZona: "ZI-01", eventCount: 4, affectedHomes: 65 },
  ],
  vigiaByZone: [
    { zoneId: "ZI-01", activeSignals: 2, corroboratedSignals: 1 },
  ],
});

test("analyzeCompromisedZones reads real open_data files, cites datos.gov.co and fire stations, and contains zero PII", async () => {
  const fetchMock: typeof fetch = async (input) => {
    const url = String(input);
    assert.ok(url.includes("api.open-meteo.com/v1/forecast"));
    assert.ok(url.includes("precipitation_probability"));
    assert.ok(url.includes("forecast_hours=6"));
    return new Response(
      JSON.stringify({
        hourly: {
          time: [1796925600, 1796929200, 1796932800],
          precipitation_probability: [25, 80, 60],
          precipitation: [0.4, 12.5, 4.1],
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const report = await analyzeCompromisedZones({
    fetchImpl: fetchMock,
    queryDb: sampleDb,
    now,
  });

  assert.equal(report.origin, "datos-abiertos+open-meteo");
  assert.equal(report.generated_at, now.toISOString());
  assert.equal(report.forecast_status, "available");
  assert.equal(report.forecast.status, "available");
  assert.equal(report.forecast.source, "Open-Meteo");
  assert.equal(report.forecast.max_probability_6h, 80);
  assert.equal(report.forecast.max_mm_6h, 12.5);

  const sourceOrigins = new Set(report.sources.map((s) => s.origin));
  assert.ok(sourceOrigins.has("datos.gov.co"));
  assert.ok(sourceOrigins.has("miciudad.barranquilla.gov.co"));
  assert.ok(sourceOrigins.has("Open-Meteo"));
  assert.ok(report.sources.some((s) => s.id === "barrios_pot" && s.records === 189));
  assert.ok(report.sources.some((s) => s.id === "bomberos" && s.records === 5));
  assert.ok(report.sources.some((s) => s.id === "arroyos" && s.records === 417));

  assert.equal(report.zones.length, 2);
  assert.equal(report.zones[0]?.id_zona, "ZI-01");
  assert.ok((report.zones[0]?.compromise_score ?? 0) > (report.zones[1]?.compromise_score ?? 0));
  assert.ok(report.zones[0]?.nearest_fire_station?.nombre.includes("Estaci"));

  assert.ok(report.barrios.length > 0 && report.barrios.length <= 30);
  const stationNames = new Set(
    report.barrios.map((b) => b.nearest_fire_station?.nombre).filter(Boolean),
  );
  assert.ok(stationNames.size >= 2);
  assert.ok(report.barrios.every((b) => b.compromise_score >= 0 && b.compromise_score <= 100));

  const serialized = JSON.stringify(report);
  for (const forbidden of ["email", "telefono", "ficha_codigo", "ownerId", "direccion_aprox"]) {
    assert.equal(serialized.includes(forbidden), false, `Unexpected PII key: ${forbidden}`);
  }
});

test("analyzeCompromisedZones degrades gracefully to forecast_status unavailable on Open-Meteo failure and empty DB", async () => {
  const failingFetch: typeof fetch = async () => {
    throw new Error("ETIMEDOUT");
  };

  const report = await analyzeCompromisedZones({
    fetchImpl: failingFetch,
    queryDb: emptyDb,
    now,
  });

  assert.equal(report.forecast_status, "unavailable");
  assert.equal(report.forecast.status, "unavailable");
  assert.equal(report.forecast.max_probability_6h, null);
  assert.equal(report.forecast.max_mm_6h, null);
  assert.deepEqual(report.zones, []);
  assert.ok(report.barrios.length > 0);
});

test("createCompromisedZonesRoutes serves /api/public/compromised-zones with Cache-Control no-store", async () => {
  const app = createCompromisedZonesRoutes(() =>
    analyzeCompromisedZones({
      fetchImpl: async () => new Response("error", { status: 503 }),
      queryDb: emptyDb,
      now,
    }),
  );

  const res = await app.request("http://localhost/api/public/compromised-zones");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  const body = (await res.json()) as { origin: string; forecast: { status: string } };
  assert.equal(body.origin, "datos-abiertos+open-meteo");
  assert.equal(body.forecast.status, "unavailable");
});

test("evaluateApplicantPriority rewards critical/high zone exposure and collaboration commitment", () => {
  const comercioCritica = evaluateApplicantPriority({
    participation: "comercio_cctv",
    zoneId: "ZI-01",
    zoneCriticalCount: 6,
    zoneHighCount: 4,
    canCollaborate24h: true,
  });
  assert.equal(comercioCritica.priorityTier, "critica");
  assert.equal(comercioCritica.priorityScore, 100);
  assert.ok(comercioCritica.priorityRationale.includes("comercio_cctv"));

  const conductorAlta = evaluateApplicantPriority({
    participation: "conductor",
    zoneId: "ZI-02",
    zoneCriticalCount: 1,
    zoneHighCount: 1,
    canCollaborate24h: false,
  });
  assert.equal(conductorAlta.priorityTier, "alta");
  assert.equal(conductorAlta.priorityScore, 57);

  const ciudadanoBase = evaluateApplicantPriority({
    participation: "ciudadano",
    zoneId: null,
    zoneCriticalCount: 0,
    zoneHighCount: 0,
    canCollaborate24h: false,
  });
  assert.equal(ciudadanoBase.priorityTier, "estandar");
  assert.equal(ciudadanoBase.priorityScore, 8);
});

test("buildTwoLayerIncentiveSummary computes availability base and corroboration bonus", () => {
  const uptimeOnly = buildTwoLayerIncentiveSummary({
    activeDevicesCount: 1,
    streakDays: 0,
    contributionDaysCount: 0,
    corroboratedReportsCount: 0,
  });
  assert.equal(uptimeOnly.modelVersion, "two-layer-uptime-v1");
  assert.equal(uptimeOnly.availabilityBase.ratePerActiveDayPdemo, 0.05);
  assert.equal(uptimeOnly.availabilityBase.estimatedBasePdemo, 0.05);
  assert.equal(uptimeOnly.corroborationBonus.ratePerCorroboratedPdemo, 0.15);
  assert.equal(uptimeOnly.corroborationBonus.estimatedBonusPdemo, 0);
  assert.equal(uptimeOnly.totalEstimatedPdemo, 0.05);

  const combined = buildTwoLayerIncentiveSummary({
    activeDevicesCount: 2,
    streakDays: 3,
    contributionDaysCount: 5,
    corroboratedReportsCount: 4,
  });
  assert.equal(combined.availabilityBase.estimatedBasePdemo, 0.25);
  assert.equal(combined.corroborationBonus.estimatedBonusPdemo, 0.6);
  assert.equal(combined.totalEstimatedPdemo, 0.85);
});

test("findNearestFireStation locates closest real station from bomberos.geojson", async () => {
  const nearRebolo = await findNearestFireStation(10.975, -74.775);
  assert.ok(nearRebolo);
  assert.equal(nearRebolo.nombre, "Estación la 17");
  assert.ok(nearRebolo.distancia_km < 0.2);

  const nearMontecristo = await findNearestFireStation(10.995, -74.789);
  assert.ok(nearMontecristo);
  assert.equal(nearMontecristo.nombre, "Estación Central");
  assert.ok(nearMontecristo.distancia_km < 0.2);
});
