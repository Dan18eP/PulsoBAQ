# HU-11 — Operación en terreno y ficha familiar

Historia: [HU-11](https://github.com/Dan18eP/PulsoBAQ/issues/11).
Dependencias disponibles: HU-07 (visitas PostgreSQL) y HU-08 (sesión better-auth).

`CampoPage` está conectada a `/campo` mediante el bloque existente de `App.tsx`,
con excepción de alcance autorizada por el usuario. El guard requiere exactamente
`funcionario_campo`, igual que las rutas de la API. No cambia el shell compartido,
backend, contratos, datos oficiales o dependencias del proyecto.

## Operación

1. Arrancar API/web y PostgreSQL con el flujo del README principal.
2. Iniciar sesión con un funcionario de campo autorizado y entrar a `/campo`.
3. La cola consulta `GET /api/campo/visitas?solo_sin_visita=true&pageSize=200&page=1`;
   filtra construcciones 2026 sin visita técnica y respeta su prioridad. Pagina si
   hay más pendientes. En el sample inicial son 30; nunca se fija ese número en UI.
4. El primer inmueble se selecciona automáticamente. Elegir el estado observado
   (Bueno/Regular/Malo), agregar nota opcional y confirmar: hasta tres interacciones
   de formulario, sin una segunda confirmación. No se preselecciona el estado antiguo.
5. El formulario envía exclusivamente los campos de HU-07 a `POST /api/campo/visitas`
   con la cookie de sesión. No modifica saldos, incentivos, SMS ni contactos.
6. Tras respuesta 201 válida muestra registro, riesgo actualizado y cantidad
   recalculada; retira el inmueble y vuelve a consultar la cola. Se puede imprimir
   la ficha del inmueble recién visitado y continuar con el siguiente.

El bloqueo sincrónico evita doble envío antes de que React actualice el botón.
No hay reintento automático de POST. Ante timeout/5xx/respuesta no verificable,
se exige actualizar la cola antes de volver a enviar; el servidor podría haber
guardado pese a perderse la confirmación. La API no ofrece una clave de idempotencia
ni control de edición simultánea entre dispositivos; la UI no puede prometerlos.
Las peticiones usan `credentials: include`, `cache: no-store` y timeout de 30 s.
Un 401/403 borra los datos operativos visibles. No hay fallback demo ni escritura
en localStorage; sin conexión se muestra el error y no se declara visita guardada.

## Ficha dual

`components/FamilyPrintableSheet.tsx` presenta el riesgo y recomendaciones en texto
grande, con semáforo escrito además del color. La fecha se toma de la respuesta
del registro, en America/Bogota; una ficha previa se rotula como visita pendiente.
Incluye espacios para completar presencialmente punto de encuentro y apoyo.
No inventa puntos de evacuación, teléfonos, códigos de ficha ni alertas activas.

La ficha contiene sólo barrio, amenaza, puntaje, medida y recomendaciones. No
imprime identificadores de viviendas, direcciones, coordenadas, usuarios, notas
internas ni composición de hogares. Un portal directo al body permite imprimir
únicamente esa ficha; el resto de la interfaz queda oculto en `@media print`.
Se verificó A4 de una página con el escenario de prueba. Textos largos pueden
ocupar más hojas; se preserva el contenido sin recortarlo.

Guías preventivas de referencia, junto con el contrato ciudadano del proyecto:

- [Bomberos Colombia: recomendaciones ante lluvias (2026)](https://dnbc.gov.co/la-direccion-nacional-de-bomberos-de-colombia-emite-recomendaciones-ante-incremento-significativo-de-lluvias-en-marzo-de-2026/).
- [Defensa Civil: recomendaciones de gestión del riesgo](https://www.defensacivil.gov.co/nuestra-institucion-1/gestion-operativa/gestion-del-riesgo-1/recomendaciones).
- `apps/api/src/domain/privacy/ley1581.ts`, leído como referencia, sin modificarlo.

## Verificación reproducible

Desde la raíz:

```powershell
apps/api/node_modules/.bin/tsx.cmd --test apps/web/tests/*.test.ts apps/web/src/features/campo/tests/*.test.cjs
npm run build --prefix apps/web --workspaces=false
```

Para la comprobación de navegador se necesita Playwright y Chrome. Puede instalarse
Playwright temporalmente, sin cambiar el package.json del proyecto:

```powershell
$hu11Tools = Join-Path $env:TEMP 'pulso-hu11-browser-tools'
npm install --prefix $hu11Tools playwright@1.58.2 --no-audit --no-fund
$env:PULSO_PLAYWRIGHT_MODULE = Join-Path $hu11Tools 'node_modules/playwright'
# En otra terminal: npm run dev --prefix apps/web -- --host 127.0.0.1 --port 5186 --strictPort
$env:PULSO_HU11_URL = 'http://127.0.0.1:5186'
# Opcional: ruta privada para capturas/PDF con datos exclusivamente sintéticos.
$env:PULSO_HU11_ARTIFACTS = Join-Path $env:TEMP 'pulso-hu11-artifacts'
node apps/web/src/features/campo/tests/browser.cjs
```

El navegador carga la ruta real `/campo`, pero intercepta todas las peticiones
`/api/**` con sesión y datos sintéticos: verifica cola 30→29, envío único,
error sin falso éxito, roles, móvil 390px/escritorio 1280px e impresión.
No escribe visitas ni crea usuarios en PostgreSQL. La persistencia real depende
del endpoint HU-07 existente; esta entrega no vuelve a ejecutar una visita real
sobre la base operativa. Para QA integrado usar un entorno de pruebas, comprobar
la fila de `visitas_campo`, la fecha/estado del inmueble y el recálculo al guardar.

Registro de cierre: [completion.md](./completion.md).
