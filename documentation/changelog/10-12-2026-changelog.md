# Changelog — 10/12/2026

[Jueves]-[10/12/2026]-[01:16] - [Antigravity] : Corrección HU-07 alertas (`fix/api-alerts-outbox-reliability`, Issue `#7`): outbox durable previo al envío (`PENDIENTE`), idempotencia por campaña/canal/zona/ventana, vigencia de alerta, separación real de `SMS` y `TELEGRAM` en `MULTICANAL`, estados `PENDIENTE`/`ACEPTADO`/`ENVIADO`/`ENTREGADO`/`FALLIDO`/`SIMULADO_AUDITADO`, polling `GET /messages/{id}` para Android SMS Gateway Cloud y webhook HMAC (`33/33` tests + `tsc --noEmit` en verde).
