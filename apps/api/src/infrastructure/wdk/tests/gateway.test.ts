import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Transaction, keccak256 } from 'ethers';
import { createGateway } from '../gateway.js';
import { SEPOLIA_CHAIN_ID, TOKEN_ABI } from '../policies.js';
import type { Batch } from '../types.js';

const token = '0x3333333333333333333333333333333333333333';
const recipient = '0x1111111111111111111111111111111111111111';
const testSeed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const policy = { reward_units: 150000n, hourly_cap_units: 300000n, min_confidence: .8 };
const blockHash = `0x${'a'.repeat(64)}`;

// RPC EVM local determinista: firma WDK real, difusión y recibos simulados.
async function rpcFixture() {
  let chainId = SEPOLIA_CHAIN_ID, decimals = 6, mined = false, includeTransfer = true;
  const broadcasts: string[] = [];
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const message = JSON.parse(body);
    const handle = (request: { id: number; method: string; params: unknown[] }) => {
      requests.push(request.method);
      let result: unknown;
      switch (request.method) {
        case 'eth_chainId': result = `0x${chainId.toString(16)}`; break;
        case 'eth_getCode': result = '0x6000'; break;
        case 'eth_call': result = TOKEN_ABI.encodeFunctionResult('decimals', [decimals]); break;
        case 'eth_estimateGas': result = '0xea60'; break;
        case 'eth_gasPrice': result = '0x1'; break;
        case 'eth_maxPriorityFeePerGas': result = '0x1'; break;
        case 'eth_getTransactionCount': result = '0x0'; break;
        case 'eth_blockNumber': result = '0x11'; break;
        case 'eth_getBlockByNumber': result = {
          hash: blockHash, parentHash: blockHash, number: '0x10', timestamp: '0x100', nonce: '0x0000000000000000',
          difficulty: '0x0', gasLimit: '0x1c9c380', gasUsed: '0xea60', miner: recipient, extraData: '0x', transactions: [],
        }; break;
        case 'eth_sendRawTransaction': {
          const raw = String(request.params[0]); broadcasts.push(raw); result = keccak256(raw); break;
        }
        case 'eth_getTransactionReceipt': {
          const raw = broadcasts.at(-1);
          if (!mined || !raw) { result = null; break; }
          const tx = Transaction.from(raw), hash = keccak256(raw);
          const event = TOKEN_ABI.encodeEventLog(TOKEN_ABI.getEvent('Transfer')!, [tx.from, recipient, 150000n]);
          result = {
            transactionHash: hash, blockHash, blockNumber: '0x10', transactionIndex: '0x0', from: tx.from, to: token,
            cumulativeGasUsed: '0xea60', gasUsed: '0xea60', effectiveGasPrice: '0x1', status: '0x1', type: '0x0',
            logsBloom: `0x${'0'.repeat(512)}`, contractAddress: null,
            logs: includeTransfer ? [{ address: token, ...event, transactionHash: hash, blockHash, blockNumber: '0x10', transactionIndex: '0x0', logIndex: '0x0', removed: false }] : [],
          }; break;
        }
        default: throw Error(`Unexpected RPC method: ${request.method}`);
      }
      return { jsonrpc: '2.0', id: request.id, result };
    };
    try { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(Array.isArray(message) ? message.map(handle) : handle(message))); }
    catch { res.statusCode = 500; res.end('{}'); }
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${address.port}`, broadcasts, requests,
    network: (n: number) => { chainId = n; }, decimals: (n: number) => { decimals = n; },
    mine: (withTransfer = true) => { mined = true; includeTransfer = withTransfer; },
    close: () => new Promise<void>((done, reject) => { server.close(err => err ? reject(err) : done()); server.closeAllConnections(); }),
  };
}

test('adaptador WDK real: firma, reenvío idéntico y PAID sólo con Transfer confirmado (RPC local)', async () => {
  const rpc = await rpcFixture();
  const gateway = await createGateway({ rpc_url: rpc.url, token_address: token, seed_phrase: testSeed, max_fee_wei: 1_000_000n }, policy);
  try {
    const batch: Batch = { id: 'hour-a', device_uuid: 'a', hour: 0, recipient, amount_units: '150000', confidence: .9, event_ids: ['event'], status: 'HELD' };
    const signed = await gateway.prepare(batch);
    batch.raw_transaction = signed.raw; batch.tx_hash = signed.hash;
    assert.equal(Transaction.from(signed.raw).chainId, BigInt(SEPOLIA_CHAIN_ID));
    assert.equal(await gateway.submit(batch), 'PENDING');
    assert.equal(await gateway.submit(batch), 'PENDING');
    assert.equal(rpc.broadcasts.length, 2);
    assert.equal(rpc.broadcasts[0], rpc.broadcasts[1]);
    rpc.mine();
    // Evitar la caché corta de consultas RPC de ethers.
    await new Promise(done => setTimeout(done, 300));
    assert.equal(await gateway.submit(batch), 'CONFIRMED');
    assert.equal(rpc.broadcasts.length, 2);
    rpc.network(1);
    await assert.rejects(gateway.submit(batch), /TESTNET_ONLY|network changed/);
  } finally { gateway.close(); await rpc.close(); }
});
test('no basta recibo exitoso sin log Transfer; token con decimales distintos se rechaza', async () => {
  const rpc = await rpcFixture();
  let gateway: Awaited<ReturnType<typeof createGateway>> | undefined;
  try {
    rpc.decimals(18);
    await assert.rejects(createGateway({ rpc_url: rpc.url, token_address: token, seed_phrase: testSeed, max_fee_wei: 1_000_000n }, policy), /TOKEN_DECIMALS/);
    rpc.decimals(6);
    gateway = await createGateway({ rpc_url: rpc.url, token_address: token, seed_phrase: testSeed, max_fee_wei: 1_000_000n }, policy);
    const batch: Batch = { id: 'hour-b', device_uuid: 'b', hour: 0, recipient, amount_units: '150000', confidence: .9, event_ids: ['event'], status: 'HELD' };
    const signed = await gateway.prepare(batch); batch.raw_transaction = signed.raw; batch.tx_hash = signed.hash;
    await gateway.submit(batch); rpc.mine(false);
    await new Promise(done => setTimeout(done, 300));
    assert.equal(await gateway.submit(batch), 'REVERTED');
  } finally { gateway?.close(); await rpc.close(); }
});
