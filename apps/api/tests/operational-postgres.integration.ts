import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { auth } from '../src/infrastructure/auth/auth.js';
import { createApp } from '../src/app.js';
import { db, pool } from '../src/infrastructure/db/index.js';
import { user, zonasAmenaza, inmuebles, publicIncidents } from '../src/infrastructure/db/schema.js';

const url = new URL(process.env.DATABASE_URL ?? 'http://invalid');
assert.equal(url.pathname, '/operational_qa', 'Solo base desechable');
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
assert.equal(process.env.VIGIA_ENVIRONMENT, 'demo');
const app = createApp(), origin = 'http://localhost:5173';
const call = (method: string, path: string, data?: unknown, cookie?: string) => app.request(origin + path, {
  method, headers: { origin, ...(cookie ? { cookie } : {}), ...(data !== undefined ? { 'content-type': 'application/json' } : {}) },
  body: data !== undefined ? JSON.stringify(data) : undefined,
});
async function identity(role: string) {
  const email = randomUUID() + '@test.invalid', password = 'isolated-operational-test-only';
  await auth.api.signUpEmail({ body: { email, password, name: 'QA ' + role } });
  await db.update(user).set({ role }).where(eq(user.email, email));
  const res = await call('POST', '/api/auth/sign-in/email', { email, password });
  assert.equal(res.status, 200);
  return res.headers.getSetCookie()[0].split(';')[0];
}

