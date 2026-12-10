# Requisitos y Evidencia Combinados (PR #79 + PR #78)

## Bloque A — Requisitos Operativos (PR #79)

Implementación autorizada por el usuario el 10/12/2026. Estado de código distinto del estado de despliegue.

- PUB-01,PUB-02,PUB-03: Portal público y RBAC. Código implementado; consultar `phases/01-privacidad-publica/VERIFICATION.md` para alcance real de validación.
- DAT-01,DAT-02,DAT-03: Procedencia de datos abiertos. Código implementado; consultar `phases/02-separacion-datos/VERIFICATION.md` para alcance real de validación.
- VIS-01,VIS-02,VIS-03,VIS-04: Historial privado y visitas atómicas. Código implementado; consultar `phases/03-visitas-e-historial/VERIFICATION.md` para alcance real de validación.
- PRE-01,PRE-02,PRE-03,PRE-04: Análisis descriptivo sin pronóstico inventado. Código implementado; consultar `phases/04-analisis-y-prediccion/VERIFICATION.md` para alcance real de validación.
- REP-01,REP-02,REP-03,REP-04: Verificar y conservar circuito de vigías. Código implementado; consultar `phases/05-reportes-y-colaboradores/VERIFICATION.md` para alcance real de validación.
- ALE-01,ALE-02,ALE-03,ALE-04,ALE-05: Avisos consentidos con vigencia. Código implementado; consultar `phases/06-alertas-de-proximidad/VERIFICATION.md` para alcance real de validación.

---

## Bloque B — Requirements: PulsoBQ — Ecosistema QVAC, Visión Borde y WhatsApp FZAP (PR #78)

**Defined:** 2026-12-10
**Core Value:** Conectar de extremo a extremo la prevención territorial y la soberanía de datos (QVAC local + Ley 1523 + Ley 1581) sin romper el núcleo web/API ni saturar 20 GB RAM + Vega 7.

## v1 Requirements

### Núcleo, Consistencia y Motor Conversacional Agnóstico
- [ ] **CORE-01**: Resolver incompatibilidad de `ZonePreventionPlan` en `apps/api/src/infrastructure/ai/tools.ts` y tests web (`gestionSimulationConsistency.test.ts`, `qvacBrief.test.ts`) tras el PR `#75` e integrar PR `#77`.
- [ ] **CORE-02**: Extraer `citizenChatEngine.ts` agnóstico de canal compartiendo intención (`barrio`, `lluvia`, `guia`, `ficha`, `rag`), protección PII Ley 1581, RAG abierto (`@qvac/embed-llamacpp` / fallback léxico) y respuesta TTS opcional entre Web, Telegram y WhatsApp FZAP.

### Operación en Campo (`/campo`) y Gestión de Vigías (`/gestion`) con UX MIV
- [ ] **VIS-01**: Exponer `POST /api/campo/vision-analyze` (RBAC `funcionario_campo`, loopback hacia `vision_worker.py` `:8090`, descarte de bytes en RAM y degradación `503` limpia si está apagado).
- [ ] **UX-01**: Añadir en `CampoPage.tsx` captura de foto puntual hacia YOLO (prellena amenaza/exposición sin guardar imagen) y botón de dictado de voz por micrófono hacia `POST /api/campo/transcribe` (Whisper local), usando `.card-alcaldia`, `.btn-pulso` y `PulsoIconBadge`.
- [ ] **UX-02**: Renovar `GestionVigias.tsx` y pestaña `Vigías` en `GestionPage.tsx` con estética MIV (`PulsoIconBadge`, contador de reportes pendientes, filtros por zona/estado y salto directo a la zona en el mapa 2.5D).
- [ ] **UX-03**: Conectar el buscador libre de `AssistantDrawer.tsx` al endpoint `tool: "buscar_orientacion_abierta"` (RAG sobre guías + planes comunitarios) manteniendo compatibilidad con `speechSynthesis` y `tts-ggml`.

### WhatsApp FZAP (Bot 1-a-1 + Grupo Comunitario + Alertas por Voz)
- [ ] **WA-01**: Implementar `fzapAdapter.ts` y webhook `POST /api/webhooks/fzap` validado por secreto compartido, descargando audios en memoria para transcribir con Whisper local y responder vía `citizenChatEngine.ts` con texto + audio TTS.
- [ ] **WA-02**: Integrar canal `WHATSAPP` en `alerts-service.ts`, consola `/gestion` y publicación de vigías (`vigia-operations.ts`), enviando alertas (texto + audio TTS cacheado por zona) al número de prueba autorizado (`WHATSAPP_TEST_RECIPIENT`, filtrando `acepta_notificaciones = True`) y al grupo comunitario solo-admins (`FZAP_COMMUNITY_GROUP_JID`).
- [ ] **WA-03**: Mostrar en `AssistantDrawer.tsx` los accesos públicos sanitizados hacia el Bot 1-a-1 de WhatsApp y al Grupo Comunitario de alertas (`VITE_WHATSAPP_BOT_URL`, `VITE_WHATSAPP_GROUP_URL`).

### Despliegue Híbrido, Hardware 20 GB RAM / Vega 7 y Cierre
- [ ] **DEP-01**: Crear `docker-compose.edge.yml` (o scripts de arranque por perfil) para levantar en el portátil FZAP + `qvac-local` + `vision_worker` sin acoplarlos al `Dockerfile` de Railway.
- [ ] **DEP-02**: Documentar y probar la topología híbrida (Demo local por Holesail P2P y modo Railway + Nodo Local) verificando `node scripts/verify_all.mjs` al 100 % PASS y promoviendo `develop` → `main`.

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CORE-01 | Phase 1 | Pending |
| CORE-02 | Phase 1 | Pending |
| VIS-01 | Phase 2 | Pending |
| UX-01 | Phase 2 | Pending |
| UX-02 | Phase 2 | Pending |
| UX-03 | Phase 2 | Pending |
| WA-01 | Phase 3 | Pending |
| WA-02 | Phase 3 | Pending |
| WA-03 | Phase 3 | Pending |
| DEP-01 | Phase 4 | Pending |
| DEP-02 | Phase 4 | Pending |

**Coverage:**
- v1 requirements: 11 total
- Mapped to phases: 11
- Unmapped: 0

---
*Requirements reconciled: 2026-12-10 (PR #79 + PR #78)*
