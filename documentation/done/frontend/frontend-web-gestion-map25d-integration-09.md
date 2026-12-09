# FRONTEND-WEB-GESTION-MAP25D-INTEGRATION-9: Integración Real del Mapa 2.5D MapLibre GL JS (HU-18) y Contratos Reales HU-06 en `/gestion`

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `Part of [HU-09] (#9) + Integración con [HU-18] (#19 / PR #30) y [HU-06] (#6 / PR #31)`
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `fix/web-gestion-integrate-map25d-real-api`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] **Eliminado el mapa SVG temporal de `HU-09`:** `apps/web/src/features/gestion/components/Map25D.tsx` ahora monta directamente el componente compartido real **`<Map25D mode="gestion" />` con MapLibre GL JS** entregado por Luis Guerrero (`@xclipsy`) en **HU-18 (`PR #30`)**, sin tocar ningún archivo dentro de `apps/web/src/components/map/`.
* [x] **Geometrías reales del sample limpio (`35` features + `910` inmuebles):**
  * Pasa las **35 features reales** de `data/clean/zonas_amenaza.geojson` (`28` polígonos de amenaza `alta`/`media` + `7` líneas de `cauce` para las `14` zonas) en `zonasGeoJson`.
  * Carga los **910 inmuebles reales** desde PostgreSQL (`GET /api/gestion/inmuebles?page=1&pageSize=1000` de `HU-05`) usando su polígono 2.5D real `geometry_geojson` y altura extruida `num_pisos * 3.2`.
* [x] **Sincronización bidireccional real en MapLibre:**
  * Filtros (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `solo_2026_sin_visita`) conectados a `Map25DFilters` (expresiones WebGL nativas de MapLibre).
  * Simulador Antes vs. Después conectado a `simulationState` (`feature-state` `puntaje_simulado` / `nivel_simulado`) recoloreando las extrusiones 3D en tiempo real.
  * Clic en polígono de zona o edificio 2.5D abre el panel explicable `InmuebleDetailSheet` o filtra la zona.
* [x] **Verificación de compatibilidad 1:1 con `HU-06` (`PR #31`):** Auditados `GET /api/gestion/zones/plan`, `POST /api/gestion/plan/simulate` y `GET /api/gestion/audit-quality` confirmando coincidencia exacta de rutas, payloads y campos (`ZonePreventionPlan`, `MitigationSimulationResult` y `DataQualityReportDto`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/features/gestion/components/Map25D.tsx` — Reemplazo del SVG temporal por integración completa con `<SharedMapLibre25D mode="gestion" />` de `apps/web/src/components/map/`.
* `apps/web/src/features/gestion/zonasAmenazaClean.json` — Copia fiel de `data/clean/zonas_amenaza.geojson` (`35` features limpias: 14 zonas + cauces) dentro del módulo `gestion`.
* `apps/web/src/features/gestion/types.ts` — `fetchAllMapInmuebles()` (`page=1&pageSize=1000`) para alimentar las 910 extrusiones 2.5D desde PostgreSQL.
* `apps/web/src/features/gestion/GestionPage.tsx` — Conexión de `allMapItems`, `simulatedMapItems`, `selectedZonaId` y selección bidireccional mapa ↔ lista ↔ plan.
* `documentation/done/frontend/frontend-web-gestion-map25d-integration-09.md` — Registro formal de integración verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria.

Confirmación: No se modificaron archivos fuera de `apps/web/src/features/gestion/` (no se tocó `App.tsx` de `HU-08`, ni `apps/web/src/components/map/**` de `HU-18`, ni `apps/api/**`) ni `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Frontera con `HU-08` (`App.tsx`):** `App.tsx` sigue siendo propiedad exclusiva de `xclipsy` en `HU-08 (#8)`. `GestionPage` ya está exportado y listo para que `HU-08` lo monte en la ruta `/gestion` con una sola línea.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/web && npm run typecheck && npm run build
```
* **Resultado observado:**
  * `tsc --noEmit` → `0 errors`.
  * `tsc -b && vite build` → `✓ 30 modules transformed. dist/index.html 0.48 kB | dist/assets/index-BBr7psSD.css 46.22 kB | dist/assets/index-B6DarFrR.js 225.35 kB · ✓ built in 2.13s`.
