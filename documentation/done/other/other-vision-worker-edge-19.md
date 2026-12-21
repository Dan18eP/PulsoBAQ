# OTHER-VISION-WORKER-EDGE-19: Módulo de Visión en Borde (`apps/vision` — FastAPI + YOLOv8n)

* **Área:** `other`
* **Tarea Notion (`Tareas del Sprint (48h)`) / GitHub Issue:** `[HU-19] Módulo de Visión en Borde (apps/vision — FastAPI + YOLOv8n)` ([Issue #20](https://github.com/Dan18eP/PulsoBAQ/issues/20))
* **Responsable:** `Daniel Martinez (@ddamago0)`
* **Rama Git:** `feat/vision-worker-edge`
* **Fecha:** `2026-12-09`

---

## 1. Alcance y Criterios de Aceptación
* [x] Servicio **FastAPI** en `apps/vision/` (puerto `8090`) con endpoints `GET /health` y `POST /analyze` que procesan frames exclusivamente en memoria RAM y descartan el video/imagen cruda de inmediato.
* [x] Detección en borde con **YOLOv8n** (personas y vehículos: `person`, `bicycle`, `car`, `motorcycle`, `bus`, `truck`) + señales ambientales ligeras OpenCV (fuego/humo en YCrCb/HSV, espejo de agua por Laplaciano/HSV y talud/escombros) retornando metadatos estructurados (`threat_type`, `confidence`, `exposure_count`, `sensor_hash`) con warm-up automático al arranque.
* [x] Prueba local automatizada (`pytest`) + prueba E2E sobre `uvicorn :8090` y documentación de arranque en `apps/vision/README.md`.

---

## 2. Archivos Creados o Modificados (Garantía de Cero Colisión)
* `apps/vision/vision_worker.py` — Servicio FastAPI (`:8090`) con `lifespan` warm-up de `yolov8n.pt`, procesamiento en RAM (`cv2.imdecode`), cálculo de `sensor_hash` SHA-256 y endpoints `GET /health` y `POST /analyze` (multipart + JSON Base64).
* `apps/vision/requirements.txt` — Dependencias fijadas para CPU (`fastapi`, `uvicorn[standard]`, `opencv-python-headless`, `torch` CPU wheel, `ultralytics`, `pytest`, `httpx`).
* `apps/vision/test_vision_worker.py` — Pruebas de `GET /health`, warm-up y `POST /analyze` (multipart y Base64).
* `apps/vision/README.md` — Guía de creación de entorno aislado con `uv venv` y arranque con `uvicorn`.
* `apps/vision/.gitignore` — Ignora pesos locales (`*.pt`, `*.onnx`), `.venv/` y caches Python.
* `documentation/done/other/other-vision-worker-edge-19.md` — Registro formal de entrega verificada.
* `documentation/changelog/09-12-2026-changelog.md` — Entrada en bitácora diaria del equipo.

Confirmación: No se modificaron archivos fuera del área asignada (`apps/api/`, `apps/web/`, `scripts/`, `data/`) ni archivos originales de `challenge/`.

---

## 3. Decisiones Técnicas y Contratos
* **Contrato compatible con `RiskEvent` (`docs/datos-contratos-y-flujo-demo.md` §5.1 y §6):**
  * `threat_type`: `'inundacion' | 'deslizamiento' | 'incendio'`
  * `confidence`: `0.0 .. 1.0`
  * `exposure_count`: `{ pedestrians: number, vehicles: number }`
  * `sensor_hash`: SHA-256 hexadecimal (`64` chars) calculado sobre los bytes de la ventana del sensor (`+ device_uuid + zone_id`) antes de liberar memoria (`del raw_bytes`, `del frame`).
* **Warm-up en `lifespan`:** Ejecuta un frame sintético `640x640` durante el inicio de FastAPI (`warmup_ms: 2473.11 ms`) para evitar el retraso frío de ~6 s durante la demo en vivo.
* **Entorno Python aislado con `uv`:** Creado sobre `CPython 3.12` dentro de `apps/vision/.venv` usando el índice CPU de PyTorch (`torch==2.15.0+cpu`, `ultralytics==8.4.231`), manteniendo liviano el entorno y 100 % ignorado por Git.

---

## 4. Verificación y Pruebas Ejecutadas
```bash
cd apps/vision && .venv/bin/pytest -v
# + Prueba E2E levantando .venv/bin/uvicorn vision_worker:app --host 127.0.0.1 --port 8090
```
* **Resultado observado:**
  * `test_vision_worker.py::test_health_and_warmup_and_analyze_endpoints PASSED [100%]` (`1 passed in 31.32s`).
  * `GET http://127.0.0.1:8090/health` → `200 OK`:
    `{'status': 'ok', 'service': 'pulsobq-vision-worker-edge', 'model': 'yolov8n.pt', 'imgsz': 640, 'warmup_done': True, 'warmup_ms': 2473.11, 'frames_processed': 0, 'privacy_mode': 'in_memory_only_zero_disk_storage', 'uptime_seconds': 2.69}`
  * `POST http://127.0.0.1:8090/analyze` (imagen real con peatones y bus en memoria) → `200 OK`:
    `{'threat_type': 'inundacion', 'confidence': 0.6791, 'exposure_count': {'pedestrians': 4, 'vehicles': 1}, 'sensor_hash': '77746537023a5d80f879896162bf9d72c01e43a05b2e30eeee5a14db20055b08', 'device_uuid': 'vigia-baq-001', 'zone_id': 'ZI-01', 'detected_classes': {'bus': 1, 'person': 4}, 'inference_ms': 587.08, 'raw_media_discarded': True}`
