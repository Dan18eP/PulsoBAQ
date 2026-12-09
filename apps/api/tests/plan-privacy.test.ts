import assert from "node:assert/strict";
import test from "node:test";
import { Hono } from "hono";
import { createApp } from "../src/app.js";
import {
  MEASURE_RESIDUAL_FACTORS,
  type CostoReferenciaItem,
  type HogarPlanItem,
  type InmueblePlanItem,
  type ZonaCatalogItem,
} from "../src/domain/plan/types.js";
import {
  buildZonePreventionPlans,
  simulateMitigationPlan,
} from "../src/domain/plan/zone-planner.js";
import { sanitizePublicFicha } from "../src/domain/privacy/ley1581.js";
import { createPublicRoutes } from "../src/interfaces/routes/public.js";

const MOCK_ZONAS: ZonaCatalogItem[] = [
  {
    idZona: "ZD-01",
    nombreZona: "Ladera Sur",
    tipoAmenaza: "deslizamiento",
    localidad: "Localidad Suroccidente",
    barrios: ["La Pradera", "Los Olivos"],
    umbralLluviaMmH: 30,
  },
  {
    idZona: "ZI-01",
    nombreZona: "Arroyo Suroriente",
    tipoAmenaza: "inundacion",
    localidad: "Localidad Suroriente",
    barrios: ["San Isidro"],
    umbralLluviaMmH: 25,
  },
];

const MOCK_INMUEBLES: InmueblePlanItem[] = [
  {
    idInmueble: "INM-01",
    idZona: "ZD-01",
    barrio: "La Pradera",
    localidad: "Localidad Suroccidente",
    tipoAmenaza: "deslizamiento",
    nivelAmenaza: "alta",
    tipoOcupacion: "Informal",
    estadoEstructural: "Malo",
    anioConstruccionAprox: 2018,
    sinVisitaTecnica: false,
    numPersonas: 5,
    menores5: 2,
    adultosMayores: 1,
    personasDiscapacidad: 0,
    scoreAmenaza: 0.96,
    vulnFisica: 0.94,
    vulnSocial: 0.82,
    exposicionFactor: 1.05,
    puntajeRiesgo: 89,
    nivelRiesgo: "CRITICO",
    medidaRecomendada: "REUBICAR",
  },
  {
    idInmueble: "INM-02",
    idZona: "ZI-01",
    barrio: "San Isidro",
    localidad: "Localidad Suroriente",
    tipoAmenaza: "inundacion",
    nivelAmenaza: "media",
    tipoOcupacion: "Formal",
    estadoEstructural: "Regular",
    anioConstruccionAprox: 2026,
    sinVisitaTecnica: true,
    numPersonas: 3,
    menores5: 0,
    adultosMayores: 0,
    personasDiscapacidad: 0,
    scoreAmenaza: 0.64,
    vulnFisica: 0.56,
    vulnSocial: 0.45,
    exposicionFactor: 1.02,
    puntajeRiesgo: 52,
    nivelRiesgo: "MODERADO",
    medidaRecomendada: "VIGILAR",
  },
];

const MOCK_HOGARES: HogarPlanItem[] = [
  { idHogar: "HOG-01", idInmueble: "INM-01", aceptaNotificaciones: true },
  { idHogar: "HOG-02", idInmueble: "INM-02", aceptaNotificaciones: false },
];

const MOCK_COSTOS: CostoReferenciaItem[] = [
  {
    intervencion: "Reubicacion VIP/VIS",
    unidad: "vivienda",
    costoReferenciaCop: 135_000_000,
  },
  {
    intervencion: "Mejoramiento estructural",
    unidad: "vivienda",
    costoReferenciaCop: 28_000_000,
  },
  {
    intervencion: "Visita tecnica en campo",
    unidad: "visita",
    costoReferenciaCop: 350_000,
  },
];

test("MEASURE_RESIDUAL_FACTORS fija factorE=0 para REUBICAR", () => {
  assert.equal(MEASURE_RESIDUAL_FACTORS.REUBICAR.factorE, 0);
});

test("buildZonePreventionPlans ordena zonas, explica medidas y costea COP", () => {
  const plans = buildZonePreventionPlans(
    MOCK_INMUEBLES,
    MOCK_ZONAS,
    MOCK_HOGARES,
    MOCK_COSTOS,
  );

  assert.equal(plans.length, 2);
  assert.equal(plans[0].id_zona, "ZD-01");
  assert.equal(plans[0].orden_intervencion, 1);
  assert.equal(plans[0].medida_principal, "REUBICAR");
  assert.equal(plans[0].inmuebles_criticos_antes, 1);
  assert.equal(plans[0].inmuebles_criticos_despues, 0);
  assert.equal(plans[0].menores_5_critico_antes, 2);
  assert.equal(plans[0].hogares_acepta_notificaciones, 1);
  assert.ok(plans[0].porque_explicable.length > 0);
  assert.ok(plans[0].costo_reubicar_cop >= 135_000_000);
  assert.ok(plans[0].costo_mitigar_cop >= 28_000_000);

  assert.equal(plans[1].id_zona, "ZI-01");
  assert.equal(plans[1].orden_intervencion, 2);
  assert.equal(plans[1].obras_2026_sin_visita, 1);
});

