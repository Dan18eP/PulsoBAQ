# HU-12: QVAC y Telegram — avance

- Rama: `feat/ai-qvac-telegram-bot`, desde `develop`. Issue #12.
- El asistente público expone consultas agregadas de barrios, lluvia histórica y guías. El endpoint ejecutivo requiere `gestor_riesgo` y solo permite solicitar el plan agregado a QVAC. La ficha sigue en la ruta controlada existente; no se transmite a Telegram ni a QVAC.
- Activación local: `pnpm --filter @pulsobq/api bot:telegram`, con `TELEGRAM_BOT_TOKEN` en el `.env` privado de ese checkout o en el entorno. El runner usa long polling, no elimina webhooks y no imprime el token.
- Verificado: typecheck focalizado, dos pruebas unitarias, cuatro consultas locales con PostgreSQL y guía, respuesta pública 200, RBAC 401 sin sesión y arranque de grammY.
- Despacho de prueba: inicia el chat privado con el bot, ejecuta `/chatid` y guarda el ID en `TELEGRAM_ALERT_CHAT_ID` del entorno privado. El servidor no acepta destinos desde la petición. Si la zona tiene hogares elegibles, registra la aceptación de Telegram o el error en `notificaciones_log` sin exponer el ID de chat. Esto no prueba lectura por el destinatario.
- QA de integración: la campaña CMP-7 se recibió y quedó en PostgreSQL. La ficha controlada se probó con red externa bloqueada y cero llamadas salientes.
- Conversación ciudadana: el bot reconoce preguntas cotidianas y envía a Qwen solo una intención fija y hechos públicos de PostgreSQL o la guía. Qwen puede ordenar esos hechos, no añadir otros. La ficha se consulta fuera del bot.
- QA de la actualización: seis pruebas unitarias y chequeo de tipos focalizado; QVAC respondió HTTP 200 en las dos etapas con acciones de la guía pública. El usuario confirmó la respuesta a una pregunta preventiva desde el chat real. El flujo con Telegram simulado y PostgreSQL verificó que un barrio existente devuelve los agregados de la muestra y que un barrio numerado ausente se reporta sin inventar datos.
- Pendiente separado: procesamiento edge. La prueba CMP-7 valida el despacho a un chat de prueba, no un servicio de suscripciones masivas.
