# BACKEND-QVAC-PLAN-FIDELITY-09: Indicadores completos para QVAC y validación numérica estricta (HU-15 / HU-13)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-12` / `HU-15` (Issues `#15`, `#13`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/api-qvac-plan-fidelity`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] `resumenPlanZona` entrega todos los agregados que QVAC debe resumir (incluyendo `inmuebles_criticos_despues`, `menores_5_critico_*`, `adultos_mayores_critico_*`, `discapacidad_critico_*`, `vulnerables_critico_*`, `obras_2026_sin_visita`, `hogares_acepta_notificaciones`, `costo_plan_recomendado_cop`).
* [x] `validateGestionBriefFidelity` verifica que todas las cifras cuantitativas de la respuesta de QVAC pertenezcan al plan autorizado y descarta salidas que afirmen `0` vulnerables/críticos o `100 %` de reducción cuando existe población vulnerable residual > 0.
* [x] Prueba unitaria con escenario de población vulnerable residual distinta de cero.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/infrastructure/ai/tools.ts` — `ResumenPlanZonaItem` con desglose completo antes/después.
* `apps/api/src/interfaces/routes/assistant.ts` — `buildAllowedPlanTokens`, `validateGestionBriefFidelity` y descarte seguro (`503`) de salidas no sustentadas.
* `apps/api/tests/qvac-telegram.test.ts` — Prueba con población vulnerable residual != 0 y cifras inventadas.
* `documentation/done/backend/backend-qvac-plan-fidelity-hu15-09.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsx --test apps/api/tests/*.test.ts
./apps/api/node_modules/.bin/tsc -p apps/api/tsconfig.json --noEmit
```
* **Resultado observado:** `31/31` pruebas de backend aprobadas (`0` llamadas reales a QVAC); `tsc --noEmit` sin errores.
