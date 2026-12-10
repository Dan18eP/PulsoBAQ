# FRONTEND-WEB-GESTION-SYNC-HU04-HU06-HU07-10: Sincronización de `/gestion` con datos y contratos reales (HU-04, HU-06, HU-07)

* **Área:** `frontend`
* **Tarea / Issue:** `Part of [HU-09] (#9) y [HU-10] (#10)`, integrando HU-04 (PR #33), HU-06 (PR #31) y contrato de HU-07 (PR #35)
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `fix/web-gestion-sync-hu04-hu06-hu07`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] **Simulador alineado 1:1 con HU-06:** `applySimulationToInmuebles` replica `simulateMitigationPlan` de `apps/api/src/domain/plan/zone-planner.ts` (medida efectiva = `REUBICAR` si el predio lo recomienda, si no `medida_principal` de la zona; en `fase_48h` los no-48h pasan a `VIGILAR` solo si es obra 2026 sin visita, si no `COMUNICAR`; `fase_estructural` no toca los de horizonte 48h). El recoloreo 2.5D cuadra con `POST /api/gestion/plan/simulate`.
* [x] **Capas abiertas reales (HU-04):** `OpenDataLayerToggle` muestra los datos de `data/open_data/` (5 estaciones de bomberos, 21 Planes Comunitarios `9hmq-wa9y` con puntos de encuentro y rutas, y conteos del `manifest.json`: 417 arroyos, 189 barrios POT, 2.301 / 10.474 polígonos de amenaza). Sigue apagado por defecto y aislado del sample.
* [x] **Lluvia / SMS honesto (HU-07):** `RainAlertsConsole` rotula si los eventos vienen de la API (PostgreSQL) o del replay histórico de septiembre 2026, y no los presenta como vigencia actual. El despacho envía solo `id_zona`, `canal`, `mensaje` y, opcionalmente, `destinatario_prueba` (vacío = `SMS_TEST_RECIPIENT` del backend). La bitácora se lee de `GET /api/gestion/alerts/log` (`notificaciones_log`).

---

## 2. Archivos Creados o Modificados
* `apps/web/src/features/gestion/planApi.ts` — simulador espejo de HU-06, `fetchNotificationAuditLogs`, dispatch conforme al contrato de HU-07.
* `apps/web/src/features/gestion/planTypes.ts` — `NotificationAuditLogEntry` con campos opcionales y estados `ERROR_ENVIO`.
* `apps/web/src/features/gestion/GestionPage.tsx` — pasa `zonePlans` al simulador y `isHistoricalReplayFallback` a la consola.
* `apps/web/src/features/gestion/components/OpenDataLayerToggle.tsx` — datos reales de HU-04.
* `apps/web/src/features/gestion/components/RainAlertsConsole.tsx` — etiquetado de vigencia, bitácora real, teléfono opcional.
* `apps/web/src/features/gestion/openDataBomberos.json`, `openDataPlanesComunitarios.json`, `openDataManifest.json` — copias exactas de `data/open_data/` (livianas, 2.8 KB / 42 KB / 2 KB).
* `documentation/done/frontend/frontend-web-gestion-sync-hu04-hu06-hu07-10.md` y `documentation/changelog/09-12-2026-changelog.md`.

Confirmación: no se modificaron `apps/api/`, `apps/web/src/components/map/`, `App.tsx`, `scripts/`, `data/` ni `challenge/`.

---

## 3. Notas de contrato
* `GET /api/gestion/alerts/rain`, `POST /api/gestion/alerts/dispatch` y `GET /api/gestion/alerts/log` pertenecen al PR #35 (HU-07), aún abierto al momento de esta entrega; mientras no esté en `develop`, la consola usa el fallback rotulado como replay histórico.
* Los 3 JSON de `open_data` son copias estáticas para no empaquetar los 21 MB de `amenazas_2.geojson`; si HU-04 se re-ejecuta, hay que recopiarlos.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/web && npm run typecheck && npm run build && node --experimental-strip-types --test tests/*.test.ts
```
* `tsc --noEmit` → 0 errores.
* `vite build` → `✓ 115 modules transformed · built in 11.81s`.
* Tests de `apps/web` → `10/10` aprobados (HU-08 y Map25D).
* No se probó contra PostgreSQL/API en vivo (Docker sin permisos en esta máquina); la validación de contratos fue por lectura del código de HU-06 y HU-07.
