# OTHER-INFRA-DOCKER-01: Build Docker reproducible con lockfile y .dockerignore (HU-01 / HU-17)

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-01 · Infraestructura Monorepo, PostgreSQL en Docker, Drizzle y better-auth RBAC` / `HU-17` (Issues `#1`, `#17`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/infra-docker-reproducible`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Creación de `.dockerignore` excluyendo `node_modules`, `dist`, `.git`, `.env`, `.env.*` (preservando `.env.example`), `.state`, `challenge/`, `.venv` y caché.
* [x] `Dockerfile` copia `pnpm-lock.yaml` e instala con `pnpm install --frozen-lockfile --network-concurrency 4 --fetch-timeout 180000 --fetch-retries 5`.
* [x] Compilación limpia de `@pulsobq/web` y `@pulsobq/api` sin depender de `node_modules` del host.
* [x] Verificado en conjunto con `fix/api-deploy-readiness` dentro del contenedor ejecutando desde `/app`: rutas SPA (`/`, `/campo`, `/gestion` -> HTTP 200), `/api/health/live` -> 200, `/api/health` y `/api/health/ready` -> 503 con BD desconectada, `/api/no-existe` -> 404 JSON y arranque bloqueado si faltan secretos de producción.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `.dockerignore` — Exclusión de `node_modules`, `dist`, estados privados, `challenge/` y secretos del contexto Docker.
* `Dockerfile` — Instalación reproducible con `pnpm-lock.yaml` (`--frozen-lockfile`) y build limpio de `@pulsobq/web` + `@pulsobq/api`.
* `documentation/done/other/other-infra-docker-hu01-01.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos de `apps/`, `scripts/` ni `challenge/` en esta rama.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
# Verificación combinada con fix/api-deploy-readiness (revertiendo apps/api antes del commit):
docker build -t pulsobq-verify:local .
docker run --rm pulsobq-verify:local
# Prueba de rutas SPA y health/readiness en contenedor en ejecución en :13001
```
* **Resultado observado:** Build limpio completado (`269` módulos Vite + `tsc -p tsconfig.json`); fallo rápido `EXIT:1` sin secretos; `/` `/campo` `/gestion` HTTP `200`, `/api/health/live` HTTP `200`, `/api/health` y `/api/health/ready` HTTP `503` (`db: disconnected`), `/api/no-existe` HTTP `404`.
