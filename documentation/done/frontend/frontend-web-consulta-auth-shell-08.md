# FRONTEND-WEB-CONSULTA-AUTH-SHELL-08: `[HU-08]` UX Mobile-First, Login `better-auth` y Portal Ciudadano (`/`, `/consulta` y Ficha Controlada)

* **Área:** `frontend`
* **Issue GitHub:** `#8` (`[HU-08] UX Mobile-First, Login better-auth y Portal Ciudadano (/, /consulta y Ficha Controlada)`)
* **Responsable:** `xclipsy`
* **Rama Git:** `feat/web-consulta-auth-shell`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Shell responsive mobile-first (`>=360px`) en `AppShell.tsx` con `BottomNav.tsx` táctil (`>=48px` / `>=44px`) en móvil y navegación horizontal limpia en escritorio.
* [x] Flujo de acceso real con `better-auth` (`LoginPage.tsx` + `RoleGuard.tsx`) redirigiendo según rol (`gestor_riesgo` -> `/gestion`, `funcionario_campo` -> `/campo`) y bloqueando con 401/403 accesos no autorizados.
* [x] Vista pública `/` y `/consulta` sin login obligatorio (`ConsultaPage.tsx`): integra `<Map25D mode="consulta" />` con las `35` geometrías oficiales de `zonas_amenaza.geojson` (cero predios individuales), tarjetas agregadas por zona/barrio (`ZoneAggregateCards.tsx`), alertas abiertas de lluvia sobre umbral (`ActiveAlertsBanner.tsx`) y guía práctica preventiva (`PreventionGuidePanel.tsx`), cumpliendo estrictamente la Ley 1581 de 2012.
* [x] Consulta controlada de situación familiar por código de ficha (`FichaControladaCard.tsx`, `GET /api/public/ficha/:codigo` + soporte `?ficha=`) con semáforo de riesgo, recomendaciones `que_hacer` sin PII y actualización de `acepta_notificaciones` y `canal_contacto_preferido`.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/web/src/index.css` — base mobile-first `>=360px`, `safe-area-inset-bottom`, accesibilidad `focus-visible` y `prefers-reduced-motion`.
* `apps/web/src/components/layout/navigation.ts` — enrutador SPA ligero sobre History API sin dependencias externas.
* `apps/web/src/components/layout/BottomNav.tsx` — navegación inferior móvil táctil (`>=44px`).
* `apps/web/src/components/layout/AppShell.tsx` — cabecera institucional, navegación por rol y estado de sesión `better-auth`.
* `apps/web/src/features/auth/authHelpers.ts` — helpers puros de rol, redirección pos-login y autorización RBAC.
* `apps/web/src/features/auth/LoginPage.tsx` — login real `signIn.email` de `better-auth` con autocompletado de cuentas semilla oficiales (`seed-users.ts`).
* `apps/web/src/features/auth/RoleGuard.tsx` — guarda RBAC de cliente para `/gestion` y `/campo`.
* `apps/web/src/features/consulta/types.ts` — contratos alineados 100 % con `apps/api/src/domain/privacy/ley1581.ts` (HU-06).
* `apps/web/src/features/consulta/verifiedZonasGeoJson.ts` — `35` features oficiales de `data/clean/zonas_amenaza.geojson` sin PII para el mapa público 2.5D.
* `apps/web/src/features/consulta/verifiedPublicData.ts` — agregados zonales verificados (`910` inmuebles en `14` zonas), alertas de lluvia, fichas demo sin PII y validador `hasForbiddenPiiKeys`.
* `apps/web/src/features/consulta/consultaApi.ts` — cliente para `GET /api/public/summary`, `GET /api/public/ficha/:codigo` y actualización de preferencias Habeas Data.
* `apps/web/src/features/consulta/components/ActiveAlertsBanner.tsx` — alertas abiertas por superación de `umbral_lluvia_mm_h`.
* `apps/web/src/features/consulta/components/ZoneAggregateCards.tsx` — tarjetas agregadas filtrables por barrio y amenaza.
* `apps/web/src/features/consulta/components/PreventionGuidePanel.tsx` — guía práctica ciudadana por amenaza.
* `apps/web/src/features/consulta/components/FichaControladaCard.tsx` — consulta por código de ficha y gestión de consentimiento Ley 1581.
* `apps/web/src/features/consulta/ConsultaPage.tsx` — página principal del portal ciudadano (`/` y `/consulta`).
* `apps/web/src/App.tsx` — integración de rutas `/`, `/consulta`, `/login`, `/gestion` (`GestionPage`) y `/campo`.
* `apps/web/tests/consulta-auth-ley1581.test.ts` — pruebas unitarias RBAC, router, Ley 1581 y consistencia matemática.

Confirmación: No se modificaron archivos fuera del área asignada (`apps/api/`, `apps/vision/`, `scripts/`, `features/gestion/`, `features/campo/` ni `challenge/`).

---

## 3. Decisiones Técnicas y Contratos
* Se sincronizaron los tipos `PublicSummaryResponse` y `PublicFichaResponse` con `apps/api/src/domain/privacy/ley1581.ts` (`HU-06`), incorporando `hasForbiddenPiiKeys()` como barrera defensiva en cliente contra fugas de PII.
* Al no añadir paquetes externos de routing, `apps/web/package.json` y `pnpm-lock.yaml` permanecen intactos, evitando conflictos de merge con otras ramas.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
pnpm --filter @pulsobq/web typecheck && pnpm --filter @pulsobq/web build && node --test apps/web/tests/*.test.ts
```
* **Resultado observado:**
  * `tsc --noEmit`: `0` errores.
  * `tsc -b && vite build`: `✓ built in 8.49s` (`111 modules transformed`, `dist/assets/index-Dk32Dlqi.js`, `dist/assets/index-D67nqC6B.css`).
  * `node --test apps/web/tests/*.test.ts`: `9/9` pruebas exitosas (`2 suites, pass 9, fail 0`).
