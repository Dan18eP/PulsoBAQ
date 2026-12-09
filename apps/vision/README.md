# PulsoBQ — Edge Vision Worker (`apps/vision` · HU-19)

Worker opcional y **100 % desacoplado** de análisis de visión en borde (**FastAPI `:8090` + YOLOv8n + OpenCV**) para apoyar reportes de campo (`/campo`) y cámaras aliadas sin almacenar ni transmitir video crudo a la nube.

## Características clave
* **Privacidad por diseño (Cero almacenamiento de medios):** Decodifica el frame exclusivamente en RAM (`numpy` / `cv2.imdecode`), ejecuta inferencia `YOLOv8n` + señales ambientales OpenCV y descarta los bytes inmediatamente.
* **Warm-up automático al arranque:** Ejecuta una inferencia dummy durante el `lifespan` de FastAPI para evitar el pico frío (~6 s) en la primera petición de la demo.
* **Contrato alineado con `docs/datos-contratos-y-flujo-demo.md` (§5.1 `RiskEvent`):** Retorna `threat_type` (`inundacion | deslizamiento | incendio`), `confidence` (`0.0..1.0`), `exposure_count` (`pedestrians`, `vehicles`) y `sensor_hash` (SHA-256).

## Instalación con `uv` (aislado en `apps/vision/.venv`)

```bash
cd apps/vision
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
```

## Ejecución local (`:8090`)

```bash
cd apps/vision
.venv/bin/uvicorn vision_worker:app --host 127.0.0.1 --port 8090
```

## Endpoints

### 1. `GET /health`
Verifica estado del modelo `yolov8n.pt`, tiempo de warm-up y contador de frames procesados en memoria.

```bash
curl -s http://127.0.0.1:8090/health | jq
```

### 2. `POST /analyze`
Acepta `multipart/form-data` (`file`) o `application/json` (`image_base64`):

```bash
curl -s -X POST http://127.0.0.1:8090/analyze \
  -F "file=@frame_prueba.jpg" \
  -F "device_uuid=vigia-baq-01" \
  -F "zone_id=ZI-01" | jq
```

## Pruebas automatizadas

```bash
cd apps/vision
.venv/bin/pytest -v
```
