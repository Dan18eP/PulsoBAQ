import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createApp, resolveWebDist } from "../src/app.js";
import { hasRequiredRole } from "../src/infrastructure/auth/middleware.js";
import { validateProductionEnv } from "../src/infrastructure/config/env.js";

test("hasRequiredRole valida permisos RBAC correctamente", () => {
  assert.equal(hasRequiredRole("gestor_riesgo", ["gestor_riesgo"]), true);
  assert.equal(hasRequiredRole("funcionario_campo", ["gestor_riesgo"]), false);
  assert.equal(
    hasRequiredRole("funcionario_campo", ["funcionario_campo", "gestor_riesgo"]),
    true,
  );
  assert.equal(hasRequiredRole(undefined, ["gestor_riesgo"]), false);
});

test("GET /api/health/live responde 200 y readiness refleja dependencia de PostgreSQL", async () => {
  const appDown = createApp({
    checkDb: async () => false,
    validateEnv: () => ({ ok: true, errors: [] }),
  });

  const liveRes = await appDown.request("/api/health/live");
  assert.equal(liveRes.status, 200);
  const liveBody = (await liveRes.json()) as { ok: boolean; status: string; service: string };
  assert.equal(liveBody.ok, true);
  assert.equal(liveBody.status, "live");
  assert.equal(liveBody.service, "pulsobq-api");

  const healthDown = await appDown.request("/api/health");
  assert.equal(healthDown.status, 503);
  const downBody = (await healthDown.json()) as { ok: boolean; status: string; db: string };
  assert.equal(downBody.ok, false);
  assert.equal(downBody.status, "not_ready");
  assert.equal(downBody.db, "disconnected");

  const appUp = createApp({
    checkDb: async () => true,
    validateEnv: () => ({ ok: true, errors: [] }),
  });
  const readyRes = await appUp.request("/api/health/ready");
  assert.equal(readyRes.status, 200);
  const readyBody = (await readyRes.json()) as { ok: boolean; status: string; db: string };
  assert.equal(readyBody.ok, true);
  assert.equal(readyBody.status, "ready");
  assert.equal(readyBody.db, "connected");
});

test("validateProductionEnv valida variables obligatorias sin imprimir secretos", () => {
  const secretValue = "secreto-invalido-corto";
  const invalid = validateProductionEnv({
    NODE_ENV: "production",
    DATABASE_URL: "",
    BETTER_AUTH_SECRET: secretValue,
    BETTER_AUTH_URL: "not-a-url",
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors.length, 3);
  assert.equal(invalid.errors.join(" ").includes(secretValue), false);

  const valid = validateProductionEnv({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://user:pass@db.internal:5432/pulsobq",
    BETTER_AUTH_SECRET: "a".repeat(32),
    BETTER_AUTH_URL: "https://pulso.example.com",
  });
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.errors, []);
});

test("Modo produccion sirve /, /campo y assets desde webDist sin depender de cwd y retorna 404 en /api/*", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pulso-web-dist-"));
  try {
    mkdirSync(join(tempRoot, "assets"), { recursive: true });
    writeFileSync(join(tempRoot, "index.html"), "<!doctype html><html><body>PulsoBQ SPA</body></html>");
    writeFileSync(join(tempRoot, "assets", "main.js"), "console.log('ok');");

    const app = createApp({
      isProduction: true,
      webDistDir: tempRoot,
      checkDb: async () => true,
      validateEnv: () => ({ ok: true, errors: [] }),
    });

    const resRoot = await app.request("/");
    assert.equal(resRoot.status, 200);
    assert.ok((await resRoot.text()).includes("PulsoBQ SPA"));

    const resCampo = await app.request("/campo");
    assert.equal(resCampo.status, 200);
    assert.ok((await resCampo.text()).includes("PulsoBQ SPA"));

    const resAsset = await app.request("/assets/main.js");
    assert.equal(resAsset.status, 200);
    assert.ok((await resAsset.text()).includes("console.log"));

    const resUnknownApi = await app.request("/api/no-existe");
    assert.equal(resUnknownApi.status, 404);

    assert.equal(resolveWebDist([tempRoot]), tempRoot);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("Rutas protegidas /api/gestion/me y /api/campo/me rechazan peticiones sin sesion", async () => {
  const app = createApp();
  const resGestion = await app.request("/api/gestion/me");
  const resCampo = await app.request("/api/campo/me");
  assert.equal(resGestion.status, 401);
  assert.equal(resCampo.status, 401);
});
