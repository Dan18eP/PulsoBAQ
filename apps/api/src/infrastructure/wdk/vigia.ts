import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ledger, type Report, units, usdt } from './ledger.js';
import { FileStore } from './store.js';
import type { PolicyConfig, VigilanteNode } from './types.js';

export function demoLedgerPath(env: NodeJS.ProcessEnv = process.env): string {
  return resolve(env.PULSO_WDK_VIGIA_LEDGER_PATH ?? fileURLToPath(new URL('.state/vigia-demo.json', import.meta.url)));
}

type VerifiedDemoReport = {
  origin: 'edge';
  environment: 'demo';
  node: Pick<VigilanteNode, 'device_uuid' | 'role' | 'wallet_address'>;
  report: Report;
};

/**
 * Internal boundary for the durable outbox consumer. The caller verifies the
 * device signature, status, and wallet ownership before constructing this input.
 */
export async function ingestVerifiedDemoReport(input: VerifiedDemoReport, policy: PolicyConfig) {
  if (input.origin !== 'edge' || input.environment !== 'demo' || input.node.device_uuid !== input.report.device_uuid) {
    throw Error('INELIGIBLE_DEMO_REPORT');
  }

  const store = await FileStore.open(demoLedgerPath(), 'vigia-demo');
  try {
    const ledger = new Ledger(store.state, store, policy);
    await ledger.register(input.node);
    const event = await ledger.report(input.report);
    return { event_id: event.event_id };
  } finally {
    await store.close();
  }
}

/** The caller supplies only UUIDs belonging to the authenticated collaborator. */
export async function demoIncentives(ownedDeviceIds: readonly string[]) {
  const store = await FileStore.open(demoLedgerPath(), 'vigia-demo');
  try {
    const owned = new Set(ownedDeviceIds);
    const pending = store.state.events
      .filter(event => owned.has(event.device_uuid) && event.consensus && event.status === 'PENDING')
      .reduce((sum, event) => sum + units(event.reward_usdt), 0n);
    const paid = store.state.batches.filter(batch => owned.has(batch.device_uuid) && batch.status === 'PAID');
    return {
      network: 'sepolia',
      pending: usdt(pending),
      paid: usdt(paid.reduce((sum, batch) => sum + BigInt(batch.amount_units), 0n)),
      receipts: paid.map(batch => ({ batch_id: batch.id, amount: usdt(BigInt(batch.amount_units)), tx_hash: batch.tx_hash })),
    };
  } finally {
    await store.close();
  }
}
