import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Ledger, units } from './ledger.js';
import { FileStore } from './store.js';
import { createGateway } from './gateway.js';
import type { PolicyConfig } from './types.js';
import { demoLedgerPath } from './vigia.js';

export function policyFromEnv(env: NodeJS.ProcessEnv): PolicyConfig {
  return {
    reward_units: units(Number(env.PULSO_WDK_REWARD_USDT ?? '0.15')),
    hourly_cap_units: units(Number(env.PULSO_WDK_HOURLY_CAP_USDT ?? '1.50')),
    min_confidence: Number(env.PULSO_WDK_MIN_CONFIDENCE ?? '0.80'),
  };
}

async function main() {
  const command = process.argv[2];
  if (!['status', 'register', 'report', 'once', 'run'].includes(command)) throw Error('USAGE');
  const demo = process.env.PULSO_WDK_VIGIA_DEMO === '1';
  if (demo && ['register', 'report'].includes(command)) throw Error('USE_VERIFIED_DEMO_ADAPTER');
  const path = demo ? demoLedgerPath(process.env) : resolve(process.env.PULSO_WDK_LEDGER_PATH ?? join(dirname(fileURLToPath(import.meta.url)), '.state', 'ledger.json'));
  const policy = policyFromEnv(process.env);
  const step = async () => {
    const store = await FileStore.open(path, demo ? 'vigia-demo' : undefined);
    let gateway: Awaited<ReturnType<typeof createGateway>> | undefined;
    try {
      const ledger = new Ledger(store.state, store, policy);
      if (command === 'register' || command === 'report') {
        const input = JSON.parse(await readFile(process.argv[3], 'utf8'));
        if (command === 'register') await ledger.register(input);
        else await ledger.report(input);
        console.log(JSON.stringify({ ok: true }));
      } else if (command === 'status') {
        const state = ledger.snapshot();
        console.log(JSON.stringify({ nodes: state.nodes.length, events: state.events.length, batches: state.batches.map(b => ({ status: b.status, reason: b.reason, tx_hash: b.tx_hash })) }));
      } else {
        if (process.env.PULSO_WDK_ENABLE_TESTNET !== '1') throw Error('TESTNET_DISABLED');
        const seedFile = process.env.PULSO_WDK_SEED_FILE;
        if (!seedFile) throw Error('SEED_FILE_REQUIRED');
        gateway = await createGateway({
          rpc_url: process.env.PULSO_WDK_RPC_URL ?? '', token_address: process.env.PULSO_WDK_TOKEN_ADDRESS ?? '',
          seed_phrase: (await readFile(seedFile, 'utf8')).trim(),
          max_fee_wei: BigInt(process.env.PULSO_WDK_MAX_FEE_WEI ?? '1000000000000000'),
          confirmations: Number(process.env.PULSO_WDK_CONFIRMATIONS ?? '2'),
        }, policy);
        const batches = await ledger.settle(gateway);
        console.log(JSON.stringify({ batches: batches.map(b => ({ status: b.status, reason: b.reason, tx_hash: b.tx_hash })) }));
      }
    } finally { gateway?.close(); await store.close(); }
  };
  if (command !== 'run') return step();
  let stopping = false;
  let wake: (() => void) | undefined;
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopping = true; wake?.(); });
  while (!stopping) {
    try { await step(); } catch { console.error('WDK: corte no completado; revisar configuración, lock o RPC. Detalles privados ocultos.'); }
    if (!stopping) await new Promise<void>(done => {
      const timer = setTimeout(done, 30_000);
      wake = () => { clearTimeout(timer); done(); };
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(() => { console.error('WDK: operación no completada. Revisar README, entrada y configuración; detalles privados ocultos.'); process.exitCode = 1; });
}
