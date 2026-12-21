'use strict'

// Compartido por Node y Bare: ningún import del backend ni de PostgreSQL.
const MAX_FRAME = 32768
const MAX_ALERTS = 128
const TTL = 180000
const FIELDS = ['id_alerta', 'id_zona', 'severidad', 'fecha_hora', 'lluvia_mm', 'umbral_lluvia_mm_h']

function projectAlert(row) {
  if (!row || row.severidad !== 'ALERTA_ROJA') return null
  if (!/^(ZI-0[1-7]|ZD-0[1-5]|ZF-0[12])$/.test(row.id_zona)) return null
  if (typeof row.id_alerta !== 'string' || !/^[A-Za-z0-9:_ .-]{1,150}$/.test(row.id_alerta)) return null
  if (/(?:INM|HOG)-|\d{7,}/.test(row.id_alerta)) return null
  if (typeof row.fecha_hora !== 'string' || !/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(row.fecha_hora)) return null
  if (![row.lluvia_mm, row.umbral_lluvia_mm_h].every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 2000)) return null
  if (row.umbral_lluvia_mm_h <= 0 || row.lluvia_mm <= row.umbral_lluvia_mm_h) return null
  return Object.fromEntries(FIELDS.map(key => [key, row[key]]))
}

function snapshot(rows, now = Date.now()) {
  return { version: 1, issued_at: now, expires_at: now + TTL,
    alerts: rows.slice(0, MAX_ALERTS).map(projectAlert).filter(Boolean) }
}

function validateSnapshot(value, now = Date.now()) {
  if (!value || Object.keys(value).sort().join() !== ['alerts', 'expires_at', 'issued_at', 'version'].sort().join()) return null
  if (value.version !== 1 || !Number.isSafeInteger(value.issued_at) || !Number.isSafeInteger(value.expires_at)) return null
  if (value.issued_at > now + 30000 || value.expires_at <= now || value.expires_at - value.issued_at !== TTL) return null
  if (!Array.isArray(value.alerts) || value.alerts.length > MAX_ALERTS) return null
  const ids = new Set()
  for (const row of value.alerts) {
    if (!row || Object.keys(row).sort().join() !== [...FIELDS].sort().join() || !projectAlert(row) || ids.has(row.id_alerta)) return null
    ids.add(row.id_alerta)
  }
  return value
}

function framer(onMessage, onInvalid = () => {}) {
  let pending = ''
  return chunk => {
    pending += chunk.toString()
    if (pending.length > MAX_FRAME) { pending = ''; onInvalid(); return }
    let index
    while ((index = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, index); pending = pending.slice(index + 1)
      try { onMessage(JSON.parse(line)) } catch { onInvalid() }
    }
  }
}

module.exports = { MAX_FRAME, MAX_ALERTS, TTL, projectAlert, snapshot, validateSnapshot, framer }
