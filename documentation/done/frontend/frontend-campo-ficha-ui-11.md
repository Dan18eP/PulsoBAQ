# frontend-campo-ficha-ui-11

**HU:** HU-11 (#11) · **Rama:** feat/web-campo-ui-alcaldia · **Autor:** xclipsy

## Entrega
- Rediseño de `CampoPage.tsx` con el sistema visual claro de la Alcaldía de Barranquilla (`card-alcaldia`, `PulsoIconBadge`, progreso de jornada y barra fija de una mano en móvil), conservando íntegra la lógica de `campoApi.ts`.
- Mapa zonal plegable `CampoZoneMap.tsx` centrado en `id_zona` con `<Map25D mode="campo" />`.
- Captura GPS opcional (`geolocation.ts`) con validación geográfica de Barranquilla y redondeo a 5 decimales.
- `FamilyPrintableSheet.tsx` actualizado con identidad Alcaldía, dependencia Oficina de Gestión del Riesgo, semáforo accesible color+texto y líneas 123/119 manteniendo A4 en 1 página sin PII.

## Verificación
```
pnpm --filter @pulsobq/web typecheck                                           -> OK (0 errores)
pnpm --filter @pulsobq/web build                                               -> ✓ 271 modules built in 10.54s
node --test apps/web/tests/*.test.ts                                           -> 20 pass, 0 fail
./apps/api/node_modules/.bin/tsx --test apps/web/src/features/campo/tests/campo.test.cjs -> 6 pass, 0 fail
```
