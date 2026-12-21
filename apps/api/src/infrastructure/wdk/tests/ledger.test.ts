import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keccak256 } from 'ethers';
import { Ledger, emptyState, HOUR, type StateStore } from '../ledger.js';
import { FileStore } from '../store.js';
import type { Batch, LedgerState, TransferGateway } from '../types.js';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const policy = { reward_units: 150000n, hourly_cap_units: 300000n, min_confidence: .8 };
const start = Date.UTC(2026, 11, 9, 12);
function report(id = 'event1', device = A, at = start) {
  return { event_id: id, device_uuid: device, threat_type: 'inundacion' as const, lat: 10.96, lng: -74.8, zone_id: 'ZI-01', confidence: .9, timestamp: at, sensor_hash: 'a'.repeat(64), exposure_count: { pedestrians: 2, vehicles: 1 } };
}
async function fixture() {
  let now = start;
  let saved = emptyState();
  const store: StateStore = { async save(state) { saved = structuredClone(state); } };
  const ledger = new Ledger(saved, store, policy, () => now);
  await ledger.register({ device_uuid: A, role: 'ciudadano', wallet_address: '0x1111111111111111111111111111111111111111' });
  await ledger.register({ device_uuid: B, role: 'conductor', wallet_address: '0x2222222222222222222222222222222222222222' });
  return { ledger, store, saved: () => saved, time: (t: number) => { now = t; }, clock: () => now };
}
function gateway(result: 'CONFIRMED' | 'PENDING' | 'REVERTED' = 'CONFIRMED') {
  const prepared: Batch[] = [], submitted: Batch[] = [];
  const api: TransferGateway = {
    async prepare(batch) { prepared.push(structuredClone(batch)); return { raw: '0x1234', hash: keccak256('0x1234') }; },
    async submit(batch) { submitted.push(structuredClone(batch)); return result; },
  };
  return { api, prepared, submitted };
}

