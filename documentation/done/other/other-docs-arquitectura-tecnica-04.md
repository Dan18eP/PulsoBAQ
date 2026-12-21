# OTHER-DOCS-ARQUITECTURA-TECNICA-04: Stack Definitivo, PostgreSQL, Capas Limpias, QVAC Fabric y Pears/Holesail

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`):** `Montar monorepo limpio, Docker PostgreSQL y base better-auth` / `[TRACK QVAC] Cliente QVAC (tool_calls) + Bot Telegram + Holesail/Pear P2P`
* **Responsable:** Antigravity / Daniel Echeverría
* **Rama Git:** `feat/docs-arquitectura-tecnica-qvac`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Documentar el stack definitivo: PostgreSQL en Docker Desktop + Drizzle ORM, Node.js/TypeScript (`Hono` + `better-auth`) en arquitectura por capas (`domain/`, `application/`, `infrastructure/`, `interfaces/`), Python workers (`scripts/`) y React + Vite + Tailwind + MapLibre Mobile-First.
* [x] Incorporar las reglas oficiales del PDF *"Sé tu propio Centro de Datos (QVAC by Tether)"*: cero APIs cloud cerradas, integración con `https://64.226.114.64/v1/chat/completions` (`Qwen3.8-27B-Q4_K_M`, `tool_calls`) y módulo P2P desacoplado con Holesail + Pear Runtime.
* [x] Sincronizar Notion (`Doc 03`, `Doc 06`, nuevo `Doc 10` y tareas en `Tareas del Sprint (48h)`).

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* [arquitectura-tecnica-stack.md](../../../docs/arquitectura-tecnica-stack.md) — Especificación completa del stack, arquitectura por capas limpias, QVAC `tool_calls`, Holesail/Pears y `.env.example`.
* [arquitectura-tether-caribe-hack-2026.md](../../../docs/arquitectura-tether-caribe-hack-2026.md) — Tabla técnica actualizada con PostgreSQL, QVAC Fabric y Holesail/Pear.
* [datos-contratos-y-flujo-demo.md](../../../docs/datos-contratos-y-flujo-demo.md) — Estructura del monorepo actualizada con `docker-compose.yml`, `.env.example`, `seed_postgres.py` y enlace a arquitectura técnica.

Confirmación: No se modificaron archivos fuera de `docs/` y `documentation/`, ni archivos originales de `challenge/`.

---

## 3. Verificación y Pruebas Ejecutadas
```powershell
git status; Select-String -Path docs\arquitectura-tecnica-stack.md -Pattern "64.226.114.64|Holesail|PostgreSQL"
```
* **Resultado observado:** Documentación local y Notion (`Doc 03`, `Doc 06`, `Doc 10` y Sprint Board) sincronizados sin advertencias.
