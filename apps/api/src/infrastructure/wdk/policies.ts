import type { Policy } from '@tetherto/wdk-policies';
import { Interface } from 'ethers';
import type { Batch, PolicyConfig } from './types.js';
export const TOKEN_ABI = new Interface([
  'function transfer(address to, uint256 value) returns (bool)',
  'function decimals() view returns (uint8)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]);
export const SEPOLIA_CHAIN_ID = 11155111;

/** Sólo firma el ERC20 transfer exacto del lote autorizado; todo lo demás queda DENY. */
export function settlementPolicy(token: string, config: PolicyConfig, current: () => Readonly<Batch> | undefined, maxFee: bigint): Policy {
  return {
    id: 'pulso-hourly-testnet', name: 'USDt Sepolia hourly settlement', scope: 'project',
    rules: [{
      name: 'approved-batch-only', operation: 'signTransaction', action: 'ALLOW',
      conditions: [({ args }) => {
        try {
          const batch = current();
          const tx = args[0] as Record<string, unknown>;
          if (!batch || !tx || typeof tx !== 'object' || Object.keys(tx).some(k => !['to', 'value', 'data', 'chainId', 'nonce', 'gasLimit', 'gasPrice', 'type'].includes(k))) return false;
          const amount = BigInt(batch.amount_units);
          return batch.confidence >= config.min_confidence && amount > 0n && amount <= config.hourly_cap_units
            && tx.to === token && tx.value === 0n && tx.chainId === SEPOLIA_CHAIN_ID && tx.type === 0
            && Number.isSafeInteger(tx.nonce) && Number(tx.nonce) >= 0
            && typeof tx.gasLimit === 'bigint' && tx.gasLimit > 0n && tx.gasLimit <= 200_000n
            && typeof tx.gasPrice === 'bigint' && tx.gasPrice > 0n && tx.gasLimit * tx.gasPrice <= maxFee
            && tx.data === TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, amount]);
        } catch { return false; }
      }],
    }],
  };
}
