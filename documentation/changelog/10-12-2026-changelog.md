[Jueves]-[10/12/2026]-[00:06] - [PulsoBQ] : Circuito de vigías #57 con alta por aprobación, dispositivos firmados, reportes, QVAC local y ledger de demo.
# Changelog — 10/12/2026
[Jueves]-[10/12/2026]-[01:10] - [Antigravity] : Corrección HU-01/HU-17 infra (`fix/infra-docker-reproducible`, Issues `#1`, `#17`): incorporación de `.dockerignore` y actualización de `Dockerfile` con `pnpm-lock.yaml` (`--frozen-lockfile`), verificado mediante `docker build` y pruebas HTTP reales en contenedor (SPA 200, liveness 200, readiness 503 sin BD, validación de secretos).
