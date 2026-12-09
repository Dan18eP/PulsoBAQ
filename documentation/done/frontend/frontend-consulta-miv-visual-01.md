# frontend-consulta-miv-visual-01

**HU:** HU-08 (#8) · **Rama:** feat/web-consulta-auth-shell · **Autor:** xclipsy

## Entrega
- Lienzo institucional no blanco (`#E9EDF2` + retícula) según MIV Alcaldía P.15, marco escalonado verde/navy (P.74/P.80), marca de agua y microtexto `BARRANQUILLA.GOV.CO`.
- Footer de dependencia "Oficina de Gestión del Riesgo" (P.26) con enlaces 123/119.
- `PulsoIconBadge` (iconos con fondo, señalética P.124) + 15 iconos nuevos; integrado en KPIs (contador animado, clicables), alertas, tarjetas de zona (barra de distribución), guía (selector con iconos), ficha (pastillas de canal) y login.
- Animaciones: stagger, hover/press spring, barras animadas, indicador M3 en BottomNav; respeta `prefers-reduced-motion`.

## Verificación
```
pnpm --filter @pulsobq/web typecheck   -> OK
pnpm --filter @pulsobq/web build       -> ✓ built in 13.36s
node --test apps/web/tests/*.test.ts   -> 13 pass, 0 fail
```
