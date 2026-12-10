# Roadmap Combinado (PR #79 + PR #78)

## Track 1 — Roadmap Operativo (PR #79)

- [ ] 01 Privacidad pública (PUB-01..03): rutas públicas, carga diferida institucional, pruebas RBAC.
- [ ] 02 Separación de fuentes (DAT-01..03): catálogo verificado por hashes, procedencia y vigencia sin tocar KPIs.
- [ ] 03 Historial de visitas (VIS-01..04): consulta privada, estado anterior, reenvío seguro y refresco.
- [ ] 04 Análisis externo (PRE-01..04): panel trazable, sin probabilidad de incidente inventada.
- [ ] 05 Reportes (REP-01..04): conservar circuito firmado y revisión; probar permisos y repetición.
- [ ] 06 Proximidad (ALE-01..05): publicación revisada, área/TTL/resolución, feed mínimo y consentimiento local.

Dependencias: 01 → 02/03; 02 → 04/05; 05 → 06. Cada fase tendrá evidencia en `VERIFICATION.md`.

Estado: código de las seis fases implementado (integrado vía PR #79). Las casillas permanecen abiertas como puertas de liberación; no confundir implementación con QA visual final o despliegue. Ver `STATE.md` y `VERIFICATION.md`.

---

## Track 2 — Roadmap: PulsoBQ — Ecosistema QVAC, Visión Borde y WhatsApp FZAP (PR #78)

## Overview

Plan por fases para consolidar `develop`, unir el canal conversacional ciudadano entre Web, Telegram y WhatsApp (FZAP con Whisper + TTS), integrar de forma natural YOLO (`vision_worker.py`) y dictado por voz en `/campo` junto con la bandeja visual MIV de vigías en `/gestion`, y cerrar el despliegue híbrido reproducible para portátil de 20 GB RAM / Vega 7 y Railway.

## Phases

- [x] **Phase 1: Consolidación `develop` y Motor Conversacional Agnóstico de Canal** - Resolver regresiones de PR `#75`, integrar PR `#77` y extraer `citizenChatEngine.ts`.
- [x] **Phase 2: UX/UI MIV en `/campo` (YOLO + Voz Whisper) y Bandeja Vigías en `/gestion`** - Conectar `vision_worker.py` y dictado en terreno sin pisar QVAC Edge, y alinear `GestionVigias` + RAG web al sistema visual de `xclipsy`.
- [x] **Phase 3: Bot WhatsApp 1-a-1 + Grupo Comunitario y Alertas por Voz vía FZAP** - Conectar FZAP con transcripción/síntesis local QVAC y despacho de alertas Ley 1581.
- [x] **Phase 4: Despliegue Híbrido (20 GB RAM / Vega 7), QA Integral y PR `develop`** - Scripts/Docker locales de periféricos, documentación y PR abierto contra `develop`.

## Phase Details

### Phase 1: Consolidación `develop` y Motor Conversacional Agnóstico de Canal
**Goal**: Dejar la rama `develop` 100 % compilando y en verde (`verify_all.mjs`), y desacoplar el motor de atención ciudadana del transporte (Web / Telegram / futuro FZAP).
**Depends on**: PR `#77` (`feat/api-qvac-local-ecosystem`)
**Requirements**: CORE-01, CORE-02
**Success Criteria** (what must be TRUE):
  1. `pnpm --filter @pulsobq/api typecheck`, `pnpm --filter @pulsobq/api test`, `pnpm --filter @pulsobq/web typecheck` y `node --test apps/web/tests/*.test.ts` pasan con 0 fallos.
  2. `citizenChatEngine.ts` resuelve consultas de texto (barrio, lluvia, guía, RAG abierto, protección PII Ley 1581) devolviendo respuesta estructurada y audio TTS opcional desde una única función probada.
**Plans**: 2 plans

Plans:
- [ ] 01-01: Sincronizar `tools.ts` y tests web con `ZonePreventionPlan` de PR `#75` e integrar PR `#77` en `develop`.
- [ ] 01-02: Extraer `citizenChatEngine.ts` y refactorizar `telegramBot.ts` y `assistant.ts` para reutilizarlo sin duplicar lógica.

### Phase 2: UX/UI MIV en `/campo` (YOLO + Voz Whisper) y Bandeja Vigías en `/gestion`
**Goal**: Conectar la inspección puntual con YOLO y el dictado por voz en `/campo`, renovar la recepción de reportes de vigías en `/gestion` y activar búsqueda RAG abierta en `/consulta` bajo la estética MIV Alcaldía.
**Depends on**: Phase 1
**Requirements**: VIS-01, UX-01, UX-02, UX-03
**UI Contract**: `.planning/phases/02-campo-vision-voice-and-gestion-vigias/02-UI-SPEC.md`
**Success Criteria** (what must be TRUE):
  1. En `/campo`, un funcionario autenticado puede subir/capturar una foto puntual hacia `POST /api/campo/vision-analyze` (viendo conteo de personas/vehículos y amenaza sugerida en <1 s con `raw_media_discarded: true`) y dictar notas por micrófono hacia `POST /api/campo/transcribe`.
  2. En `/gestion` pestaña `Vigías`, el gestor visualiza contador de pendientes, filtros por zona/estado, tarjetas MIV con `PulsoIconBadge` y botón de salto directo al mapa 2.5D de la zona del reporte.
  3. En `/consulta`, `AssistantDrawer.tsx` responde preguntas libres consultando `buscar_orientacion_abierta` (RAG sobre guías y planes comunitarios) y conserva fallback determinístico si los servicios locales están apagados.
**Plans**: 2 plans

Plans:
- [ ] 02-01: Endpoint `POST /api/campo/vision-analyze` + controles de cámara YOLO y dictado Whisper en `CampoPage.tsx`.
- [ ] 02-02: Rediseño MIV de `GestionVigias.tsx` / pestaña `Vigías` en `GestionPage.tsx` + búsqueda abierta RAG en `AssistantDrawer.tsx`.

### Phase 3: Bot WhatsApp 1-a-1 + Grupo Comunitario y Alertas por Voz vía FZAP
**Goal**: Habilitar atención ciudadana 1-a-1 (texto y notas de voz) y difusión comunitaria de alertas zonales en grupo solo-administradores usando FZAP + `qvac-local`.
**Depends on**: Phase 1, Phase 2
**Requirements**: WA-01, WA-02, WA-03
**Success Criteria** (what must be TRUE):
  1. Un mensaje de texto o nota de voz recibido en `POST /api/webhooks/fzap` responde automáticamente vía FZAP usando `citizenChatEngine.ts` (transcribiendo audio en memoria con Whisper y respondiendo texto + nota de voz TTS cuando `qvac-local` está activo).
  2. Desde `/gestion` (`RainAlertsConsole` y `GestionVigiaOperation`), el gestor puede emitir alertas por canal `WHATSAPP` hacia el número de prueba autorizado (`acepta_notificaciones = True`) y al grupo comunitario solo-admins (`@g.us`) sin exponer PII.
  3. `AssistantDrawer.tsx` muestra enlaces sanitizados al Bot 1-a-1 y al Grupo Comunitario de WhatsApp cuando están configurados.
**Plans**: 2 plans

Plans:
- [ ] 03-01: Implementar `fzapAdapter.ts` y webhook `POST /api/webhooks/fzap` (texto + audio en memoria con Whisper/TTS y pruebas unitarias con mock HTTP).
- [ ] 03-02: Conectar canal `WHATSAPP` (1-a-1 prueba + grupo `@g.us` solo-admins) en `alerts-service.ts`, `vigia-operations.ts`, consola `/gestion` y `AssistantDrawer.tsx`.

### Phase 4: Despliegue Híbrido (20 GB RAM / Vega 7), QA Integral y Release `main`
**Goal**: Garantizar arranque reproducible de la topología híbrida (núcleo Railway/Docker + nodo local PC con FZAP/`qvac-local`/`vision_worker`/Holesail) y promover `develop` a `main`.
**Depends on**: Phase 3
**Requirements**: DEP-01, DEP-02
**Success Criteria** (what must be TRUE):
  1. El entorno local levanta núcleo + periféricos sin superar ~12 GB RAM y la app en Railway opera 100 % estable con los periféricos apagados.
  2. `node scripts/verify_all.mjs` reporta 0 fallos en todas las suites requeridas, con QA manual verificado en escritorio y móvil (`360px`–`390px`), y `main` queda sincronizada con `develop`.
**Plans**: 2 plans

Plans:
- [ ] 04-01: `docker-compose.edge.yml` (FZAP) + scripts de perfil de arranque local (`20 GB RAM / Vega 7`) y guía de topología híbrida Holesail/Railway.
- [ ] 04-02: Ejecución de QA E2E (`verify_all.mjs` + móvil/desktop + prueba controlada de alertas/FZAP/WDK) y consolidación final en `main`.

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Consolidación `develop` y Motor Conversacional | 2/2 | Done | 2026-12-10 |
| 2. UX/UI MIV `/campo` (YOLO+Voz) y Gestión Vigías | 2/2 | Done | 2026-12-10 |
| 3. WhatsApp FZAP (Bot 1-a-1 + Grupo + Voz) | 2/2 | Done | 2026-12-10 |
| 4. Despliegue Híbrido y PR `develop` | 2/2 | Done | 2026-12-10 |
