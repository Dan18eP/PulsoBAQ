# frontend-consulta-asistente-hu14-01

**HU:** HU-14 (#14) · **Rama:** feat/web-asistente-ciudadano · **Autor:** xclipsy

## Entrega
- `assistantApi.ts`: cliente para `POST /api/public/assistant` (`consultar_riesgo_barrio`, `consultar_alertas_zona`, `guia_que_hacer`), intérprete ciudadano con bloqueo Ley 1581 de fichas/PII y validación segura de `VITE_TELEGRAM_BOT_URL`.
- `AssistantDrawer.tsx`: botón flotante y drawer accesible para adultos mayores (`AA+ Letra Grande`, lectura por voz `es-CO`, selector táctil de barrios en 1 toque, chips rápidos, enlace al Bot de Telegram y líneas `123`/`119`), integrado en `ConsultaPage.tsx`.

## Verificación
```
pnpm --filter @pulsobq/web typecheck   -> OK (0 errores)
pnpm --filter @pulsobq/web build       -> ✓ 271 modules built in 5.84s
node --test apps/web/tests/*.test.ts   -> 23 pass, 0 fail
```
