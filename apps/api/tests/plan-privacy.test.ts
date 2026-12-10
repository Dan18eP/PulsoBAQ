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
  applyResidualMeasure,
  buildZonePreventionPlans,
  resolveAppliedMeasureForItem,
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
  assert.equal(plans[0].k_anonimato_critico_suprimido, true);
  assert.equal(plans[0].personas_vulnerables_critico_antes, null);
  assert.equal(plans[0].personas_vulnerables_critico_despues, null);
  assert.equal((plans[0] as unknown as Record<string, unknown>).menores_5_critico_antes, undefined);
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
  assert.equal(full.personas_vulnerables_protegidas, 3);
  assert.equal(full.personas_salen_de_critico, 5);

  const onlyZi01 = simulateMitigationPlan(
    MOCK_INMUEBLES,
    plans,
    "zonas_seleccionadas",
    ["ZI-01"],
  );
  assert.equal(onlyZi01.despues.criticos, 1);
  assert.equal(onlyZi01.inmuebles_criticos_bajan_nivel, 0);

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

test("simulateMitigationPlan cuenta quien sale de critico aunque otro predio entre y el total no cambie", () => {
  const mixedInmuebles: InmueblePlanItem[] = [
    {
      ...MOCK_INMUEBLES[0],
      idInmueble: "INM-SALE",
      idZona: "ZD-01",
      nivelRiesgo: "CRITICO",
      medidaRecomendada: "REUBICAR",
      numPersonas: 6,
      menores5: 2,
      adultosMayores: 1,
      personasDiscapacidad: 1,
    },
    {
      ...MOCK_INMUEBLES[1],
      idInmueble: "INM-ENTRA",
      idZona: "ZI-01",
      nivelRiesgo: "ALTO",
      medidaRecomendada: "VIGILAR",
      anioConstruccionAprox: 2026,
      sinVisitaTecnica: true,
      scoreAmenaza: 1.0,
      vulnFisica: 1.0,
      vulnSocial: 1.0,
      exposicionFactor: 1.35,
      puntajeRiesgo: 68,
      numPersonas: 3,
      menores5: 0,
      adultosMayores: 0,
      personasDiscapacidad: 0,
    },
  ];

  const plans = buildZonePreventionPlans(
    mixedInmuebles,
    MOCK_ZONAS,
    MOCK_HOGARES,
    MOCK_COSTOS,
  );

  const sim = simulateMitigationPlan(mixedInmuebles, plans, "plan_completo", []);
  assert.equal(sim.antes.criticos, 1);
  assert.equal(sim.despues.criticos, 1);
  assert.equal(sim.inmuebles_criticos_bajan_nivel, 1);
  assert.equal(sim.personas_salen_de_critico, 6);
  assert.equal(sim.personas_vulnerables_protegidas, 4);
});

test("sanitizePublicFicha devuelve unicamente semaforo, instrucciones y preferencia de notificacion", () => {
  const ficha = sanitizePublicFicha({
    tipoAmenaza: "deslizamiento",
    nivelRiesgo: "CRITICO",
    medidaRecomendada: "REUBICAR",
    canalContactoPreferido: "SMS",
    aceptaNotificaciones: true,
  });

  assert.deepEqual(Object.keys(ficha).sort(), [
    "acepta_notificaciones",
    "canal_contacto_preferido",
    "que_hacer",
    "semaforo",
  ]);
  assert.equal(ficha.semaforo, "ROJO");
  assert.ok(ficha.que_hacer.length >= 2);
  assert.equal(ficha.canal_contacto_preferido, "SMS");
  assert.equal(ficha.acepta_notificaciones, true);
});

