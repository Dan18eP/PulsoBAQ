# Changelog — 10/12/2026

[Jueves]-[10/12/2026]-[01:02] - [Antigravity] : Corrección HU-01/HU-17 backend (`fix/api-deploy-readiness`, Issues `#1`, `#17`): resolución de `apps/web/dist` y `.env` independiente de `cwd`, separación liveness (`/api/health/live`) vs readiness (`/api/health`, `/api/health/ready` con `503` si falta BD/config), validación de secretos en producción sin imprimirlos y exclusión de `wdk`/`p2p` opcionales en `apps/api/tsconfig.json` (`32/32` tests + `tsc --noEmit` en verde).
