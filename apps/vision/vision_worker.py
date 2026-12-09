"""
Pulso Barranquilla Previene (PulsoBQ) — Edge Vision Worker (HU-19)

Servicio FastAPI en puerto 8090 para análisis de visión en borde con YOLOv8n + OpenCV.
Principio de privacidad por diseño (Ley 1581 de 2012 & arquitectura Edge AI):
- Procesa frames/imágenes 100 % en memoria RAM (numpy buffer).
- Nunca almacena imágenes/video en disco ni los transmite a servicios cloud externos.
- Realiza warm-up con frame dummy en el arranque para eliminar latencia fría en demo.
- Retorna metadatos estructurados compatibles con el contrato `RiskEvent` (`ledger.ts`).
"""

from __future__ import annotations

import base64
import hashlib
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Literal

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from ultralytics import YOLO

ThreatType = Literal["inundacion", "deslizamiento", "incendio"]

# COCO class IDs en YOLOv8n:
# 0: person | 1: bicycle, 2: car, 3: motorcycle, 5: bus, 7: truck
PEDESTRIAN_CLASS_IDS = {0}
VEHICLE_CLASS_IDS = {1, 2, 3, 5, 7}
RELEVANT_CLASS_IDS = sorted(PEDESTRIAN_CLASS_IDS | VEHICLE_CLASS_IDS)

MODEL_PATH = os.getenv("VISION_MODEL_PATH", "yolov8n.pt")
INFERENCE_IMGSZ = int(os.getenv("VISION_IMGSZ", "640"))
CONF_THRESHOLD = float(os.getenv("VISION_CONF_THRESHOLD", "0.25"))


class ExposureCount(BaseModel):
    pedestrians: int = Field(..., ge=0, description="Personas expuestas detectadas en la escena")
    vehicles: int = Field(
        ...,
        ge=0,
        description="Vehículos expuestos detectados (bicycle, car, motorcycle, bus, truck)",
    )


class EnvironmentalSignals(BaseModel):
    fire_smoke_score: float = Field(..., ge=0.0, le=1.0)
    flood_water_score: float = Field(..., ge=0.0, le=1.0)
    landslide_debris_score: float = Field(..., ge=0.0, le=1.0)


class AnalyzeResponse(BaseModel):
    threat_type: ThreatType
    confidence: float = Field(..., ge=0.0, le=1.0)
    exposure_count: ExposureCount
    sensor_hash: str = Field(..., min_length=64, max_length=64)
    device_uuid: str | None = None
    zone_id: str | None = None
    signals: EnvironmentalSignals
    detected_classes: dict[str, int]
    inference_ms: float
    raw_media_discarded: bool = True
    timestamp: int


class AnalyzeBase64Request(BaseModel):
    image_base64: str = Field(..., description="Imagen codificada en Base64 (con o sin prefijo data URI)")
    device_uuid: str | None = None
    zone_id: str | None = None
    threat_hint: ThreatType | None = None


class _WorkerState:
    model: YOLO | None = None
    warmup_done: bool = False
    warmup_ms: float = 0.0
    started_at: float = 0.0
    frames_processed: int = 0


state = _WorkerState()