test("Rutas publicas Ley 1581 exponen zonas y barrios sin PII y respetan mayusculas/minusculas en ficha", async () => {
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

  const mixedCaseToken = "AbC123_XyZ987";
  const publicApp = new Hono();
  publicApp.route(
    "/",
    createPublicRoutes({
      async getPublicSummary() {
        return {
          ley_1581: "Sin hogares ni coordenadas",
          totales: {
            zonas: 1,
            barrios: 1,
            inmuebles: 1,
            criticos: 1,
            altos: 0,
            moderados: 0,
            bajos: 0,
          },
          zonas: [
            {
              id_zona: "ZD-01",
              nombre_zona: "Ladera Sur",
              localidad: "Localidad Suroccidente",
              barrios: ["La Pradera"],
              tipo_amenaza: "deslizamiento",
              umbral_lluvia_mm_h: 30,
              total_inmuebles: 1,
              conteos_por_nivel: { CRITICO: 1, ALTO: 0, MODERADO: 0, BAJO: 0 },
            },
          ],
          barrios: [
            {
              barrio: "La Pradera",
              localidad: "Localidad Suroccidente",
              zonas: ["ZD-01"],
              total_inmuebles: 1,
              conteos_por_nivel: { CRITICO: 1, ALTO: 0, MODERADO: 0, BAJO: 0 },
            },
          ],
        };
      },
      async getPublicFichaByCodigo(codigo) {
        if (codigo !== mixedCaseToken) return null;
        return sanitizePublicFicha({
          tipoAmenaza: "deslizamiento",
          nivelRiesgo: "CRITICO",
          medidaRecomendada: "REUBICAR",
          canalContactoPreferido: "SMS",
          aceptaNotificaciones: true,
        });
      },
    }),
  );

  const resSummary = await publicApp.request("/api/public/summary");
  assert.equal(resSummary.status, 200);
  const summaryBody = (await resSummary.json()) as {
    zonas: unknown[];
    barrios: Array<{ barrio: string; total_inmuebles: number }>;
  };
  assert.equal(summaryBody.zonas.length, 1);
  assert.equal(summaryBody.barrios.length, 1);
  assert.equal(summaryBody.barrios[0].barrio, "La Pradera");

  const summaryRaw = JSON.stringify(summaryBody);
  assert.equal(summaryRaw.includes("id_hogar"), false);
  assert.equal(summaryRaw.includes("ficha_codigo"), false);
  assert.equal(summaryRaw.includes("telefono"), false);
  assert.equal(summaryRaw.includes("latitud"), false);
  assert.equal(summaryRaw.includes("longitud"), false);

  const resFichaExact = await publicApp.request(
    `/api/public/ficha/${mixedCaseToken}`,
  );
  assert.equal(resFichaExact.status, 200);

  const resFichaUpper = await publicApp.request(
    `/api/public/ficha/${mixedCaseToken.toUpperCase()}`,
  );
  assert.equal(resFichaUpper.status, 404);
});

