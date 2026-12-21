# FRONTEND-QVAC-BRIEF-02: Fidelidad numérica, población vulnerable residual y control anti-carreras en resumen QVAC (HU-15)

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-15 · Panel Explicativo IA con QVAC en /gestion` (Issues `#15`, `#13`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/web-qvac-brief-consistency`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Eliminadas las cadenas fijas `"0 personas vulnerables en condición crítica"`, `"de los 21 inmuebles críticos"` y `"100 %"` en `buildDeterministicZoneBrief` y `buildDeterministicTop3Brief`.
* [x] Todas las cifras de resumen determinista se derivan dinámicamente de las zonas recibidas, reportando población vulnerable residual en crítico cuando es distinta de cero.
* [x] `createLatestBriefController` cancela (`AbortController`) peticiones anteriores y descarta respuestas fuera de orden al cambiar rápidamente de zona.
* [x] Distinción visual explícita entre `"QVAC Activo (validado)"` y `"Respaldo determinista verificado (sin QVAC)"`.
* [x] Pruebas unitarias en `apps/web/tests/qvacBrief.test.ts` cubriendo población vulnerable residual != 0 y cancelación de respuestas fuera de orden.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/features/gestion/components/qvacBriefHelpers.ts` — Generadores deterministas basados en datos reales y guardia `createLatestBriefController`.
* `apps/web/src/features/gestion/components/QvacZoneBriefCard.tsx` — Integración de `AbortController`, secuencia de petición y distinción visual QVAC vs respaldo.
* `apps/web/tests/qvacBrief.test.ts` — Pruebas de residual != 0 y anti-carrera.
* `documentation/done/frontend/frontend-qvac-brief-hu15-02.md` — Registro de entrega.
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
* **Resultado observado:** `21/21` pruebas en `apps/web/tests/*.test.ts` y `6/6` en `campo.test.cjs` (`27/27` total); `tsc -b` y `vite build` sin errores.
