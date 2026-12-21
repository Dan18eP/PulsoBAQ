# FRONTEND-GESTION-SIM-KPIS-01: Consistencia simulación/costos, KPIs dinámicos, refresco y manejo 401/403/CSV (HU-09 / HU-10)

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-09` / `HU-10` (Issues `#9`, `#10`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/web-gestion-sim-kpis-consistency`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] `resolveAppliedMeasureForItem` y `computeLocalSimulationResult` replican 1:1 la lógica de `zone-planner.ts` sobre los inmuebles disponibles (planes mixtos `REUBICAR`/`MITIGAR`, sin contagio de `factorE = 0` a viviendas `MITIGAR`, y separación de costos/actuaciones `fase_48h` vs `fase_estructural`).
* [x] Dataset vacío produce KPIs y simulación en cero (nunca línea base ficticia de 910 inmuebles).
* [x] `VulnerableKpisBar` y `RiskSimulatorPanel` derivan sus indicadores dinámicamente desde los registros cargados (`deriveBaselineKpisFromInmuebles`), mostrando fuente (`PostgreSQL en vivo` vs `Respaldo local`) y hora de actualización.
* [x] Botón de refresco manual (`↻ Actualizar datos`) y refresco automático al volver a la vista (`focus` / `visibilitychange`).
* [x] Errores HTTP `401`/`403` (`ApiError` / `isAuthError`) nunca se convierten en modo fallback ni en éxito aparente; limpian datos privados y solicitan autenticación.
* [x] `downloadOfficialPrioritizationCsv` ya no descarga una página parcial de respaldo bajo el nombre oficial `prioritization.csv` cuando falla la API.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/lib/api.ts` — Clase `ApiError` y helper `isAuthError`.
* `apps/web/src/features/gestion/planTypes.ts` — Campos alineados (`MeasureCounts`, `desglose_intervenciones`, `costo_fase_48h_cop`, `costo_fase_estructural_cop`, `supuestos_costeo`, `limitaciones`).
* `apps/web/src/features/gestion/planApi.ts` — `resolveAppliedMeasureForItem`, `deriveBaselineKpisFromInmuebles`, `computeLocalSimulationResult` sobre predios reales y propagación de `401/403`.
* `apps/web/src/features/gestion/types.ts` — Paginación completa de `fetchAllMapInmuebles`, propagación de `401/403` y bloqueo de CSV parcial como oficial.
* `apps/web/src/features/gestion/components/VulnerableKpisBar.tsx` — Indicadores dinámicos con etiqueta de fuente y timestamp.
* `apps/web/src/features/gestion/components/RiskSimulatorPanel.tsx` — Subtítulo dinámico, desglose de intervenciones, costos 48h vs estructural y supuestos.
* `apps/web/src/features/gestion/GestionPage.tsx` — Seguimiento completo de `isFallback`, refresco al volver a la vista, KPIs derivados y manejo de errores `401/403`/CSV.
* `apps/web/tests/gestionSimulationConsistency.test.ts` — 4 pruebas nuevas de equivalencia mixta, dataset vacío, KPIs dinámicos y errores `401/403`/CSV.
* `documentation/done/frontend/frontend-gestion-sim-kpis-hu09-hu10-01.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `frontend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsx --test apps/web/tests/*.test.ts
./apps/api/node_modules/.bin/tsx --test apps/web/src/features/campo/tests/campo.test.cjs
./apps/web/node_modules/.bin/tsc -b apps/web
./apps/web/node_modules/.bin/vite build apps/web
```
* **Resultado observado:** `23/23` pruebas en `apps/web/tests/*.test.ts` y `6/6` en `campo.test.cjs` (`29/29` total); `tsc -b` y `vite build` sin errores.
