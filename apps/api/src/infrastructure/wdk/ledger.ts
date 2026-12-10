import { getAddress, keccak256 } from 'ethers';
import type { Batch, LedgerState, PolicyConfig, RiskEvent, StoredEvent, TransferGateway, VigilanteNode } from './types.js';
export type { VigilanteNode, RiskEvent } from './types.js';

export const HOUR = 3_600_000;
const REPORT_WINDOW = 300_000;
export const hourOf = (time: number) => Math.floor(time / HOUR) * HOUR;
export const emptyState = (): LedgerState => ({ version: 1, nodes: [], events: [], batches: [] });
export const usdt = (units: bigint) => Number(units) / 1_000_000;
export function units(value: number): bigint {
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(Math.round(value * 1e6)) || Math.abs(value * 1e6 - Math.round(value * 1e6)) > 1e-6) throw Error('INVALID_AMOUNT');
  return BigInt(Math.round(value * 1e6));
}
export function validatePolicy(p: PolicyConfig) {
  if (p.reward_units <= 0n || p.hourly_cap_units < p.reward_units || p.hourly_cap_units > 1_000_000_000_000n || !Number.isFinite(p.min_confidence) || p.min_confidence <= 0 || p.min_confidence > 1) throw Error('INVALID_POLICY');
}
export function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (n: number) => n * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export interface StateStore { save(state: LedgerState): Promise<void> }
export type Report = Omit<RiskEvent, 'reward_usdt' | 'status' | 'tx_hash'>;

