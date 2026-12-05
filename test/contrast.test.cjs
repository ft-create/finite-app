/* Text contrast across every route, at a phone and a desktop size.
 *
 * For each visible text node (light DOM and every shadow root — finite-focus,
 * finite-perspectives, finite-3d, finite-comparison and the rest), the text
 * colour is composited onto its effective background: the stack of
 * backgrounds found by walking up the ancestors, through shadow hosts, until
 * one is opaque. WCAG 2 contrast must be at least 4.5:1, or 3:1 for large
 * text (24px, or 18.66px bold). Input values and placeholders are checked the
 * same way.
 *
 * The access gate is stubbed exactly as in prerequisites.test.js; the gate
 * itself is checked by the last pass with the real access.js.
 *
 *   node test/contrast.test.cjs                 run, exit 1 on any failure
 *   node test/contrast.test.cjs --json out.json also write every failure
 *   node test/contrast.test.cjs --routes overview,scale   only these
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

const PORT = 4179;
const BASE = 'http://127.0.0.1:' + PORT + '/';
const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff'
};
const STUB = "window.FiniteAccess={ready:Promise.resolve()};document.documentElement.classList.remove('approval-lock');document.addEventListener('DOMContentLoaded',()=>{document.getElementById('finite-access-gate')?.remove()});if(window.FiniteSync){window.FiniteSync.approved=!!window.FiniteSync.user;window.FiniteSync.startPrivateSync=()=>{};window.FiniteSync.init=function(){this.ready=true;this.onChange?.()}};";

const PERSPECTIVES = (() => {
  const src = fs.readFileSync(path.join(PUBLIC, 'perspectives', 'data.mjs'), 'utf8');
  const block = src.slice(src.indexOf('export const MODELS'));
  return [...block.matchAll(/^\s*\['([a-z0-9-]+)','/gm)].map(m => m[1]);
})();
const APP_ROUTES = ['week', 'welcome', 'checkin', 'recaps', 'log', 'log/subjects', 'moods', 'focus', 'time/day', 'time/week', 'time/month', 'time/half', 'time/year', 'study',
  'models', 'about', 'how', 'gallery', 'intro', 'baseline', 'factors', 'overview', 'scenarios',
  'reflections', 'influences', 'method/influences', 'method/about', 'method/table', 'method/sources',
  'privacy', 'settings', 'scale', 'money', 'perspectives/library',
  ...PERSPECTIVES.map(id => 'perspectives/' + id)];
const PAGES = ['privacy.html', 'terms.html'];
const FILLED_ROUTES = ['week', 'checkin', 'recaps', 'log', 'time/week', 'time/year', 'settings'];
/* Example records for the filled pass: a few weeks of synthetic sessions
   and closed weeks, built with the real store and week modules. */
async function exampleSeed() {
  const S = await import(path.join(PUBLIC, 'focus', 'store.mjs'));
  const W = await import(path.join(PUBLIC, 'focus', 'week.mjs'));
  const tz = S.localZone(), now = Date.now(), H = 3600e3, D = 864e5, cur = W.weekId(now, tz), mon = W.weekRange(cur, tz).start;
  const C = { workHours: 40, sleepHours: 7.5, otherHours: 6 };
  const sessions = ['work', 'home', 'quality', 'fitness', 'meditation', 'spirituality'].map((c, i) =>
    S.makeSession({ category: c, startedAt: mon - 3 * D + i * 3 * H, endedAt: mon - 3 * D + i * 3 * H + 2 * H, tz, note: 'Example' }, now));
  const weeks = [-3, -2, -1].map(d => W.makeWeek({ weekId: W.shiftWeekId(cur, d), tz, commitments: C, estimate: { work: 44, quality: 8, fitness: 3, home: 4, meditation: 1, spirituality: 1 }, closedAt: now - 1000 }, now - 1000))
    .concat([W.makeWeek({ weekId: cur, tz, commitments: C, intention: { mode: 'lean', lean: 'quality' } }, now - 1000)]);
  return { sessions, weeks, commitments: W.makeCommitments(C, now - 1000) };
}
const VIEWPORTS = [[390, 844], [1440, 900]];

