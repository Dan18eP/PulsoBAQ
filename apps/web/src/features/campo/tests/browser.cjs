// Ejecutar con Node y Playwright instalado en una ruta temporal (ver README).
const { chromium } = require(process.env.PULSO_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');

async function main() {
  const base = process.env.PULSO_HU11_URL || 'http://127.0.0.1:5186';
  const artifacts = process.env.PULSO_HU11_ARTIFACTS;
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    let role = 'funcionario_campo', authenticated = true, failPost = false, posts = 0;
    let rows = Array.from({ length: 30 }, (_, i) => ({
      id_inmueble: `INM-TEST-${String(i + 1).padStart(2, '0')}`, direccion_aprox: `Calle de prueba ${i + 1}`,
      barrio: 'Barrio sintético', localidad: 'Prueba', id_zona: 'ZI-01', tipo_amenaza: 'inundacion',
      anio_construccion_aprox: 2026, sin_visita_tecnica: true, estado_estructural: 'Regular',
      puntaje_riesgo: 75, nivel_riesgo: 'ALTO', medida_recomendada: 'MITIGAR', posicion_priorizacion: i + 1,
    }));
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/auth/get-session') return route.fulfill({ json: authenticated ? {
        user: { id: 'hu11-test', name: 'Funcionario de prueba', email: 'test@example.invalid', emailVerified: true, role, createdAt: '2026-12-09T12:00:00Z', updatedAt: '2026-12-09T12:00:00Z' },
        session: { id: 'session-test', userId: 'hu11-test', token: 'synthetic-only', expiresAt: '2099-01-01T00:00:00Z', createdAt: '2026-12-09T12:00:00Z', updatedAt: '2026-12-09T12:00:00Z' },
      } : null });
      if (url.pathname === '/api/campo/visitas') {
        if (!authenticated || role !== 'funcionario_campo') return route.fulfill({ status: authenticated ? 403 : 401, json: {} });
        if (route.request().method() === 'GET') return route.fulfill({ json: { items: rows, total: rows.length, pendientes_2026_sin_visita: rows.length, page: 1, pageSize: 200 } });
        posts++;
        if (failPost) return route.fulfill({ status: 503, json: {} });
        const data = route.request().postDataJSON();
        assert.equal(data.estado_estructural_reportado, 'Malo');
        assert.equal(data.es_obra_nueva_2026, true);
        assert.equal(data.observaciones, 'Grieta de prueba');
        const item = rows.find(i => i.id_inmueble === data.id_inmueble);
        rows = rows.filter(i => i.id_inmueble !== data.id_inmueble);
        await new Promise(done => setTimeout(done, 200));
        return route.fulfill({ status: 201, json: { visita: { id: posts, id_inmueble: item.id_inmueble, created_at: '2026-12-10T02:00:00Z' }, inmueble_actualizado: { ...item, sin_visita_tecnica: false, estado_estructural: 'Malo', puntaje_riesgo: 88, nivel_riesgo: 'CRITICO' }, total_recalculados: 910 } });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto(`${base}/campo`);
    await page.getByRole('heading', { name: 'Cada visita cuenta' }).waitFor();
    await page.getByRole('heading', { name: 'Visitar INM-TEST-01' }).waitFor();
    assert.equal(await page.locator('ol button').count(), 30);
    assert.equal(await page.getByRole('button', { name: '3. Confirmar visita' }).isDisabled(), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (artifacts) await page.screenshot({ path: join(artifacts, 'campo-mobile.png'), fullPage: true });
    await page.getByRole('radio', { name: 'Malo' }).check();
    await page.getByLabel('2. Nota de la visita').fill('Grieta de prueba');
    await page.getByRole('button', { name: '3. Confirmar visita' }).click({ clickCount: 2 });
    await page.getByRole('heading', { name: 'Visita guardada', exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelectorAll('ol button').length === 29);
    assert.equal(posts, 1);
    await page.getByRole('button', { name: 'Ficha de la familia visitada' }).click();
    const screenSheet = page.locator('.no-print .family-sheet');
    await screenSheet.waitFor();
    assert.match(await screenSheet.innerText(), /Riesgo crítico/);
    assert.doesNotMatch(await screenSheet.innerText(), /INM-TEST|test@example|910/);
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.family-print-root').isVisible(), true);
    assert.equal(await page.getByRole('heading', { name: 'Cada visita cuenta' }).isVisible(), false);
    if (artifacts) { await page.pdf({ path: join(artifacts, 'ficha-familiar.pdf'), preferCSSPageSize: true, printBackground: false }); await page.screenshot({ path: join(artifacts, 'ficha-print.png'), fullPage: true }); }
    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: 'Continuar con la siguiente' }).click();
    await page.getByRole('radio', { name: 'Malo' }).check();
    failPost = true;
    await page.getByRole('button', { name: '3. Confirmar visita' }).click();
    await page.getByRole('alert').filter({ hasText: 'No pudimos confirmar el guardado' }).waitFor();
    assert.equal(await page.getByRole('button', { name: '3. Confirmar visita' }).isDisabled(), true);
    assert.equal(await page.locator('ol button').first().isDisabled(), true);
    assert.equal(await page.locator('ol button').count(), 29);
    await page.getByRole('button', { name: 'Actualizar cola' }).click();
    await page.getByRole('radio', { name: 'Malo' }).waitFor();
    authenticated = false;
    await page.reload();
    await page.getByRole('heading', { name: /Inicia sesión para acceder/ }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Cada visita cuenta' }).count(), 0);
    authenticated = true; role = 'gestor_riesgo';
    await page.reload();
    await page.getByRole('heading', { name: 'Acceso restringido por RBAC' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Cada visita cuenta' }).count(), 0);
    role = 'funcionario_campo';
    await page.setViewportSize({ width: 1280, height: 900 }); await page.reload();
    await page.getByRole('heading', { name: 'Visitar INM-TEST-02' }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (artifacts) await page.screenshot({ path: join(artifacts, 'campo-desktop.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('HU-11 navegador: cola 30→29, POST único, error sin falso éxito, RBAC, móvil/escritorio e impresión aprobados. API y sesión simuladas; no escribe PostgreSQL.');
    await context.close();
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
