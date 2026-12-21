# Cierre de Tarea: [other] — Runner automatizado de verificación integral (HU-17 / HU-16)

## Resumen
- **Área:** `other` (`scripts/`)
- **Epica / HU:** `HU-17`, `HU-16`, `HU-20`
- **Issues relacionadas:** `#16`, `#17`, `#21`
- **Rama:** `feat/scripts-verify-all`
- **Estado:** Verificado en entorno local con ejecución reproducible sin dependencias de red externa ni credenciales reales.

## Cambios realizados
- [`scripts/verify_all.mjs`](../../../scripts/verify_all.mjs):
  - Automatiza en secuencia verificaciones requeridas (`api-unit-tests`, `api-typecheck`, `web-unit-tests`, `web-typecheck`, `web-build`, `etl-python-tests`, `qvac-eval-self-test`) usando directamente los entrypoints JS locales (`tsx/dist/cli.mjs`, `typescript/bin/tsc`, `vite/bin/vite.js`) para evitar discrepancias de versión/store de `pnpm` y concatenaciones de shell.
  - Ejecuta módulos opcionales únicamente cuando sus prerrequisitos locales están presentes (`optional-wdk-tests`, `optional-p2p-tests`, `optional-vision-tests`) y soporta ejecución opt-in aislada del circuito PostgreSQL (`optional-e2e-isolated-db` con `PULSO_VERIFY_E2E=1` y `PULSO_E2E_DATABASE_URL`).
  - Reporta de forma explícita `PASS`, `FAIL` o `SKIPPED` con su motivo real (por ejemplo, `optional-vision-tests` omitido cuando faltan `cv2/fastapi/numpy/torch/ultralytics/pytest`, y test público de Holesail DHT omitido salvo `PULSO_TEST_PUBLIC_DHT=1`).

## Verificación ejecutada
- `node scripts/verify_all.mjs`:
  - `api-unit-tests`: `PASS` — 30 passed, 0 failed, 0 skipped
  - `api-typecheck`: `PASS` — `tsc --noEmit`
  - `web-unit-tests`: `PASS` — 25 passed, 0 failed, 0 skipped
  - `web-typecheck`: `PASS` — `tsc --noEmit`
  - `web-build`: `PASS` — `vite build`
  - `etl-python-tests`: `PASS` — 8 passed in 0.69s
  - `qvac-eval-self-test`: `PASS` — `qvac_knowledge_and_eval.py --self-test`
  - `optional-wdk-tests`: `PASS` — 14 passed, 0 failed, 0 skipped
  - `optional-p2p-tests`: `PASS` — 6 passed, 0 failed, 1 skipped (Holesail público omitido salvo `PULSO_TEST_PUBLIC_DHT=1`)
  - `optional-vision-tests`: `SKIPPED` — dependencias Python (`cv2/fastapi/numpy/torch/ultralytics/pytest`) no instaladas en el host
  - `optional-e2e-isolated-db`: `SKIPPED` — opt-in (`PULSO_VERIFY_E2E=1` + `PULSO_E2E_DATABASE_URL`)

## Límites explícitos
- No ejecuta llamadas reales a QVAC, SMSGate, Telegram ni Sepolia testnet.
- El circuito E2E PostgreSQL aislado (`apps/api/tests/e2e-full-circuit.integration.ts`) vive en el PR #71 y es opt-in para no tocar `.env` ni la BD local del desarrollador.
