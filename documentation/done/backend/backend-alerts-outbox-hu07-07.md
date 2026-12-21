# BACKEND-ALERTS-OUTBOX-07: Notificaciones fiables con outbox durable, idempotencia, vigencia y seguimiento de estado (HU-07)

* **Área:** `backend`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `HU-07 · Persistencia de Visitas /campo, Alertas de Lluvia y SMS en Vivo` (Issue `#7`)
* **Responsable:** `Antigravity`
* **Rama Git:** `fix/api-alerts-outbox-reliability`
* **Fecha:** `2026-12-10`

---

## 1. Alcance y Criterios de Aceptación
* [x] Registro durable `PENDIENTE` en `notificaciones_log` antes de invocar cualquier proveedor SMS o Telegram (un fallo de BD aborta antes de enviar).
* [x] Idempotencia por campaña, canal, zona y ventana temporal (`idempotency_key` o hash por ventana de 15 min) evitando duplicados (`deduplicado: true`).
* [x] `MULTICANAL` procesa `SMS` y `TELEGRAM` por separado, conservando sus registros y resultados individuales (`resultados_canales`).
* [x] Ciclo de vida explícito: `PENDIENTE`, `ACEPTADO`, `ENVIADO`, `ENTREGADO`, `FALLIDO`, `SIMULADO_AUDITADO`. Nunca registra `ENTREGADO` sin confirmación real del proveedor.
* [x] Seguimiento de entrega en Android SMS Gateway (modo local y Cloud `https://api.sms-gate.app/3rdparty/v1/messages`) vía `GET /{id}` (`POST /api/gestion/alerts/:id/refresh-status`) y webhook autenticado HMAC-SHA256 (`POST /api/webhooks/smsgate`).
* [x] Validación de vigencia (`expires_at` / `vigencia_minutos`) rechazando alertas vencidas (`HTTP 400`).
* [x] Filtro estricto `acepta_notificaciones = True` (Ley 1581), destinatario de prueba autorizado y modo simulado explícito.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/api/src/infrastructure/config/env.ts` — Variable `SMS_GATEWAY_WEBHOOK_SECRET`.
* `apps/api/src/infrastructure/db/schema.ts` — Columnas `provider`, `idempotency_key`, `error_detalle`, `expires_at`, `updated_at` en `notificaciones_log`.
* `apps/api/src/infrastructure/messaging/smsAdapter.ts` — `DeliveryLifecycleState`, `mapProviderStateToDeliveryLifecycle`, `getSmsStatus` (`GET /messages/{id}`) y `verifySmsGatewayWebhookSignature`.
* `apps/api/src/application/alerts/alerts-service.ts` — Outbox durable previo al envío, idempotencia, vigencia, separación `MULTICANAL`, `refreshNotificationStatus` y `processSmsGatewayWebhook`.
* `apps/api/src/interfaces/routes/alerts.ts` — Rutas `POST /api/gestion/alerts/:id/refresh-status` y `POST /api/webhooks/smsgate`.
* `apps/api/tests/campo-alerts.test.ts` — Pruebas de outbox durable, `MULTICANAL`, idempotencia, vigencia, `getSmsStatus` Cloud y webhook HMAC.
* `documentation/done/backend/backend-alerts-outbox-hu07-07.md` — Registro de entrega.
* `documentation/changelog/10-12-2026-changelog.md` — Bitácora diaria.

Confirmación: No se modificaron archivos fuera del área `backend` ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
./apps/api/node_modules/.bin/tsx --test apps/api/tests/*.test.ts
./apps/api/node_modules/.bin/tsc -p apps/api/tsconfig.json --noEmit
```
* **Resultado observado:** `33/33` pruebas de backend aprobadas (`0` fallos, `0` envíos reales ejecutados); `tsc --noEmit` sin errores.
