# Ajustes de QA de Gestión: HU-09 y HU-10

- Issues: #9 y #10. Base: `develop`.
- HU-09: el interruptor monta arroyos oficiales y estaciones de bomberos como fuentes independientes de MapLibre. Se retiran al apagarlo y no modifican el sample. Los planes comunitarios siguen siendo texto, no geometrías.
- HU-10: la consola permite elegir SMS o Telegram de prueba, sin aceptar un destino del cliente. Distingue hogares elegibles, hogares notificados y solicitudes aceptadas por canal. Ante un fallo de API no inventa campañas ni invita a reenviar sin verificar la bitácora.
- Verificación local: `pnpm --filter @pulsobq/web typecheck`, `pnpm --filter @pulsobq/web build` y `pnpm --filter @pulsobq/api exec tsx --test ../web/tests/*.test.ts` (12 pruebas). La revisión anterior contra PostgreSQL comprobó 910 inmuebles, CSV de 910 filas, auditoría 5/3/6/37/41, 14 zonas, cuatro modos de simulación y 24 eventos de lluvia sobre umbral.
- QA visual documentado en PC y móvil emulado. El despacho Telegram depende de la rama HU-12 y todavía requiere prueba contra un chat privado autorizado.
