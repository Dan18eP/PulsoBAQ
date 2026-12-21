# BACKEND-INFRA-MONOREPO-POSTGRES-AUTH-01: Infraestructura Monorepo, Open-Source, Railway, PostgreSQL y `better-auth` RBAC

* **Área:** `backend` (y raíz de monorepo asignada a `HU-01`)
* **Tarea Notion / GitHub Issue:** `HU-01` — [#1](https://github.com/Dan18eP/PulsoBAQ/issues/1)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/infra-monorepo-postgres-auth`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Bases open-source: [LICENSE](../../../LICENSE) (MIT), [README.md](../../../README.md) con créditos y atribuciones explícitas (Tether / QVAC / Pear / Holesail, *Territorio Previene*, MiCiudad, `datos.gov.co`, Open-Meteo y librerías abiertas) y [.gitignore](../../../.gitignore).
* [x] Configuración local y de despliegue en Railway: [docker-compose.yml](../../../docker-compose.yml) (PostgreSQL 16), [.env.example](../../../.env.example), [railway.toml](../../../railway.toml) y [Dockerfile](../../../Dockerfile).
* [x] Monorepo `pnpm` ([package.json](../../../package.json), [pnpm-workspace.yaml](../../../pnpm-workspace.yaml) con `allowBuilds` para `esbuild` y `@tailwindcss/oxide`).
* [x] Esquema Drizzle ORM PostgreSQL ([schema.ts](../../../apps/api/src/infrastructure/db/schema.ts)) para tablas del dominio (`zonas_amenaza`, `inmuebles`, `hogares`, `eventos_historicos`, `estaciones_lluvia`, `lluvia_horaria`, `costos_referencia`, `visitas_campo`, `notificaciones_log`, `data_quality_reports`) y tablas de `better-auth`.
* [x] Autenticación real `better-auth` y middleware RBAC ([auth.ts](../../../apps/api/src/infrastructure/auth/auth.ts), [middleware.ts](../../../apps/api/src/infrastructure/auth/middleware.ts)) + script idempotente de usuarios semilla ([seed-users.ts](../../../apps/api/src/infrastructure/db/seed-users.ts)).
* [x] Shell base `apps/web` con Vite proxy `/api`, Tailwind CSS v4 y cliente `better-auth` ([vite.config.ts](../../../apps/web/vite.config.ts), [auth-client.ts](../../../apps/web/src/lib/auth-client.ts), [api.ts](../../../apps/web/src/lib/api.ts)).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `LICENSE`, `README.md`, `.gitignore`, `.env.example`, `docker-compose.yml`, `railway.toml`, `Dockerfile`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`
* `docs/arquitectura-tecnica-stack.md` (nota de Railway y licencia MIT)
* `apps/api/**` (`package.json`, `tsconfig.json`, `drizzle.config.ts`, `src/**`, `tests/rbac.test.ts`)
* `apps/web/**` (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/**`)

Confirmación: No se modificaron `scripts/`, `data/`, ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm install; pnpm typecheck; pnpm build; pnpm test
```
* **Resultado observado:**
  * `pnpm typecheck` (`@pulsobq/api` y `@pulsobq/web`): código de salida `0`.
  * `pnpm build` (`@pulsobq/web` Vite + `@pulsobq/api` `tsc`): código de salida `0`.
  * `pnpm test` (`tsx --test tests/*.test.ts`): `3/3` pruebas aprobadas (`hasRequiredRole`, `GET /api/health`, rechazo `401` sin sesión en `/api/gestion/me` y `/api/campo/me`).
  * *Nota:* `docker compose up -d`, `pnpm db:push` y `pnpm db:seed-users` quedan listos para ejecutar en cuanto se inicie Docker Desktop en la máquina local (o tras desplegar PostgreSQL en Railway).