test("Plan mixto REUBICAR/MITIGAR no aplica factorE=0 a viviendas MITIGAR y separa costos de fase 48h y estructural", () => {
  const mixedZone: ZonaCatalogItem[] = [
    {
      idZona: "ZD-MIX",
      nombreZona: "Ladera Mixta",
      tipoAmenaza: "deslizamiento",
      localidad: "Localidad Suroccidente",
      barrios: ["Loma Verde"],
      umbralLluviaMmH: 30,
    },
  ];
  const mixedItems: InmueblePlanItem[] = [
    {
      ...MOCK_INMUEBLES[0],
      idInmueble: "INM-CRIT-90",
      idZona: "ZD-MIX",
      puntajeRiesgo: 90,
      nivelRiesgo: "CRITICO",
      medidaRecomendada: "REUBICAR",
      anioConstruccionAprox: 2018,
      sinVisitaTecnica: false,
    },
    {
      ...MOCK_INMUEBLES[0],
      idInmueble: "INM-ALT-75",
      idZona: "ZD-MIX",
      tipoOcupacion: "Formal",
      estadoEstructural: "Regular",
      scoreAmenaza: 0.9,
      vulnFisica: 0.78,
      vulnSocial: 0.78,
      exposicionFactor: 1.07,
      puntajeRiesgo: 75,
      nivelRiesgo: "ALTO",
      medidaRecomendada: "MITIGAR",
      anioConstruccionAprox: 2020,
      sinVisitaTecnica: false,
    },
  ];

  const plans = buildZonePreventionPlans(mixedItems, mixedZone, [], MOCK_COSTOS);
  assert.equal(plans.length, 1);
  const plan = plans[0];

  assert.equal(plan.medida_principal, "REUBICAR");
  assert.ok(plan.medidas_complementarias.includes("MITIGAR"));
  assert.deepEqual(plan.intervenciones_por_medida, {
    REUBICAR: 1,
    MITIGAR: 1,
    VIGILAR: 0,
    COMUNICAR: 0,
  });

  // El inmueble MITIGAR no recibe factorE=0 aunque la medida principal de la zona sea REUBICAR
  const altApplied = resolveAppliedMeasureForItem(mixedItems[1], "plan_completo");
  assert.equal(altApplied, "MITIGAR");
  const altResidual = applyResidualMeasure(mixedItems[1], "MITIGAR");
  assert.ok(altResidual.exposicionFactor > 0);
  assert.ok(altResidual.puntaje > 0);

  // Presupuesto contempla 1 reubicación ($135M) + 1 mejoramiento ($28M) = $163M
  assert.equal(plan.costo_fase_48h_cop, 0);
  assert.equal(plan.costo_fase_estructural_cop, 163_000_000);
  assert.equal(plan.costo_plan_recomendado_cop, 163_000_000);
  assert.equal(plan.costo_reubicar_cop, 270_000_000);
  assert.equal(plan.costo_mitigar_cop, 56_000_000);

  // Fase 48h NO conserva costo estructural y NO aplica factorE=0
  const sim48h = simulateMitigationPlan(mixedItems, plans, "fase_48h", []);
  assert.equal(sim48h.costo_total_plan_cop, 0);
  assert.equal(sim48h.costo_fase_48h_cop, 0);
  assert.equal(sim48h.costo_fase_estructural_cop, 0);
  assert.equal(sim48h.desglose_intervenciones.REUBICAR, 0);

  const simStruct = simulateMitigationPlan(mixedItems, plans, "fase_estructural", []);
  assert.equal(simStruct.costo_total_plan_cop, 163_000_000);
  assert.equal(simStruct.costo_fase_estructural_cop, 163_000_000);
  assert.equal(simStruct.costo_fase_48h_cop, 0);
  assert.deepEqual(simStruct.desglose_intervenciones, {
    REUBICAR: 1,
    MITIGAR: 1,
    VIGILAR: 0,
    COMUNICAR: 0,
  });

  const simFull = simulateMitigationPlan(mixedItems, plans, "plan_completo", []);
  assert.equal(simFull.costo_total_plan_cop, 163_000_000);
  assert.ok(simFull.supuestos_costeo.length > 0);
  assert.ok(simFull.limitaciones.length > 0);
});

test("Dataset vacio produce resultados vacios y costos cero sin inventar linea base", () => {
  const emptyPlans = buildZonePreventionPlans([], [], [], MOCK_COSTOS);
  assert.equal(emptyPlans.length, 0);

  const emptySim = simulateMitigationPlan([], [], "plan_completo", []);
  assert.deepEqual(emptySim.zonas_activas, []);
  assert.equal(emptySim.antes.criticos, 0);
  assert.equal(emptySim.antes.bajos, 0);
  assert.equal(emptySim.despues.criticos, 0);
  assert.equal(emptySim.despues.bajos, 0);
  assert.equal(emptySim.costo_total_plan_cop, 0);
  assert.deepEqual(emptySim.desglose_intervenciones, {
    REUBICAR: 0,
    MITIGAR: 0,
    VIGILAR: 0,
    COMUNICAR: 0,
  });
});

test("Zona sin criticos ni altos no inventa costos de reubicacion ni mejoramiento", () => {
  const plans = buildZonePreventionPlans(MOCK_INMUEBLES, MOCK_ZONAS, MOCK_HOGARES, MOCK_COSTOS);
  const zi01 = plans.find((z) => z.id_zona === "ZI-01")!;
  assert.equal(zi01.inmuebles_criticos_antes, 0);
  assert.equal(zi01.inmuebles_altos_antes, 0);
  assert.equal(zi01.costo_reubicar_cop, 0);
  assert.equal(zi01.costo_fase_estructural_cop, 0);
  assert.equal(zi01.costo_fase_48h_cop, 350_000);
  assert.equal(zi01.costo_plan_recomendado_cop, 350_000);
});
