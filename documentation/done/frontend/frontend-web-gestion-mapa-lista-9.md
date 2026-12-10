# FRONTEND-WEB-GESTION-MAPA-LISTA-9: Centro de Gestión (`/gestion`): Mapa 2.5D, Lista Priorizada, Explicabilidad y Auditoría ETL

* **Área:** `frontend`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `[HU-09] Centro de Gestión (/gestion): Mapa 2.5D, Lista Priorizada, Explicabilidad y Auditoría ETL` ([Issue #9](https://github.com/Dan18eP/PulsoBAQ/issues/9))
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `feat/web-gestion-mapa-lista`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Slot/visor territorial 2.5D (`components/Map25D.tsx`) con proyección georreferenciada WGS84, leyenda oficial `0–100` (`CRITICO`, `ALTO`, `MODERADO`, `BAJO`) y selección sincronizada con la lista, dejando el contenedor tipado (`GestionMap25DProps` / `data-map-slot="hu-18-maplibre-25d"`) listo para montar `<Map25D />` de `apps/web/src/components/map/` apenas se integre **HU-18 (`#19`)**, y `GestionPage` exportado para enrutar `/gestion` en cuanto se integre **HU-08 (`#8`)**.
* [x] Lista priorizada adaptativa (`components/InmueblesList.tsx`): tarjetas táctiles apilables en móvil (`< lg`) y tabla densa en escritorio (`>= lg`) sincronizada con búsqueda, paginación y filtros (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `nivel_riesgo`, `solo_2026_sin_visita`).
* [x] Al seleccionar un predio se abre *bottom sheet* en móvil / panel lateral en desktop (`components/InmuebleDetailSheet.tsx`) mostrando puntaje `0–100`, desglose multiplicativo Ley 1523 (`A`, `0.55·VF`, `0.45·VS`, `E`), `factores_explicativos` exactos con puntos de impacto y descarga del CSV oficial (`prioritization.csv`).
* [x] Modal de Auditoría de Calidad (`components/QualityAuditModal.tsx`) mostrando las 5 cascaritas corregidas en el ETL (`915 -> 910` limpios: `5` duplicados, `3` lat/lon invertidas, `6` barrios en MAYÚSCULAS normalizados, `37` vacíos imputados `15+22` y `41` construcciones `2026`, con filtro directo a las `30` sin visita técnica).
* [x] Interruptor separado y **apagado por defecto** (`components/OpenDataLayerToggle.tsx`) para capas de Datos Abiertos (`data/open_data/`) claramente etiquetado y aislado de los KPIs del sample oficial.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/features/gestion/GestionPage.tsx` — Layout mobile-first del centro `/gestion`, barra de filtros sincronizada, acciones de auditoría/CSV e integración de subcomponentes.
* `apps/web/src/features/gestion/types.ts` — Contratos tipados 1:1 con HU-05/HU-02, cliente HTTP con `credentials: "include"` y fallback resiliente tipado cuando el backend `:3001` no está levantado.
* `apps/web/src/features/gestion/components/Map25D.tsx` — Visor espacial interactivo WGS84 2.5D y slot tipado listo para conectar el componente compartido MapLibre GL JS de **HU-18 (`#19`)** sin tocar `apps/web/src/components/map/`.
* `apps/web/src/features/gestion/components/InmueblesList.tsx` — Tarjetas mobile-first + tabla desktop priorizada y paginada.
* `apps/web/src/features/gestion/components/InmuebleDetailSheet.tsx` — Bottom sheet / panel lateral de explicabilidad Ley 1523 y descarga de `prioritization.csv`.
* `apps/web/src/features/gestion/components/QualityAuditModal.tsx` — Modal auditable con el reporte real de las 5 cascaritas corregidas por `scripts/clean_sample.py`.
* `apps/web/src/features/gestion/components/OpenDataLayerToggle.tsx` — Toggle apagado por defecto para superposición de contexto territorial abierto (`MiCiudad` / `datos.gov.co`).
* `documentation/done/frontend/frontend-web-gestion-mapa-lista-9.md` — Registro formal de entrega verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria.

Confirmación: No se modificaron archivos fuera de `apps/web/src/features/gestion/` (ni `App.tsx`, ni `apps/web/src/components/map/`, ni `apps/api/`, ni `scripts/`, ni `data/`) ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Endpoints de HU-05 conectados (`apps/api/src/interfaces/routes/gestion-inmuebles.ts`):**
  * `GET /api/gestion/inmuebles` (`localidad`, `barrio`, `id_zona`, `tipo_amenaza`, `nivel_riesgo`, `solo_2026_sin_visita`, `page`, `pageSize`).
  * `GET /api/gestion/inmuebles/:id` (detalle físico/social + `imputaciones`).
  * `GET /api/gestion/export/prioritization.csv` (descarga directa UTF-8 `id_inmueble,puntaje,nivel,posicion_priorizacion`).
  * `GET /api/gestion/audit-quality` (preparado para HU-06 con respaldo determinista verificado de `data/clean/data_quality_report.json`).
* **Coordinación limpia con HU-08 y HU-18:** Se respetó estrictamente la frontera de archivos con `xclipsy` (`App.tsx` pertenece a HU-08 y `apps/web/src/components/map/**` a HU-18), dejando `GestionPage` y `GestionMap25DProps` listos para enchufar en 1 import tras el merge en `develop`.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/web && npm run typecheck && npm run build
```
* **Resultado observado:**
  * `tsc --noEmit` → `0 errors`.
  * `tsc -b && vite build` → `✓ 30 modules transformed. dist/index.html 0.48 kB | dist/assets/index-C9tNY6a0.css 34.08 kB | dist/assets/index-Da_wR9Yg.js 225.35 kB · ✓ built in 2.25s`.
