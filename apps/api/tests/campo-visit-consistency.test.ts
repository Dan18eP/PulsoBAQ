import assert from "node:assert/strict";
import test from "node:test";
import {
  createCampoVisitasService,
  formatBogotaDate,
  type CampoVisitasRepository,
  type VisitaRecord,
} from "../src/application/campo/campo-service.js";
import type { InmuebleRow } from "../src/application/risk/inmuebles-service.js";

function createMockInmueble(overrides: Partial<InmuebleRow> = {}): InmuebleRow {
  return {
    idInmueble: "INM-2026-01",
    codigoPredial: null,
    direccionAprox: "Calle 50 # 20-10",
    barrio: "San Isidro",
    localidad: "Localidad Suroriente",
    latitud: 10.96,
    longitud: -74.78,
    idZona: "ZI-01",
    tipoAmenaza: "inundacion",
    fuenteAmenaza: "Cauce",
    nivelAmenaza: "alta",
    distanciaCauceM: 20,
    distanciaVegetacionM: null,
    pendienteTerrenoPct: 3,
    uso: "Residencial",
    estrato: 1,
    tipoOcupacion: "Informal",
    materialPredominante: "Madera",
    numPisos: 1,
    anioConstruccionAprox: 2026,
    estadoEstructural: "Malo",
    areaConstruidaM2: 45,
    tieneAlcantarillado: false,
    tieneMuroContencion: false,
    eventosPrevios: 2,
    fechaUltimoEvento: "2025-10-01",
    numHogares: 1,
    numPersonas: 4,
    menores5: 1,
    adultosMayores: 0,
    personasDiscapacidad: 0,
    avaluoCatastralCop: null,
    fechaUltimaVisita: null,
    sinVisitaTecnica: true,
    imputacionesJson: {},
    scoreAmenaza: 0.96,
    vulnFisica: 0.94,
    vulnSocial: 0.72,
    exposicionFactor: 1.15,
    puntajeRiesgo: 91,
    nivelRiesgo: "CRITICO",
    medidaRecomendada: "REUBICAR",
    posicionPriorizacion: 1,
    factoresExplicativosJson: [
      { factor: "estado_estructural Malo", componente: "vuln_fisica", impacto: "+18 pts" },
    ],
    geometryGeojson: null,
    updatedAt: new Date("2026-12-09T12:00:00Z"),
    ...overrides,
  };
}

function createTransactionalMockRepo(options: { failRecalc?: boolean } = {}) {
  let committedInmueble = createMockInmueble();
  let committedVisitas: VisitaRecord[] = [];
  let seq = 1;
  let recalcCalls = 0;

  const repo: CampoVisitasRepository = {
    async listPriority() {
      return {
        items: [],
        total: 1,
        pendientes_2026_sin_visita: committedInmueble.sinVisitaTecnica ? 1 : 0,
        page: 1,
        pageSize: 50,
      };
    },
    async runVisitTransaction(fn) {
      let draftInmueble = structuredClone(committedInmueble);
      const draftVisitas = structuredClone(committedVisitas);

      const result = await fn({
        async findExistingByIdempotencyKey(idInmueble, key) {
          return (
            draftVisitas.find(
              (v) => v.idInmueble === idInmueble && v.idempotencyKey === key,
            ) ?? null
          );
        },
        async findInmueble(idInmueble) {
          return draftInmueble.idInmueble === idInmueble ? draftInmueble : null;
        },
        async countInmuebles() {
          return 1;
        },
        async insertVisita(data) {
          const row: VisitaRecord = {
            id: seq++,
            idInmueble: data.idInmueble,
            funcionarioUserId: data.funcionarioUserId,
            estadoEstructuralReportado: data.estadoEstructuralReportado,
            esObraNueva2026: data.esObraNueva2026,
            observaciones: data.observaciones,
            idempotencyKey: data.idempotencyKey,
            createdAt: new Date("2026-12-10T03:30:00Z"),
          };
          draftVisitas.push(row);
          return row;
        },
        async updateInmuebleAfterVisit(_id, patch) {
          draftInmueble = {
            ...draftInmueble,
            estadoEstructural: patch.estadoEstructural,
            fechaUltimaVisita: patch.fechaUltimaVisita,
            sinVisitaTecnica: false,
            anioConstruccionAprox: patch.anioConstruccionAprox,
            updatedAt: patch.updatedAt,
          };
        },
        async recalculateAllRisk() {
          recalcCalls += 1;
          if (options.failRecalc) {
            throw new Error("Simulated recalculation failure");
          }
          draftInmueble = {
            ...draftInmueble,
            puntajeRiesgo: 62,
            nivelRiesgo: "MODERADO",
          };
          return 1;
        },
      });

      committedInmueble = draftInmueble;
      committedVisitas = draftVisitas;
      return result;
    },
  };

  return {
    repo,
    getState: () => ({
      inmueble: committedInmueble,
      visitas: committedVisitas,
      recalcCalls,
    }),
  };
}

test("Fallo en recálculo revierte visita y estado del inmueble en la misma transacción", async () => {
  const { repo, getState } = createTransactionalMockRepo({ failRecalc: true });
  const service = createCampoVisitasService(repo);

  await assert.rejects(
    service.registerCampoVisita(
      {
        id_inmueble: "INM-2026-01",
        estado_estructural_reportado: "Bueno",
        es_obra_nueva_2026: true,
        idempotency_key: "visit-key-1",
      },
      "user-campo-1",
    ),
    /Simulated recalculation failure/,
  );

  const state = getState();
  assert.equal(state.visitas.length, 0);
  assert.equal(state.inmueble.sinVisitaTecnica, true);
  assert.equal(state.inmueble.fechaUltimaVisita, null);
  assert.equal(state.inmueble.puntajeRiesgo, 91);
});

test("POST visita idempotente no duplica visitas y usa fecha local America/Bogota", async () => {
  // 2026-12-10T03:30:00Z corresponde a 2026-12-09 22:30 en America/Bogota (UTC-5)
  const utcNight = new Date("2026-12-10T03:30:00Z");
  assert.equal(formatBogotaDate(utcNight), "2026-12-09");

  const { repo, getState } = createTransactionalMockRepo();
  const service = createCampoVisitasService(repo, () => utcNight);

  const first = await service.registerCampoVisita(
    {
      id_inmueble: "INM-2026-01",
      estado_estructural_reportado: "Bueno",
      es_obra_nueva_2026: true,
      idempotency_key: "visit-key-bogota",
    },
    "user-campo-1",
  );
  assert.ok(first);
  assert.equal(first.deduplicado, false);
  assert.equal(first.inmueble_actualizado.puntaje_riesgo, 62);
  assert.equal(getState().inmueble.fechaUltimaVisita, "2026-12-09");
  assert.equal(getState().visitas.length, 1);

  const retry = await service.registerCampoVisita(
    {
      id_inmueble: "INM-2026-01",
      estado_estructural_reportado: "Bueno",
      es_obra_nueva_2026: true,
      idempotency_key: "visit-key-bogota",
    },
    "user-campo-1",
  );
  assert.ok(retry);
  assert.equal(retry.deduplicado, true);
  assert.equal(retry.visita.id, first.visita.id);
  assert.equal(getState().visitas.length, 1);
  assert.equal(getState().recalcCalls, 1);
});
