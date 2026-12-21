// Run against a temporary Vite process. Authentication/APIs are mocked; no personal credentials.
const { chromium } = require(process.env.PULSO_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { resolve, join } = require('node:path');
const { mkdir } = require('node:fs/promises');
const base = 'http://127.0.0.1:5190';
const out = process.env.PULSI_ARTIFACTS;

async function main() {
  const server = spawn(process.execPath, [resolve('apps/web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5190', '--strictPort'], { cwd: resolve('apps/web'), stdio: 'ignore', windowsHide: true });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 200)); }
    assert.ok(ready, 'Vite QA ready');
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server'] });
    if (out) await mkdir(out, { recursive: true });
    const errors = [];
    async function fixture(reduced = false) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const page = await context.newPage(); page.setDefaultTimeout(12000);
      page.on('pageerror', e => errors.push(e.message));
      let authenticated = false, failLogin = true, failGif = false, gifRequests = 0;
      const user = { id: 'pulsi-qa', name: 'QA', email: 'pulsi@test.invalid', role: 'funcionario_campo', emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      await page.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== base) return route.abort();
        if (request.resourceType() === 'image' && url.pathname.endsWith('.gif')) {
          gifRequests++; if (failGif) return route.fulfill({ status: 503, body: '' });
        }
        if (!url.pathname.startsWith('/api/')) return route.continue();
        if (url.pathname === '/api/auth/get-session') return route.fulfill({ json: authenticated ? { user,
          session: { id: 'qa-session', userId: user.id, token: 'synthetic-qa-only', expiresAt: '2099-01-01T00:00:00Z', createdAt: user.createdAt, updatedAt: user.updatedAt },
        } : null });
        if (url.pathname === '/api/auth/sign-in/email') {
          if (failLogin) return route.fulfill({ status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' } });
          authenticated = true;
          return route.fulfill({ json: { token: 'synthetic-qa-only', user } });
        }
        if (url.pathname === '/api/health') return route.fulfill({ json: { ok: true, db: 'connected' } });
        if (url.pathname === '/api/campo/visitas') return route.fulfill({ json: { items: [], total: 0, pendientes_2026_sin_visita: 0, page: 1, pageSize: 200 } });
        if (url.pathname === '/api/campo/vigias') return route.fulfill({ json: { items: [] } });
        if (url.pathname === '/api/public/alerts') return route.fulfill({ json: { alertas_activas: [] } });
        return route.fulfill({ status: 404, json: {} });
      });
      return { context, page, count: () => gifRequests, succeed: () => { failLogin = false; }, breakGif: () => { failGif = true; } };
    }
    const f = await fixture(), { page } = f;
    await page.goto(base + '/login');
    await page.getByLabel('Correo electrónico').fill('pulsi@test.invalid');
    await page.getByLabel('Contraseña', { exact: true }).fill('synthetic-test-password');
    assert.equal(f.count(), 0, 'No GIF loaded before an interaction');
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos' }).waitFor();
    assert.equal(await page.getByRole('complementary', { name: 'Bienvenida de Pulsi' }).count(), 0);
    f.succeed();
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await page.waitForURL('**/campo');
    await page.locator('[data-pulsi-greeting="welcome"][data-pulsi-state="animated"]').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.closest('[aria-label="Bienvenida de Pulsi"]') !== null), false, 'Welcome never steals focus');
    if (out) { await page.waitForTimeout(1600); await page.screenshot({ path: join(out, 'pulsi-welcome-mobile.png') }); }
    await page.locator('[data-pulsi-greeting="welcome"][data-pulsi-state="still"]').waitFor();
    await page.getByRole('button', { name: 'Cerrar bienvenida de Pulsi' }).click();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.equal(await page.locator('[data-pulsi-greeting="welcome"]').count(), 0);

    await page.goto(base + '/guia');
    const open = page.getByRole('button', { name: 'Abrir Asistente Ciudadano' });
    await open.waitFor();
    assert.equal(await page.locator('[data-pulsi-greeting]').count(), 0, 'Session restoration and navigation do not greet again');
    await open.click();
    await page.getByText('¡Hola! Soy Pulsi 💚', { exact: true }).waitFor();
    const chat = page.locator('[data-pulsi-greeting="chat"]');
    await chat.locator('img').waitFor();
    const firstSrc = await chat.locator('img').getAttribute('src');
    assert.match(firstSrc, /\.gif\?greeting=/);
    if (out) { await page.waitForTimeout(1000); await page.screenshot({ path: join(out, 'pulsi-chat-mobile.png') }); }
    await page.getByLabel('Escribe una pregunta ciudadana sin datos personales').fill('¿Qué hago si llueve?');
    await page.getByRole('button', { name: /AA\+/ }).click();
    assert.equal(await chat.locator('img').getAttribute('src'), firstSrc, 'Typing and rerender do not restart Pulsi');
    await page.locator('[data-pulsi-greeting="chat"][data-pulsi-state="still"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.keyboard.press('Escape');
    assert.equal(await chat.count(), 0);
    await open.click();
    const secondSrc = await chat.locator('img').getAttribute('src');
    assert.match(secondSrc, /\.gif\?greeting=/); assert.notEqual(secondSrc, firstSrc, 'Each opening starts a new greeting');
    await page.getByRole('button', { name: 'Cerrar asistente', exact: true }).click();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const beforeReduced = f.count();
    await open.click();
    await page.locator('[data-pulsi-greeting="chat"][data-pulsi-state="still"]').waitFor();
    assert.equal(f.count(), beforeReduced, 'Reduced motion loads only the static image');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.match(await chat.locator('img').getAttribute('src'), /\.png/);
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 900 });
    await open.click();
    await page.waitForTimeout(1600);
    if (out) await page.screenshot({ path: join(out, 'pulsi-chat-desktop.png') });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.keyboard.press('Escape'); f.breakGif(); await open.click();
    await page.locator('[data-pulsi-greeting="chat"][data-pulsi-state="still"]').waitFor();
    await page.getByText('¡Hola! Soy Pulsi 💚', { exact: true }).waitFor();
    await f.context.close();

    const r = await fixture(true); r.succeed();
    await r.page.goto(base + '/login');
    await r.page.getByLabel('Correo electrónico').fill('pulsi@test.invalid');
    await r.page.getByLabel('Contraseña', { exact: true }).fill('synthetic-test-password');
    await r.page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await r.page.locator('[data-pulsi-greeting="welcome"][data-pulsi-state="still"]').waitFor();
    assert.equal(r.count(), 0);
    await r.page.getByRole('complementary', { name: 'Bienvenida de Pulsi' }).waitFor({ state: 'detached', timeout: 10000 });
    await r.context.close();
    assert.deepEqual(errors, []);
    console.log('PASS Pulsi Chrome: failed/successful login, welcome across redirect/dismiss/auto-dismiss, no greeting on session restoration, chat replay only on opening, no restart on typing, static after 3s, reduced motion, asset failure fallback, mobile/desktop. APIs mocked, no external requests.');
  } finally { await browser?.close(); server.kill(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
