# FRONTEND-WEB-MAPA-25D-01: `[HU-18]` Adaptación e Integración del Mapa 2.5D (MapLibre GL JS)

* **Área:** `frontend`
* **Issue GitHub:** `#19` (`[HU-18] Adaptación e Integración del Mapa 2.5D (MapLibre GL JS)`)
* **Responsable:** `xclipsy`
* **Rama Git:** `feat/web-mapa-25d`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Componente reutilizable `Map25D` en `apps/web/src/components/map/**` basado en MapLibre GL JS (`maplibre-gl` v6.21.0), adaptado del motor 2.5D de `ViaQuilla/mapa3d` removiendo por completo semáforos, tráfico vehicular y lógica de la hackatón anterior.
* [x] Soporte de los 3 modos operativos por rol:
  * `'consulta'` (Ley 1581 de 2012): renderiza **exclusivamente** zonas agregadas (`zonas_amenaza`) y cauces, omitiendo y removiendo fuentes/capas de predios individuales.
  * `'gestion'` (`/gestion`, `#9`): renderiza zonas, cauces y extrusión 2.5D (`fill-extrusion`) de inmuebles con escala oficial `0–100` (`#22c55e`, `#eab308`, `#f97316`, `#ef4444`) y soporte en vivo de `feature-state` (`puntaje_simulado`, `nivel_simulado`, `selected`) para simulación Antes vs. Después.
  * `'campo'` (`/campo`, `#11`): modo mobile-first (`>=360px`, controles táctiles `>=44px`) destacando construcciones `2026` sin visita técnica.
* [x] Selector de estilo base en `MapLegend.tsx` (**Vectorial 2.5D OpenFreeMap `liberty`** con fallback offline automático a los `2.4s`, y **Satelital Esri World Imagery**).
* [x] Datos mock de respaldo (`sampleMock.ts`) compatibles con `docs/datos-contratos-y-flujo-demo.md` para uso autónomo sin bloqueos de backend.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/package.json` y `pnpm-lock.yaml` — adición de dependencia `maplibre-gl`.
* `apps/web/src/components/map/types.ts` — contratos TypeScript de zonas, inmuebles 2.5D, filtros, simulación `feature-state` y props de `Map25D`.
* `apps/web/src/components/map/styles.ts` — estilos base (`liberty`, `satellite`, fallback offline), escala oficial `0–100`, expresiones MapLibre (`fill-extrusion`, `feature-state`) y constructores de filtros.
* `apps/web/src/components/map/sampleMock.ts` — GeoJSON mock de respaldo para zonas, cauce e inmuebles 2.5D.
* `apps/web/src/components/map/MapLegend.tsx` — leyenda responsive colapsable con selector de mapa base y controles táctiles `>=44px`.
* `apps/web/src/components/map/Map25D.tsx` — componente principal MapLibre GL JS con controles 2.5D (`+`/`-`, `3D`/`2D`, brújula Norte) y aislamiento Ley 1581.
* `apps/web/src/components/map/index.ts` — barrel export del módulo.
* `apps/web/tests/map-styles.test.ts` — pruebas unitarias de clasificación `0–100`, filtros y estilo offline.

Confirmación: No se modificaron `apps/web/src/App.tsx`, `apps/api/`, `apps/vision/`, `scripts/` ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* Se utilizó `promoteId: "id_inmueble"` en la fuente GeoJSON de inmuebles para actualizar colores y selección en vivo mediante `map.setFeatureState(...)` sin re-serializar el GeoJSON completo durante el simulador Antes vs. Después.
* En `mode === "consulta"`, `Map25D` garantiza por diseño que la fuente y capas de `pulsobq-inmuebles` nunca se monten (y se eliminen si cambia el modo).
* Se definieron interfaces GeoJSON autocontenidas en `types.ts` para evitar dependencias adicionales de `@types/geojson`.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
pnpm --filter @pulsobq/web typecheck && pnpm --filter @pulsobq/web build && node --test apps/web/tests/map-styles.test.ts
```
* **Resultado observado:**
  * `tsc --noEmit`: `0` errores.
  * `tsc -b && vite build`: `✓ built in 2.58s` (`dist/assets/index-Cbb174Rl.js 225.35 kB`, `dist/assets/index-B5LmcC3g.css 45.58 kB`).
  * `node --test apps/web/tests/map-styles.test.ts`: `4/4` pruebas exitosas (`pass 4, fail 0`).
