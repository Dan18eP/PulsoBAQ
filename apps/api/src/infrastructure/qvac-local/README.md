# `qvac-local`: Worker Opcional `@qvac/sdk` (TTS, Whisper, RAG y LLM Offline)

Módulo desacoplado de inferencia local usando `@qvac/sdk` (`@qvac/llm-llamacpp`, `@qvac/embed-llamacpp`, `@qvac/tts-ggml`, `@qvac/transcription-whispercpp`).

* Si no se instala ni inicia, el resto de `PulsoBQ` (PostgreSQL, web, Railway, QVAC Fabric `64.226.114.64`, Bot Telegram texto y `window.speechSynthesis`) opera al 100 %.
* Escucha únicamente en `http://127.0.0.1:3010` (`QVAC_LOCAL_PORT`).

## Perfil de Hardware Recomendado (20 GB RAM + GPU integrada Vega 7)

El worker procesa una operación de inferencia a la vez. Por defecto `QVAC_LOCAL_SINGLE_HEAVY_MODEL=true` descarga de RAM el modelo pesado previo al cambiar entre LLM, TTS y STT, manteniendo el consumo total cómodo junto a PostgreSQL, API y Vite:

* **LLM fallback (`llamacpp-completion`):** `LLAMA_3_2_1B_INST_Q4_0` (~0.7 GB, o define `QVAC_LOCAL_LLM_SRC` a un `.gguf` local)
* **Embeddings RAG (`llamacpp-embedding`):** `EMBEDDINGGEMMA_300M_Q4_0` (~200 MB)
* **Voz a Texto (`whispercpp-transcription`):** `WHISPER_SPANISH_TINY_Q8_0` (~100 MB, idioma `es`)
* **Texto a Voz (`tts-ggml`):** `TTS_MULTILINGUAL_SUPERTONIC3_Q4_0` (`ttsEngine: "supertonic"`, `language: "es"`)

## Instalación y Uso

Para transcribir WAV, Ogg/Opus y WebM/Opus instala FFmpeg y verifica que `ffmpeg` esté en `PATH`. El worker convierte las grabaciones a PCM mono de 16 kHz por tuberías en memoria. Las demás funciones pueden ejecutarse sin FFmpeg.

```powershell
# 1. Instalar dependencias aisladas del módulo
npm install --prefix apps/api/src/infrastructure/qvac-local --workspaces=false

# 2. Correr pruebas unitarias (sin descargar pesos GGUF)
npm test --prefix apps/api/src/infrastructure/qvac-local --workspaces=false

# 3. Iniciar worker local en 127.0.0.1:3010
npm start --prefix apps/api/src/infrastructure/qvac-local --workspaces=false
```

En `.env` de la raíz, habilita el puente desde `apps/api`:

```env
QVAC_LOCAL_ENABLED=true
QVAC_LOCAL_URL=http://127.0.0.1:3010
# Opcional: para usar el LLM local de qvac-local en lugar de 64.226.114.64
# QVAC_API_URL=http://127.0.0.1:3010/v1/chat/completions
```
