# BACKEND-PLAN-SIMULADOR-LEY1581-HU06-03: API Plan 14 Zonas, Simulador Antes/Después (`factorE=0`), Costeo COP y Ley 1581

* **Área:** `backend`
* **Tarea Notion / GitHub Issue:** `HU-06` — [#6](https://github.com/Dan18eP/PulsoBAQ/issues/6)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/api-plan-simulador-ley1581`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] `GET /api/gestion/zones/plan` retorna las `14` zonas ordenadas `#1..#14` con `medida_principal` (`MITIGAR`, `REUBICAR`, `VIGILAR`, `COMUNICAR`), `porque_explicable`, poblaciones vulnerables en crítico y comparativa `costo_mitigar_cop` vs `costo_reubicar_cop`.
* [x] `POST /api/gestion/plan/simulate` soporta `plan_completo`, `fase_48h`, `fase_estructural` y `zonas_seleccionadas`, aplicando `factorE = 0` para `REUBICAR` y cuantificando cuántos inmuebles críticos y personas vulnerables bajan de nivel.
* [x] `GET /api/gestion/audit-quality` entrega `data_quality_report.json` desde PostgreSQL (`data_quality_reports`).
* [x] `GET /api/public/summary` y `GET /api/public/ficha/:codigo` cumplen Ley 1581 de 2012: `/summary` expone solo agregados por zona/barrio y `/ficha/:codigo` solo semáforo + qué hacer + preferencia de notificación sin PII de terceros.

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

Confirmación: No se modificaron archivos de `apps/web/`, `scripts/`, `data/` ni `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm --filter @pulsobq/api typecheck; pnpm --filter @pulsobq/api test; pnpm --filter @pulsobq/api build
```
* **Resultado observado:**
  * `pnpm --filter @pulsobq/api typecheck`: código de salida `0`.
  * `pnpm --filter @pulsobq/api test`: `14/14` pruebas aprobadas (`9` previas + `5` nuevas de `HU-06`).
  * `pnpm --filter @pulsobq/api build`: código de salida `0`.
