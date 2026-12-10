'use strict'
const { EventEmitter } = require('node:events')
const path = require('node:path')
const fs = require('node:fs')
const { randomBytes } = require('node:crypto')
const PearRuntime = require('pear-runtime')
const { framer, snapshot, validateSnapshot } = require('./protocol.cjs')

function createPeer(config) {
  const events = new EventEmitter()
  const ipc = PearRuntime.run(path.join(__dirname, 'worker.cjs'), [])
  events.latest = null
  events.peers = 0
  ipc.on('data', framer(message => {
    if (message.type === 'snapshot' && validateSnapshot(message.value)) events.latest = message.value
    if (message.type === 'peers') events.peers = message.count
    events.emit(message.type, message)
  }))
  // Diagnósticos cerrados: nunca imprimir configuración o mensajes crudos de pares.
  ipc.on('error', () => events.emit('worker_error'))
  events.publish = rows => ipc.write(JSON.stringify({ type: 'publish', value: snapshot(rows) }) + '\n')
  events.read = () => events.latest && validateSnapshot(events.latest) ? events.latest : null
  events.close = () => new Promise(resolve => {
    const timer = setTimeout(() => { ipc.destroy(); resolve() }, 5000)
    events.once('stopped', () => { clearTimeout(timer); ipc.destroy(); resolve() })
    ipc.write(JSON.stringify({ type: 'stop' }) + '\n')
  })
  ipc.write(JSON.stringify({ type: 'configure', config }) + '\n')
  return events
}

async function pollPublicAlerts(peer, url, fetcher = fetch) {
  const endpoint = new URL(url)
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.pathname !== '/api/public/alerts' || endpoint.search) throw new Error('URL pública inválida')
  const response = await fetcher(endpoint, { signal: AbortSignal.timeout(5000), redirect: 'error' })
  if (!response.ok) throw new Error('Fuente pública no disponible')
  const text = await response.text()
  if (text.length > 100000) throw new Error('Respuesta excesiva')
  const body = JSON.parse(text)
  if (!Array.isArray(body.alertas_activas) || body.alertas_activas.length > 128) throw new Error('Respuesta inválida')
  peer.publish(body.alertas_activas)
}

async function main() {
  const topic = process.env.PULSO_P2P_TOPIC
  const allowKeys = (process.env.PULSO_P2P_ALLOW_KEYS || '').split(',').filter(Boolean)
  if (!/^[a-f0-9]{64}$/.test(topic || '') || !allowKeys.length) throw new Error('Configura PULSO_P2P_TOPIC (64 hex) y PULSO_P2P_ALLOW_KEYS (claves públicas)')
  const identityFile = path.join(__dirname, '.state', 'identity.json')
  const seed = process.env.PULSO_P2P_SEED || (fs.existsSync(identityFile) ? JSON.parse(fs.readFileSync(identityFile, 'utf8')).seed : randomBytes(32).toString('hex'))
  const peer = createPeer({ topic, seed, allowKeys })
  peer.on('ready', value => console.log(JSON.stringify(value)))
  peer.on('peers', value => console.log(JSON.stringify(value)))
  peer.on('configuration_error', async () => { console.error('Configuración del worker rechazada.'); await peer.close(); process.exit(1) })
  peer.on('snapshot', value => console.log(JSON.stringify({ type: 'critical_alerts', count: value.value.alerts.length })))
  const url = process.env.PULSO_P2P_SOURCE_URL
  let busy = false
  const poll = async () => {
    if (!url || busy) return
    busy = true
    try { await pollPublicAlerts(peer, url) } catch { console.log('Fuente no disponible; el núcleo sigue independiente.') }
    finally { busy = false }
  }
  const timer = setInterval(poll, 30000)
  await poll()
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { clearInterval(timer); await peer.close(); process.exit(0) })
}
if (require.main === module) main().catch(() => { console.error('Configuración P2P inválida; revisa la guía HU-16.'); process.exit(1) })
module.exports = { createPeer, pollPublicAlerts }