function startServer(stubbed) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
      if (stubbed() && rel === '/cloud/access.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(STUB); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

/* Runs in the page. Returns every text run under its contrast threshold. */
function audit() {
  const parse = c => {
    if (!c) return null;
    let m = c.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    m = c.match(/^color\(srgb ([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
      return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
    }
    return null;
  };
  const over = (top, under) => {
    const a = top[3] + under[3] * (1 - top[3]);
    if (!a) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a);
  };
  const lum = c => {
    const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const up = n => n.parentElement || (n.parentNode && n.parentNode.host) || null;
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const gradientColor = img => {
    // The most opaque stop stands in for the gradient: it is the one that
    // moves the background furthest from what is underneath.
    let best = null;
    for (const m of img.matchAll(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)) {
      const c = parse(m[0]); if (c && (!best || c[3] > best[3])) best = c;
    }
    return best;
  };
  function background(el) {
    const layers = []; let opacity = 1, image = false;
    for (let n = el; n; n = up(n)) {
      const cs = getComputedStyle(n);
      opacity *= Number(cs.opacity);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') {
        if (/url\(/.test(cs.backgroundImage)) image = true;
        const g = gradientColor(cs.backgroundImage);
        if (g && g[3] > 0) layers.push(g);
      }
      const bg = parse(cs.backgroundColor);
      if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return { color: base, opacity, image };
  }
  function label(el) {
    const parts = [];
    for (let n = el, i = 0; n && i < 4; n = up(n), i++) {
      let s = n.localName;
      if (n.id) s += '#' + n.id;
      else if (n.classList && n.classList.length) s += '.' + [...n.classList].slice(0, 2).join('.');
      if (n.dataset && n.dataset.action) s += '[data-action=' + n.dataset.action + ']';
      parts.unshift(s);
      if (n.id) break;
    }
    return parts.join(' > ');
  }
  const out = []; let checked = 0;
  let exempt = 0;
  function check(el, text, color, rect, scale = 1) {
    // WCAG 1.4.3 exempts inactive controls. Disabled ones are set aside and
    // counted, so the summary says how many there were.
    let control = el;
    for (let n = el; n; n = up(n)) if (n.matches && n.matches('button,input,select,textarea,[role=button]')) { control = n; break; }
    if (control.matches && (control.matches(':disabled') || control.getAttribute('aria-disabled') === 'true')) { exempt++; return; }
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize) * scale, bold = Number(cs.fontWeight) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    const bg = background(el);
    if (bg.image) return;
    const fg = color.slice(); fg[3] *= bg.opacity;
    const ink = over(fg, bg.color);
    const r = ratio(ink, bg.color);
    checked++;
    if (r + 1e-6 < need) out.push({ where: label(el), text: text.trim().replace(/\s+/g, ' ').slice(0, 80),
      fg: hex(ink), bg: hex(bg.color), ratio: Math.round(r * 100) / 100, need, size: Math.round(size * 10) / 10,
      y: Math.round(rect.top + scrollY) });
  }
  const shown = el => {
    if (!el.checkVisibility || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    for (let n = el; n; n = up(n)) if (n.localName === 'dialog' && !n.open) return false;
    return true;
  };
  function walk(root) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = tw.currentNode; n; n = tw.nextNode()) {
      if (n.nodeType === 1) {
        if (n.shadowRoot) walk(n.shadowRoot);
        if (['input', 'textarea'].includes(n.localName) && !['hidden', 'range', 'checkbox', 'radio', 'color', 'file'].includes(n.type) && shown(n)) {
          const rect = n.getBoundingClientRect();
          if (rect.width > 2 && rect.height > 2) {
            if (n.value) check(n, n.value, parse(getComputedStyle(n).color), rect);
            else if (n.placeholder) check(n, n.placeholder, parse(getComputedStyle(n, '::placeholder').color), rect);
          }
        }
        continue;
      }
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || ['script', 'style', 'noscript', 'template', 'title', 'option'].includes(el.localName)) continue;
      if (!shown(el)) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const rect = [...range.getClientRects()].find(r => r.width > 1 && r.height > 1);
      if (!rect) continue;
      const cs = getComputedStyle(el);
      if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath === 'inset(50%)') continue;
      // SVG text is painted with fill, against the page behind the drawing.
      const svgText = el.closest('svg') && el.namespaceURI === 'http://www.w3.org/2000/svg';
      if (svgText && (cs.fill === 'none' || !parse(cs.fill))) continue;
      check(el, n.nodeValue, parse(svgText ? cs.fill : cs.color), rect, svgText ? Math.abs(el.getScreenCTM?.()?.a || 1) : 1);
    }
  }
  walk(document);
  return { checked, exempt, failures: out };
}

async function settle(page) {
  await page.waitForTimeout(450);
  // Text behind "Why?" and other disclosures is still text: open them all.
  await page.evaluate(() => {
    const open = r => r.querySelectorAll('*').forEach(e => { if (e.localName === 'details') e.open = true; if (e.shadowRoot) open(e.shadowRoot); });
    open(document);
  });
  await page.waitForTimeout(150);
  await page.evaluate(async () => {
    const all = []; const find = r => r.querySelectorAll('*').forEach(e => { if (e.localName === 'finite-3d') all.push(e); if (e.shadowRoot) find(e.shadowRoot); });
    find(document);
    const end = Date.now() + 2500;
    while (Date.now() < end && all.some(v => v.isConnected && v.checkVisibility() && v.dataset.ready !== 'true' && v.dataset.unavailable !== 'true')) await new Promise(r => setTimeout(r, 100));
  });
}

(async () => {
  const args = process.argv.slice(2);
  const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
  const only = args.includes('--routes') ? args[args.indexOf('--routes') + 1].split(',') : null;
  let stub = true;
  const server = await startServer(() => stub);
  const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  const results = []; let checked = 0, visited = 0, exempt = 0;
  const record = (vp, route, r) => {
    checked += r.checked; exempt += r.exempt; visited++;
    for (const f of r.failures) results.push({ viewport: vp, route, ...f });
  };
  for (const [w, h] of VIEWPORTS) {
    const vp = w + 'x' + h;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    page.on('pageerror', e => console.log('  pageerror ' + vp + ': ' + e.message));
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => (document.body.innerText + [...document.querySelectorAll('finite-week,finite-focus')].map(e => e.shadowRoot ? e.shadowRoot.textContent : '').join('')).length > 100, { timeout: 20000 });
    for (const route of APP_ROUTES) {
      if (only && !only.includes(route)) continue;
      await page.evaluate(r => { location.hash = r; }, route);
      await settle(page);
      record(vp, '#' + route, await page.evaluate(audit));
    }
    for (const p of PAGES) {
      if (only && !only.includes(p)) continue;
      await page.goto(BASE + p, { waitUntil: 'load' });
      await page.waitForTimeout(300);
      record(vp, p, await page.evaluate(audit));
    }
    await ctx.close();
    /* The free-time screens again, filled with example records (synthetic,
       marked "Example"), so the initials on their hints, the cards and the
       tables are measured as well as the empty states. */
    if (!only || FILLED_ROUTES.some(r => only.includes(r))) {
      const fctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
      await fctx.addInitScript(sd => { try {
        const k = 'finite.focus.guest', at = Date.now();
        localStorage.setItem(k, JSON.stringify({ version: 1, savedAt: at, sessions: sd.sessions }));
        localStorage.setItem(k + '.weeks', JSON.stringify({ version: 1, savedAt: at, weeks: sd.weeks }));
        localStorage.setItem(k + '.commitments', JSON.stringify({ version: 1, savedAt: at, commitments: sd.commitments }));
        localStorage.setItem(k + '.welcome', String(at - 90 * 864e5));
      } catch (e) {} }, await exampleSeed());
      const fpage = await fctx.newPage();
      await fpage.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
      fpage.on('pageerror', e => console.log('  pageerror ' + vp + ': ' + e.message));
      await fpage.goto(BASE, { waitUntil: 'load' });
      await fpage.waitForFunction(() => (document.body.innerText + [...document.querySelectorAll('finite-week,finite-focus')].map(e => e.shadowRoot ? e.shadowRoot.textContent : '').join('')).length > 100, { timeout: 20000 });
      for (const route of FILLED_ROUTES) {
        if (only && !only.includes(route)) continue;
        await fpage.evaluate(r => { location.hash = r; }, route);
        await settle(fpage);
        record(vp, '#' + route + ' (filled)', await fpage.evaluate(audit));
      }
      await fctx.close();
    }
    // The real access gate, unstubbed, signed out.
    if (!only || only.includes('gate')) {
      stub = false;
      const gctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
      const gpage = await gctx.newPage();
      await gpage.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
      await gpage.goto(BASE, { waitUntil: 'load' });
      await gpage.waitForTimeout(1500);
      record(vp, 'gate', await gpage.evaluate(audit));
      await gctx.close();
      stub = true;
    }
  }
  await browser.close(); server.close();
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(results, null, 1));
  const seen = new Set();
  for (const f of results) {
    const key = f.route + '|' + f.where + '|' + f.text + '|' + f.fg + f.bg;
    if (seen.has(key)) continue; seen.add(key);
    console.log(`  FAIL  ${f.viewport} ${f.route}  ${f.ratio}:1 < ${f.need}  ${f.fg} on ${f.bg}  ${f.size}px  "${f.text}"  (${f.where})`);
  }
  console.log(`\nContrast: ${visited} views, ${checked} text runs checked (${exempt} on disabled controls set aside), ${results.length} under threshold (${seen.size} distinct).`);
  process.exit(results.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
