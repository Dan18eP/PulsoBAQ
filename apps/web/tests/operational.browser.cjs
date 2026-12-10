// API/identities are mocked. PostgreSQL is verified independently by the API integration suite.
const { chromium } = require(process.env.PULSO_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
const base = process.env.PULSO_QA_URL || 'http://127.0.0.1:5173';
const out = process.env.PULSO_QA_ARTIFACTS;
async function main() {
  const server = process.env.PULSO_QA_START_SERVER === '1' ? spawn(process.execPath, [path.resolve('apps/web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', new URL(base).port, '--strictPort'], { cwd: path.resolve('apps/web'), stdio: 'ignore', windowsHide: true }) : null;
  if (server) {
    let ready = false;
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 200)); }
    if (!ready) { server.kill(); throw Error('Vite QA did not start'); }
  }
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: { latitude: 10.98, longitude: -74.8, accuracy: 10 } });
    const page = await context.newPage(), errors = [], privateRequests = [], modules = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/\/src\/features\/(campo|gestion|vigia)\/(CampoPage|GestionPage|VigiaPage)/.test(r.url())) modules.push(r.url()); });
    let role = null, feedCalls = 0, active = true, visits = 0, lastKey;
    const property = { id_inmueble: 'INM-QA', direccion_aprox: 'Dirección sintética', barrio: 'QA', localidad: 'QA', id_zona: 'ZI-01', tipo_amenaza: 'inundacion',
      anio_construccion_aprox: 2026, sin_visita_tecnica: true, estado_estructural: 'Regular', puntaje_riesgo: 75, nivel_riesgo: 'ALTO', medida_recomendada: 'MITIGAR', posicion_priorizacion: 1 };
    const incident = () => ({ id: 'opaque-public', zone_id: 'ZI-01', threat_type: 'inundacion', source: 'vigias-demo', simulation: true, message: 'SIMULACIÓN · Reporte confirmado.',
      area: { latitude: 10.98, longitude: -74.8, radius_m: 100 }, published_at: new Date(Date.now() - 60000).toISOString(), expires_at: new Date(Date.now() + 3600000).toISOString() });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (!url.pathname.startsWith('/api/')) return route.continue();
      if (url.pathname === '/api/auth/get-session') return route.fulfill({ json: role ? {
        user: { id: 'qa', name: 'QA', email: 'qa@test.invalid', role, emailVerified: true },
        session: { id: 'qa', userId: 'qa', token: 'synthetic', expiresAt: '2099-01-01T00:00:00Z' },
      } : null });
      if (/\/api\/(gestion|campo|vigia)\//.test(url.pathname)) privateRequests.push(url.pathname);
      if (url.pathname === '/api/public/open-data/analysis') return route.fulfill({ json: {
        origin: 'datos-abiertos', generated_at: new Date().toISOString(), sources: [{ dataset_id: 'open:arroyos', name: 'arroyos', status: 'verified', records: 417, source_url: 'https://miciudad.barranquilla.gov.co/test', retrieved_at: new Date().toISOString(), license: 'Verificar en fuente', note: 'Descarga, no pronóstico.' }],
        prediction: { status: 'unavailable', reason: 'Falta evaluación temporal.', requirements: [] }, explanation: 'Sin inferencia ni mezcla del sample.',
      } });
      if (url.pathname === '/api/public/incidents') { feedCalls++; return route.fulfill({ json: { status: 'ok', generated_at: new Date().toISOString(), incidents: active ? [incident()] : [], truncated: false } }); }
      if (/\/inmuebles\/INM-QA\/visitas$/.test(url.pathname)) return route.fulfill({ json: {
        dataset_id: 'sample-oficial', inmueble: { id: 'INM-QA', estado: visits ? 'Malo' : 'Regular', fecha: '2026-12-10' }, total: 2,
        items: [{ id: 2, created_at: '2026-12-10T15:00:00Z', estado_anterior: 'Regular', estado_observado: 'Malo', observaciones: 'Nota última privada', autor: 'Campo QA' },
          { id: 1, created_at: '2026-12-09T15:00:00Z', estado_anterior: 'Bueno', estado_observado: 'Regular', observaciones: 'Nota primera privada', autor: 'Campo QA' }],
      } });
      if (url.pathname === '/api/campo/visitas') {
        if (route.request().method() === 'GET') return route.fulfill({ json: { items: visits ? [] : [property], total: visits ? 0 : 1, pendientes_2026_sin_visita: visits ? 0 : 1, page: 1, pageSize: 200 } });
        const data = route.request().postDataJSON(); lastKey = data.idempotency_key; assert.match(lastKey, /^[a-f0-9-]{36}$/); visits++;
        return route.fulfill({ status: 201, json: { visita: { id: 3, id_inmueble: property.id_inmueble, created_at: new Date().toISOString() }, inmueble_actualizado: { ...property, sin_visita_tecnica: false, estado_estructural: 'Malo' }, total_recalculados: 1 } });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto(base + '/guia');
    await page.getByRole('heading', { name: 'Datos abiertos y análisis territorial' }).waitFor();
    await page.getByText('Predicción de incidentes no disponible', { exact: true }).waitFor();
    assert.equal(page.url(), base + '/guia'); assert.deepEqual(privateRequests, []); assert.deepEqual(modules, []);
    assert.equal(feedCalls, 0);
    const consent = page.getByLabel('Quiero consultar avisos de mi área');
    await consent.check();
    await page.getByLabel('Zona elegida (suscripción manual, no GPS)').selectOption('ZI-01');
    await page.getByText('SIMULACIÓN · Reporte confirmado.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('alert').filter({ hasText: 'aviso(s) nuevo(s)' }).count(), 1);
    await page.getByRole('button', { name: 'Usar ubicación actual durante 5 minutos' }).click();
    await page.getByText(/Ubicación temporal vigente/).waitFor();
    await page.getByText('SIMULACIÓN · Reporte confirmado.', { exact: true }).waitFor();
    if (out) { await fs.mkdir(out, { recursive: true }); await page.screenshot({ path: path.join(out, 'public-mobile.png'), fullPage: true }); }
    await page.clock.install(); active = false; await page.clock.runFor(31000);
    await page.getByText('SIMULACIÓN · Reporte confirmado.', { exact: true }).waitFor({ state: 'detached' });
    assert.equal(await page.getByText('SIMULACIÓN · Reporte confirmado.', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Retirar autorización y borrar mi selección' }).click();
    const count = feedCalls; await page.clock.runFor(31000); assert.equal(feedCalls, count);
    assert.equal(await page.getByLabel('Zona elegida (suscripción manual, no GPS)').count(), 0);
    await page.clock.resume();
    await page.goto(base + '/campo');
    await page.waitForURL('**/login');
    assert.deepEqual(modules, []);
    role = 'funcionario_campo'; await page.goto(base + '/campo');
    await page.getByRole('heading', { name: 'Visitar INM-QA', exact: true }).waitFor();
    const history = page.getByRole('region', { name: 'Historial privado de visitas' });
    await history.getByText('Nota última privada').waitFor(); await history.getByText('Nota primera privada').waitFor();
    await page.locator('label').filter({ has: page.getByRole('radio', { name: 'Malo', exact: true }) }).click();
    assert.equal(await page.getByRole('radio', { name: 'Malo', exact: true }).isChecked(), true);
    await page.getByRole('button', { name: '3. Confirmar visita' }).click({ clickCount: 2 });
    await page.getByRole('heading', { name: 'Visita guardada', exact: true }).waitFor(); assert.equal(visits, 1);
    await history.getByText('Estado vigente:', { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (out) await page.screenshot({ path: path.join(out, 'campo-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (out) await page.screenshot({ path: path.join(out, 'campo-desktop.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('PASS Chrome: public route/privacy, source panel, opt-in, manual zone, GPS, resolution, revocation, private history, single keyed POST, mobile/desktop. All API calls mocked.');
    await context.close();
  } finally { await browser.close(); server?.kill(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
