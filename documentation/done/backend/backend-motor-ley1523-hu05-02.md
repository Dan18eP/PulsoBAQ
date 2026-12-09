# BACKEND-MOTOR-LEY1523-HU05-02: Motor Multiplicativo Ley 1523, Explicabilidad por Predio, Lista Filtrable y CSV Oficial

* **Área:** `backend`
* **Tarea Notion / GitHub Issue:** `HU-05` — [#5](https://github.com/Dan18eP/PulsoBAQ/issues/5)
* **Responsable:** `Dan18eP`
* **Rama Git:** `feat/api-risk-engine-csv`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Fórmula multiplicativa Ley 1523 en dominio puro (`apps/api/src/domain/risk/ley1523-engine.ts`): `Amenaza * (0.55 * VulnFisica + 0.45 * VulnSocial) * Exposicion` normalizado `0–100`, con niveles `CRITICO` (`85–100`), `ALTO` (`70–84`), `MODERADO` (`40–69`) y `BAJO` (`0–39`), más árbol `assignMeasure()` y ranking determinista `rankInmueblesByRisk()`.
* [x] Explicabilidad por inmueble (`factores_explicativos`) indicando variables exactas (`distancia_cauce_m`, `pendiente_terreno_pct`, `distancia_vegetacion_m`, `material_predominante`, `sin_alcantarillado`, `sin_muro_contencion`, `menores_5`, `adultos_mayores`, `personas_discapacidad`, `construccion_2026`).
* [x] Endpoints protegidos por RBAC (`requireRole("gestor_riesgo")`) en [gestion-inmuebles.ts](../../../apps/api/src/interfaces/routes/gestion-inmuebles.ts):
  * `GET /api/gestion/inmuebles` con filtros (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `nivel_riesgo`, `solo_2026_sin_visita`), paginación y orden por `posicion_priorizacion`.
  * `GET /api/gestion/inmuebles/:id` con detalle explicable e imputaciones.
  * `GET /api/gestion/export/prioritization.csv` en UTF-8 con columnas `id_inmueble,puntaje,nivel,posicion_priorizacion`.
* [x] Tests unitarios y de rutas en [risk-engine.test.ts](../../../apps/api/tests/risk-engine.test.ts).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/domain/risk/types.ts`
* `apps/api/src/domain/risk/ley1523-engine.ts`
* `apps/api/src/domain/risk/csv-exporter.ts`
* `apps/api/src/application/risk/inmuebles-service.ts`
* `apps/api/src/interfaces/routes/gestion-inmuebles.ts`
* `apps/api/src/app.ts`
* `apps/api/tests/risk-engine.test.ts`

Confirmación: No se modificaron archivos de `apps/web/`, `scripts/`, `data/` ni `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
pnpm --filter @pulsobq/api typecheck; pnpm --filter @pulsobq/api test; pnpm --filter @pulsobq/api build
```
* **Resultado observado:**
  * `pnpm --filter @pulsobq/api typecheck`: código de salida `0`.
  * `pnpm --filter @pulsobq/api test`: `9/9` pruebas aprobadas (`3` existentes + `6` nuevas de `HU-05`).
  * `pnpm --filter @pulsobq/api build`: código de salida `0`.
