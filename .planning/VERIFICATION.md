# Evidencia — 10/12/2026

Base `origin/develop` `02f547c`. Rama `codex/operational-plan-phases`.

## Comandos y resultados observados

```powershell
npm test --prefix apps/api --workspaces=false
# tests 49; pass 48; fail 0; skipped 1
apps/api/node_modules/.bin/tsx.cmd --test apps/web/tests/*.test.ts apps/web/src/features/campo/tests/campo.test.cjs
# tests 39; pass 39; fail 0
npm run typecheck --prefix apps/api --workspaces=false
npm run typecheck --prefix apps/web --workspaces=false
# Ambos exit 0
npm run build --prefix apps/web --workspaces=false
npm run build --prefix apps/api --workspaces=false
# Ambos exit 0; advertencia de chunk >500 kB en Vite
```

El runner `node scripts/verify_all.mjs` aprobó API unitarios/tipos, web tipos/build, ETL `8 passed` y QVAC self-test. Inicialmente encontró cinco fallos web de Gestión; se corrigieron (simulación sobre predios, línea base vacía, autorización y contrato de agregados de privacidad). Las 39 pruebas web posteriores pasaron. Se interrumpió el runner durante opcionales; no se reporta un PASS integral.

## PostgreSQL aislado

Contenedor creado para esta tarea: `pulso-operational-qa`, imagen `postgres:16-alpine`, puerto loopback 55439. Bases exclusivas `operational_qa` y `vigia_qa`. Ninguna base operativa intervenida.

Preparación: `npm run db:push --workspaces=false` desde `apps/api`, con `DATABASE_URL` explícita a la base desechable. No se documentan ni utilizan credenciales personales.

```powershell
# Desde apps/api, DATABASE_URL exclusiva a localhost:55439/operational_qa
# VIGIA_ENVIRONMENT=demo; PULSO_WDK_VIGIA_DEMO=0; secret de auth exclusivo de QA
./node_modules/.bin/tsx.cmd tests/operational-postgres.integration.ts
# PASS PostgreSQL: migration x2, 4 roles, concurrent replay, private history,
# rollback, unchanged CSV, six sources, report → review → publication → resolution/expiry.
# No external sends.

# Con la base vigia_qa, mismas condiciones aisladas:
./node_modules/.bin/tsx.cmd tests/vigia-postgres.integration.ts
# Alta, login común, RBAC cruzado, firma, idempotencia, racha,
# asignación a Campo y revocación verificados en PostgreSQL.
```

La integración comprueba guardas de nombre de BD y loopback, migración repetida, restricción de vigencia, resolución auditada, datos privados ausentes y prohibición de alertar sobre reportes pendientes. Trigger controlado provoca fallo después del insert de visita y verifica rollback. El test limpia únicamente las tablas de su base desechable validada.

Después se añadió instantánea repetible a la lectura del historial y pasó typecheck; la última repetición PG fue rechazada. No se atribuye esa validación adicional a un comando no ejecutado.

## Navegador y privacidad

`apps/web/tests/operational.browser.cjs`, Chrome headless, viewport 390×844, APIs/sesión simuladas y conexiones externas bloqueadas. Se comprobó hasta mostrar historial privado: ruta pública /guia sin login, cero peticiones operativas, cero módulos Campo/Gestión/Vigía antes de autorizar, panel externo y abstención, opt-in, zona manual, GPS, retiro de publicación y cancelación de polling al revocar. Se guardó captura `operational-qa/public-mobile.png` en artefactos locales.

El test se detuvo en el click de un radio `sr-only`; el selector se corrigió a su label. La repetición fue rechazada. Pendientes: terminar POST visual de Campo, formulario gestor, vistas públicas restantes y escritorio. No se declara el test Chrome completo aprobado.

Inspección estática del bundle principal: no contiene `INM-00001`, `SAMPLE_INMUEBLES_MOCK` ni la nota privada de fixtures. Los módulos privados se emitieron en chunks separados. No reemplaza toda la inspección de red pendiente.

## Revisión de código

Checklist React de la skill Vercel: hooks de consulta cancelables, claves estables, RoleGuard antes de lazy, etiquetas y estados accesibles, permiso GPS explícito y sin almacenamiento persistente. Revisión manual inline, sin subagentes ni servicios de revisión externos. Publicación independiente de fallo meteorológico; mensajes/área públicos proyectados por allowlist.

## Puerta de liberación

Código implementado; QA local del núcleo aprobado, con los límites anteriores. Pendientes QA visual final, revisión del equipo, migración en entorno objetivo y despliegue. Sin inferencia real, pagos, envíos, modificación de claves, merge ni promoción a main. Consultar `docs/operacion-mejoras-gsd.md`.
