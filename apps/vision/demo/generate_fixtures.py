"""Build and validate the three synthetic OpenCV camera fixtures."""
import argparse
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
SIZE = 480
FPS = 12
FRAME_COUNT = 96
SCENES = (
    ("dry.mp4", "CAM 01", None),
    ("flash_flood_angle_1.mp4", "CAM 01", [(24, 132), (470, 234), (479, 479), (140, 479)]),
    ("flash_flood_angle_2.mp4", "CAM 02", [(195, 185), (322, 185), (479, 236), (479, 479), (0, 479), (0, 364)]),
)


def render_clip(panel, destination, camera, water_polygon):
    background = cv2.resize(panel, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    y, x = np.indices((SIZE, SIZE), dtype=np.float32)
    mask = np.zeros((SIZE, SIZE), dtype=np.float32)
    if water_polygon is not None:
        cv2.fillPoly(mask, [np.array(water_polygon, dtype=np.int32)], 1.0)
        mask = cv2.GaussianBlur(mask, (31, 31), 7)
    writer = cv2.VideoWriter(
        str(destination), cv2.VideoWriter_fourcc(*"mp4v"), FPS, (SIZE, SIZE)
    )
    if not writer.isOpened():
        raise RuntimeError(f"Cannot encode {destination.name}; OpenCV needs MP4 support")
    try:
        for index in range(FRAME_COUNT):
            seconds = index / FPS
            if water_polygon is None:
                frame = background.copy()
            else:
                phase = (0.055 * y + 0.017 * x - 7.0 * seconds)
                motion = mask * np.sin(phase)
                frame = cv2.remap(
                    background, x + 1.8 * motion, y + 2.8 * motion,
                    cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101,
                )
            cv2.rectangle(frame, (8, 8), (279, 36), (14, 21, 27), -1)
            cv2.putText(
                frame, f"SIMULACION IA | {camera}", (16, 28),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA,
            )
            writer.write(frame)
    finally:
        writer.release()


def validate(destination, expect_motion):
    capture = cv2.VideoCapture(str(destination))
    count = 0
    peak_motion = 0.0
    reference = None
    try:
        if not capture.isOpened() or abs(capture.get(cv2.CAP_PROP_FPS) - FPS) > 0.01:
            raise RuntimeError(f"Cannot read {destination.name} at {FPS} fps")
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            if frame.shape != (SIZE, SIZE, 3):
                raise RuntimeError(f"Unexpected dimensions in {destination.name}")
            if reference is None:
                reference = frame
            peak_motion = max(peak_motion, float(cv2.absdiff(reference, frame).mean()))
            count += 1
    finally:
        capture.release()
    if count != FRAME_COUNT or (expect_motion and peak_motion < 0.5):
        raise RuntimeError(f"Unexpected frames or motion in {destination.name}")
    size = destination.stat().st_size
    if size > 2_000_000:
        raise RuntimeError(f"{destination.name} exceeds the 2 MB fixture budget")
    print(f"{destination.name}: {count} frames, {SIZE}x{SIZE}, {FPS} fps, {size:,} bytes")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    if not args.validate_only:
        sheet = cv2.imread(str(HERE / "synthetic_keyframes.jpg"))
        if sheet is None or sheet.shape[1] != 3 * sheet.shape[0]:
            parser.error("synthetic_keyframes.jpg must have three equal square panels")
        panels = np.split(sheet, 3, axis=1)
        for panel, (filename, camera, polygon) in zip(panels, SCENES):
            render_clip(panel[4:-4, 4:-4], HERE / filename, camera, polygon)
    for filename, _, polygon in SCENES:
        validate(HERE / filename, expect_motion=polygon is not None)


if __name__ == "__main__":
    main()
