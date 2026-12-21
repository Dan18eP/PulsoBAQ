# frontend-campo-ficha-11 — HU-11

- Historia: [HU-11](https://github.com/Dan18eP/PulsoBAQ/issues/11).
- Rama: `feat/web-campo-ficha`, desde develop `d6a6ad9`.
- Fecha: 2026-12-09 (America/Bogota).
- Propiedad: `apps/web/src/features/campo/**`, `FamilyPrintableSheet.tsx`.
- Excepción aprobada explícitamente: conectar el bloque `/campo` de `App.tsx`.
- Registro dentro del área exclusiva de la HU para no modificar documentación de otros autores.

## Criterios implementados

- [x] Ruta real `/campo` protegida por better-auth, rol `funcionario_campo`.
- [x] Cola real, priorizada y paginada de obras 2026 sin visita, conteo del servidor.
- [x] Formulario de estado + nota opcional + confirmación, sin otro diálogo.
- [x] POST HU-07 con cookies; confirmación verificada, riesgo recalculado y refresco de cola.
- [x] Sin falsos guardados offline; bloqueo de doble envío y de reenvíos inciertos.
- [x] Ficha legible en móvil, semáforo textual y copia de impresión sin cola ni controles.
- [x] Pruebas de cliente, navegador y build.

## Verificación observada

```powershell
apps/api/node_modules/.bin/tsx.cmd --test apps/web/tests/*.test.ts apps/web/src/features/campo/tests/*.test.cjs
npm run build --prefix apps/web --workspaces=false
node apps/web/src/features/campo/tests/browser.cjs
pdfinfo <artefactos>/ficha-familiar.pdf
```

- 16/16 pruebas de frontend aprobadas (6 nuevas, 10 existentes).
- 12/12 pruebas seleccionadas de backend aprobadas (`campo-alerts.test.ts` y
  `rbac.test.ts`): incluye rechazo de visitas sin autenticación, sin escribir BD.
- Build TypeScript/Vite aprobado. Permanece advertencia de bundle >500 kB,
  también presente antes de HU-11; no se alteran otros módulos para resolverla.
- Navegador Chrome: cola 30→29, un único POST ante doble clic, error sin falso éxito,
  bloqueo sin sesión y rol gestor, móvil/escritorio sin desbordamiento horizontal.
- Impresión: PDF A4 de **1 página**, renderizado con Poppler y revisado visualmente.
- Pruebas del navegador con sesión/API sintéticas; no ejecutan una visita real ni
  validan de nuevo PostgreSQL. El cliente utiliza el endpoint real HU-07.
- No se utilizaron tokens QVAC, wallets, SMS ni datos personales como fixtures.

React: hooks sin condicionales, limpieza de lecturas canceladas, respuestas antiguas
ignoradas, bloqueo de envío por ref, etiquetas/fieldset/radios accesibles, controles
de al menos 48 px y foco al seleccionar inmueble/mostrar ficha. No se añadieron paquetes.
