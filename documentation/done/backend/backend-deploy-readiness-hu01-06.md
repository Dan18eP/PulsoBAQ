# BACKEND-DEPLOY-READINESS-06: Rutas independientes de cwd, readiness real, validación de producción y WDK/P2P opcionales (HU-01 / HU-17)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-01 · Infraestructura Monorepo, PostgreSQL en Docker, Drizzle y better-auth RBAC` (Issues `#1`, `#17`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/api-deploy-readiness`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] `resolveWebDist` resuelve `apps/web/dist` independientemente del `process.cwd()` (usando `import.meta.url` como ruta primaria).
* [x] Distinción entre liveness (`GET /api/health/live` -> HTTP 200 sin depender de BD) y readiness (`GET /api/health` y `GET /api/health/ready` -> HTTP 200 solo si PostgreSQL y config de producción están listas; HTTP 503 `ok: false` en caso contrario).
* [x] `validateProductionEnv` valida `DATABASE_URL`, `BETTER_AUTH_SECRET` (>= 32 caracteres y distinto de secretos de ejemplo) y `BETTER_AUTH_URL` / `RAILWAY_PUBLIC_DOMAIN` sin imprimir valores secretos.
* [x] `apps/api/tsconfig.json` excluye `src/infrastructure/wdk` y `src/infrastructure/p2p` para mantenerlos opcionales sin romper la compilación limpia de `@pulsobq/api`.
* [x] Pruebas unitarias cubren liveness/readiness (`200` vs `503`), servicio de rutas SPA (`/` y `/campo`) + assets + `404` JSON en `/api/*`, y validación de producción sin fugas de secretos.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/app.ts` — `resolveWebDist`, endpoints `/api/health/live`, `/api/health/ready`, `/api/health`, y guardia `404` JSON para `/api/*`.
* `apps/api/src/infrastructure/config/env.ts` — Carga de `.env` independiente de `cwd` y `validateProductionEnv`.
* `apps/api/src/server.ts` — Validación obligatoria en arranque cuando `NODE_ENV=production`.
* `apps/api/tsconfig.json` — Exclusión de `src/infrastructure/wdk` y `src/infrastructure/p2p`.
* `apps/api/tests/rbac.test.ts` — Pruebas de liveness, readiness, `validateProductionEnv` y SPA fallback.
* `documentation/done/backend/backend-deploy-readiness-hu01-06.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsc -p apps/api/tsconfig.json --noEmit
./apps/api/node_modules/.bin/tsx --test apps/api/tests/*.test.ts
./apps/api/src/infrastructure/wdk/node_modules/.bin/tsc --noEmit -p apps/api/src/infrastructure/wdk/tsconfig.json
```
* **Resultado observado:** `tsc --noEmit` sin errores en `@pulsobq/api` ni en `@pulsobq/wdk-ledger`; `32/32` pruebas de backend aprobadas.
