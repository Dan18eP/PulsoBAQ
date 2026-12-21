'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')
const DHT = require('hyperdht')
const createTestnet = require('hyperdht/testnet')
const { createPeer } = require('../peer.cjs')
const alert = { id_alerta: 'TEST-LOCAL', id_zona: 'ZI-01', severidad: 'ALERTA_ROJA', fecha_hora: '2026-12-09 14:00', lluvia_mm: 40, umbral_lluvia_mm_h: 25 }
const wait = (events, name) => Promise.race([once(events, name), new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Timeout '+name)), 20000); timer.unref() })])

test('dos workers Pear/Bare replican alertas por Hyperswarm con DHT local', { timeout: 35000 }, async () => {
  const network = await createTestnet(3)
  const aSeed = randomBytes(32), bSeed = randomBytes(32), topic = randomBytes(32).toString('hex')
  const aKey = DHT.keyPair(aSeed).publicKey.toString('hex'), bKey = DHT.keyPair(bSeed).publicKey.toString('hex')
  let a, b
  try {
    a = createPeer({ seed: aSeed.toString('hex'), topic, bootstrap: network.bootstrap, allowKeys: [bKey] })
    b = createPeer({ seed: bSeed.toString('hex'), topic, bootstrap: network.bootstrap, allowKeys: [aKey] })
    await Promise.all([wait(a, 'ready'), wait(b, 'ready')])
    const received = wait(b, 'snapshot')
    a.publish([{ ...alert, telefono: 'NO-TRANSMITIR' }])
    await received
    assert.deepEqual(b.read().alerts, [alert])
    await b.close(); b = null
    // El publicador sigue funcionando cuando ya no existe ningún consumidor.
    const deadline = Date.now() + 5000
    while (a.peers !== 0 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20))
    assert.equal(a.peers, 0)
    a.publish([])
    await wait(a, 'snapshot')
    assert.deepEqual(a.read().alerts, [])
  } finally {
    if (a) await a.close()
    if (b) await b.close()
    await network.destroy()
  }
})
