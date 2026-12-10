# frontend-web-map-terrain-threat-sim-01

**Rama:** feat/web-map-terrain-threat-sim · **Autor:** xclipsy

## Entrega
- Relieve 3D real con fuente `terreno-mapzen` (`raster-dem` Terrarium) y `exaggeration: 2.5` en `2.5D` + `hillshade`, desactivado automáticamente en `2D` (`setTerrain(null)`) y con fallback ante error DEM.
- Eliminación total de los radios/polígonos planos de alerta en el mapa; afectación directa sobre viviendas con gradiente suave → saturado (`AFFECTED_BUILDING_COLOR_EXPR`) y simuladores físicos animados (`threatSimulationEngine.ts`): agua ascendente con ondas en inundación, fuego multicapa sobre techos en incendio y baches/huecos con grietas en deslizamiento, con popup informativo al clic.
- Ampliación de cobertura verde continua (23 parques/corredores reales + landcover OSM) y controles interactivos en `MapLegend.tsx` (`Moderado / Alerta / Crítico`, Play/Pause y exageración DEM).

## Verificación
```
pnpm --filter @pulsobq/web typecheck   -> OK (0 errores)
pnpm --filter @pulsobq/web build       -> ✓ 270 modules built in 7.42s
node --test apps/web/tests/*.test.ts   -> 21 pass, 0 fail
```
