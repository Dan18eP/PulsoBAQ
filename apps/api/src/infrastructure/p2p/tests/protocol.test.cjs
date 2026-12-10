'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { projectAlert, snapshot, validateSnapshot, framer, TTL } = require('../protocol.cjs')
const { tunnelOptions } = require('../tunnel.cjs')
const { pollPublicAlerts } = require('../peer.cjs')
const alert = { id_alerta: 'RAIN-1', id_zona: 'ZI-01', severidad: 'ALERTA_ROJA', fecha_hora: '2026-12-09 14:00', lluvia_mm: 40, umbral_lluvia_mm_h: 25 }

test('proyecta solo alertas críticas y descarta campos privados', () => {
  assert.deepEqual(projectAlert({ ...alert, telefono: 'private', hogares: [] }), alert)
  assert.equal(projectAlert({ ...alert, severidad: 'ALERTA_NARANJA' }), null)
  assert.equal(projectAlert({ ...alert, id_zona: 'arbitraria' }), null)
  assert.equal(projectAlert({ ...alert, lluvia_mm: NaN }), null)
  assert.equal(projectAlert({ ...alert, fecha_hora: alert.fecha_hora + ' private@example.com' }), null)
  assert.equal(projectAlert({ ...alert, id_alerta: 'HOG-00001' }), null)
})
test('rechaza mensajes caducados, duplicados y propiedades adicionales', () => {
  const now = Date.now(), value = snapshot([alert], now)
  assert.ok(validateSnapshot(value, now))
  assert.equal(validateSnapshot(value, now + TTL), null)
  assert.equal(validateSnapshot({ ...value, extra: 'private' }, now), null)
  assert.equal(validateSnapshot({ ...value, alerts: [alert, alert] }, now), null)
  assert.equal(validateSnapshot({ ...value, alerts: [{ ...alert, telefono: 'x' }] }, now), null)
})
test('framing fragmentado, inválido y excesivo', () => {
  const seen = []; let invalid = 0
  const feed = framer(v => seen.push(v), () => invalid++)
  feed('{"a":'); feed('1}\n{"b":2}\n'); feed('not-json\n'); feed('x'.repeat(33000))
  assert.deepEqual(seen, [{ a: 1 }, { b: 2 }]); assert.equal(invalid, 2)
})
test('Holesail exige modo privado, puerto válido y destino loopback', () => {
  assert.equal(tunnelOptions('share', 5173, '127.0.0.1').secure, true)
  assert.throws(() => tunnelOptions('share', 5432, '0.0.0.0'))
  assert.throws(() => tunnelOptions('connect', 8989, '127.0.0.1', 'bad'))
  assert.equal(tunnelOptions('connect', 8989, '0.0.0.0', 'hs://s000'+'a'.repeat(64)).client, true)
})
test('poll HU07 consume solo endpoint público y propaga fallo sin tocar backend', async () => {
  const published = []
  await pollPublicAlerts({ publish: rows => published.push(rows) }, 'http://127.0.0.1:3001/api/public/alerts', async () => new Response(JSON.stringify({ alertas_activas: [alert] })))
  assert.deepEqual(published, [[alert]])
  await assert.rejects(pollPublicAlerts({}, 'http://127.0.0.1:3001/api/gestion/inmuebles'))
  await assert.rejects(pollPublicAlerts({}, 'http://127.0.0.1:3001/api/public/alerts', async () => new Response('', { status: 503 })))
})
module.exports = { alert }
