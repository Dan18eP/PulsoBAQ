'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const net = require('node:net')
const Holesail = require('holesail')
const { tunnelOptions } = require('../tunnel.cjs')

test('Holesail transporta web y /api del mismo origen (fixture sin datos privados)', {
  skip: process.env.PULSO_TEST_PUBLIC_DHT !== '1', timeout: 60000
}, async () => {
  const app = http.createServer((req, res) => {
    res.setHeader('Content-Type', req.url.startsWith('/api/') ? 'application/json' : 'text/html')
    res.end(req.url.startsWith('/api/') ? '{"ok":true}' : '<h1>HU16 fixture</h1>')
  })
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve))
  const probe = net.createServer()
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve))
  const clientPort = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  let server, client
  const bounded = promise => Promise.race([promise, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('DHT no disponible')), 20000); timer.unref() })])
  try {
    server = new Holesail(tunnelOptions('share', app.address().port, '127.0.0.1'))
    await bounded(server.ready())
    client = new Holesail(tunnelOptions('connect', clientPort, '127.0.0.1', server.info.url))
    await bounded(client.ready())
    const web = await fetch(`http://127.0.0.1:${clientPort}/campo`, { signal: AbortSignal.timeout(10000) })
    assert.match(await web.text(), /HU16 fixture/)
    const api = await fetch(`http://127.0.0.1:${clientPort}/api/health`, { signal: AbortSignal.timeout(10000) })
    assert.deepEqual(await api.json(), { ok: true })
  } finally {
    if (client) await client.close()
    if (server) await server.close()
    await new Promise(resolve => app.close(resolve))
  }
})
