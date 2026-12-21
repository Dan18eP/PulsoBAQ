# Mejoras Operativas PulsoBAQ + Ecosistema QVAC Local, Visión Borde y WhatsApp FZAP

## Contexto 1 — Mejoras operativas (PR #79)

Autorización: el usuario pidió implementar `docs/planificacion-gsd-mejoras-operativas.md` el 10/12/2026.
Base: `origin/develop 02f547c`. Rama: `codex/operational-plan-phases` (conciliada sobre `develop 29d745d`).
Ejecución inline; plantillas GSD 1.24.0, sin atribuir verificación a agentes no ejecutados.
Conservar QVAC/WDK, archivos `challenge/` y trabajos de otros PR. Sin inferencia, pagos ni envíos reales.

Decisiones conservadoras: análisis descriptivo y abstención de pronósticos cuando no existan series evaluadas; áreas de alerta definidas explícitamente por Gestión, nunca radios universales; GPS de suscripción sólo en memoria del navegador, consentimiento revocable y alternativa de zona manual. No se promete push con la web cerrada. Los incidentes de demo se rotulan como simulación.

---

## Contexto 2 — PulsoBQ: Ecosistema QVAC Local, Visión Borde y WhatsApp FZAP (PR #78)

### What This Is

Evolución coordinada de **Pulso Barranquilla Previene (`PulsoBQ`)** para unificar los módulos de IA local (**QVAC Fabric + `@qvac/sdk` + QVAC Edge**), visión en borde (**YOLOv8n**), mensajería comunitaria por **WhatsApp con FZAP** (bot 1-a-1 con voz + grupo comunitario solo-administradores) y la interfaz unificada de gestión de vigías y operación en terreno bajo el sistema visual MIV Alcaldía de Barranquilla (`xclipsy`).

## Core Value

Conectar de extremo a extremo la prevención territorial y la soberanía de datos (QVAC local + Ley 1523 + Ley 1581) sin romper el núcleo web/API desplegable en Railway ni saturar el portátil local de **20 GB RAM + GPU integrada Vega 7**.

## Requirements

### Validated

- [x] Motor multiplicativo Ley 1523 (`910` inmuebles, `14` zonas), simulador Antes/Después, costeo COP y exportación CSV (`develop`).
- [x] Portal público ciudadano Ley 1581 (`/`, `/consulta`, `/zonas`, `/guia`, `/ficha`) y `AssistantDrawer.tsx` (`develop`).
- [x] Operación móvil `/campo` con rediseño Alcaldía, mapa zonal y `FamilyPrintableSheet.tsx` (`develop`).
- [x] Circuito de vigías urbanos (`/vigia/unete`, `/vigia`, `GestionVigias.tsx`, `CampoVigiaTasks`, `vigia_edge.py` con `tetherto-qvac-sdk` y ledger WDK) (`develop`).
- [x] Worker opcional `qvac-local` (`@qvac/sdk@0.26.0`: TTS Supertonic `es`, Whisper Spanish, EmbeddingGemma 300M RAG y LLM 1B fallback) y puente `POST /api/public/assistant` + `/tts` + `/api/campo/transcribe` (PR `#77`).

### Active

- [ ] Resolver desajuste preexistente de `ZonePreventionPlan` en `tools.ts` y tests web tras PR `#75`, e integrar PR `#77`.
- [ ] Extraer `citizenChatEngine.ts` agnóstico de canal (Web, Telegram, WhatsApp FZAP) con soporte RAG abierto.
- [ ] Integrar `vision_worker.py` (YOLOv8n `:8090` para foto puntual en `/campo`) y dictado por voz Whisper en `CampoPage.tsx` con estética MIV Alcaldía.
- [ ] Elevar la bandeja receptora de vigías (`GestionVigias.tsx` + pestaña en `GestionPage.tsx`) con badges, filtros, `PulsoIconBadge` y enlace al mapa 2.5D.
- [ ] Conectar Bot de WhatsApp 1-a-1 + Grupo Comunitario solo-administradores vía **FZAP**, con entrada/salida por voz (`Whisper` + `TTS`) y alertas filtradas por `acepta_notificaciones = True`.
- [ ] Empaquetar topología híbrida reproducible (Railway/Docker núcleo + nodo local 20 GB RAM/Vega 7 + Holesail P2P) y consolidar entrega en `main`.

### Out of Scope

- Generación de música (`@qvac/audiogen-ggml`), imágenes (`@qvac/diffusion-cpp`) y traducción NMT (`@qvac/translation-nmtcpp`) — no aportan al reto y consumen RAM innecesaria.
- Canales oficiales cerrados de WhatsApp (*WhatsApp Channels*) — reemplazados por Grupo Comunitario solo-administradores sobre la misma API de FZAP.
- Ejecutar modelos `.gguf` pesados dentro del contenedor web de Railway — la inferencia local vive en el hardware propio del equipo/comunidad.

## Context

* **Hardware local objetivo para demo:** Portátil con **20 GB de RAM** y **GPU integrada AMD Vega 7** (sin VRAM dedicada). Presupuesto pico seguro ~11–12 GB con `QVAC_LOCAL_SINGLE_HEAVY_MODEL=true` o manteniendo residentes solo modelos ligeros de audio/embeddings (~800 MB total).
* **Sistema de Diseño (`xclipsy`):** Light-first MIV Alcaldía (`#F2F5F9` / `#DCE6EE`, Navy `#142334`, Verde `#279B48`, Amarillo `#FFEA00`, fuentes `Fredoka` + `Inter`, clases `.card-alcaldia`, `.btn-pulso*`, `.badge-clean` y componentes `PulsoIconBadge` / `PulsoIcon`).
* **Reglas del repositorio:** Cumplir `.agents/skills/team-concurrency-guard/SKILL.md`, cero PII en rutas públicas/canales comunitarios (Ley 1581), cero APIs de IA en nube cerrada, y nunca modificar `challenge/`.

## Constraints

- **Hardware / Memoria**: Máximo ~12 GB RAM total en portátil demo (20 GB RAM + Vega 7) — carga perezosa y separación clara de roles entre YOLO, QVAC Edge y `qvac-local`.
- **Despliegue**: El núcleo (`apps/api` + `apps/web`) debe operar al 100 % en Railway aunque `qvac-local`, `vision_worker` o `FZAP` estén apagados.
- **Privacidad (Ley 1581)**: Envío de alertas WhatsApp en demo restringido a números de prueba autorizados y hogares con `acepta_notificaciones = True`; cero PII en grupos comunitarios ni en disk/logs de audio/video.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Bot 1-a-1 FZAP + Grupo Comunitario solo-admins | Da atención personalizada con voz a adultos mayores y difusión comunitaria por la misma API REST de FZAP | — Pending |
| Separación YOLO (`:8090`) vs QVAC Edge vs `qvac-local` (`:3010`) | YOLO atiende fotos puntuales en `/campo` (100 ms); QVAC Edge atiende stream continuo de vigías; `qvac-local` atiende voz + RAG | — Pending |
| Núcleo en Railway/Docker + Workers AI/FZAP en hardware propio | Evita timeouts/OOM en Railway y cumple "Sé tu propio Centro de Datos" | — Pending |

---
*Conciliado tras integración de PR #79 (`codex/operational-plan-phases`) y PR #78 (`feat/gsd-qvac-yolo-fzap-ecosystem`)*