try {
  const migration = await readFile(new URL('../migrations/operational-phases.sql', import.meta.url), 'utf8');
  await pool.query(migration); await pool.query(migration);
  // This exact loopback database name was asserted above; never run on an operational database.
  await pool.query('TRUNCATE "user", zonas_amenaza RESTART IDENTITY CASCADE');
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conname='public_incidents_validity' AND conrelid='public_incidents'::regclass")).rows[0].n, 1);
  const manager = await identity('gestor_riesgo'), field = await identity('funcionario_campo');
  const owner = await identity('colaborador_vigia'), other = await identity('colaborador_vigia');
  const zoneId = 'QA-' + randomUUID(), propertyId = 'INM-QA-' + randomUUID();
  await db.insert(zonasAmenaza).values({ idZona: zoneId, nombreZona: 'QA sintética', tipoAmenaza: 'inundacion', localidad: 'QA' });
  await db.insert(inmuebles).values({ idInmueble: propertyId, direccionAprox: 'privada QA', barrio: 'QA', localidad: 'QA',
    latitud: 10.98, longitud: -74.8, idZona: zoneId, tipoAmenaza: 'inundacion', nivelAmenaza: 'alta', uso: 'Residencial',
    tipoOcupacion: 'Formal', materialPredominante: 'Mampostería', estadoEstructural: 'Malo', sinVisitaTecnica: true, anioConstruccionAprox: 2026 });
  const history = `/api/campo/inmuebles/${propertyId}/visitas`;
  assert.equal((await call('GET', history)).status, 401);
  assert.equal((await call('GET', history, undefined, owner)).status, 403);
  assert.equal((await call('GET', history, undefined, manager)).status, 403);
  assert.equal((await call('GET', history + '?pageSize=51', undefined, field)).status, 400);
  assert.equal((await call('POST', '/api/campo/visitas', null, field)).status, 400);
  const payload = { id_inmueble: propertyId, estado_estructural_reportado: 'Regular', observaciones: 'Nota privada primera', idempotency_key: randomUUID() };
  const repeated = await Promise.all([call('POST', '/api/campo/visitas', payload, field), call('POST', '/api/campo/visitas', payload, field)]);
  assert.deepEqual(repeated.map(r => r.status).sort(), [200, 201]);
  assert.equal((await call('POST', '/api/campo/visitas', { ...payload, estado_estructural_reportado: 'Bueno' }, field)).status, 409);
  assert.equal((await call('POST', '/api/campo/visitas', { ...payload, idempotency_key: randomUUID(), estado_estructural_reportado: 'Bueno', observaciones: 'Nota privada última' }, field)).status, 201);
  const result = await call('GET', history + '?pageSize=1', undefined, field);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const visits = await result.json();
  assert.equal(visits.total, 2); assert.equal(visits.items.length, 1);
  assert.equal(visits.items[0].estado_anterior, 'Regular'); assert.equal(visits.items[0].estado_observado, 'Bueno');
  assert.equal(visits.inmueble.estado, 'Bueno');
  const second = await (await call('GET', history + '?page=2&pageSize=1', undefined, field)).json();
  assert.equal(second.items[0].estado_anterior, 'Malo');
  const managementHistory = `/api/gestion/inmuebles/${propertyId}/visitas`;
  assert.equal((await call('GET', managementHistory, undefined, manager)).status, 200);
  assert.equal((await call('GET', managementHistory, undefined, field)).status, 403);
  const [current] = await db.select().from(inmuebles).where(eq(inmuebles.idInmueble, propertyId));
  assert.equal(current.sinVisitaTecnica, false); assert.ok(current.fechaUltimaVisita);
  assert.ok(current.puntajeRiesgo >= 0 && current.posicionPriorizacion > 0);

  // A database error after the history insert must roll back both the visit and property/risk.
  await pool.query(`CREATE FUNCTION qa_reject_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'controlled QA failure'; END $$;
    CREATE TRIGGER qa_fail_update BEFORE UPDATE ON inmuebles FOR EACH ROW EXECUTE FUNCTION qa_reject_update();`);
  assert.equal((await call('POST', '/api/campo/visitas', { ...payload, idempotency_key: randomUUID() }, field)).status, 503);
  await pool.query('DROP TRIGGER qa_fail_update ON inmuebles; DROP FUNCTION qa_reject_update();');
  assert.equal((await (await call('GET', history, undefined, field)).json()).total, 2);
  assert.equal((await db.select().from(inmuebles).where(eq(inmuebles.idInmueble, propertyId)))[0].estadoEstructural, 'Bueno');

  const before = await (await call('GET', '/api/gestion/export/prioritization.csv', undefined, manager)).text();
  const analysis = await (await call('GET', '/api/public/open-data/analysis')).json();
  assert.equal(analysis.prediction.status, 'unavailable');
  assert.equal(analysis.sources.filter((s: { status: string }) => s.status !== 'unavailable').length, 6);
  assert.equal(await (await call('GET', '/api/gestion/export/prioritization.csv', undefined, manager)).text(), before);
  const summary = JSON.stringify(await (await call('GET', '/api/public/summary')).json());
  assert.ok(!summary.includes(propertyId)); assert.ok(!summary.includes('privada QA'));

  const eventId = randomUUID(), report = { eventId, version: 1, zoneId, threatType: 'inundacion', description: 'privada reportante' };
  assert.equal((await call('POST', '/api/vigia/reportes', report, owner)).status, 201);
  assert.equal((await call('POST', '/api/vigia/reportes', report, owner)).status, 200);
  assert.equal((await call('POST', '/api/vigia/reportes', report, other)).status, 409);
  const dashboard = await (await call('GET', '/api/vigia/dashboard', undefined, other)).json();
  assert.ok(!dashboard.reports.some((r: { id: string }) => r.id === eventId));
  const publication = `/api/gestion/vigias/reportes/${eventId}/alerta-publica`;
  const publish = { area: { latitude: 10.98, longitude: -74.8, radius_m: 100 }, expires_at: new Date(Date.now() + 3600000).toISOString() };
  assert.equal((await call('POST', publication, publish, owner)).status, 403);
  assert.equal((await call('POST', publication, publish, manager)).status, 409);
  assert.equal((await (await call('GET', '/api/public/incidents')).json()).incidents.length, 0);
  assert.equal((await call('PATCH', `/api/gestion/vigias/reportes/${eventId}`, { status: 'confirmed' }, manager)).status, 200);
  const sent = await Promise.all([call('POST', publication, publish, manager), call('POST', publication, publish, manager)]);
  assert.deepEqual(sent.map(r => r.status).sort(), [200, 201]);
  assert.equal((await call('POST', publication, { ...publish, area: { ...publish.area, radius_m: 200 } }, manager)).status, 409);
  const feed = await (await call('GET', '/api/public/incidents')).json();
  assert.equal(feed.incidents.length, 1); assert.equal(feed.incidents[0].simulation, true);
  for (const privateText of [eventId, 'privada reportante', 'ownerId', 'description', 'sensorHash', 'latitudeCampo']) assert.ok(!JSON.stringify(feed).includes(privateText));
  const active = await (await call('GET', publication, undefined, manager)).json();
  assert.equal(active.publication.active, true);
  assert.equal((await call('PATCH', publication, { action: 'resolve' }, manager)).status, 200);
  assert.equal((await call('PATCH', publication, { action: 'resolve' }, manager)).status, 200);
  assert.ok((await db.select().from(publicIncidents))[0].resolvedBy);
  assert.equal((await (await call('GET', '/api/public/incidents')).json()).incidents.length, 0);
  assert.equal((await call('POST', publication, publish, manager)).status, 409);
  // Even an unresolved publication disappears at its expiration.
  await db.update(publicIncidents).set({ resolvedAt: null, publishedAt: new Date(Date.now() - 7200000), expiresAt: new Date(Date.now() - 3600000) });
  assert.equal((await (await call('GET', '/api/public/incidents')).json()).incidents.length, 0);
  console.log('PASS PostgreSQL: migration x2, 4 roles, concurrent replay, private history, rollback, unchanged CSV, six sources, report → review → publication → resolution/expiry. No external sends.');
} finally { await pool.end(); }
