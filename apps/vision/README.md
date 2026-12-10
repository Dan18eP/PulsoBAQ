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


## Nodo Vigía con QVAC Edge (#57)

Desde `apps/vision`, instala en un entorno virtual con Python 3.11 o posterior:

```powershell
python -m pip install -r requirements-edge.txt
```

En plataformas sin rueda con worker incluido, instala el worker de la misma versión con
`python -m tetherto.qvac_sdk install-worker` mientras tengas internet. Prepara los
GGUF locales de [SmolVLM2 500M Q8_0 y su proyector Q8_0](https://huggingface.co/ggml-org/SmolVLM2-500M-Video-Instruct-GGUF/tree/ccd7aae53bcb1997355c2f094959e72b3642ce17)
y los pesos locales `yolov8n.pt`. El nodo exige que los tres archivos existan antes
de cargar el modelo en CPU.

Crea un dispositivo en **Mis cámaras** y canjea el código en el equipo que ejecutará
QVAC. Usa un directorio local privado para la clave y la cola, fuera del repositorio.
El comando pide el código sin mostrarlo y devuelve el UUID del dispositivo.

```powershell
python vigia_edge.py --api "$api" --key "$nodeDir/device.pem" pair
```

Para la demo, configura el API con `VIGIA_ENVIRONMENT=demo` antes de arrancarlo.
Desconecta el equipo de internet después de preparar el runtime y los modelos. Corre
cada clip con su dispositivo de demo correspondiente:

```powershell
python vigia_edge.py --api "$api" --key "$nodeDir/device.pem" run --device-id "$deviceId" --outbox "$nodeDir/outbox.sqlite" --mp4 demo/flash_flood_angle_1.mp4 --model "$models/SmolVLM2-500M-Video-Instruct-Q8_0.gguf" --projector "$models/mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf" --yolo "$models/yolov8n.pt" --model-version "SmolVLM2-500M-Q8_0" --offline
```

Sustituye `--mp4 ...` por `--usb 0` para usar la cámara predeterminada. El nodo
muestrea fotogramas cada tres segundos y emite una señal de inundación cuando
QVAC responde afirmativamente. El 0,8 es un valor de señal fijo para esta clasificación, no
una probabilidad calibrada. YOLO cuenta peatones y vehículos visibles en ese
fotograma. Puedes fijar la ubicación de la cámara con `--location LAT LON`. El API decide la zona, el entorno y el estado de revisión.

Después de reconectar, ejecuta el envío sin volver a cargar los modelos:

```powershell
python vigia_edge.py --api "$api" --key "$nodeDir/device.pem" drain --device-id "$deviceId" --outbox "$nodeDir/outbox.sqlite"
```

`drain` intenta un lote de hasta 20 registros listos. En modo conectado, `run`
también drena la cola mientras la fuente está abierta. SQLite conserva el ID y la
hora de captura tras un reinicio. Los reintentos respetan una espera creciente y
llevan una firma Ed25519 con un timestamp nuevo. Los rechazos permanentes quedan
en la cola con su código HTTP para diagnóstico. Los fallos de red, credenciales
temporalmente rechazadas o un dispositivo pausado conservan sus registros para
reintentos posteriores.

La cola y el API reciben únicamente metadatos. El SDK Python de QVAC 0.26 requiere
una ruta local para su entrada multimodal. El nodo crea un JPEG temporal por
inferencia y lo borra al terminar, también si falla la inferencia. Usa
`--frame-dir` con un disco RAM local si la cámara requiere evitar escritura
física. La prueba con clips es una simulación. La cámara USB requiere verificación
con hardware disponible.

### QA local del nodo

QVAC 0.26.0 en CPU con SmolVLM2 500M Q8_0 y el proyector del mismo modelo.
Se analizaron tres fotogramas de cada clip con la entrega de red deshabilitada.
Al reabrir la cola SQLite, un transporte HTTP de prueba recibió un evento por
cada perspectiva inundada.

| Clip | Clasificaciones | Eventos guardados |
| --- | --- | --- |
| `dry.mp4` | CLEAR, CLEAR, CLEAR | 0 |
| `flash_flood_angle_1.mp4` | FLOOD, FLOOD, FLOOD | 1 |
| `flash_flood_angle_2.mp4` | FLOOD, FLOOD, FLOOD | 1 |

`python -m pytest -q -p no:cacheprovider` con los pesos YOLO locales dio 4
pruebas aprobadas.

En el QA integrado, un nodo vinculado ejecutó QVAC con el primer clip inundado,
leyó la cola tras volver al modo conectado y entregó un único evento firmado al
API de demo con PostgreSQL. Un segundo drenaje conservó ese único evento. La
cámara USB física requiere hardware disponible.
