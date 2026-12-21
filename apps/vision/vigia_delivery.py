"""Signed device transport and persistent metadata outbox for the Vigía API."""

import base64
import json
import logging
import os
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from uuid import UUID

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

EVENT_PATH = "/api/vigia/edge/eventos"
HEARTBEAT_PATH = "/api/vigia/edge/heartbeat"
PAIR_PATH = "/api/vigia/dispositivos/vincular"
log = logging.getLogger(__name__)


def encode64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def signed_headers(key: Ed25519PrivateKey, device_id: str, path: str, body: bytes) -> dict:
    timestamp = str(time.time_ns() // 1_000_000)
    prefix = f"POST\n{path}\n{device_id}\n{timestamp}\n".encode("utf-8")
    return {
        "Content-Type": "application/json",
        "X-Device-Id": device_id,
        "X-Device-Timestamp": timestamp,
        "X-Device-Signature": encode64(key.sign(prefix + body)),
    }


def load_key(path: Path) -> Ed25519PrivateKey:
    key = serialization.load_pem_private_key(path.read_bytes(), password=None)
    if not isinstance(key, Ed25519PrivateKey):
        raise ValueError("The node requires an Ed25519 private key.")
    return key


def pair(client: httpx.Client, key_path: Path, code: str) -> str:
    if not key_path.exists():
        key = Ed25519PrivateKey.generate()
        pem = key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        with os.fdopen(os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as file:
            file.write(pem)
            file.flush()
            os.fsync(file.fileno())
    public_key = load_key(key_path).public_key().public_bytes(
        serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    response = client.post(PAIR_PATH, json={"code": code, "publicKey": encode64(public_key)})
    response.raise_for_status()
    return str(UUID(response.json()["deviceId"]))


class Outbox:
    """Persist bodies before delivery and sign them again on every attempt."""

    def __init__(self, db: Path, api: str, device_id: str):
        self.db = db
        self.scope = (api, device_id)
        with closing(self.connect()) as conn, conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS edge_outbox (
                    api TEXT NOT NULL, device TEXT NOT NULL, id TEXT NOT NULL,
                    path TEXT NOT NULL, body BLOB NOT NULL, due REAL NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0, failed_status INTEGER,
                    PRIMARY KEY (api, device, id)
                )
            """)

    def connect(self):
        return sqlite3.connect(self.db, timeout=5)

    def enqueue(self, event: dict):
        body = json.dumps(event, separators=(",", ":"), allow_nan=False).encode("utf-8")
        self.store(event["eventId"], EVENT_PATH, body)

    def heartbeat(self):
        # A heartbeat represents current liveness. Keep at most one pending heartbeat.
        self.store("heartbeat", HEARTBEAT_PATH, b"{}")

    def store(self, message_id: str, path: str, body: bytes):
        with closing(self.connect()) as conn, conn:
            conn.execute(
                "INSERT OR IGNORE INTO edge_outbox (api, device, id, path, body, due) VALUES (?, ?, ?, ?, ?, ?)",
                (*self.scope, message_id, path, body, time.time()),
            )

    def flush(self, client: httpx.Client, key: Ed25519PrivateKey):
        with closing(self.connect()) as conn:
            rows = conn.execute("""
                SELECT id, path, body, attempts FROM edge_outbox
                WHERE api = ? AND device = ? AND failed_status IS NULL AND due <= ?
                ORDER BY CASE WHEN id = 'heartbeat' THEN 0 ELSE 1 END, due LIMIT 20
            """, (*self.scope, time.time())).fetchall()

            for message_id, path, body, attempts in rows:
                try:
                    headers = signed_headers(key, self.scope[1], path, body)
                    status = client.post(path, content=body, headers=headers).status_code
                except httpx.TransportError:
                    status = None

                scope = (*self.scope, message_id)
                with conn:
                    if status is not None and 200 <= status < 300:
                        conn.execute("DELETE FROM edge_outbox WHERE api = ? AND device = ? AND id = ?", scope)
                    elif status in {400, 404, 405, 409, 413, 415, 422}:
                        conn.execute(
                            "UPDATE edge_outbox SET failed_status = ? WHERE api = ? AND device = ? AND id = ?",
                            (status, *scope),
                        )
                        log.error("Delivery rejected (%s), retained in outbox: %s", status, message_id)
                    else:
                        delay = min(300, 2 ** min(attempts + 1, 9))
                        conn.execute(
                            "UPDATE edge_outbox SET due = ?, attempts = attempts + 1 WHERE api = ? AND device = ? AND id = ?",
                            (time.time() + delay, *scope),
                        )
                        log.warning("Delivery deferred (%s); retry in %ss", status or "transport", delay)
                        if status is None or status in {401, 403, 429, 503}:
                            break