test('deduplica mismo dispositivo/amenaza <50m y <5min, sin doble crédito ni consenso', async () => {
  const f = await fixture();
  await f.ledger.report(report());
  f.time(start + 60000);
  const dup = await f.ledger.report({ ...report('dup', A, start + 60000), lat: 10.9601, confidence: .95 });
  assert.equal(dup.status, 'DEDUPLICATED');
  assert.equal(dup.duplicate_of, 'event1');
  assert.equal(f.ledger.snapshot().nodes[0].pending_usdt, .15);
  assert.equal(f.ledger.snapshot().events[0].confidence, .95);
  assert.equal(f.ledger.consensusEvents().length, 0);
});
test('frontera de cinco minutos y distancia exterior generan eventos nuevos', async () => {
  const f = await fixture();
  await f.ledger.report(report());
  f.time(start + 300000);
  assert.equal((await f.ledger.report(report('five', A, start + 300000))).status, 'PENDING');
  assert.equal((await f.ledger.report({ ...report('far', A, start + 300000), lat: 10.961 })).status, 'PENDING');
  assert.equal(f.ledger.snapshot().nodes[0].pending_usdt, .3);
});
test('repeticiones continuas mantienen la ventana anti-spam sin renovar créditos cada cinco minutos', async () => {
  const f = await fixture();
  await f.ledger.report(report());
  for (let minute = 1; minute <= 12; minute++) {
    const at = start + minute * 60000;
    f.time(at);
    const event = await f.ledger.report(report(`spam${minute}`, A, at));
    assert.equal(event.status, 'DEDUPLICATED');
    assert.equal(event.duplicate_of, 'event1');
  }
  assert.equal(f.ledger.snapshot().nodes[0].pending_usdt, .15);
});
test('consenso requiere otro UUID, misma zona/amenaza y ventana espacial/temporal', async () => {
  const f = await fixture();
  await f.ledger.report(report());
  await f.ledger.report({ ...report('other-zone', B), zone_id: 'ZI-02' });
  assert.equal(f.ledger.consensusEvents().length, 0);
  // Otro tipo para evitar que el reporte de zona diferente deduplique este positivo.
  await f.ledger.report({ ...report('fire-a'), threat_type: 'incendio' });
  await f.ledger.report({ ...report('fire-b', B), threat_type: 'incendio' });
  assert.equal(f.ledger.consensusEvents().length, 2);
});
test('umbral de confianza y cap horario determinan créditos; no se confía en reward/status del cliente', async () => {
  const f = await fixture();
  await f.ledger.report({ ...report('low'), confidence: .79 });
  assert.equal(f.ledger.snapshot().nodes[0].pending_usdt, 0);
  for (let i = 0; i < 3; i++) await f.ledger.report({ ...report(`ok${i}`), lat: 10.97 + i * .01, reward_usdt: 500, status: 'PAID' } as ReturnType<typeof report>);
  assert.equal(f.ledger.snapshot().nodes[0].pending_usdt, .3);
  assert.equal(f.ledger.snapshot().events.at(-1)!.reward_usdt, 0);
});
test('entrada inválida/replay y cambio de wallet no alteran saldos', async () => {
  const f = await fixture();
  await assert.rejects(f.ledger.report({ ...report(), confidence: NaN }));
  await assert.rejects(f.ledger.report({ ...report(), timestamp: start + 1 }));
  await assert.rejects(f.ledger.report({ ...report(), timestamp: start - 1 })); // hora ya cerrada
  await assert.rejects(f.ledger.report({ ...report(), exposure_count: { pedestrians: -1, vehicles: 0 } }));
  await assert.rejects(f.ledger.register({ device_uuid: A, role: 'ciudadano', wallet_address: '0x3333333333333333333333333333333333333333' }));
  await f.ledger.report(report());
  await f.ledger.report(report()); // idempotencia ID
  await assert.rejects(f.ledger.report({ ...report(), sensor_hash: 'b'.repeat(64) }));
  assert.equal(f.ledger.snapshot().events.length, 1);
});
test('corte agrupa por UUID/hora, nunca paga hora abierta y no vuelve a pagar', async () => {
  const f = await fixture(), g = gateway();
  await f.ledger.report(report());
  await f.ledger.report({ ...report('second'), lat: 10.98 });
  await f.ledger.report(report('other-device', B));
  await f.ledger.settle(g.api);
  assert.equal(g.prepared.length, 0);
  f.time(start + HOUR);
  await f.ledger.report(report('new-hour', A, start + HOUR));
  await Promise.all([f.ledger.settle(g.api), f.ledger.settle(g.api)]);
  assert.equal(g.prepared.length, 2);
  assert.equal(g.prepared[0].amount_units, '300000');
  const node = f.ledger.snapshot().nodes[0];
  assert.equal(node.paid_usdt, .3);
  assert.equal(node.pending_usdt, .15);
  assert.equal(f.ledger.snapshot().events[0].tx_hash, keccak256('0x1234'));
});
test('RPC ambiguo persiste firma: reinicio/retry reenvía mismos bytes sin preparar otra transacción', async () => {
  const f = await fixture(), pending = gateway('PENDING');
  await f.ledger.report(report()); f.time(start + HOUR);
  assert.equal((await f.ledger.settle(pending.api))[0].status, 'RETRY');
  const recovered = new Ledger(f.saved(), f.store, policy, f.clock), confirmed = gateway();
  await recovered.settle(confirmed.api);
  assert.equal(confirmed.prepared.length, 0);
  assert.equal(confirmed.submitted[0].raw_transaction, pending.submitted[0].raw_transaction);
  assert.equal(recovered.snapshot().nodes[0].paid_usdt, .15);
});
test('fallo de preparación queda HELD; fallo de envío queda RETRY; revertido no se reenvía', async () => {
  const f = await fixture(); await f.ledger.report(report()); f.time(start + HOUR);
  const failed = gateway(); failed.api.prepare = async () => { throw Error('private rpc detail'); };
  assert.equal((await f.ledger.settle(failed.api))[0].reason, 'PREPARE_FAILED');
  const rpc = gateway(); rpc.api.submit = async () => { throw Error('timeout'); };
  assert.equal((await f.ledger.settle(rpc.api))[0].status, 'RETRY');
  const reverted = gateway('REVERTED');
  assert.equal((await f.ledger.settle(reverted.api))[0].reason, 'REVERTED');
  await f.ledger.settle(reverted.api);
  assert.equal(reverted.submitted.length, 1);
  assert.equal(f.ledger.snapshot().nodes[0].paid_usdt, 0);
});
test('fallo al persistir firma impide difusión; copia pública no muta estado', async () => {
  const f = await fixture(); await f.ledger.report(report()); f.time(start + HOUR);
  let writes = 0;
  const store: StateStore = { async save() { if (++writes === 2) throw Error('disk full'); } };
  const ledger = new Ledger(f.saved(), store, policy, f.clock), g = gateway();
  await assert.rejects(ledger.settle(g.api));
  assert.equal(g.submitted.length, 0);
  const copy = ledger.snapshot(); copy.nodes[0].pending_usdt = 999;
  assert.equal(ledger.snapshot().nodes[0].pending_usdt, .15);
});
test('reportes concurrentes respetan cap y estado persiste con lock de escritor', async () => {
  const path = await mkdtemp(join(tmpdir(), 'pulso-wdk-'));
  const file = join(path, 'ledger.json');
  let store: FileStore | undefined;
  try {
    store = await FileStore.open(file);
    await assert.rejects(FileStore.open(file));
    const ledger = new Ledger(emptyState(), store, policy, () => start);
    await ledger.register({ device_uuid: A, role: 'ciudadano', wallet_address: '0x1111111111111111111111111111111111111111' });
    await Promise.all(Array.from({ length: 10 }, (_, i) => ledger.report({ ...report(`parallel${i}`), lat: 10 + i * .01 })));
    assert.equal(ledger.snapshot().nodes[0].pending_usdt, .3);
    await store.close(); store = await FileStore.open(file);
    assert.equal(store.state.events.length, 10);
    assert.equal(store.state.nodes[0].pending_usdt, .3);
  } finally { await store?.close(); await rm(path, { recursive: true, force: true }); }
});


test('vigía demo exige consenso, espera el cambio de hora y admite replay exacto después del pago', async () => {
  let now = start + HOUR - 60_000;
  const ledger = new Ledger({ ...emptyState(), mode: 'vigia-demo' }, { async save() {} }, policy, () => now);
  await ledger.register({ device_uuid: A, role: 'ciudadano', wallet_address: '0x1111111111111111111111111111111111111111' });
  await ledger.register({ device_uuid: B, role: 'conductor', wallet_address: '0x2222222222222222222222222222222222222222' });
  const first = report('corroborated', A, now);
  await ledger.report(first);
  await ledger.report({ ...report('alone', A, now), lat: 10.99 });
  now += 120_000;
  const g = gateway();
  await ledger.settle(g.api);
  assert.equal(g.prepared.length, 0);
  await ledger.report(report('witness', B, now));
  now = start + HOUR + 300_000;
  await ledger.settle(g.api);
  await ledger.settle(g.api);
  assert.equal(g.submitted.length, 1);
  assert.equal(g.submitted[0].amount_units, '150000');
  assert.equal((await ledger.report(first)).status, 'PAID');
  await assert.rejects(ledger.report({ ...first, confidence: .91 }), /EVENT_ID_CONFLICT/);
  assert.equal(ledger.snapshot().nodes[0].pending_usdt, 0);
});