def _compute_environmental_signals(frame_bgr: np.ndarray) -> EnvironmentalSignals:
    """
    Heurísticas ligeras OpenCV (HSV / YCrCb / varianza de Laplaciano) en borde:
    1. Incendio vegetal: focos cálidos de alta luminancia (llama) + neblina grisácea superior (humo).
    2. Inundación / espejo de agua: baja textura (Laplaciano bajo) en mitad inferior + tonos agua/lodo.
    3. Deslizamiento / obstrucción: tonos tierra/arcilla saturados con textura rugosa irregular en talud/vía.
    """
    resized = cv2.resize(frame_bgr, (320, 240), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    ycrcb = cv2.cvtColor(resized, cv2.COLOR_BGR2YCrCb)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    # 1) Fuego / Humo
    # Llamas: Y alto, Cr > 150, Cb < 120 y matiz naranja/rojo brillante
    flame_mask = (
        (ycrcb[:, :, 0] > 165)
        & (ycrcb[:, :, 1] > 150)
        & (ycrcb[:, :, 2] < 120)
        & (hsv[:, :, 1] > 90)
    )
    flame_ratio = float(np.mean(flame_mask))

    upper_hsv = hsv[:140, :, :]
    smoke_mask = (upper_hsv[:, :, 1] < 48) & (upper_hsv[:, :, 2] > 125) & (upper_hsv[:, :, 2] < 235)
    smoke_ratio = float(np.mean(smoke_mask))
    fire_smoke_score = min(1.0, (flame_ratio * 8.5) + (smoke_ratio * 0.45))

    # 2) Inundación / Espejo de agua en franja inferior (ROI vial / cauce)
    lower_gray = gray[120:, :]
    lower_hsv = hsv[120:, :, :]
    laplacian_var = float(cv2.Laplacian(lower_gray, cv2.CV_64F).var())
    smooth_surface_factor = max(0.0, min(1.0, (220.0 - laplacian_var) / 220.0))

    # Agua turbia / reflejo cielo sobre calzada
    water_tone_mask = (
        ((lower_hsv[:, :, 0] >= 85) & (lower_hsv[:, :, 0] <= 135) & (lower_hsv[:, :, 1] >= 20))
        | ((lower_hsv[:, :, 0] >= 12) & (lower_hsv[:, :, 0] <= 30) & (lower_hsv[:, :, 1] < 95) & (lower_hsv[:, :, 2] > 60))
    )
    water_ratio = float(np.mean(water_tone_mask))
    flood_water_score = min(1.0, 0.55 * smooth_surface_factor + 0.65 * min(1.0, water_ratio * 2.0))

    # 3) Deslizamiento / Remoción en masa (suelo arcilloso + bordes fracturados/escombros)
    earth_mask = (
        (hsv[:, :, 0] >= 8)
        & (hsv[:, :, 0] <= 26)
        & (hsv[:, :, 1] >= 55)
        & (hsv[:, :, 2] >= 45)
        & (hsv[:, :, 2] <= 195)
    )
    earth_ratio = float(np.mean(earth_mask))
    edges = cv2.Canny(gray, 70, 160)
    edge_density = float(np.mean(edges > 0))
    landslide_debris_score = min(1.0, (earth_ratio * 1.4) + min(0.35, edge_density * 1.6))

    return EnvironmentalSignals(
        fire_smoke_score=round(fire_smoke_score, 4),
        flood_water_score=round(flood_water_score, 4),
        landslide_debris_score=round(landslide_debris_score, 4),
    )


def _select_threat_and_confidence(
    signals: EnvironmentalSignals,
    yolo_confidences: list[float],
    exposure: ExposureCount,
    threat_hint: ThreatType | None,
) -> tuple[ThreatType, float]:
    scores: dict[ThreatType, float] = {
        "inundacion": signals.flood_water_score,
        "deslizamiento": signals.landslide_debris_score,
        "incendio": signals.fire_smoke_score,
    }

    if threat_hint in scores:
        scores[threat_hint] = min(1.0, scores[threat_hint] + 0.18)

    # Si hay vehículos/peatones retenidos o expuestos en vía, refuerza levemente riesgo de inundación/cauce
    if exposure.vehicles + exposure.pedestrians > 0:
        scores["inundacion"] = min(1.0, scores["inundacion"] + 0.06)

    dominant_threat = max(scores, key=lambda k: scores[k])
    env_conf = scores[dominant_threat]

    if yolo_confidences:
        yolo_mean = float(np.mean(yolo_confidences))
        combined_conf = 0.55 * max(env_conf, 0.35) + 0.45 * yolo_mean
    else:
        combined_conf = max(0.25, env_conf)

    return dominant_threat, round(min(0.99, max(0.05, combined_conf)), 4)


def _decode_image_bytes(raw_bytes: bytes) -> np.ndarray:
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Payload de imagen vacío.")
    np_buf = np.frombuffer(raw_bytes, dtype=np.uint8)
    frame = cv2.imdecode(np_buf, cv2.IMREAD_COLOR)
    if frame is None or frame.size == 0:
        raise HTTPException(status_code=400, detail="No se pudo decodificar la imagen (formato inválido).")
    return frame


def _analyze_in_memory(
    raw_bytes: bytes,
    device_uuid: str | None = None,
    zone_id: str | None = None,
    threat_hint: ThreatType | None = None,
) -> AnalyzeResponse:
    if state.model is None:
        raise HTTPException(status_code=503, detail="Modelo YOLOv8n aún no inicializado.")

    t0 = time.perf_counter()
    now_ms = int(time.time() * 1000)

    # Hash criptográfico SHA-256 sobre la ventana del sensor antes de descartar bytes crudos
    hasher = hashlib.sha256()
    hasher.update(raw_bytes)
    if device_uuid:
        hasher.update(f"|{device_uuid}".encode("utf-8"))
    if zone_id:
        hasher.update(f"|{zone_id}".encode("utf-8"))
    sensor_hash = hasher.hexdigest()

    frame: np.ndarray | None = None
    try:
        frame = _decode_image_bytes(raw_bytes)

        results = state.model.predict(
            source=frame,
            imgsz=INFERENCE_IMGSZ,
            conf=CONF_THRESHOLD,
            classes=RELEVANT_CLASS_IDS,
            verbose=False,
        )

        pedestrians = 0
        vehicles = 0
        detected_classes: dict[str, int] = {}
        confidences: list[float] = []

        if results:
            res = results[0]
            names = res.names or {}
            boxes = res.boxes
            if boxes is not None and len(boxes) > 0:
                cls_list = boxes.cls.cpu().numpy().astype(int).tolist()
                conf_list = boxes.conf.cpu().numpy().astype(float).tolist()
                for cls_id, conf_val in zip(cls_list, conf_list):
                    confidences.append(conf_val)
                    cls_name = str(names.get(cls_id, f"class_{cls_id}"))
                    detected_classes[cls_name] = detected_classes.get(cls_name, 0) + 1
                    if cls_id in PEDESTRIAN_CLASS_IDS:
                        pedestrians += 1
                    elif cls_id in VEHICLE_CLASS_IDS:
                        vehicles += 1

        exposure = ExposureCount(pedestrians=pedestrians, vehicles=vehicles)
        signals = _compute_environmental_signals(frame)
        threat_type, confidence = _select_threat_and_confidence(
            signals=signals,
            yolo_confidences=confidences,
            exposure=exposure,
            threat_hint=threat_hint,
        )

        inference_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        state.frames_processed += 1

        return AnalyzeResponse(
            threat_type=threat_type,
            confidence=confidence,
            exposure_count=exposure,
            sensor_hash=sensor_hash,
            device_uuid=device_uuid,
            zone_id=zone_id,
            signals=signals,
            detected_classes=detected_classes,
            inference_ms=inference_ms,
            raw_media_discarded=True,
            timestamp=now_ms,
        )
    finally:
        # Descarte explícito del frame decodificado en memoria; cero escritura en disco
        if frame is not None:
            del frame


@asynccontextmanager
async def lifespan(_app: FastAPI):
    state.started_at = time.time()
    t_start = time.perf_counter()
    state.model = YOLO(MODEL_PATH)

    # Warm-up obligatorio con frame dummy en RAM (evita latencia inicial de ~6s en demo)
    dummy_frame = np.zeros((INFERENCE_IMGSZ, INFERENCE_IMGSZ, 3), dtype=np.uint8)
    state.model.predict(
        source=dummy_frame,
        imgsz=INFERENCE_IMGSZ,
        conf=CONF_THRESHOLD,
        classes=RELEVANT_CLASS_IDS,
        verbose=False,
    )
    del dummy_frame

    state.warmup_ms = round((time.perf_counter() - t_start) * 1000.0, 2)
    state.warmup_done = True
    yield
    state.model = None
    state.warmup_done = False


app = FastAPI(
    title="PulsoBQ Edge Vision Worker",
    description=(
        "Worker de visión en borde (FastAPI :8090 + YOLOv8n + OpenCV) con procesamiento "
        "exclusivo en memoria y descarte inmediato del video/imagen cruda."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, Any]:
    uptime_s = round(time.time() - state.started_at, 2) if state.started_at else 0.0
    return {
        "status": "ok" if state.warmup_done and state.model is not None else "starting",
        "service": "pulsobq-vision-worker-edge",
        "model": os.path.basename(MODEL_PATH),
        "imgsz": INFERENCE_IMGSZ,
        "warmup_done": state.warmup_done,
        "warmup_ms": state.warmup_ms,
        "frames_processed": state.frames_processed,
        "privacy_mode": "in_memory_only_zero_disk_storage",
        "uptime_seconds": uptime_s,
    }


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze(
    request: Request,
    file: UploadFile | None = File(default=None),
    device_uuid: str | None = Form(default=None),
    zone_id: str | None = Form(default=None),
    threat_hint: ThreatType | None = Form(default=None),
) -> AnalyzeResponse:
    """
    Analiza un frame en memoria y descarta los bytes crudos inmediatamente.
    Soporta tanto `multipart/form-data` (`file=@frame.jpg`) como `application/json` (`image_base64`).
    """
    content_type = request.headers.get("content-type", "")

    if "application/json" in content_type:
        body = await request.json()
        payload = AnalyzeBase64Request.model_validate(body)
        b64_str = payload.image_base64.strip()
        if "," in b64_str and b64_str.lower().startswith("data:"):
            b64_str = b64_str.split(",", 1)[1]
        try:
            raw_bytes = base64.b64decode(b64_str, validate=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Cadena image_base64 inválida.") from exc
        try:
            return _analyze_in_memory(
                raw_bytes=raw_bytes,
                device_uuid=payload.device_uuid,
                zone_id=payload.zone_id,
                threat_hint=payload.threat_hint,
            )
        finally:
            del raw_bytes

    if file is None:
        raise HTTPException(
            status_code=400,
            detail="Envíe un archivo multipart `file` o un payload JSON con `image_base64`.",
        )

    raw_bytes = await file.read()
    await file.close()
    try:
        return _analyze_in_memory(
            raw_bytes=raw_bytes,
            device_uuid=device_uuid,
            zone_id=zone_id,
            threat_hint=threat_hint,
        )
    finally:
        del raw_bytes


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "vision_worker:app",
        host=os.getenv("VISION_HOST", "127.0.0.1"),
        port=int(os.getenv("VISION_PORT", "8090")),
        reload=False,
    )
