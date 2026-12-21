# frontend-pulsi-saludos-01: Pulsi en chat y bienvenida

- Área: frontend y registros de entrega.
- Solicitud: usuario de este chat; integrar sus dos GIF, rama independiente y PR abierto en borrador.
- Responsable: Codex.
- Rama: `codex/pulsi-mascot`, base `origin/develop` `719d088`.
- Fecha: 2026-12-10.

## Alcance y aceptación

- [x] Pulsi saluda con el GIF del ala únicamente al abrir/reabrir el chat.
- [x] No reinicia el saludo al escribir, consultar o cambiar el tamaño de texto.
- [x] Cambia a imagen estática después de 3 segundos; cerrar el chat desmonta la animación y limpia el temporizador.
- [x] Bienvenida completa sólo después de una respuesta de login con usuario autenticado; fallo de login y restauración de sesión no disparan el mensaje.
- [x] La bienvenida sobrevive a la redirección, no roba foco, tiene cierre manual y desaparece a los 7 segundos.
- [x] Movimiento reducido usa sólo la imagen estática; error del GIF conserva el saludo textual y usa el póster.
- [x] Móvil/escritorio sin desbordamiento horizontal en pruebas de navegador.

## Archivos y decisiones

- `apps/web/src/assets/pulsi/`: dos GIF originales, sus últimos fotogramas estáticos y procedencia. No se redibujaron imágenes ni se incluyó el documento ajeno de la carpeta fuente.
- `apps/web/src/components/mascot/PulsiGreeting.tsx`: animación de una sola reproducción visible, carga condicionada a la interacción, póster y preferencia de movimiento.
- `PulsiWelcome.tsx` y `pulsiWelcomeStore.ts`: aviso cosmético en memoria, sin claves, usuarios ni almacenamiento persistente.
- `apps/web/src/main.tsx`: monta la bienvenida fuera de las páginas para conservarla durante la navegación.
- `LoginPage.tsx`: notifica tras login correcto; conserva autenticación y destinos por rol existentes.
- `AssistantDrawer.tsx`: tarjeta pequeña de Pulsi al abrir el chat. El diálogo usa un portal en body para posicionarse respecto al viewport, independiente de contenedores animados.
- `apps/web/tests/pulsi.browser.cjs`: recorrido real de interfaz con APIs y sesión simuladas.

No cambia contratos API, permisos, consultas de IA ni datos. No se modifican backend, `.env`, `challenge/` o archivos originales de las mascotas.

## Verificación observada

```powershell
npm run typecheck --prefix apps/web --workspaces=false
# exit 0
npm run build --prefix apps/web --workspaces=false
# exit 0; Vite conserva advertencia de tamaño del bundle principal
apps/api/node_modules/.bin/tsx.cmd --test apps/web/tests/*.test.ts apps/web/src/features/campo/tests/campo.test.cjs
# tests 49, pass 49, fail 0

# Playwright instalado sólo en herramientas locales ignoradas por Git:
$env:PULSO_PLAYWRIGHT_MODULE=(Resolve-Path 'node_modules/.qa-browser/node_modules/playwright').Path
node apps/web/tests/pulsi.browser.cjs
# PASS Pulsi Chrome: failed/successful login, welcome across redirect/dismiss/auto-dismiss,
# no greeting on session restoration, chat replay only on opening, no restart on typing,
# static after 3s, reduced motion, asset failure fallback, mobile/desktop.
# APIs mocked, no external requests.
```

Las pruebas ejecutan Vite temporal y Chrome, interceptan todas las APIs y bloquean destinos externos. No usan cuentas personales, PostgreSQL, inferencia, envíos ni pagos reales. Capturas locales: `pulsi-welcome-mobile.png`, `pulsi-chat-mobile.png`, `pulsi-chat-desktop.png` en artefactos `pulsi/` del chat.

Revisión manual con la skill React: efectos cancelables, dimensiones reservadas, etiquetas de cierre, imágenes decorativas acompañadas de texto, carga sólo por interacción y ausencia de almacenamiento de credenciales.

Entrega prevista: commit convencional, push y PR en borrador a develop. Se deja abierto para revisión, sin merge ni despliegue.
