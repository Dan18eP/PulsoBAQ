# BACKEND-PLAN-MIXTO-05: Planes mixtos por inmueble, separación de costos por fase y supuestos explícitos (HU-06)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-06 · API Plan 14 Zonas, Simulador Antes/Después, Costeo COP y Ley 1581` (Issue `#6`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/api-plan-mixed-costs`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Cada inmueble recibe su intervención propia (`resolveAppliedMeasureForItem`) sin sobreescribir viviendas `MITIGAR` con `REUBICAR` (`factorE = 0`) cuando la medida principal de la zona es `REUBICAR`.
* [x] Presupuesto, cobertura (`intervenciones_por_medida` / `desglose_intervenciones`) y reducción de riesgo se calculan sobre las mismas intervenciones aplicadas.
* [x] Planes mixtos soportados dentro de una zona (ej. `REUBICAR` + `MITIGAR` + `VIGILAR` + `COMUNICAR`).
* [x] Separación estricta de actuaciones y costos para `fase_48h`, `fase_estructural` y `plan_completo`.
* [x] Dataset vacío produce resultados vacíos y costos en cero sin línea base ficticia.
* [x] Supuestos y limitaciones de costeo expuestos explícitamente (`supuestos_costeo`, `limitaciones`) sin inventar metros lineales ni hectáreas.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/domain/plan/types.ts` — Campos aditivos `MeasureCounts`, `intervenciones_por_medida`, `costo_fase_48h_cop`, `costo_fase_estructural_cop`, `supuestos_costeo`, `desglose_intervenciones`, `limitaciones`.
* `apps/api/src/domain/plan/zone-planner.ts` — Resolución por inmueble (`resolveAppliedMeasureForItem`), conteo mixto por zona, separación de costos por horizonte (`48h` vs `estructural`), eliminación de pisos artificiales `Math.max(1, ...)` en zonas sin críticos/altos.
* `apps/api/tests/plan-privacy.test.ts` — Nuevas pruebas unitarias para caso mixto `REUBICAR`/`MITIGAR`, separación de costos `fase_48h`/`fase_estructural`, dataset vacío y zona sin críticos/altos.
* `documentation/done/backend/backend-plan-mixto-hu06-05.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* `resolveAppliedMeasureForItem(item, mode)`:
  * En `plan_completo` y `zonas_seleccionadas`, aplica `item.medidaRecomendada` (preservando planes mixtos dentro de la misma zona).
  * En `fase_48h`, aplica únicamente `VIGILAR` (a construcciones 2026 sin visita o predios `VIGILAR`) o `COMUNICAR` al resto, sin ejecutar reubicaciones (`factorE = 0`) ni mejoramientos estructurales.
  * En `fase_estructural`, aplica únicamente medidas con horizonte `"estructural"` (`REUBICAR`, `MITIGAR`); los demás predios conservan su línea base.
* Costos en COP derivados exclusivamente de rubros observables en `costos_referencia.csv`: `REUBICAR` (`$135M/viv`), `MITIGAR` (`$28M/viv`) y visitas técnicas 2026 (`$350k/visita`), con `costo_plan_recomendado_cop = costo_fase_estructural_cop + costo_fase_48h_cop`.

---

## 4. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsx --test apps/api/tests/*.test.ts
./apps/api/node_modules/.bin/tsc -p apps/api/tsconfig.json --noEmit
```
* **Resultado observado:** `33/33` pruebas unitarias de backend aprobadas (`0` fallos, `0` omitidas); `tsc --noEmit` sin errores.
