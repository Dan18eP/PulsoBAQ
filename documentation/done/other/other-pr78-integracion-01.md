# Cierre de Auditoría e Integración: PR #78 (`feat/gsd-qvac-yolo-fzap-ecosystem`)

- **Área:** `other` (revisión e integración sobre `codex/pr-integration-review`)
- **PR:** https://github.com/Dan18eP/PulsoBAQ/pull/78
- **Base conciliada:** `develop` tras PR #79 (`97087efc9477a14b65b3583c3993ed4b4c0c1c46`)
- **MERGE_HEAD:** `7fc3ee924651f78303903c0f0e6aa82f005f9fa8` (`origin/feat/gsd-qvac-yolo-fzap-ecosystem`)

## Correcciones aplicadas durante la auditoría
1. **`apps/api/src/infrastructure/messaging/fzapAdapter.ts`**:
   - Eliminada la generación ficticia `fzap-${Date.now()}` en `extractMessageId()` cuando la respuesta del gateway no trae identificador de proveedor; ahora devuelve `null`.
   - `postJson()` rechaza explícitamente respuestas HTTP 2xx con cuerpo vacío/inválido, flags `ok: false` / `success: false` / `status: "failed" | "error"`, campo `error` o ausencia de `messageId` verificable (devolviendo `{ status: "failed" }`, nunca `accepted`).
   - `downloadMedia()` verifica `Content-Length` y lee en chunks con tope estricto de `MAX_MEDIA_BYTES` (5 MB) sin cargar respuestas sobredimensionadas en RAM.
2. **`apps/api/src/interfaces/routes/webhooks-fzap.ts` y `apps/api/src/interfaces/routes/campo.ts`**:
   - Límite temprano `HTTP 413` por `Content-Length > 8 MB` antes de parsear JSON en `/api/webhooks/fzap`, `/api/campo/vision-analyze` y `/api/campo/transcribe`.
   - Validación estricta de tamaño decodificado (`<= 5 MB`) en audio base64 y acotación de mapas en memoria (`MAX_CACHE_ENTRIES = 2000`) en webhook FZAP.
3. **`apps/api/src/application/alerts/alerts-service.ts`**:
   - Propagación de `waGroup.error` en canal `WHATSAPP` cuando `sendTestAlert` no está configurado y falla el envío grupal.
4. **`apps/api/tests/fzap-whatsapp.test.ts`**:
   - Agregada regresión para respuestas 200 sin ID, `ok: false`, cuerpo no JSON y payload `413` en webhook FZAP.
5. **Conciliación de conflictos sin regresiones**:
   - Conservadas las correcciones de `develop` (`tools.ts`, `assistant.ts`, `sdk-runtime.ts` en memoria, `planApi.ts`, `qvacBriefHelpers.ts`, tarjeta de bienvenida de Pulsi en `AssistantDrawer.tsx` y flujo atómico/`VisitHistoryPanel` en `CampoPage.tsx`).
   - Combinadas las rutas en `app.ts`, canal `WHATSAPP` en `planTypes.ts`/`planApi.ts`/`RainAlertsConsole.tsx`, badge de vigías en `GestionPage.tsx`, ambos contextos `.planning/` y `documentation/changelog/10-12-2026-changelog.md`.

## Verificación exacta sobre el árbol combinado
- `npm run typecheck --prefix apps/api --workspaces=false`: `exit 0`
- `npm run build --prefix apps/api --workspaces=false`: `exit 0`
- `npm run typecheck --prefix apps/web --workspaces=false`: `exit 0`
- `npm run build --prefix apps/web --workspaces=false`: `exit 0` (`vite build`, `2493 modules transformed`)
- `node scripts/verify_all.mjs`: `9 PASS, 0 FAIL, 3 SKIPPED`
  - `api-unit-tests`: `56 passed, 0 failed, 1 skipped`
  - `api-typecheck`: `PASS` (`tsc --noEmit`)
  - `web-unit-tests`: `54 passed, 0 failed, 0 skipped`
  - `web-typecheck`: `PASS` (`tsc --noEmit`)
  - `web-build`: `PASS` (`vite build`)
  - `etl-python-tests`: `8 passed in 0.80s`
  - `qvac-eval-self-test`: `PASS`
  - `optional-wdk-tests`: `15 passed, 0 failed, 0 skipped`
  - `optional-p2p-tests`: `6 passed, 0 failed, 1 skipped` *(Holesail público omitido salvo `PULSO_TEST_PUBLIC_DHT=1`)*
  - `optional-qvac-local-tests`: `SKIPPED` *(dependencias locales no instaladas)*
  - `optional-vision-tests`: `SKIPPED` *(dependencias Python `cv2/fastapi/numpy/torch/ultralytics/pytest` no instaladas)*
  - `optional-e2e-isolated-db`: `SKIPPED` *(no se re-ejecutó PostgreSQL aislado)*

## Límites explícitos
- Sin llamadas reales a QVAC, WhatsApp FZAP, Telegram, SMSGate ni Sepolia testnet.
- Sin ejecución de worker Python `apps/vision` por dependencias opcionales no instaladas en este host.
