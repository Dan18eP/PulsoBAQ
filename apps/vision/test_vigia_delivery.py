import base64
import json
import sqlite3
from uuid import uuid4

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

import vigia_delivery as delivery


def test_outbox_recovers_after_restart_and_refreshes_signature(tmp_path, monkeypatch):
    clock = [1_000]
    monkeypatch.setattr(delivery.time, "time", lambda: clock[0])
    monkeypatch.setattr(delivery.time, "time_ns", lambda: clock[0] * 1_000_000_000)
    api = "http://127.0.0.1:8090"
    db = tmp_path / "outbox.db"
    device = str(uuid4())
    key = Ed25519PrivateKey.generate()
    event = {"eventId": str(uuid4()), "version": 1, "occurredAt": "2026-12-10T05:00:00Z"}
    requests = []

    def verify(request):
        headers = request.headers
        path = request.url.path
        timestamp = headers["X-Device-Timestamp"]
        signature = base64.urlsafe_b64decode(headers["X-Device-Signature"] + "==")
        prefix = f"POST\n{path}\n{device}\n{timestamp}\n".encode()
        assert headers["X-Device-Id"] == device
        key.public_key().verify(signature, prefix + request.content)
        requests.append((path, timestamp, request.content))
        if len(requests) == 1:
            raise httpx.ReadTimeout("response lost after accepting the event", request=request)
        return httpx.Response(200)

    original = delivery.Outbox(db, api, device)
    original.enqueue(event)
    with httpx.Client(base_url=api, transport=httpx.MockTransport(verify)) as client:
        original.flush(client, key)
        clock[0] += 301
        resumed = delivery.Outbox(db, api, device)
        resumed.heartbeat()
        resumed.heartbeat()
        resumed.flush(client, key)
        resumed.flush(client, key)

    assert [request[0] for request in requests] == [
        delivery.EVENT_PATH, delivery.HEARTBEAT_PATH, delivery.EVENT_PATH,
    ]
    assert requests[0][1] != requests[2][1]
    assert requests[0][2] == requests[2][2]
    assert json.loads(requests[2][2]) == event
    assert requests[1][2] == b"{}"
    with sqlite3.connect(db) as conn:
        assert conn.execute("SELECT count(*) FROM edge_outbox").fetchone() == (0,)


def test_rejected_event_is_retained_and_not_retried(tmp_path):
    db = tmp_path / "outbox.db"
    node = delivery.Outbox(db, "http://localhost", str(uuid4()))
    node.enqueue({"eventId": str(uuid4())})
    calls = []

    def reject(request):
        calls.append(request)
        return httpx.Response(422)

    with httpx.Client(base_url="http://localhost", transport=httpx.MockTransport(reject)) as client:
        key = Ed25519PrivateKey.generate()
        node.flush(client, key)
        node.flush(client, key)

    assert len(calls) == 1
    with sqlite3.connect(db) as conn:
        assert conn.execute("SELECT failed_status FROM edge_outbox").fetchone() == (422,)


def test_pair_uses_der_public_key_and_reuses_persisted_key(tmp_path):
    from cryptography.hazmat.primitives import serialization

    key_path = tmp_path / "device.pem"
    device = str(uuid4())
    public_keys = []

    def accept(request):
        assert request.url.path == delivery.PAIR_PATH
        body = json.loads(request.content)
        assert body["code"] == "test-code"
        public = body["publicKey"]
        public_key = serialization.load_der_public_key(base64.urlsafe_b64decode(public + "="))
        public_keys.append(public_key.public_bytes_raw())
        return httpx.Response(201, json={"deviceId": device})

    with httpx.Client(base_url="http://localhost", transport=httpx.MockTransport(accept)) as client:
        assert delivery.pair(client, key_path, "test-code") == device
        assert delivery.pair(client, key_path, "test-code") == device
    assert public_keys == [delivery.load_key(key_path).public_key().public_bytes_raw()] * 2
