import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";
import { formatPrioritizationCsv } from "../src/domain/risk/csv-exporter.js";
import {
  assessInmuebleRisk,
  assignMeasure,
  classifyRiskLevel,
  rankInmueblesByRisk,
} from "../src/domain/risk/ley1523-engine.js";
import type { InmuebleRiskInput } from "../src/domain/risk/types.js";

const BASE_LOW_RISK: InmuebleRiskInput = {
  idInmueble: "INM-LOW-1",
  idZona: "ZI-01",
  tipoAmenaza: "inundacion",
  nivelAmenaza: "baja",
  distanciaCauceM: 220,
  tipoOcupacion: "Formal",
  materialPredominante: "Bloque/concreto",
  estadoEstructural: "Bueno",
  tieneAlcantarillado: true,
  eventosPrevios: 0,
  anioConstruccionAprox: 2018,
  sinVisitaTecnica: false,
  numHogares: 1,
  numPersonas: 2,
  menores5: 0,
  adultosMayores: 0,
  personasDiscapacidad: 0,
};

const CRITICAL_FLOOD_INFORMAL: InmuebleRiskInput = {
  idInmueble: "INM-CRIT-1",
  idZona: "ZI-02",
  tipoAmenaza: "inundacion",
  nivelAmenaza: "alta",
  distanciaCauceM: 12,
  tipoOcupacion: "Informal",
  materialPredominante: "Materiales recuperados",
  estadoEstructural: "Malo",
  tieneAlcantarillado: false,
  eventosPrevios: 3,
  anioConstruccionAprox: 2019,
  sinVisitaTecnica: false,
  numHogares: 2,
  numPersonas: 6,
  menores5: 2,
  adultosMayores: 1,
  personasDiscapacidad: 1,
};

test("classifyRiskLevel respeta umbrales exactos 0-100", () => {
  assert.equal(classifyRiskLevel(0), "BAJO");
  assert.equal(classifyRiskLevel(39), "BAJO");
  assert.equal(classifyRiskLevel(40), "MODERADO");
  assert.equal(classifyRiskLevel(69), "MODERADO");
  assert.equal(classifyRiskLevel(70), "ALTO");
  assert.equal(classifyRiskLevel(84), "ALTO");
  assert.equal(classifyRiskLevel(85), "CRITICO");
  assert.equal(classifyRiskLevel(100), "CRITICO");
});

test("assessInmuebleRisk calcula puntaje Ley 1523 acotado y factores explicativos", () => {
  const low = assessInmuebleRisk(BASE_LOW_RISK);
  assert.equal(low.nivelRiesgo, "BAJO");
  assert.equal(low.medidaRecomendada, "COMUNICAR");
  assert.ok(low.puntajeRiesgo >= 0 && low.puntajeRiesgo <= 39);

  const critical = assessInmuebleRisk(CRITICAL_FLOOD_INFORMAL);
  assert.equal(critical.nivelRiesgo, "CRITICO");
  assert.equal(critical.medidaRecomendada, "REUBICAR");
  assert.ok(critical.puntajeRiesgo >= 85 && critical.puntajeRiesgo <= 100);

  const factorTexts = critical.factoresExplicativos.map((f) => f.factor);
  assert.ok(factorTexts.some((t) => t.includes("distancia_cauce_m <= 25 m")));
  assert.ok(factorTexts.some((t) => t.includes("sin_alcantarillado")));
  assert.ok(
    factorTexts.some((t) =>
      t.includes("Vulnerabilidad social prioritaria en la vivienda"),
    ),
  );
  assert.ok(!factorTexts.some((t) => t.includes("menores_5")));
  assert.ok(!factorTexts.some((t) => t.includes("adultos_mayores")));
  assert.ok(!factorTexts.some((t) => t.includes("personas_discapacidad")));
  assert.ok(factorTexts.some((t) => t.includes("material_predominante")));
});

