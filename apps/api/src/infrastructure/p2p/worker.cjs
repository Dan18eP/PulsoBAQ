'use strict'
const Hyperswarm = require('hyperswarm')
const b4a = require('b4a')
const { framer, validateSnapshot } = require('./protocol.cjs')
const ipc = Bare.IPC
const emit = value => ipc.write(JSON.stringify(value) + '\n')
let swarm, latest = null, closing = false
const sockets = new Set()
const allowed = new Set()

function accept(value, source) {
  if (!validateSnapshot(value)) return
  if (latest && value.issued_at <= latest.issued_at) return
  latest = value
  emit({ type: 'snapshot', value })
  for (const socket of sockets) if (socket !== source) socket.write(JSON.stringify(value) + '\n')
}

async function configure(config) {
  if (swarm) return
  if (!/^[a-f0-9]{64}$/.test(config.topic) || !/^[a-f0-9]{64}$/.test(config.seed)) throw new Error('config')
  if (!Array.isArray(config.allowKeys) || !config.allowKeys.length || config.allowKeys.some(k => !/^[a-f0-9]{64}$/.test(k))) throw new Error('allowlist')
  config.allowKeys.forEach(k => allowed.add(k))
  const options = { seed: b4a.from(config.seed, 'hex'), maxPeers: 16 }
  if (config.bootstrap) options.bootstrap = config.bootstrap
  swarm = new Hyperswarm(options)
  swarm.on('error', () => emit({ type: 'network_error' }))
  swarm.on('connection', socket => {
    if (!allowed.has(b4a.toString(socket.remotePublicKey, 'hex'))) { socket.destroy(); return }
    sockets.add(socket)
    emit({ type: 'peers', count: sockets.size })
    let messages = 0, windowStart = Date.now()
    socket.on('data', framer(value => {
      if (Date.now() - windowStart > 60000) { messages = 0; windowStart = Date.now() }
      if (++messages > 120) { socket.destroy(); return }
      accept(value, socket)
    }, () => socket.destroy()))
    socket.on('error', () => {})
    socket.on('close', () => { sockets.delete(socket); emit({ type: 'peers', count: sockets.size }) })
    if (latest && validateSnapshot(latest)) socket.write(JSON.stringify(latest) + '\n')
  })
  swarm.join(b4a.from(config.topic, 'hex'), { server: true, client: true })
  for (const key of allowed) swarm.joinPeer(b4a.from(key, 'hex'))
  emit({ type: 'ready', publicKey: b4a.toString(swarm.keyPair.publicKey, 'hex'), runtime: 'Bare/PearRuntime' })
}

ipc.on('data', framer(message => {
  if (message.type === 'configure') configure(message.config).catch(() => emit({ type: 'configuration_error' }))
  if (message.type === 'publish') accept(message.value, null)
  if (message.type === 'stop' && !closing) {
    closing = true
    Promise.resolve(swarm && swarm.destroy()).finally(() => { emit({ type: 'stopped' }); Bare.exit(0) })
  }
}))
ipc.on('error', () => { if (swarm) swarm.destroy() })
