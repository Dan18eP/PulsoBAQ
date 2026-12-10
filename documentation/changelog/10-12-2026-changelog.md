[Jueves]-[10/12/2026]-[00:06] - [PulsoBQ] : Circuito de vigías #57 con alta por aprobación, dispositivos firmados, reportes, QVAC local y ledger de demo.
# Changelog — 10-12-2026
## [other] `feat/scripts-verify-all` (HU-17 / HU-16)
- Añadido [`scripts/verify_all.mjs`](../../scripts/verify_all.mjs) para automatizar las comprobaciones de backend, frontend, ETL/QVAC offline y módulos opcionales (WDK, P2P, Visión y E2E aislado opt-in), diferenciando `PASS`, `FAIL` y `SKIPPED` sin modificar `.env` ni disparar llamadas externas reales.
- Documentación de cierre registrada en [`documentation/done/other/other-scripts-verify-all-hu17-02.md`](../done/other/other-scripts-verify-all-hu17-02.md).
