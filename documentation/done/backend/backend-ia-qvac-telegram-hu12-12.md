# HU-12: QVAC y Telegram — avance

- Rama: `feat/ai-qvac-telegram-bot`, desde `develop`. Issue #12.
- El asistente público expone consultas agregadas de barrios, lluvia histórica y guías. El endpoint ejecutivo requiere `gestor_riesgo` y solo permite solicitar el plan agregado a QVAC. La ficha sigue en la ruta controlada existente; no se transmite a Telegram ni a QVAC.
- Activación local: `pnpm --filter @pulsobq/api bot:telegram`, con `TELEGRAM_BOT_TOKEN` en el `.env` privado de ese checkout o en el entorno. El runner usa long polling, no elimina webhooks y no imprime el token.
- Verificado: typecheck focalizado, dos pruebas unitarias, cuatro consultas locales con PostgreSQL y guía, respuesta pública 200, RBAC 401 sin sesión y arranque de grammY.
- Despacho de prueba: inicia el chat privado con el bot, ejecuta `/chatid` y guarda el ID en `TELEGRAM_ALERT_CHAT_ID` del entorno privado. El servidor no acepta destinos desde la petición. Si la zona tiene hogares elegibles, registra la aceptación de Telegram o el error en `notificaciones_log` sin exponer el ID de chat. Esto no prueba lectura por el destinatario.
- Pendiente: confirmar la recepción real en el chat autorizado y ejecutar QVAC en vivo. El chequeo global de la API sigue bloqueado por las dependencias WDK faltantes en la base.
