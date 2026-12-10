# frontend-consulta-map25d-scene-01

**HU:** HU-08 / HU-18 (#8, #19) · **Rama:** feat/web-consulta-auth-shell · **Autor:** xclipsy

## Entrega
- Integración del mockup Centro de Gestión del Riesgo en `/consulta`: cabecera con `Auditoría ETL 5/5` y campana, hero `#142334`, 4 KPIs (`14`, `910`, `21`, `160` agregados Ley 1581) y panel derecho `Explicabilidad Ley 1523` (índice `/100`, medida, 3 barras, `Ver Ficha Completa` y `Descargar Reporte PDF` imprimible).
- Mapa 2.5D y 2D real (`Map25D.tsx`, `MapLegend.tsx`, `geoFilter.ts`, `urbanSceneGenerator.ts`): aislamiento de zona en foco, línea roja crítica, pines triangulares de alerta, vista `2D` ortogonal sin extrusiones ni rotación inclinada, y escena urbana con árboles multi-nivel, parques, zonas comunes, bancas, cercas, piscinas y clínicas filtrada por `filterFeaturesInBounds()`.
- Patrón ambiental vectorial sin imagen estática en esquina (`AmbientBackdrop.tsx`, `index.css`).

## Verificación
```
pnpm --filter @pulsobq/web typecheck   -> OK (0 errores)
pnpm --filter @pulsobq/web build       -> ✓ 260 modules built in 8.04s
node --test apps/web/tests/*.test.ts   -> 16 pass, 0 fail
```
