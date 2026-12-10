# BACKEND-CAMPO-VISITA-ATOMICA-08: Visita técnica atómica con recálculo, idempotencia y zona horaria America/Bogota (HU-07 / HU-11)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-07 · Persistencia de Visitas /campo` (Issues `#7`, `#11`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/api-campo-visit-consistency`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Inserción de `visitas_campo`, actualización del inmueble y `recalculateAllInmueblesRisk(tx)` ejecutados dentro de la misma transacción PostgreSQL (si falla el recálculo, se revierte la visita).
* [x] Idempotencia de `POST /api/campo/visitas` mediante `X-Idempotency-Key` / `idempotency_key` para evitar visitas duplicadas ante reintentos tras error de red/timeout.
* [x] Política temporal coherente: `fecha_ultima_visita` registrada en `YYYY-MM-DD` de `America/Bogota` (`formatBogotaDate`), alineada con la ficha familiar.
* [x] Sin colisión con PR `#59` (`feat/web-campo-ui-alcaldia`): se respetan los archivos frontend de `/campo`.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/infrastructure/db/schema.ts` — Columna `idempotency_key` en `visitas_campo`.
* `apps/api/src/application/risk/inmuebles-service.ts` — `recalculateInmueblesRiskWithExecutor(tx)` reutilizable dentro de transacciones externas.
* `apps/api/src/application/campo/campo-service.ts` — Transacción única atómica (visita + inmueble + recálculo), deduplicación por `idempotency_key` y `formatBogotaDate`.
* `apps/api/src/interfaces/routes/campo.ts` — Lectura de `X-Idempotency-Key` / `idempotency_key` y código `200` en reintentos idempotentes (`201` en nueva creación).
* `apps/api/tests/campo-visit-consistency.test.ts` — Pruebas de rollback transaccional ante fallo de recálculo, idempotencia y fecha `America/Bogota`.
* `documentation/done/backend/backend-campo-visita-atomica-hu07-08.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsx --test apps/api/tests/*.test.ts
./apps/api/node_modules/.bin/tsc -p apps/api/tsconfig.json --noEmit
```
* **Resultado observado:** `32/32` pruebas de backend aprobadas (`0` fallos); `tsc --noEmit` sin errores.