test("simulateMitigationPlan aplica factorE=0 y soporta los 4 modos", () => {
  const plans = buildZonePreventionPlans(
    MOCK_INMUEBLES,
    MOCK_ZONAS,
    MOCK_HOGARES,
    MOCK_COSTOS,
  );

  const full = simulateMitigationPlan(MOCK_INMUEBLES, plans, "plan_completo", []);
  assert.equal(full.antes.criticos, 1);
  assert.equal(full.despues.criticos, 0);
  assert.equal(full.inmuebles_criticos_bajan_nivel, 1);
  assert.equal(full.menores_5_protegidos, 2);
  assert.equal(full.personas_salen_de_critico, 5);

  const onlyZi01 = simulateMitigationPlan(
    MOCK_INMUEBLES,
    plans,
    "zonas_seleccionadas",
    ["ZI-01"],
  );
  assert.equal(onlyZi01.despues.criticos, 1);

  const phase48h = simulateMitigationPlan(MOCK_INMUEBLES, plans, "fase_48h", []);
  assert.equal(phase48h.modo, "fase_48h");
  assert.equal(phase48h.zonas_activas.length, 2);

  const phaseStruct = simulateMitigationPlan(
    MOCK_INMUEBLES,
    plans,
    "fase_estructural",
    [],
  );
  assert.equal(phaseStruct.despues.criticos, 0);
});

test("sanitizePublicFicha cumple Ley 1581 sin PII de terceros", () => {
  const ficha = sanitizePublicFicha({
    fichaCodigo: "PBQ-0001",
    barrio: "La Pradera",
    localidad: "Localidad Suroccidente",
    idZona: "ZD-01",
    nombreZona: "Ladera Sur",
    tipoAmenaza: "deslizamiento",
    nivelRiesgo: "CRITICO",
    puntajeRiesgo: 89,
    medidaRecomendada: "REUBICAR",
    canalContactoPreferido: "SMS",
    aceptaNotificaciones: true,
  });

  assert.equal(ficha.ley_1581_sin_pii, true);
  assert.equal(ficha.semaforo, "ROJO");
  assert.ok(ficha.que_hacer.length >= 2);

  const rawJson = JSON.stringify(ficha);
  assert.equal(rawJson.includes("telefono"), false);
  assert.equal(rawJson.includes("sisben"), false);
  assert.equal(rawJson.includes("codigo_predial"), false);
  assert.equal(rawJson.includes("direccion"), false);
  assert.equal(rawJson.includes("latitud"), false);
});

test("Rutas publicas Ley 1581 funcionan sin sesion y rutas /api/gestion/* exigen RBAC", async () => {
  const app = createApp();
  const resZones = await app.request("/api/gestion/zones/plan");
  const resSim = await app.request("/api/gestion/plan/simulate", {
    method: "POST",
    body: JSON.stringify({ modo: "plan_completo" }),
  });
  const resAudit = await app.request("/api/gestion/audit-quality");

  assert.equal(resZones.status, 401);
  assert.equal(resSim.status, 401);
  assert.equal(resAudit.status, 401);

  const publicApp = new Hono();
  publicApp.route(
    "/",
    createPublicRoutes({
      async getPublicSummary() {
        return {
          ley_1581: "Sin PII",
          totales: {
            zonas: 1,
            inmuebles: 1,
            criticos: 1,
            altos: 0,
            moderados: 0,
            bajos: 0,
          },
          zonas: [],
        };
      },
      async getPublicFichaByCodigo(codigo) {
        if (codigo !== "PBQ-0001") return null;
        return sanitizePublicFicha({
          fichaCodigo: "PBQ-0001",
          barrio: "La Pradera",
          localidad: "Localidad Suroccidente",
          idZona: "ZD-01",
          nombreZona: "Ladera Sur",
          tipoAmenaza: "deslizamiento",
          nivelRiesgo: "CRITICO",
          puntajeRiesgo: 89,
          medidaRecomendada: "REUBICAR",
          canalContactoPreferido: "SMS",
          aceptaNotificaciones: true,
        });
      },
    }),
  );

  const resSummary = await publicApp.request("/api/public/summary");
  assert.equal(resSummary.status, 200);

  const resFichaOk = await publicApp.request("/api/public/ficha/PBQ-0001");
  assert.equal(resFichaOk.status, 200);

  const resFicha404 = await publicApp.request("/api/public/ficha/NO-EXISTE");
  assert.equal(resFicha404.status, 404);
});
