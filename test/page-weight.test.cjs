/* First-load weight of This week, and three.js only when a 3D view opens.
 *
 * Startup audit I1 ("loads on hotel wifi"): the first load of / and #week
 * was 62 requests and 2,367,047 bytes uncompressed, 1.06 MB of it three.js,
 * imported eagerly by three/viewer.mjs although This week shows no 3D view.
 * three/viewer.mjs now defines <finite-3d> at once and imports three.js the
 * first time a view comes on screen.
 *
 * Measured with the service worker blocked (its install precaches the whole
 * shell in the background, after the page is up) and every cross-origin
 * request aborted, as in prerequisites.test.js. Bytes are response bodies,
 * uncompressed, so the budget does not depend on the host's compression.
 *
 *   node test/page-weight.test.cjs          exit 1 over budget or on a three.js fetch
 *
 * Budget: measured 2026-10-22. Before the change: 55-64 requests and
 * 2.35-2.40 MB (three.js 1.06 MB of it). After: about 60 requests and
 * 1.28 MB (scripts 0.87 MB; the app shell index.html alone is 0.27 MB).
 * The budget leaves about 15% headroom; raise it only on purpose, in the
 * same commit as the weight that needs it, and say why here.
 */
const { chromium } = (function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core']) {
    try { return require(id); } catch (e) { /* next */ }
  }
  console.error('playwright is not installed. Run `npm install` in the repo root first.');
  process.exit(1);
})();
const http = require('http');
const fs = require('fs');
const path = require('path');

const BUDGET_BYTES = 1500000;     // every same-origin response on the first load of #week
const BUDGET_REQUESTS = 75;
const THREE = /\/vendor\/three\/|\/three\/(objects|chart-scenes|legacy-scenes)\.mjs/;

const PORT = 4181;
const BASE = 'http://127.0.0.1:' + PORT + '/';
const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff'
};
/* The approval gate, stubbed exactly as in prerequisites.test.js. */
const STUB = "window.FiniteAccess={ready:Promise.resolve()};document.documentElement.classList.remove('approval-lock');document.addEventListener('DOMContentLoaded',()=>{document.getElementById('finite-access-gate')?.remove()});if(window.FiniteSync){window.FiniteSync.approved=!!window.FiniteSync.user;window.FiniteSync.startPrivateSync=()=>{};window.FiniteSync.init=function(){this.ready=true;this.onChange?.()}};";

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
      if (rel === '/cloud/access.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(STUB); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '\n        ' + detail : '')); }
}

async function track(page) {
  const seen = [];
  page.on('response', async res => {
    const url = res.url();
    if (!url.startsWith(BASE)) return;
    const entry = { url: url.slice(BASE.length - 1), type: res.request().resourceType(), bytes: 0 };
    seen.push(entry);
    try { entry.bytes = (await res.body()).length; } catch (e) { /* aborted or redirected */ }
  });
  await page.route('**/*', route => route.request().url().startsWith(BASE) ? route.continue() : route.abort());
  return seen;
}

async function settle(page, ms) {
  try { await page.waitForLoadState('networkidle', { timeout: 15000 }); } catch (e) { /* measured anyway */ }
  await page.waitForTimeout(ms);
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}
  );
  try {
    console.log('\nFirst load of #week');
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    const seen = await track(page);
    await page.goto(BASE + '#week', { waitUntil: 'load' });
    await page.waitForFunction(() => document.querySelector('finite-week')?.shadowRoot?.textContent.length > 50, null, { timeout: 20000 });
    await settle(page, 2500);
    const first = seen.slice();
    const total = first.reduce((n, e) => n + e.bytes, 0);
    const byType = {};
    for (const e of first) byType[e.type] = (byType[e.type] || 0) + e.bytes;
    console.log('        ' + first.length + ' requests, ' + total.toLocaleString() + ' bytes ' + JSON.stringify(byType));
    console.log('        largest: ' + first.slice().sort((a, b) => b.bytes - a.bytes).slice(0, 5).map(e => e.url + ' ' + e.bytes).join(', '));
    check('This week renders', await page.evaluate(() => !!document.querySelector('finite-week')));
    check('first load of #week is under ' + BUDGET_BYTES.toLocaleString() + ' bytes', total > 0 && total <= BUDGET_BYTES, total.toLocaleString() + ' bytes');
    check('first load of #week is under ' + BUDGET_REQUESTS + ' requests', first.length <= BUDGET_REQUESTS, String(first.length));
    const early = first.filter(e => THREE.test(e.url)).map(e => e.url);
    check('three.js is not requested on the first load of #week', early.length === 0, early.join(', '));
    check('the <finite-3d> element is defined anyway', await page.evaluate(() => !!customElements.get('finite-3d')));

    console.log('\nOpening a 3D view');
    await page.evaluate(() => { location.hash = 'scale'; });
    const viewer = page.locator('finite-3d').first();
    await viewer.waitFor({ timeout: 15000 });
    await viewer.scrollIntoViewIfNeeded();
    try {
      await page.waitForFunction(() => { const v = document.querySelector('finite-3d'); return v && (v.dataset.ready === 'true' || v.dataset.unavailable === 'true'); }, null, { timeout: 20000 });
    } catch (e) { /* reported below */ }
    await settle(page, 500);
    const later = seen.slice(first.length).filter(e => THREE.test(e.url)).map(e => e.url);
    check('three.js is requested once a 3D view is on screen', later.some(u => /three\.module\.js$/.test(u)), later.join(', '));
    const state = await viewer.evaluate(v => ({ ready: v.dataset.ready, unavailable: v.dataset.unavailable, error: v.dataset.error || '' }));
    check('and the view finishes (rendered, or honestly unavailable without WebGL)', state.ready === 'true' || (state.unavailable === 'true' && !/import|module|fetch/i.test(state.error)), JSON.stringify(state));
    check('no uncaught page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
  console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
