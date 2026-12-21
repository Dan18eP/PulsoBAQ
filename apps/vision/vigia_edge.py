"""QVAC multimodal camera/MP4 node for the signed PulsoBQ device API."""

import argparse
import asyncio
import hashlib
import logging
import math
import re
import tempfile
import time
from datetime import UTC, datetime
from getpass import getpass
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import httpx

from vigia_delivery import Outbox, load_key, pair

log = logging.getLogger(__name__)
PROMPT = "Is the street flooded with water? Answer yes or no."
FLOOD_SCORE = 0.8  # Fixed signal strength for a positive label, not a calibrated probability.


def sample_frames(source: str | int, interval: float):
    import cv2

    capture = cv2.VideoCapture(source)
    try:
        if not capture.isOpened():
            raise RuntimeError("Unable to open the selected video source.")
        if isinstance(source, str):
            fps = capture.get(cv2.CAP_PROP_FPS)
            if not math.isfinite(fps) or fps <= 0:
                raise RuntimeError("MP4 source did not report a valid frame rate.")
            stride = max(1, round(fps * interval))
        else:
            stride = 1

        index = 0
        next_capture = 0.0
        while capture.grab():
            clock = time.monotonic()
            selected = index % stride == 0 and (isinstance(source, str) or clock >= next_capture)
            index += 1
            if selected:
                ok, frame = capture.retrieve()
                if not ok:
                    raise RuntimeError("Unable to decode a selected video frame.")
                next_capture = clock + interval
                yield frame, datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    finally:
        capture.release()
    if not index or isinstance(source, int):
        raise RuntimeError("The video source stopped delivering frames.")


async def classify(transport, model_id: str, image_path: Path, jpeg: bytes) -> str:
    from tetherto.qvac_sdk import completion

    image_path.write_bytes(jpeg)
    try:
        run = completion(
            transport, model_id=model_id, stream=False,
            history=[{"role": "user", "content": [
                {"type": "media", "path": str(image_path)},
                {"type": "text", "text": PROMPT},
            ]}],
            generation_params={"temperature": 0, "predict": 16},
        )
        result = (await run.final).content_text
        match = re.fullmatch(r"\s*(YES|NO)[.!]?\s*", result.upper())
        return {"YES": "FLOOD", "NO": "CLEAR"}[match[1]] if match else "UNSURE"
    finally:
        image_path.unlink(missing_ok=True)


def exposure_counts(model, frame):
    import vision_worker as vision

    results = model.predict(
        source=frame, imgsz=vision.INFERENCE_IMGSZ, conf=vision.CONF_THRESHOLD,
        classes=vision.RELEVANT_CLASS_IDS, verbose=False,
    )
    boxes = results[0].boxes if results else None
    ids = boxes.cls.cpu().numpy().astype(int).tolist() if boxes is not None else []
    return {
        "pedestrians": sum(class_id in vision.PEDESTRIAN_CLASS_IDS for class_id in ids),
        "vehicles": sum(class_id in vision.VEHICLE_CLASS_IDS for class_id in ids),
    }


async def capture_events(args, queue: Outbox):
    import cv2
    from tetherto.qvac_sdk import Client, load_model, unload_model
    from ultralytics import YOLO

    source = args.usb if args.usb is not None else str(args.mp4.resolve())
    if args.mp4 is not None and (not args.mp4.is_file() or args.mp4.suffix.lower() != ".mp4"):
        raise ValueError("The MP4 source must be a local .mp4 file.")
    for path in (args.model, args.projector, args.yolo):
        if not path.is_file():
            raise ValueError(f"Required local weights missing: {path}")

    yolo = YOLO(str(args.yolo.resolve()))
    async with Client() as client:
        model_id = await load_model(
            client.transport, model_src=str(args.model.resolve()), model_type="llamacpp-completion",
            model_config={
                "projectionModelSrc": str(args.projector.resolve()),
                "ctxSize": 4096,
                "device": "cpu",
            },
        )
        try:
            with tempfile.TemporaryDirectory(prefix="pulsobq-qvac-", dir=args.frame_dir) as tmp:
                image_path = Path(tmp).resolve() / "frame.jpg"
                last_event = None
                next_heartbeat = 0.0
                frames = sample_frames(source, args.sample_seconds)
                try:
                    for index, (frame, captured_at) in enumerate(frames, start=1):
                        now = time.monotonic()
                        if now >= next_heartbeat:
                            queue.heartbeat()
                            next_heartbeat = now + 20
                        small = frame
                        height, width = frame.shape[:2]
                        if max(height, width) > 768:
                            scale = 768 / max(height, width)
                            small = cv2.resize(frame, (max(1, round(width * scale)), max(1, round(height * scale))))
                        ok, encoded = cv2.imencode(".jpg", small)
                        if not ok:
                            raise RuntimeError("Unable to encode local QVAC input.")
                        jpeg = encoded.tobytes()
                        verdict = await classify(client.transport, model_id, image_path, jpeg)
                        log.info("QVAC frame %d: %s", index, verdict)
                        if verdict == "FLOOD" and (last_event is None or now - last_event >= args.cooldown_seconds):
                            event = {
                                "eventId": str(uuid4()),
                                "version": 1,
                                "threatType": "inundacion",
                                "occurredAt": captured_at,
                                "confidence": FLOOD_SCORE,
                                "modelVersion": args.model_version,
                                "sensorHash": hashlib.sha256(jpeg).hexdigest(),
                                "exposureCount": exposure_counts(yolo, frame),
                            }
                            if args.location:
                                event["latitude"], event["longitude"] = args.location
                            queue.enqueue(event)
                            last_event = now
                        if args.max_frames and index >= args.max_frames:
                            break
                finally:
                    frames.close()
        finally:
            await unload_model(client.transport, model_id)


