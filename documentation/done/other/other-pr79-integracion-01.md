# Cierre de Integración: PR #79 (`codex/operational-plan-phases` + `develop` `29d745d`)

- **Área:** `other` (revisión e integración sobre `codex/pr-integration-review`)
- **PR:** https://github.com/Dan18eP/PulsoBAQ/pull/79
- **HEAD base del merge:** `29d745d` (`Merge pull request #80 from Dan18eP/feat/web-map-real-buildings-auras`)
- **MERGE_HEAD:** `b7f6d300d37ae43c9665c3dc0310d9796fc0209b` (`origin/codex/operational-plan-phases`)

## Decisiones de conciliación
- `tools.ts`, `assistant.ts`, `qvac-telegram.test.ts`, `planApi.ts`, `qvacBriefHelpers.ts`, `gestionSimulationConsistency.test.ts` y `qvacBrief.test.ts`: se mantuvo la base actualizada de `develop` (`29d745d`), reforzando en `assistant.ts` la abstención ante `personas_vulnerables_critico_despues == null` además de `k_anonimato_critico_suprimido`.
- `Dockerfile`: se conservó `COPY data/open_data/ ./data/open_data/` requerido por el catálogo abierto del PR #79.
- `apps/api/tests/operational-phases.test.ts`: ajustada aserción a `personas_vulnerables_critico_despues`.
- `documentation/changelog/10-12-2026-changelog.md`: conservadas ambas bitácoras sin marcadores de conflicto.
- Escaneo completo del árbol de trabajo sin marcadores `<<<<<<<`, `=======` ni `>>>>>>>`.

## Verificación exacta sobre el árbol combinado (pre-commit de merge)
- `npm run typecheck --prefix apps/api --workspaces=false`: `exit 0`
- `npm run build --prefix apps/api --workspaces=false`: `exit 0`
- `npm run typecheck --prefix apps/web --workspaces=false`: `exit 0`
- `npm run build --prefix apps/web --workspaces=false`: `exit 0` (`vite build`, `2493 modules transformed`)
- `node scripts/verify_all.mjs`: `9 PASS, 0 FAIL, 3 SKIPPED`
  - `api-unit-tests`: `50 passed, 0 failed, 1 skipped`
  - `api-typecheck`: `PASS` (`tsc --noEmit`)
  - `web-unit-tests`: `52 passed, 0 failed, 0 skipped`
  - `web-typecheck`: `PASS` (`tsc --noEmit`)
  - `web-build`: `PASS` (`vite build`)
  - `etl-python-tests`: `8 passed in 1.18s`
  - `qvac-eval-self-test`: `PASS`
  - `optional-wdk-tests`: `15 passed, 0 failed, 0 skipped`
  - `optional-p2p-tests`: `6 passed, 0 failed, 1 skipped` *(Holesail público omitido salvo `PULSO_TEST_PUBLIC_DHT=1`)*
  - `optional-qvac-local-tests`: `SKIPPED` *(dependencias locales no instaladas)*
  - `optional-vision-tests`: `SKIPPED` *(dependencias Python `cv2/fastapi/numpy/torch/ultralytics/pytest` no instaladas)*
  - `optional-e2e-isolated-db`: `SKIPPED` *(no se re-ejecutó PostgreSQL aislado sobre este merge)*

## Límites explícitos
- Este merge **no** fue re-ejecutado contra PostgreSQL (`operational-postgres.integration.ts` ni `pulso-operational-qa`).
- No se realizaron llamadas reales a QVAC, SMSGate, Telegram ni Sepolia testnet.
