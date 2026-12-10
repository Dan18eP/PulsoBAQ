# Entrega — Coexistencia Frontend, Escena Urbana Viva 2.5D y Cierre Visual NotebookLM (`feat/web-map-ux-coexistence`)

- **Área:** `frontend` (`apps/web/`)
- **Rama:** `feat/web-map-ux-coexistence` (creada desde `develop`)
- **Fecha:** 2026-12-10

## Resumen de cambios
1. **Protección anti-pantalla blanca en vista Satelital Esri (`styles.ts`, `Map25D.tsx`):**
   - Fuente `esri-world-imagery` fijada a `maxzoom: 17` para overzoom limpio, capa base `esri-satellite-bg` (`#0f1d2d`), remoción del corte en `z19` (`maxzoom: 22`) y tope dinámico `MAX_SATELLITE_ZOOM = 18.2` con aviso sutil en UI.
2. **Delimitación jurisdiccional del Distrito de Barranquilla (`barranquillaJurisdiction.ts`, `Map25D.tsx`):**
   - Perímetro oficial de 30 vértices derivado de `data/open_data/barrios_pot.geojson` (POT Alcaldía de Barranquilla), máscara exterior sutil, contorno doble institucional, etiquetas de las 5 Localidades oficiales (`Riomar`, `Norte - Centro Histórico`, `Suroccidente`, `Suroriente`, `Metropolitana`) y `BARRANQUILLA_MAX_BOUNDS`.
3. **Tránsito de vehículos y peatones sobre calles reales (`urbanMobilityEngine.ts`, `Map25D.tsx`, `MapLegend.tsx`):**
   - Extracción de vías reales visibles en el viewport (`zoom >= 14.2`) + red de corredores viales y paseos peatonales reales de Barranquilla (compatible con Satelital y Offline), presupuesto estricto (`<= 24` vehículos, `<= 32` peatones), orientación tangente `bearing`, popups preventivos en tramos cercanos a arroyos y loop unificado `requestAnimationFrame` pausado durante movimiento o pestaña oculta.
4. **Simulaciones en viviendas, polígonos clicables de 14 zonas y zonas verdes ampliadas (`threatSimulationEngine.ts`, `urbanSceneGenerator.ts`, `Map25D.tsx`):**
   - Restauración de `zonasFill`/`zonasOutline` clicables, atenuación física visual cuando el simulador Antes/Después Ley 1523 mitiga o reubica zonas, y 5 parques/corredores verdes reales adicionales en Barranquilla.
5. **Coexistencia UX y cierre NotebookLM / SMSGate (`AppShell.tsx`, `planTypes.ts`, `planApi.ts`, `RainAlertsConsole.tsx`):**
   - Corrección del punto ciego responsive `lg` (`1024px–1279px`) en `AppShell.tsx` (`hidden lg:flex`).
   - Soporte de canal `MULTICANAL` y botón **Verificar entrega** (`POST /api/gestion/alerts/:id/refresh-status`) diferenciando `ENTREGADO`, `ACEPTADO`/`ENVIADO`, `SIMULADO_AUDITADO` y `FALLIDO`.

6. **Zoom inteligente F4map (`2D → 2.5D`), zonas comunes y blindaje `0-0-0` (`styles.ts`, `urbanCommonsGenerator.ts`, `Map25D.tsx`, `consultaApi.ts`, `ConsultaPage.tsx`):**
   - Modo `Auto` predeterminado estilo `demo.f4map.com`: vista panorámica 2D (`zoom 12.6`, `pitch 0°`) con terreno, extrusiones y animación apagados (0 consumo GPU/CPU en reposo), pasando progresivamente a 2.5D al acercarse (`zoom >= 14.6`) o al seleccionar una zona (`flyTo` a `15.6`).
   - Nuevo generador `urbanCommonsGenerator.ts` con prados verdes vecinales, canchas múltiples, plazoletas, espejos de agua/piscinas de conjuntos y kioscos/puntos de encuentro comunitarios alrededor de las 14 zonas monitoreadas.
   - Blindaje en `fetchPublicSummary()` para conservar el respaldo verificado (`14 / 910 / 21`) si una BD local responde `200 OK` con `0` filas, y encuadre inicial panorámico sin aislar `ZD-01` al abrir `/consulta`.

7. **Rendimiento GPU/CPU, Satelital limpio, Arroyos oficiales 414/417 y Amenazas realistas GPU (`threatSimulationEngine.ts`, `Map25D.tsx`, `ConsultaPage.tsx`, `MapLegend.tsx`):**
   - Vista Satelital 100 % limpia ocultando automáticamente todos los modelados 2.5D sintéticos sobre fotografía aérea Esri.
   - Eliminados por defecto los árboles 3D sintéticos sobre vías, potenciando las zonas verdes reales OSM (`#9fd38c`, `0.78`), con `showTerrain=false`, `showMobility=false`, `maxTileCacheSize=80` y loop GPU-only a ~8 FPS (`0` `setData()` en reposo).
   - Habilitados los **414 de 417 arroyos oficiales** (`data/open_data/arroyos.geojson`) tanto en `/consulta` (toggle directo + chip `Arroyos: 414 de 417`) como en `/gestion`.
   - Rediseño realista GPU de las 3 amenazas: puntos de anegamiento pluvial por déficit de alcantarillado/cota baja (`ZI-*`), socavones/baches oscuros con profundidad y grietas (`ZD-*`), y focos térmicos difusos (`ZF-*`).
   - QA End-to-End Backend ↔ PostgreSQL (`200 OK` en todos los endpoints reales) y QA visual en navegador (`http://localhost:5173/consulta`, cero errores en consola).

## Verificación ejecutada
```bash
pnpm --filter @pulsobq/web typecheck
# 0 errores

pnpm --filter @pulsobq/web build
# 283 modules transformed · built in 9.22s

node --test apps/web/tests/*.test.ts
# ℹ tests 41 · ℹ pass 41 · ℹ fail 0
```

## Seguimiento de la revisión del PR #76

- La consola muestra el estado de cada canal. La verificación de SMSGate actualiza su propio registro y conserva el resultado de Telegram.
- La bitácora usa el indicador de deduplicación de la API. Se conservaron las entradas de mapa, integración frontend y QVAC al resolver el changelog.
- La suite web sobre la combinación de los PR #76 y #77 pasó 43 pruebas, incluido el caso de una campaña deduplicada con SMS entregado y Telegram fallido.
