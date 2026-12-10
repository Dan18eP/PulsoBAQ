# OTHER-GSD-QVAC-YOLO-FZAP-03: Integración Ecosistema QVAC Local, Visión Edge (`/campo`), Vigías MIV y WhatsApp FZAP

* **Área:** `other`
* **Rama Git:** `feat/gsd-qvac-yolo-fzap-ecosystem` (base `develop`)
* **Responsable:** `Equipo PulsoBQ / Antigravity`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación Completados
* [x] **Fase 1:** Sincronización de `tools.ts`, `assistant.ts`, `GestionPage.tsx`, `qvacBriefHelpers.ts` y suites de prueba con el contrato `personas_vulnerables_*` (PR `#75`); extracción de motor conversacional agnóstico `citizenChatEngine.ts` reutilizado por Telegram, Portal Web y WhatsApp.
* [x] **Fase 2:** Puente `visionBridge.ts` y endpoint `POST /api/campo/vision-analyze` protegido por RBAC (`funcionario_campo`); controles en `/campo` (*"Analizar foto en borde (sin guardar)"* + *"Dictar nota por voz"* hacia `/api/campo/transcribe`); rediseño MIV de `GestionVigias.tsx` y pestaña `4. Vigías Comunitarios` con KPIs, filtros por estado/zona, salto al mapa 2.5D y badge de pendientes; consulta abierta RAG (`buscar_orientacion_abierta`) en `AssistantDrawer.tsx`.
* [x] **Fase 3:** Adaptador `fzapAdapter.ts` y webhook `POST /api/webhooks/fzap` (secreto con comparación constante, texto + audio Whisper/TTS, exclusión de grupos/fromMe); canal `"WHATSAPP"` en `alerts-service.ts`, `alerts.ts`, `vigia-operations.ts` y `RainAlertsConsole.tsx` respetando `acepta_notificaciones = True` (Ley 1581) + difusión agregada a grupo comunitario `@g.us`; enlaces sanitizados Bot/Grupo WhatsApp en `AssistantDrawer.tsx`.
* [x] **Fase 4:** Empaquetado híbrido para 20 GB RAM + AMD Vega 7 (`docker-compose.edge.yml` con FZAP en `127.0.0.1:8085` y `scripts/start_edge_node.ps1` con perfiles `light`, `full` y `p2p`), documentación actualizada en `README.md`, `docs/arquitectura-tecnica-stack.md` y `.planning/`.

---

## 2. Archivos Principales Creados o Modificados
* `apps/api/src/infrastructure/ai/citizenChatEngine.ts` [NEW]
* `apps/api/src/infrastructure/ai/visionBridge.ts` [NEW]
* `apps/api/src/infrastructure/messaging/fzapAdapter.ts` [NEW]
* `apps/api/src/interfaces/routes/webhooks-fzap.ts` [NEW]
* `apps/api/tests/fzap-whatsapp.test.ts` [NEW]
* `apps/api/src/application/alerts/alerts-service.ts`, `apps/api/src/interfaces/routes/alerts.ts`, `apps/api/src/interfaces/routes/campo.ts`, `apps/api/src/interfaces/routes/vigia-operations.ts`, `apps/api/src/app.ts`, `apps/api/src/infrastructure/config/env.ts`
* `apps/web/src/components/ui/PulsoIcon.tsx`, `apps/web/src/features/campo/` (`CampoPage.tsx`, `campoApi.ts`, `types.ts`, `tests/campo.test.cjs`), `apps/web/src/features/vigia/GestionVigias.tsx`, `apps/web/src/features/gestion/` (`GestionPage.tsx`, `planApi.ts`, `planTypes.ts`, `RainAlertsConsole.tsx`, `qvacBriefHelpers.ts`), `apps/web/src/features/consulta/` (`assistantApi.ts`, `components/AssistantDrawer.tsx`, `tests/citizenAssistant.test.ts`)
* `docker-compose.edge.yml` [NEW], `scripts/start_edge_node.ps1` [NEW], `.env.example`, `README.md`, `docs/arquitectura-tecnica-stack.md`

---

## 3. Verificación Registrada
* `pnpm --filter @pulsobq/api test` → `52` tests (`51` pass, `0` fail, `1` skipped pre-existente vigía).
* `node --test apps/web/tests/*.test.ts` → `33` pass, `0` fail.
* `npx tsx --test apps/web/src/features/campo/tests/campo.test.cjs` → `7` pass, `0` fail (`web-unit-tests`: `40/40`).
* `pnpm --filter @pulsobq/web typecheck` y `pnpm --filter @pulsobq/web build` → exit 0 (`2475` módulos).
* `qvac-local` (`tsc --noEmit` + `tsx --test tests/*.test.ts`) → `3/3` pass.
* `apps/vision` (`optional-vision-tests`) → `1` passed.
* `etl-python-tests` (`8/8` pass) y `qvac-eval-self-test` → PASS.
* Nota sobre `api-typecheck`: todos los archivos núcleo y nuevos de `apps/api` compilan con 0 errores tras exportar `CitizenChatEngine`; los únicos `TS2307` reportados por `tsc --noEmit` en `apps/api` pertenecen al módulo opcional `src/infrastructure/wdk/` cuando `wdk/node_modules` no está instalado localmente.