test("assessInmuebleRisk cubre deslizamiento, incendio_forestal, 2026 sin visita y reubicacion", () => {
  const landslide = assessInmuebleRisk({
    ...BASE_LOW_RISK,
    idInmueble: "INM-SLIDE-1",
    idZona: "ZD-01",
    tipoAmenaza: "deslizamiento",
    nivelAmenaza: "alta",
    distanciaCauceM: null,
    pendienteTerrenoPct: 35,
    tieneMuroContencion: false,
    estadoEstructural: "Regular",
    materialPredominante: "Madera",
    menores5: 1,
    numPersonas: 4,
  });
  const slideFactors = landslide.factoresExplicativos.map((f) => f.factor);
  assert.ok(slideFactors.some((t) => t.includes("pendiente_terreno_pct >= 30%")));
  assert.ok(slideFactors.some((t) => t.includes("sin_muro_contencion")));

  const fire = assessInmuebleRisk({
    ...BASE_LOW_RISK,
    idInmueble: "INM-FIRE-1",
    idZona: "ZF-01",
    tipoAmenaza: "incendio_forestal",
    nivelAmenaza: "media",
    distanciaCauceM: null,
    distanciaVegetacionM: 18,
    anioConstruccionAprox: 2026,
    sinVisitaTecnica: true,
  });
  const fireFactors = fire.factoresExplicativos.map((f) => f.factor);
  assert.ok(fireFactors.some((t) => t.includes("distancia_vegetacion_m <= 30 m")));
  assert.ok(fireFactors.some((t) => t.includes("construccion_2026")));
  assert.equal(assignMeasure({ ...BASE_LOW_RISK, anioConstruccionAprox: 2026, sinVisitaTecnica: true }, 45), "VIGILAR");

  const relocated = assessInmuebleRisk({
    ...CRITICAL_FLOOD_INFORMAL,
    reubicado: true,
  });
  assert.equal(relocated.exposicionFactor, 0);
  assert.equal(relocated.puntajeRiesgo, 0);
  assert.equal(relocated.nivelRiesgo, "BAJO");
});

test("rankInmueblesByRisk ordena de forma determinista por puntaje, vulnerabilidad e ID", () => {
  const ranked = rankInmueblesByRisk([
    {
      idInmueble: "INM-003",
      puntajeRiesgo: 75,
      menores5: 0,
      adultosMayores: 0,
      personasDiscapacidad: 0,
    },
    {
      idInmueble: "INM-001",
      puntajeRiesgo: 90,
      menores5: 1,
      adultosMayores: 0,
      personasDiscapacidad: 0,
    },
    {
      idInmueble: "INM-002",
      puntajeRiesgo: 75,
      menores5: 2,
      adultosMayores: 1,
      personasDiscapacidad: 0,
    },
  ]);

  assert.deepEqual(
    ranked.map((r) => ({ id: r.idInmueble, pos: r.posicionPriorizacion })),
    [
      { id: "INM-001", pos: 1 },
      { id: "INM-002", pos: 2 },
      { id: "INM-003", pos: 3 },
    ],
  );
});

test("formatPrioritizationCsv genera UTF-8 con columnas oficiales y orden ascendente", () => {
  const csv = formatPrioritizationCsv([
    {
      id_inmueble: "INM-002",
      puntaje: 75,
      nivel: "ALTO",
      posicion_priorizacion: 2,
    },
    {
      id_inmueble: "INM-001",
      puntaje: 92,
      nivel: "CRITICO",
      posicion_priorizacion: 1,
    },
  ]);

  assert.equal(
    csv,
    "id_inmueble,puntaje,nivel,posicion_priorizacion\nINM-001,92,CRITICO,1\nINM-002,75,ALTO,2\n",
  );
});

test("Endpoints /api/gestion/inmuebles y export CSV exigen autenticacion RBAC", async () => {
  const app = createApp();
  const resList = await app.request("/api/gestion/inmuebles");
  const resCsv = await app.request("/api/gestion/export/prioritization.csv");

  assert.equal(resList.status, 401);
  assert.equal(resCsv.status, 401);
});
