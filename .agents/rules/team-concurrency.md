---
trigger: always_on
---

# Regla de Concurrencia y No-Colisión (`PulsoBQ`)

Antes de crear ramas, editar archivos de código o iniciar una tarea en `apps/`, `scripts/` o `data/`:

1. Lee y aplica `.agents/skills/team-concurrency-guard/SKILL.md`.
2. Trabaja siempre en una rama `feat/<area>-<tarea>` creada desde `develop` (nunca directo sobre `main`).
3. Respeta el aislamiento por área (`apps/api/`, `apps/web/`, `scripts/` + `data/`, `apps/vision/`, `docs/`) y no modifiques los archivos originales de `challenge/`.
4. Al cerrar cada tarea verificada, registra su entrega en `documentation/done/[area]/[area]-[nombre_epica]-[nombre_hu]-[numero].md` y en `documentation/changelog/[DD]-[MM]-[YYYY]-changelog.md`.
