# Changelog — 10/12/2026

[Jueves]-[10/12/2026]-[01:18] - [Antigravity] : Corrección HU-07/HU-11 backend (`fix/api-campo-visit-consistency`, Issues `#7`, `#11`): transacción atómica única para visita + actualización + recálculo de riesgo, idempotencia vía `X-Idempotency-Key`/`idempotency_key` y fecha `fecha_ultima_visita` en `America/Bogota` (`32/32` tests + `tsc --noEmit` en verde).
