import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateVigiaWarning, type WarningSignal } from "../src/application/vigia/early-warning.js";

const now = new Date("2026-12-09T15:00:00Z");
const edge: WarningSignal = {
  origin: "edge", ownerId: "camera-owner", occurredAt: new Date(now.getTime() - 10_000),
  confidence: 0.9, status: "pending", threatType: "inundacion",
};
const manual = { ...edge, origin: "manual", ownerId: "driver", confidence: null };
const forecast = { source: "Open-Meteo" as const, validAt: "2026-12-09T16:00:00Z", probability: 80 };

test("eleva una señal corroborada con lluvia prevista", () => {
  const outcome = evaluateVigiaWarning([edge, manual], forecast, now);
  assert.equal(outcome.priority, "alta");
  assert.equal(outcome.proposeMitigation, true);
});

test("control seco, reporte aislado, aportes del mismo titular y falta de pronóstico", () => {
  assert.equal(evaluateVigiaWarning([], forecast, now).priority, "sin_senal");
  for (const signals of [[manual], [edge, {...manual, ownerId: edge.ownerId}]]) {
    assert.equal(evaluateVigiaWarning(signals, forecast, now).priority, "revision");
  }
  assert.equal(evaluateVigiaWarning([edge, manual], null, now).proposeMitigation, false);
});

test("la persistencia permite proponer un plan cuando falta pronóstico", () => {
  const previous = { ...edge, occurredAt: new Date(now.getTime() - 90_000) };
  assert.equal(evaluateVigiaWarning([edge, previous, manual], null, now).priority, "alta");
});
