# BACKEND-PLAN-SIMULADOR-LEY1581-HU06-03: API Plan 14 Zonas, Simulador Antes/Después (`factorE=0`), Costeo COP y Ley 1581

* **Área:** `backend`
* **Tarea Notion / GitHub Issue:** `HU-06` — [#6](https://github.com/Dan18eP/PulsoBAQ/issues/6)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/api-plan-simulador-ley1581`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] `GET /api/gestion/zones/plan` retorna las `14` zonas ordenadas `#1..#14` con `medida_principal` (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), `porque_explicable`, poblaciones vulnerables en crítico y comparativa `costo_mitigar_cop` vs `costo_reubicar_cop`.
* [x] `POST /api/gestion/plan/simulate` soporta `plan_completo`, `fase_48h`, `fase_estructural` y `zonas_seleccionadas`, aplicando `factorE = 0` para `REUBICAR` y contando predio por predio quién sale de `CRITICO` (sumando sus personas y grupos vulnerables protegidos aunque otros predios entren a `CRITICO`).
* [x] `GET /api/gestion/audit-quality` entrega `data_quality_report.json` desde PostgreSQL (`data_quality_reports`).
* [x] `GET /api/public/summary` expone agregados Ley 1581 tanto por **zona** (`zonas[]`) como por **barrio** (`barrios[]`), sin hogares ni coordenadas.
* [x] `GET /api/public/ficha/:codigo` busca el código exacto (respetando mayúsculas y minúsculas de `secrets.token_urlsafe(24)`) y devuelve únicamente `semaforo`, `que_hacer`, `canal_contacto_preferido` y `acepta_notificaciones`.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/domain/plan/types.ts`
* `apps/api/src/domain/plan/zone-planner.ts`
* `apps/api/src/domain/privacy/ley1581.ts`
* `apps/api/src/application/plan/plan-service.ts`
* `apps/api/src/application/plan/public-service.ts`
* `apps/api/src/interfaces/routes/gestion-plan.ts`
* `apps/api/src/interfaces/routes/public.ts`
* `apps/api/src/app.ts`
* `apps/api/tests/plan-privacy.test.ts`
* `apps/api/tests/e2e-postgres.integration.ts`

Confirmación: No se modificaron archivos de `apps/web/`, `scripts/`, `data/` ni `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm --filter @pulsobq/api typecheck; pnpm --filter @pulsobq/api test; pnpm --filter @pulsobq/api build
```
* **Resultado observado:**
  * `pnpm --filter @pulsobq/api typecheck`: código de salida `0`.
  * `pnpm --filter @pulsobq/api test`: `15/15` pruebas aprobadas (incluye conteo por inmueble que sale/entra en simulador, resumen por zona y barrio, y ficha exacta case-sensitive limitada a semáforo + instrucciones + preferencia).
  * `pnpm --filter @pulsobq/api build`: código de salida `0`.
  * **Pendiente operativo (resuelto):**
    * `docker compose up -d`, `pnpm --filter @pulsobq/api db:push` y `pnpm --filter @pulsobq/api db:seed-users`: **OK** (`pulsobq-postgres` arriba, esquema aplicado y usuarios RBAC sembrados).
    * `python scripts/seed_postgres.py --verify-idempotency`: **OK** (`14` zonas, `910` inmuebles, `1220` hogares, `140` eventos, `4` estaciones, `2880` lecturas y `8` costos, idempotencia verificada).
    * `pnpm --filter @pulsobq/api exec tsx --test tests/e2e-postgres.integration.ts`: **1/1 aprobada** (`14` zonas numeradas `1..14`, `audit-quality` desde BD, `summary` por zona/barrio sin PII y `ficha/:codigo` con código real mixto de PostgreSQL devolviendo `200` exacto y `404` en mayúsculas).
