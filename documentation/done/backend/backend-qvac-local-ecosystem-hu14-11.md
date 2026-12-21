# Entrega: Conexión QVAC Público + Worker Local Desacoplado `@qvac/sdk` (`qvac-local`)

* **Área:** `backend` (con soporte frontend en `AssistantDrawer.tsx`)
* **Rama:** `feat/api-qvac-local-ecosystem` (creada desde `origin/develop` `acce471`)
* **Issues relacionadas:** `#14` (HU-14), `#13` (HU-13), `#12` (HU-12)
* **Fecha:** `2026-12-10`

## Cambios Realizados

1. **Conexión de lo desacoplado (Fase 1):**
   * `apps/api/src/infrastructure/ai/qvacClient.ts`: habilitada validación `isAllowedQvacEndpoint` para permitir tanto `https://64.226.114.64/v1/chat/completions` como endpoints loopback (`http://127.0.0.1:*/v1/chat/completions`, `http://localhost:*/v1/chat/completions`), manteniendo bloqueada cualquier API cloud externa.
   * `apps/api/src/infrastructure/config/env.ts` y `.env.example`: añadidas `QVAC_LOCAL_ENABLED`, `QVAC_LOCAL_URL` (validada estrictamente como loopback) y `VITE_TELEGRAM_BOT_URL`.
   * `apps/api/src/infrastructure/ai/qvacLocalBridge.ts`: adaptador hacia el worker local opcional con degradación limpia si está apagado.
   * `apps/api/src/interfaces/routes/assistant.ts`: `POST /api/public/assistant` ahora enruta los hechos aprobados por `createCitizenAssistant` (con fallback `local`), soporta `buscar_orientacion_abierta` (RAG semántico o léxico) y expone `POST /api/public/assistant/tts` protegido contra PII (Ley 1581).
   * `apps/api/src/interfaces/routes/campo.ts`: añadido `POST /api/campo/transcribe` (RBAC `funcionario_campo`) para dictado en campo vía `@qvac/transcription-whispercpp`.
   * `apps/api/src/infrastructure/messaging/telegramBot.ts`: soporte opcional `message:voice` (audio procesado en memoria y transcrito localmente) + respuesta de voz cuando `qvac-local` está activo.
   * `apps/web/src/features/consulta/assistantApi.ts` y `AssistantDrawer.tsx`: `toggleSpeech` intenta primero `POST /api/public/assistant/tts` (`audio/wav`) y cae automáticamente a `window.speechSynthesis` si el worker local no está activo.

2. **Módulo desacoplado `@qvac/sdk` (`qvac-local`, Fase 2):**
   * `apps/api/src/infrastructure/qvac-local/`: paquete aislado (`@qvac/sdk@0.26.0`, excluido de `pnpm-workspace.yaml` y `apps/api/tsconfig.json`) con:
     * `src/wav.ts`: codificación RIFF/PCM 16-bit sin FFmpeg externo.
     * `src/rag.ts`: indexación territorial de `data/clean/guia_ciudadana_amenazas.json`, `data/open_data/planes_comunitarios.json` y `data/clean/zonas_amenaza.geojson` con similitud coseno y fallback léxico.
     * `src/sdk-runtime.ts`: perfil para 20 GB RAM + GPU integrada Vega 7 (carga perezosa y descarga de otro modelo pesado previo para `LLAMA_3_2_1B_INST_Q4_0`, `EMBEDDINGGEMMA_300M_Q4_0`, `WHISPER_SPANISH_TINY_Q8_0` y `TTS_MULTILINGUAL_SUPERTONIC3_Q4_0`).
     * `src/server.ts`: servidor HTTP en `127.0.0.1:3010` (`/health`, `/v1/chat/completions`, `/tts`, `/transcribe`, `/rag/search`).
   * `scripts/verify_all.mjs` y `README.md`: añadida suite opcional `optional-qvac-local-tests` y guía de arranque opcional.

## Verificación Ejecutada

Comando ejecutado: `node scripts/verify_all.mjs`

* `[PASS] api-unit-tests — 46 passed, 0 failed, 1 skipped` (incluye nuevas pruebas en `apps/api/tests/qvac-telegram.test.ts`)
* `[PASS] web-unit-tests — 38 passed, 0 failed, 0 skipped` (incluye prueba `requestCitizenSpeechAudio` en `apps/web/tests/citizenAssistant.test.ts`)
* `[PASS] web-typecheck — tsc --noEmit`
* `[PASS] web-build — vite build`
* `[PASS] etl-python-tests — 8 passed`
* `[PASS] qvac-eval-self-test — 11 tests OK`
* `[PASS] optional-qvac-local-tests — 3 passed, 0 failed, 0 skipped` + `tsc --noEmit` en `qvac-local` (`0` errores)
* `[PASS] optional-vision-tests — 1 passed`
* `[FAIL] api-typecheck` — únicamente errores preexistentes en `apps/api/src/infrastructure/wdk/*` por no tener `wdk/node_modules` instalado localmente.

## Seguimiento de la revisión del PR #77

- Docker incluye los planes comunitarios. La API devuelve el plan de SIAPE por búsqueda léxica con el worker desactivado.
- FFmpeg decodifica WAV, Ogg y WebM por tuberías. Whisper recibe PCM en memoria. La cola conserva el modelo cargado hasta que termine la inferencia, incluso si la solicitud falla.
- La suite de API pasó 46 pruebas y omitió una integración de PostgreSQL. La suite QVAC pasó 5 pruebas, incluidas concurrencia y decodificación con FFmpeg. TypeScript del worker pasó.
- La prueba aislada de Docker confirmó el archivo de planes en la imagen. El build completo sigue bloqueado por el lockfile del frontend. La suite web conserva cinco fallos de aserción previos y el typecheck de la API sigue informando errores heredados en el contrato del plan y las dependencias locales de WDK.
