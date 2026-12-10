// Contratos de docs/datos-contratos-y-flujo-demo.md §5.1, sin cambios compartidos.
export interface VigilanteNode {
  device_uuid: string;
  role: 'ciudadano' | 'conductor' | 'comercio_cctv';
  wallet_address: string;
  pending_usdt: number;
  paid_usdt: number;
  last_tx_hash?: string;
}

export interface RiskEvent {
  event_id: string;
  device_uuid: string;
  threat_type: 'inundacion' | 'deslizamiento' | 'incendio';
  lat: number;
  lng: number;
  zone_id: string;
  confidence: number;
  exposure_count: { pedestrians: number; vehicles: number };
  sensor_hash: string;
  evidence_url?: string;
  reward_usdt: number;
  status: 'PENDING' | 'DEDUPLICATED' | 'PAID';
  tx_hash?: string;
  timestamp: number;
}

// HELD/RETRY pertenecen al lote, preservando el contrato RiskEvent original.
export interface Batch {
  id: string;
  device_uuid: string;
  hour: number;
  recipient: string;
  amount_units: string;
  confidence: number;
  event_ids: string[];
  status: 'HELD' | 'RETRY' | 'PAID';
  reason?: string;
  raw_transaction?: string;
  tx_hash?: string;
}
export interface StoredEvent extends RiskEvent {
  duplicate_of?: string;
  input_fingerprint?: string;
  consensus: boolean;
  batch_id?: string;
}
export interface LedgerState {
  version: 1;
  nodes: VigilanteNode[];
  events: StoredEvent[];
  batches: Batch[];
  mode?: 'vigia-demo';
}
export interface PolicyConfig {
  reward_units: bigint;
  hourly_cap_units: bigint;
  min_confidence: number;
}
export interface TransferGateway {
  prepare(batch: Readonly<Batch>): Promise<{ raw: string; hash: string }>;
  // Reintenta exclusivamente la MISMA transacción firmada (mismo hash/nonce).
  submit(batch: Readonly<Batch>): Promise<'CONFIRMED' | 'PENDING' | 'REVERTED'>;
}
