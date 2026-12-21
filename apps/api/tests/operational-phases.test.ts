import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { analyzeOpenData } from '../src/application/open-data/analysis.js';
import { parsePublication, projectIncident } from '../src/application/incidents/publication.js';
import { proximity, validIncident } from '../../web/src/features/consulta/proximity.js';
import { resumenPlanZona } from '../src/infrastructure/ai/tools.js';
import { validateGestionBriefFidelity } from '../src/interfaces/routes/assistant.js';

const now = new Date('2026-12-10T15:00:00Z');
const row = { id: 'public-opaque', zoneId: 'ZI-01', threatType: 'inundacion', environment: 'demo', status: 'confirmed',
  area: { latitude: 10.98, longitude: -74.8, radius_m: 100 }, publishedAt: now,
  expiresAt: new Date(now.getTime() + 3600000), resolvedAt: null };

test('publication validates explicit area and bounded TTL; never publishes pending, expired or resolved reports', () => {
  for (const area of [null, {}, { ...row.area, radius_m: 0 }, { ...row.area, latitude: 91 }, { ...row.area, radius_m: Infinity }]) {
    assert.throws(() => parsePublication({ area, expires_at: row.expiresAt.toISOString() }, now));
  }
  for (const expires_at of ['invalid', now.toISOString(), new Date(now.getTime() + 86400001).toISOString()]) {
    assert.throws(() => parsePublication({ area: row.area, expires_at }, now));
  }
  for (const patch of [{ status: 'pending' }, { status: 'dismissed' }, { resolvedAt: now }, { expiresAt: now }, { publishedAt: row.expiresAt }, { environment: 'unknown' }]) {
    assert.equal(projectIncident({ ...row, ...patch }, now), null);
  }
  const output = projectIncident({ ...row, description: 'private note', ownerId: 'private owner', latitude: 1 } as typeof row, now)!;
  assert.equal(output.simulation, true);
  assert.match(output.message, /SIMULACIÓN/);
  assert.deepEqual(Object.keys(output).sort(), ['id', 'zone_id', 'threat_type', 'source', 'simulation', 'message', 'area', 'published_at', 'expires_at'].sort());
  assert.ok(!JSON.stringify(output).includes('private'));
});

test('proximity accounts for accuracy, stale/future fixes, expiry and geographic distance', () => {
  const incident = projectIncident(row, now)!;
  const point = { ...row.area, accuracy: 10, timestamp: now.getTime() };
  assert.equal(validIncident(incident, now.getTime()), true);
  assert.equal(proximity(incident, point, now.getTime()), 'inside');
  assert.equal(proximity(incident, { ...point, latitude: 11 }, now.getTime()), 'outside');
  assert.equal(proximity(incident, { ...point, accuracy: 200 }, now.getTime()), 'uncertain');
  assert.equal(proximity(incident, { ...point, timestamp: now.getTime() - 300001 }, now.getTime()), 'uncertain');
  assert.equal(proximity(incident, { ...point, timestamp: now.getTime() + 6000 }, now.getTime()), 'uncertain');
  assert.equal(proximity(incident, point, row.expiresAt.getTime()), 'uncertain');
  assert.equal(validIncident({ ...incident, simulation: false }, now.getTime()), false);
});

test('open-data analysis verifies bytes/counts, labels freshness and never infers an incident probability', async () => {
  const raw = JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: null }] });
  const manifest = { fuentes: { arroyos: { estado: 'ok', archivo: 'arroyos.geojson', registros: 1, cita_url: 'https://miciudad.barranquilla.gov.co/test' } } };
  const meta = { sha256: createHash('sha256').update(raw).digest('hex'), registros: 1, descargado_utc: now.toISOString() };
  const files: Record<string, string> = { 'manifest.json': JSON.stringify(manifest), 'arroyos.geojson': raw, 'arroyos.metadata.json': JSON.stringify(meta) };
  const read = async (name: string) => { assert.ok(!name.includes('..')); if (!(name in files)) throw Error('missing'); return files[name]; };
  const report = await analyzeOpenData(read, now);
  assert.equal(report.sources[0].status, 'verified');
  assert.equal(report.sources[1].status, 'unavailable');
  assert.equal(report.prediction.probability, null);
  assert.equal(report.prediction.model, null);
  assert.equal(report.sample.excluded_from_analysis, true);
  assert.equal((await analyzeOpenData(read, new Date(now.getTime() + 8 * 86400000))).sources[0].status, 'stale');
  files['arroyos.geojson'] += ' ';
  assert.equal((await analyzeOpenData(read, now)).sources[0].status, 'unavailable');
  files['arroyos.geojson'] = raw;
  manifest.fuentes.arroyos.archivo = '../../private'; files['manifest.json'] = JSON.stringify(manifest);
  assert.equal((await analyzeOpenData(read, now)).sources[0].status, 'unavailable');
});

test('assistant preserves suppression: missing vulnerable populations cannot become zero', async () => {
  // Only supplied fields are accessed; the provider represents a privacy-suppressed plan.
  const items = await resumenPlanZona(null, async () => ({ zones: [{ id_zona: 'ZI-01', personas_vulnerables_critico_antes: null, personas_vulnerables_critico_despues: null }] as never }));
  assert.equal(items[0].personas_vulnerables_critico_despues, null);
  assert.equal('menores_5_critico_despues' in items[0], false);
  assert.equal(validateGestionBriefFidelity('Quedan 0 personas vulnerables.', items).valid, false);
});
