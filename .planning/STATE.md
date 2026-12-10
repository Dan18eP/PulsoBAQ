# Estado Conciliado — 10/12/2026

## Track 1 — Mejoras operativas (PR #79 integrado en `develop`)

Rama original: `codex/operational-plan-phases` (PR `#79`, merge `97087ef`).
Seis fases implementadas; verificación local de backend, frontend y builds aprobada tras conciliación.
QA visual parcial: recorrido público/consentimiento/historial aprobados; sin re-ejecución de PostgreSQL aislado ni despliegue final.

Pendiente de liberación: QA visual final móvil/escritorio y formulario gestor, revisión por el equipo, aplicación de migración en la base objetivo y despliegue. No existe modelo temporal evaluado: se entrega análisis descriptivo y abstención, previsto por el plan.

---

## Track 2 — Project State: Ecosistema QVAC Local, Visión Borde y WhatsApp FZAP (PR #78)

`gsd_state_version: '1.0'` · `status: completed` · `progress: 4/4 phases, 8/8 plans`

## Project Reference

See: `.planning/PROJECT.md` (updated 2026-12-10)

**Core value:** Conectar de extremo a extremo la prevención territorial y la soberanía de datos (QVAC local + Ley 1523 + Ley 1581) sin romper el núcleo web/API ni saturar 20 GB RAM + Vega 7.
**Current focus:** Release verification & PR review against `develop`

## Current Position

Phase: 4 of 4 (Complete)
Plan: 8 of 8 complete
Status: Complete (PR open against `develop`)
Last activity: 2026-12-10 — Implementadas Fases 1–4 (motor agnóstico, `/campo` YOLO+Whisper, Vigías MIV, RAG abierto, WhatsApp FZAP, arranque híbrido)

Progress: [██████████] 100%

## Accumulated Context

### Decisions
- Bot de WhatsApp 1-a-1 con FZAP + Grupo Comunitario solo-administradores (`@g.us`) para alertas públicas.
- División de visión/IA: `vision_worker.py` (YOLOv8n `:8090`) para fotos puntuales en `/campo`, `vigia_edge.py` (`tetherto-qvac-sdk`) para nodos vigía continuos, `qvac-local` (`@qvac/sdk` `:3010`) para voz (Whisper/TTS) + RAG + LLM fallback.
- Estética obligatoria: Sistema MIV Alcaldía de `xclipsy` (`card-alcaldia`, `btn-pulso*`, `PulsoIconBadge`, `Fredoka` + `Inter`, paleta `#142334` / `#279B48` / `#FFEA00` / `#F2F5F9`).

### Blockers/Concerns
- `origin/develop` (`02f547c`, PR `#75`) dejó errores de tipo en `apps/api/src/infrastructure/ai/tools.ts` y 5 fallos en `apps/web/tests/` que se resuelven en el Plan `01-01`.
- Mantener ambos contextos `.planning/` (PR `#79` + PR `#78`) conforme a `team-concurrency-guard`.
