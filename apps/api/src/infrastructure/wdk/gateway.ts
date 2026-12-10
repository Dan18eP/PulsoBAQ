import WDK from '@tetherto/wdk';
import WalletManagerEvm, { type WalletAccountEvm } from '@tetherto/wdk-wallet-evm';
import WdkPolicies from '@tetherto/wdk-policies';
import { Contract, FetchRequest, JsonRpcProvider, Transaction, getAddress, keccak256 } from 'ethers';
import { SEPOLIA_CHAIN_ID, settlementPolicy, TOKEN_ABI } from './policies.js';
import type { Batch, PolicyConfig, TransferGateway } from './types.js';
import { validatePolicy } from './ledger.js';

export interface GatewayConfig {
  rpc_url: string;
  token_address: string;
  seed_phrase: string;
  max_fee_wei: bigint;
  confirmations?: number;
}

/** Sólo se construye explícitamente en el worker opcional, nunca al arrancar API. */
export async function createGateway(config: GatewayConfig, policy: PolicyConfig): Promise<TransferGateway & { close(): void }> {
  validatePolicy(policy);
  const rpc = new URL(config.rpc_url);
  if (!['https:', 'http:'].includes(rpc.protocol) || rpc.username || rpc.password || config.max_fee_wei <= 0n) throw Error('INVALID_GATEWAY_CONFIG');
  const token = getAddress(config.token_address);
  if (/^0x0{40}$/i.test(token)) throw Error('INVALID_TOKEN');
  const confirmations = config.confirmations ?? 2;
  if (!Number.isSafeInteger(confirmations) || confirmations < 1 || confirmations > 100) throw Error('INVALID_CONFIRMATIONS');
  const connection = new FetchRequest(config.rpc_url);
  connection.timeout = 10_000;
  const provider = new JsonRpcProvider(connection, undefined, { batchMaxCount: 1 });
  const wdk = new WDK(config.seed_phrase).registerWallet('sepolia', WalletManagerEvm, {
    // La red se comprueba en cada operación, no se confía en el nombre del wallet.
    provider, transactionMaxFee: config.max_fee_wei, transferMaxFee: config.max_fee_wei,
  });
  let current: Readonly<Batch> | undefined;
  const policies = new WdkPolicies().attach(wdk, 'sepolia');
  policies.register(settlementPolicy(token, policy, () => current, config.max_fee_wei));
  const checkNetwork = async () => {
    if (BigInt(await provider.send('eth_chainId', [])) !== BigInt(SEPOLIA_CHAIN_ID)) throw Error('TESTNET_ONLY');
    if (await provider.getCode(token) === '0x') throw Error('TOKEN_NOT_DEPLOYED');
    if (Number(await new Contract(token, TOKEN_ABI, provider).decimals()) !== 6) throw Error('TOKEN_DECIMALS_MUST_BE_SIX');
  };
  try {
    await checkNetwork();
    // WDK publica una cuenta multichain genérica; este wallet registrado es EVM.
    const account = await wdk.getAccount('sepolia', 0) as unknown as Pick<WalletAccountEvm, 'getAddress' | 'signTransaction'>;
    const sender = getAddress(await account.getAddress());
    return {
      async prepare(batch) {
        await checkNetwork();
        // No se firman lotes paralelos; Ledger serializa todas las liquidaciones.
        if (current) throw Error('SIGNING_BUSY');
        const data = TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, BigInt(batch.amount_units)]);
        const gasLimit = await provider.estimateGas({ from: sender, to: token, data, value: 0n });
        const gasPrice = (await provider.getFeeData()).gasPrice;
        if (!gasPrice) throw Error('GAS_PRICE_UNAVAILABLE');
        current = structuredClone(batch);
        try {
          const raw = await account.signTransaction({
            to: token, value: 0n, data, chainId: SEPOLIA_CHAIN_ID, type: 0,
            nonce: await provider.getTransactionCount(sender, 'pending'), gasLimit, gasPrice,
          });
          return { raw, hash: keccak256(raw) };
        } finally { current = undefined; }
      },
      async submit(batch) {
        await checkNetwork();
        if (!batch.raw_transaction || !batch.tx_hash || keccak256(batch.raw_transaction) !== batch.tx_hash) throw Error('INVALID_SIGNED_BATCH');
        const tx = Transaction.from(batch.raw_transaction);
        if (tx.chainId !== BigInt(SEPOLIA_CHAIN_ID) || tx.from !== sender || tx.to !== token || tx.value !== 0n || tx.data !== TOKEN_ABI.encodeFunctionData('transfer', [batch.recipient, BigInt(batch.amount_units)])) throw Error('SIGNED_BATCH_MISMATCH');
        let receipt = await provider.getTransactionReceipt(batch.tx_hash);
        if (!receipt) {
          try { await provider.broadcastTransaction(batch.raw_transaction); } catch { /* already known / timeout: consultar siempre por hash */ }
          receipt = await provider.getTransactionReceipt(batch.tx_hash);
        }
        if (!receipt || await receipt.confirmations() < confirmations) return 'PENDING';
        if (receipt.status !== 1) return 'REVERTED';
        const transferred = receipt.logs.some(log => {
          if (log.address.toLowerCase() !== token.toLowerCase()) return false;
          try {
            const decoded = TOKEN_ABI.parseLog(log);
            return decoded?.name === 'Transfer' && getAddress(decoded.args[0]) === sender && getAddress(decoded.args[1]) === getAddress(batch.recipient) && BigInt(decoded.args[2]) === BigInt(batch.amount_units);
          } catch { return false; }
        });
        return transferred ? 'CONFIRMED' : 'REVERTED';
      },
      close() { policies.dispose(); wdk.dispose(); provider.destroy(); },
    };
  } catch (err) { policies.dispose(); wdk.dispose(); provider.destroy(); throw err; }
}
