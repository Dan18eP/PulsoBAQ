# Entrega: Integración Frontend, Home Editorial y Plan de Privacidad (Ley 1581)

- **Responsable:** Daniel Martinez (`@ddamago0`)
- **Rama:** `feat/web-integracion-frontend`
- **Fecha:** 10/12/2026

## Resumen de cambios
1. **Home (`/`) y `/login`:**
   - Rediseño editorial limpio en `apps/web/src/features/home/HomePage.tsx` con identidad de Barranquilla, conectado a `GET /api/public/summary` con fallback verificado.
   - Bloqueo global de rutas sin sesión en `apps/web/src/App.tsx` hacia `/login` y conservación de rutas de vigía (`/vigia`, `/vigia/unete`, `/vigia/alta`).
2. **Plan de Privacidad por Diseño y Agregación (Ley 1581, `k >= 3`):**
   - `apps/api`: `computeAggregatedVulnerables` en `ley1523-engine.ts`, factor único `"Vulnerabilidad social prioritaria en la vivienda"`, y agregación con supresión `k < 3` en `inmuebles-service.ts`, `domain/plan/types.ts` y `zone-planner.ts`.
   - `apps/web`: migración completa de `types.ts`, `planTypes.ts`, `planApi.ts`, `VulnerableKpisBar.tsx`, `ZonePlanView.tsx`, `RiskSimulatorPanel.tsx`, `QvacZoneBriefCard.tsx`, `InmueblesList.tsx`, `InmuebleDetailSheet.tsx` y `Map25D.tsx`.
   - `docs/datos-contratos-y-flujo-demo.md`: actualización de contratos API al modelo agregado.

## Verificación
- `apps/api`: `npm test` — 38/38 pasaron (1 skipped, 0 fallos).
- `apps/web`: `node --experimental-strip-types --test tests/*.test.ts` — 26/26 pasaron (0 fallos).
- `apps/web`: `npm run build` — 0 errores.
- Barrido en `apps/web/src` y `tools.ts`/`assistant.ts` por campos desagregados: 0 coincidencias.
