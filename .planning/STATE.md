---
gsd_state_version: '1.0'
status: completed
progress:
  total_phases: 4
  completed_phases: 4
  total_plans: 8
  completed_plans: 8
  percent: 100
---

# Project State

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
- Mantener `.planning/` en ramas de trabajo conforme a `team-concurrency-guard`.