/** Entrada exclusiva para un adaptador autenticado; device_uuid no es autenticación. */
export class Ledger {
  private state: LedgerState;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(state: LedgerState, private store: StateStore, private policy: PolicyConfig, private clock = Date.now) {
    validatePolicy(policy);
    this.state = structuredClone(state);
  }
  snapshot() { return structuredClone(this.state); }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn);
    this.queue = next.catch(() => undefined);
    return next;
  }
  private async commit(next: LedgerState) {
    await this.store.save(next);
    this.state = structuredClone(next);
  }
  register(node: Pick<VigilanteNode, 'device_uuid' | 'role' | 'wallet_address'>) {
    return this.serial(async () => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(node.device_uuid) || !['ciudadano', 'conductor', 'comercio_cctv'].includes(node.role)) throw Error('INVALID_NODE');
      const address = getAddress(node.wallet_address);
      if (/^0x0{40}$/i.test(address)) throw Error('INVALID_ADDRESS');
      const existing = this.state.nodes.find(n => n.device_uuid === node.device_uuid);
      if (existing) {
        if (existing.wallet_address !== address || existing.role !== node.role) throw Error('NODE_IMMUTABLE');
        return structuredClone(existing);
      }
      // No se permite repartir un límite entre varios UUID sobre la misma wallet.
      if (this.state.nodes.some(n => n.wallet_address === address)) throw Error('WALLET_REGISTERED');
      const next = this.snapshot();
      const added: VigilanteNode = { device_uuid: node.device_uuid, role: node.role, wallet_address: address, pending_usdt: 0, paid_usdt: 0 };
      next.nodes.push(added);
      await this.commit(next);
      return structuredClone(added);
    });
  }
  report(input: Report) {
    return this.serial(async () => {
      const now = this.clock();
      if (!this.state.nodes.some(n => n.device_uuid === input.device_uuid)) throw Error('UNKNOWN_NODE');
      if (!/^[A-Za-z0-9_-]{1,100}$/.test(input.event_id) || !/^[A-Za-z0-9_-]{1,100}$/.test(input.zone_id) || !/^[a-f0-9]{64}$/i.test(input.sensor_hash) || !['inundacion', 'deslizamiento', 'incendio'].includes(input.threat_type)) throw Error('INVALID_EVENT');
      const prior = this.state.events.find(e => e.event_id === input.event_id);
      const strict = this.state.mode === 'vigia-demo';
      const fingerprint = strict ? JSON.stringify([
        input.device_uuid, input.zone_id, input.threat_type, input.lat, input.lng,
        input.confidence, input.timestamp, input.sensor_hash,
        input.exposure_count?.pedestrians, input.exposure_count?.vehicles,
      ]) : undefined;
      if (strict && prior) {
        if (prior.input_fingerprint !== fingerprint) throw Error('EVENT_ID_CONFLICT');
        return structuredClone(prior);
      }
      if (!Number.isFinite(input.lat) || Math.abs(input.lat) > 90 || !Number.isFinite(input.lng) || Math.abs(input.lng) > 180 || !Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1 || !Number.isSafeInteger(input.timestamp) || input.timestamp > now || now - input.timestamp >= REPORT_WINDOW || (!strict && hourOf(input.timestamp) !== hourOf(now))) throw Error('INVALID_EVENT');
      if (!input.exposure_count || ![input.exposure_count.pedestrians, input.exposure_count.vehicles].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000)) throw Error('INVALID_EXPOSURE');
      if (prior) {
        if (prior.device_uuid !== input.device_uuid || prior.sensor_hash !== input.sensor_hash) throw Error('EVENT_ID_CONFLICT');
        return structuredClone(prior);
      }
      const next = this.snapshot();
      // Toda repetición cuenta en la ventana, para que un flujo continuo de spam
      // no vuelva a cobrar al cumplir cinco minutos desde el primer reporte.
      const recent = [...next.events].reverse().find(e => e.device_uuid === input.device_uuid && e.threat_type === input.threat_type && Math.abs(input.timestamp - e.timestamp) < REPORT_WINDOW && distance(e, input) < 50);
      const original = recent?.duplicate_of ? next.events.find(e => e.event_id === recent.duplicate_of)! : recent;
      // No se guarda URL de evidencia ni propiedades arbitrarias: sólo metadatos.
      const event: StoredEvent = {
        event_id: input.event_id, device_uuid: input.device_uuid, zone_id: input.zone_id,
        threat_type: input.threat_type, lat: input.lat, lng: input.lng,
        confidence: input.confidence, timestamp: input.timestamp, sensor_hash: input.sensor_hash,
        exposure_count: { pedestrians: input.exposure_count.pedestrians, vehicles: input.exposure_count.vehicles },
        reward_usdt: 0, status: original ? 'DEDUPLICATED' : 'PENDING', consensus: false,
      };
      if (fingerprint) event.input_fingerprint = fingerprint;
      if (original) {
        event.duplicate_of = original.event_id;
        // Conservar la mayor confianza observada; no sumar créditos ni crear consenso.
        if (!strict) original.confidence = Math.max(original.confidence, input.confidence);
      } else if (input.confidence >= this.policy.min_confidence) {
        const allocated = next.events.filter(e => e.device_uuid === input.device_uuid && hourOf(e.timestamp) === hourOf(input.timestamp)).reduce((sum, e) => sum + units(e.reward_usdt), 0n);
        if (allocated + this.policy.reward_units <= this.policy.hourly_cap_units) event.reward_usdt = usdt(this.policy.reward_units);
      }
      next.events.push(event);
      if (!original && input.confidence >= this.policy.min_confidence) {
        const peers = next.events.filter(e => e.status !== 'DEDUPLICATED' && e.device_uuid !== input.device_uuid && e.zone_id === input.zone_id && e.threat_type === input.threat_type && e.confidence >= this.policy.min_confidence && Math.abs(e.timestamp - input.timestamp) < REPORT_WINDOW && distance(e, input) < 50);
        if (peers.length) { event.consensus = true; peers.forEach(e => { e.consensus = true; }); }
      }
      const node = next.nodes.find(n => n.device_uuid === input.device_uuid)!;
      node.pending_usdt = usdt(units(node.pending_usdt) + units(event.reward_usdt));
      await this.commit(next);
      return structuredClone(event);
    });
  }
  /** Consulta para integración futura: no escribe riesgo ni importa /gestion. */
  consensusEvents() { return this.state.events.filter(e => e.consensus && e.status !== 'DEDUPLICATED').map(e => structuredClone(e)); }

  settle(gateway: TransferGateway) {
    return this.serial(async () => {
      const cutoff = hourOf(this.clock() - (this.state.mode === 'vigia-demo' ? REPORT_WINDOW : 0));
      let next = this.snapshot();
      const groups = new Map<string, StoredEvent[]>();
      for (const event of next.events.filter(e => e.status === 'PENDING' && !e.batch_id && e.timestamp < cutoff)) {
        const key = `${event.device_uuid}:${hourOf(event.timestamp)}`;
        groups.set(key, [...(groups.get(key) ?? []), event]);
      }
      for (const [id, events] of groups) {
        const node = next.nodes.find(n => n.device_uuid === events[0].device_uuid)!;
        if (next.mode === 'vigia-demo') {
          for (const event of events.filter(e => !e.consensus && e.reward_usdt > 0)) {
            node.pending_usdt = usdt(units(node.pending_usdt) - units(event.reward_usdt));
            event.reward_usdt = 0;
          }
        }
        const amount = events.reduce((sum, e) => sum + units(e.reward_usdt), 0n);
        const approved = events.filter(e => e.reward_usdt > 0);
        const batch: Batch = {
          id, device_uuid: events[0].device_uuid, hour: hourOf(events[0].timestamp),
          recipient: node.wallet_address,
          amount_units: amount.toString(), confidence: approved.length ? Math.min(...approved.map(e => e.confidence)) : 0,
          event_ids: events.map(e => e.event_id), status: 'HELD', reason: amount > 0n ? 'AWAITING_SIGNATURE' : 'NO_ELIGIBLE_REWARD',
        };
        events.forEach(e => { e.batch_id = id; });
        next.batches.push(batch);
      }
      await this.commit(next);
      for (const candidate of this.state.batches.filter(b => b.status !== 'PAID' && b.reason !== 'REVERTED' && BigInt(b.amount_units) > 0n)) {
        next = this.snapshot();
        const batch = next.batches.find(b => b.id === candidate.id)!;
        if (!batch.raw_transaction) {
          if (BigInt(batch.amount_units) > this.policy.hourly_cap_units || batch.confidence < this.policy.min_confidence) {
            batch.status = 'HELD'; batch.reason = 'POLICY_DENIED'; await this.commit(next); continue;
          }
          try {
            const signed = await gateway.prepare(structuredClone(batch));
            if (!/^0x[0-9a-f]+$/i.test(signed.raw) || !/^0x[0-9a-f]{64}$/i.test(signed.hash) || keccak256(signed.raw) !== signed.hash) throw Error('INVALID_SIGNATURE');
            batch.raw_transaction = signed.raw; batch.tx_hash = signed.hash;
            batch.status = 'RETRY'; batch.reason = 'SIGNED_NOT_CONFIRMED';
          } catch {
            batch.status = 'HELD'; batch.reason = 'PREPARE_FAILED';
            await this.commit(next); continue;
          }
          // Persistir ANTES de difundir; un reinicio sólo reenvía estos mismos bytes.
          await this.commit(next);
        }
        let result: 'CONFIRMED' | 'PENDING' | 'REVERTED' = 'PENDING';
        try { result = await gateway.submit(structuredClone(batch)); } catch { /* RPC ambiguo: conservar firma y reintentar. */ }
        next = this.snapshot();
        const stored = next.batches.find(b => b.id === batch.id)!;
        if (result === 'CONFIRMED') {
          stored.status = 'PAID'; delete stored.reason;
          for (const event of next.events.filter(e => stored.event_ids.includes(e.event_id) && e.reward_usdt > 0)) {
            event.status = 'PAID'; event.tx_hash = stored.tx_hash;
          }
          const node = next.nodes.find(n => n.device_uuid === stored.device_uuid)!;
          node.pending_usdt = usdt(units(node.pending_usdt) - BigInt(stored.amount_units));
          node.paid_usdt = usdt(units(node.paid_usdt) + BigInt(stored.amount_units));
          node.last_tx_hash = stored.tx_hash;
        } else {
          stored.status = result === 'REVERTED' ? 'HELD' : 'RETRY';
          stored.reason = result === 'REVERTED' ? 'REVERTED' : 'AWAITING_CONFIRMATION';
        }
        await this.commit(next);
        // Una transacción sin confirmar bloquea lotes posteriores para no reutilizar nonce.
        if (result === 'PENDING') break;
      }
      return structuredClone(this.state.batches);
    });
  }
}
