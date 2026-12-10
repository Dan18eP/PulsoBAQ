'use strict'
const fs = require('node:fs')
const path = require('node:path')
const Holesail = require('holesail')

function tunnelOptions(mode, port, host, key) {
  if (!['share', 'connect'].includes(mode)) throw new Error('Modo inválido')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Puerto inválido')
  if (!['127.0.0.1', 'localhost', '0.0.0.0'].includes(host)) throw new Error('Host inválido')
  if (mode === 'share' && host === '0.0.0.0') throw new Error('El destino del túnel debe ser loopback')
  if (mode === 'connect' && !/^hs:\/\/s000[a-f0-9]{64}$/.test(key || '')) throw new Error('Clave Holesail segura requerida')
  return { server: mode === 'share', client: mode === 'connect', secure: true, port, host, ...(key ? { key } : {}), log: false }
}

async function main() {
  const [mode, ...args] = process.argv.slice(2)
  const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1] }
  const port = Number(option('--port', mode === 'share' ? '5173' : '8989'))
  const host = option('--host', '127.0.0.1')
  const file = path.resolve(option('--key-file', path.join(__dirname, '.state', 'tunnel.json')))
  const key = mode === 'connect' ? JSON.parse(fs.readFileSync(file, 'utf8')).url : undefined
  const tunnel = new Holesail(tunnelOptions(mode, port, host, key))
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await tunnel.close(); process.exit(0) })
  await tunnel.ready()
  if (mode === 'share') {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ url: tunnel.info.url }) + '\n', { mode: 0o600 })
    console.log('Túnel privado activo. Capacidad de conexión guardada en el archivo indicado; compártela solo con el equipo.')
  } else console.log(`Cliente listo en http://${host === '0.0.0.0' ? '<IP-LAN-del-equipo>' : host}:${port}`)
}
if (require.main === module) main().catch(() => { console.error('No se pudo iniciar Holesail: revisa modo, puerto, conectividad y archivo de conexión.'); process.exit(1) })
module.exports = { tunnelOptions }
