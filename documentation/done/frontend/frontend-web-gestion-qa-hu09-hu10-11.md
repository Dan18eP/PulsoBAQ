# Ajustes de QA de Gestión: HU-09 y HU-10

- Issues: #9 y #10. Base: `develop`.
- HU-09: el interruptor monta arroyos oficiales y estaciones de bomberos como fuentes independientes de MapLibre. Se retiran al apagarlo y no modifican el sample. Los planes comunitarios siguen siendo texto, no geometrías.
- HU-10: la consola despacha solo SMS de prueba al destino del servidor. Distingue hogares elegibles, hogares notificados y solicitudes SMS aceptadas; una aceptación no equivale a entrega. Ante un fallo de API no inventa campañas ni invita a reenviar sin verificar la bitácora.
- Verificación local: `pnpm --filter @pulsobq/web typecheck`, `pnpm --filter @pulsobq/web build` y `pnpm --filter @pulsobq/api exec tsx --test ../web/tests/*.test.ts` (12 pruebas). La revisión anterior contra PostgreSQL comprobó 910 inmuebles, CSV de 910 filas, auditoría 5/3/6/37/41, 14 zonas, cuatro modos de simulación y 24 eventos de lluvia sobre umbral.
- Pendiente: QA visual en PC y móvil y despacho de Telegram real, parte de HU-12.
