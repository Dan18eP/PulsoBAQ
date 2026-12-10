import test from 'node:test';
import assert from 'node:assert/strict';
import WDK from '@tetherto/wdk';
import WalletManagerEvm, { type WalletAccountEvm } from '@tetherto/wdk-wallet-evm';
import WdkPolicies from '@tetherto/wdk-policies';
import { Transaction } from 'ethers';
import { SEPOLIA_CHAIN_ID, settlementPolicy, TOKEN_ABI } from '../policies.js';
import type { Batch } from '../types.js';

// Vector BIP39 público de pruebas. Jamás usar esta wallet para fondos reales.
const testSeed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const token = '0x3333333333333333333333333333333333333333';
const policy = { reward_units: 150000n, hourly_cap_units: 300000n, min_confidence: .8 };
const batch: Batch = {
  id: 'test-hour', device_uuid: 'test', recipient: '0x1111111111111111111111111111111111111111', hour: 0,
  amount_units: '150000', confidence: .9, event_ids: ['event1'], status: 'HELD',
};
const tx = () => ({ to: token, value: 0n, chainId: SEPOLIA_CHAIN_ID, type: 0, nonce: 0, gasLimit: 60000n, gasPrice: 1n, data: TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, batch.amount_units]) });

test('WDK + plugin real firman sólo lote Sepolia autorizado; bloquean cap, confianza y bypass', async () => {
  const wdk = new WDK(testSeed).registerWallet('sepolia', WalletManagerEvm, {});
  let current: Batch | undefined = structuredClone(batch);
  const policies = new WdkPolicies().attach(wdk, 'sepolia').register(settlementPolicy(token, policy, () => current, 1_000_000n));
  try {
    const account = await wdk.getAccount('sepolia', 0) as unknown as Pick<WalletAccountEvm, 'getAddress' | 'signTransaction' | 'sendTransaction' | 'sign'>;
    const signed = await account.signTransaction(tx());
    const decoded = Transaction.from(signed);
    assert.equal(decoded.chainId, BigInt(SEPOLIA_CHAIN_ID));
    assert.equal(decoded.data, tx().data);
    assert.equal(decoded.from, await account.getAddress());
    for (const bad of [
      { ...tx(), chainId: 1 }, { ...tx(), value: 1n }, { ...tx(), gasPrice: 1_000_000n },
      { ...tx(), to: batch.recipient }, { ...tx(), data: TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, 1]) },
    ]) await assert.rejects(account.signTransaction(bad));
    await assert.rejects(account.sendTransaction(tx()));
    await assert.rejects(account.sign('untrusted'));
    current = { ...batch, amount_units: '999999' };
    await assert.rejects(account.signTransaction({ ...tx(), data: TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, '999999']) }));
    current = { ...batch, confidence: .2 };
    await assert.rejects(account.signTransaction(tx()));
    current = undefined;
    await assert.rejects(account.signTransaction(tx()));
  } finally { policies.dispose(); wdk.dispose(); }
});
