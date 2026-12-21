"""Tests unitarios y de integración en memoria para PulsoBQ Edge Vision Worker (HU-19)."""

from __future__ import annotations

import base64

import cv2
import numpy as np
from fastapi.testclient import TestClient

from vision_worker import app


def _encode_synthetic_scene(mode: str = "fire") -> bytes:
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    if mode == "fire":
        # Humo grisáceo arriba + foco naranja/amarillo brillante abajo
        img[:220, :] = (185, 185, 185)
        cv2.circle(img, (320, 340), 95, (15, 140, 255), -1)
        cv2.circle(img, (320, 340), 55, (30, 220, 255), -1)
    else:
        # Escena inundación: franja inferior uniforme tipo espejo de agua
        img[:240, :] = (210, 200, 190)
        img[240:, :] = (155, 130, 85)

    ok, encoded = cv2.imencode(".jpg", img)
    assert ok
    return encoded.tobytes()


def test_health_and_warmup_and_analyze_endpoints() -> None:
    with TestClient(app) as client:
        health_res = client.get("/health")
        assert health_res.status_code == 200
        health_data = health_res.json()
        assert health_data["status"] == "ok"
        assert health_data["warmup_done"] is True
        assert health_data["privacy_mode"] == "in_memory_only_zero_disk_storage"

        # 1) Multipart upload
        fire_bytes = _encode_synthetic_scene("fire")
        multipart_res = client.post(
            "/analyze",
            files={"file": ("scene.jpg", fire_bytes, "image/jpeg")},
            data={"device_uuid": "node-baq-001", "zone_id": "ZF-01"},
        )
        assert multipart_res.status_code == 200
        body = multipart_res.json()
        assert body["threat_type"] in {"inundacion", "deslizamiento", "incendio"}
        assert body["threat_type"] == "incendio"
        assert 0.0 <= body["confidence"] <= 1.0
        assert "pedestrians" in body["exposure_count"]
        assert "vehicles" in body["exposure_count"]
        assert len(body["sensor_hash"]) == 64
        assert body["raw_media_discarded"] is True

        # 2) Base64 JSON upload
        flood_b64 = base64.b64encode(_encode_synthetic_scene("flood")).decode("ascii")
        json_res = client.post(
            "/analyze",
            json={
                "image_base64": f"data:image/jpeg;base64,{flood_b64}",
                "device_uuid": "node-baq-002",
                "zone_id": "ZI-01",
                "threat_hint": "inundacion",
            },
        )
        assert json_res.status_code == 200
        json_body = json_res.json()
        assert json_body["threat_type"] == "inundacion"
        assert len(json_body["sensor_hash"]) == 64
        assert json_body["raw_media_discarded"] is True