async def run_node(args, client: httpx.Client):
    key = load_key(args.key)
    queue = Outbox(args.outbox, args.api, args.device_id)
    if args.offline:
        await capture_events(args, queue)
        return
    if args.command == "drain":
        await asyncio.to_thread(queue.flush, client, key)
        return
    finished = asyncio.Event()

    async def deliver():
        while not finished.is_set():
            await asyncio.to_thread(queue.flush, client, key)
            try:
                await asyncio.wait_for(finished.wait(), timeout=1)
            except TimeoutError:
                continue

    delivery = asyncio.create_task(deliver())
    capture = asyncio.create_task(capture_events(args, queue))
    try:
        done, _ = await asyncio.wait((capture, delivery), return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            task.result()
    finally:
        capture.cancel()
        finished.set()
        await asyncio.gather(capture, delivery, return_exceptions=True)
        if not delivery.cancelled() and delivery.exception() is None:
            await asyncio.to_thread(queue.flush, client, key)


def api_origin(value: str) -> str:
    url = urlsplit(value)
    if (
        not url.hostname or url.username or url.password or url.path not in {"", "/"}
        or url.query or url.fragment
        or (url.scheme != "https" and (url.scheme != "http" or url.hostname not in {"localhost", "127.0.0.1", "::1"}))
    ):
        raise argparse.ArgumentTypeError("Use an HTTPS API origin or a loopback HTTP origin.")
    return value.rstrip("/")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", required=True, type=api_origin)
    parser.add_argument("--key", type=Path, required=True)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("pair", help="Read a pairing code without echo and print the device ID.")
    args_common = argparse.ArgumentParser(add_help=False)
    args_common.add_argument("--device-id", required=True, type=lambda value: str(UUID(value)))
    args_common.add_argument("--outbox", required=True, type=Path)
    node = commands.add_parser("run", parents=[args_common])
    source = node.add_mutually_exclusive_group(required=True)
    source.add_argument("--mp4", type=Path)
    source.add_argument("--usb", type=int)
    node.add_argument("--model", type=Path, required=True)
    node.add_argument("--projector", type=Path, required=True)
    node.add_argument("--yolo", type=Path, required=True)
    node.add_argument('--model-version', required=True)
    node.add_argument('--location', nargs=2, type=float, metavar=('LAT', 'LON'),
                      help='Optional configured camera coordinates, in decimal degrees.')
    node.add_argument("--frame-dir", type=Path, help="Private temp directory or RAM disk for QVAC frame input.")
    node.add_argument("--sample-seconds", type=float, default=3)
    node.add_argument("--cooldown-seconds", type=float, default=60)
    node.add_argument("--max-frames", type=int)
    node.add_argument("--offline", action="store_true", help="Capture and queue without attempting API requests.")
    commands.add_parser("drain", parents=[args_common], help="Follow up on queued events without loading models.")
    parser.set_defaults(offline=False)
    args = parser.parse_args()
    if args.command == "run" and (
        not math.isfinite(args.sample_seconds) or args.sample_seconds <= 0
        or not math.isfinite(args.cooldown_seconds) or args.cooldown_seconds < 0
        or (args.usb is not None and args.usb < 0)
        or (args.max_frames is not None and args.max_frames < 1)
        or (args.location is not None and not (-90 <= args.location[0] <= 90 and -180 <= args.location[1] <= 180))
    ):
        parser.error("Invalid sample interval, cooldown, camera index or frame limit.")

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    with httpx.Client(base_url=args.api, timeout=5, trust_env=False) as client:
        if args.command == "pair":
            print(pair(client, args.key, getpass("Pairing code: ").strip()))
        else:
            asyncio.run(run_node(args, client))


if __name__ == "__main__":
    main()
