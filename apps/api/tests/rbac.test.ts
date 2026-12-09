import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.js";
import { hasRequiredRole } from "../src/infrastructure/auth/middleware.js";

test("hasRequiredRole valida permisos RBAC correctamente", () => {
  assert.equal(hasRequiredRole("gestor_riesgo", ["gestor_riesgo"]), true);
  assert.equal(hasRequiredRole("funcionario_campo", ["gestor_riesgo"]), false);
  assert.equal(
    hasRequiredRole("funcionario_campo", ["funcionario_campo", "gestor_riesgo"]),
    true,
  );
  assert.equal(hasRequiredRole(undefined, ["gestor_riesgo"]), false);
});

test("GET /api/health responde ok sin requerir autenticacion", async () => {
  const app = createApp();
  const res = await app.request("/api/health");
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok: boolean; service: string };
  assert.equal(body.ok, true);
  assert.equal(body.service, "pulsobq-api");
});

test("Rutas protegidas /api/gestion/me y /api/campo/me rechazan peticiones sin sesion", async () => {
  const app = createApp();
  const resGestion = await app.request("/api/gestion/me");
  const resCampo = await app.request("/api/campo/me");
  assert.equal(resGestion.status, 401);
  assert.equal(resCampo.status, 401);
});
