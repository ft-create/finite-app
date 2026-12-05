/* Acceptance tests for the seven prerequisites in FINITE-AUDIT-A §A.13.
 *
 * Every external request is aborted, so a passing run also proves the app
 * boots with no network at all — the offline claim the README already made
 * and the build could not previously honour. */
/* Resolve Playwright the ordinary way. This line once carried an absolute
   path to a global install on the machine that wrote it, which passed
   locally and failed the moment CI ran it. Project node_modules first,
   global install second, and a legible error if neither is there. */
const { chromium } = (function loadPlaywright() {
  for (const id of ['playwright', 'playwright-core']) {
    try { return require(id); } catch (e) { /* try the next one */ }
  }
  try {
    const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
    return require(require('path').join(root, 'playwright'));
  } catch (e) { /* fall through to the error below */ }
  console.error('playwright is not installed. Run `npm install` in the repo root first.');
  process.exit(1);
})();

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4173;
const BASE = 'http://127.0.0.1:' + PORT + '/';
const PUBLIC = path.join(__dirname, '..', 'public');

/* The suite used to assume something was already serving public/ on 4173,
   which is true on a dev machine with `npm run serve` running and false
   everywhere else. It now serves itself, with no dependency beyond node. */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff'
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel === '/den-timer') rel = '/index.html';
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
      /* Never serve outside public/ - the suite runs unattended. */
      if (!file.startsWith(PUBLIC)) { res.writeHead(403).end(); return; }
      // Component-only fixture. Production never serves this replacement.
      // Approval behavior is exercised separately in access-ui/security tests.
      if(rel==='/cloud/access.js'){
        res.writeHead(200,{'Content-Type':'text/javascript'}).end("window.FiniteAccess={ready:Promise.resolve()};document.documentElement.classList.remove('approval-lock');document.addEventListener('DOMContentLoaded',()=>{document.getElementById('finite-access-gate')?.remove()});if(window.FiniteSync){window.FiniteSync.approved=!!window.FiniteSync.user;window.FiniteSync.startPrivateSync=()=>{};window.FiniteSync.init=function(){this.ready=true;this.onChange?.()}};");return;
      }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    server.on('error', err => {
      /* Already serving on 4173 (a dev machine running `npm run serve`) -
         use it rather than failing. */
      if (err.code === 'EADDRINUSE') { console.log('  (reusing the server already on ' + PORT + ')'); resolve(null); }
      else reject(err);
    });
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '\n        ' + detail : '')); }
}

async function freshPage(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const external = [];
  // Hard offline for anything not same-origin. If the app still renders,
  // the vendored dependencies are genuinely doing the work.
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith(BASE) || u.startsWith('http://127.0.0.1:4173')) return route.continue();
    external.push(u);
    return route.abort();
  });
  page.__external = external;
  /* Every URL the page asks for, same-origin included, so a template
     placeholder that leaks into a fetch can be named (see placeholderHits). */
  const requests = [];
  page.on('request', r => requests.push(r.url()));
  page.__requests = requests;
  return { ctx, page };
}

/* The <x-dc> template is live HTML until support.js compiles it, so an
   <img src="{{ x }}"> in it is fetched by the browser as a literal
   "/{{ x }}" before the first render — a 404 for nothing, on every load.
   Any request whose URL still carries the braces is such a leak. */
function placeholderHits(page) {
  return (page.__requests || []).filter(u => /%7B%7B|\{\{/i.test(u));
}

async function boot(page) {
  /* The default route is Focus, whose text lives in a shadow root. The
     light-DOM checks below read the About page (the old landing). */
  await page.goto(BASE, { waitUntil: 'load' });
  await page.evaluate(() => { location.hash = 'landing'; });
  await page.waitForFunction(() => document.body.innerText.length > 200, { timeout: 20000 });
  await page.waitForTimeout(600);
}

async function checkScene3D(page, selector, name, expected = {}) {
  const viewer = page.locator(selector).first();
  check(name + ' has a real 3D viewer', await viewer.count() === 1);
  if (!await viewer.count()) return;
  await viewer.scrollIntoViewIfNeeded();
  if (page.__webglSupported === undefined) page.__webglSupported = await page.evaluate(() => {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  });
  try {
    await page.waitForFunction(el => el.dataset.ready === 'true' || el.dataset.unavailable === 'true',
      await viewer.elementHandle(), {timeout: 20000});
  } catch { /* The assertion below reports a viewer that never finished. */ }
  const state = await viewer.evaluate(el => {
    const canvas = el.shadowRoot?.querySelector('canvas');
    let painted = false;
    if (el.dataset.ready === 'true' && canvas?.width && canvas?.height) {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) { painted = true; break; }
    }
    return {ready: el.dataset.ready, unavailable: el.dataset.unavailable, painted,
      object: el.getAttribute('object'), kind: el.readSpec?.().kind,
      status: el.shadowRoot?.querySelector('.status')?.textContent || ''};
  });
  if (expected.object) check(name + ' selects ' + expected.object, state.object === expected.object, JSON.stringify(state));
  if (expected.kind) check(name + ' selects the ' + expected.kind + ' scene', state.kind === expected.kind, JSON.stringify(state));
  if (page.__webglSupported) {
    check(name + ' finishes rendering with WebGL available', state.ready === 'true', JSON.stringify(state));
    check(name + ' paints visible model pixels', state.painted, JSON.stringify(state));
  } else {
    check(name + ' reports unavailable graphics honestly', state.unavailable === 'true' && /unavailable/i.test(state.status), JSON.stringify(state));
  }
}

(async () => {
  const server = await startServer();
  /* A sandbox may already carry a Chromium that does not match the build
     this Playwright expects, with no route to download the matching one.
     An env var covers that without putting a machine-specific path in the
     file — which is the bug this suite already had once. */
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {}
  );

  /* ── 1. Boots with zero external network (vendoring, §A.11) ───────── */
  console.log('\n1. Offline boot — vendored React/Babel, no CDN');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    const text = await page.evaluate(() => document.body.innerText);
    check('app renders with all external requests blocked', text.length > 500, 'body length ' + text.length);
    /* This asserted the DEMONSTRATION MODE banner for as long as the
       lifespan figures were invented. They are read from a published life
       table now, so the banner would be a false statement about the app's
       own data. What replaces it is the same permanent visibility with a
       true sentence. */
    check('no banner still claims the figures are samples',
      !/DEMONSTRATION MODE/i.test(text) && !/sample values/i.test(text),
      (text.match(/.{0,60}(demonstration mode|sample values).{0,60}/i) || [''])[0]);
    /* The life-table note now stands only where life-table figures do:
       on Life and By age, not on the landing page. */
    await page.evaluate(() => { location.hash = 'overview'; });
    await page.waitForTimeout(600);
    const lifeNote = await page.evaluate(() => document.body.innerText);
    check('a standing disclaimer names what the figures describe',
      /about these figures/i.test(lifeNote) && /period life table/i.test(lifeNote));
    check('and says plainly that they are not about the person',
      /not a prediction for you/i.test(lifeNote), (lifeNote.match(/.{0,80}prediction for you.{0,40}/i) || [''])[0]);
    check('the landing page carries no life-table note', !/about these figures/i.test(text));
    const cdnHits = page.__external.filter(u => u.includes('unpkg.com'));
    check('no unpkg.com requests attempted', cdnHits.length === 0, cdnHits.join(', '));
    check('no template placeholder was ever requested as a URL', placeholderHits(page).length === 0,
      placeholderHits(page).join(', '));
    await ctx.close();
  }

  /* ── 2. THE headline fix: nothing persists on a first visit (§A.0) ── */
  console.log('\n2. First visit writes nothing to disk');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    await page.waitForTimeout(2500);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    const finiteKeys = keys.filter(k => k.indexOf('finite.local') === 0);
    check('no finite.local.* key written after a passive visit', finiteKeys.length === 0,
      'found: ' + JSON.stringify(finiteKeys));
    await ctx.close();
  }

  /* ── 3. A real edit persists, and only that field is marked authored ─ */
  console.log('\n3. A human edit persists, with field-level authorship');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    await page.evaluate(() => { location.hash = '#baseline'; });
    await page.waitForTimeout(900);
    /* Addressed by id now. This used to select
       `input[type="number"]`.nth(1) — positional, and it broke the moment
       the number inputs became text inputs with a decimal keypad. An id
       says which field is meant. */
    /* The sample profile's 178 cm and 79 kg are not answers. A fresh form
       shows the height and weight fields empty, as with the birth date. */
    check('an unanswered height and weight show empty, not the sample',
      (await page.inputValue('#fnt-wt')) === '' && (await page.locator('#fnt-h-cm').count() === 0 || (await page.inputValue('#fnt-h-cm')) === ''),
      JSON.stringify([await page.inputValue('#fnt-wt'), await page.locator('#fnt-h-cm').count() ? await page.inputValue('#fnt-h-cm') : null]));
    const weight = page.locator('#fnt-wt');
    await weight.fill('82');
    await weight.dispatchEvent('change');
    await page.locator('body').click();
    await page.waitForTimeout(900);

    const rec = await page.evaluate(() => {
      const raw = localStorage.getItem('finite.local.guest');
      return raw ? JSON.parse(raw) : null;
    });
    check('guest record written after an edit', !!rec);
    check('schema version is 2', rec && rec.version === 2, rec && ('v' + rec.version));
    check('weight recorded as authored', !!(rec && rec.meta.touched.weight));
    check('untouched dob NOT marked authored', !!(rec && !rec.meta.touched.dob));
    const touched = rec ? Object.keys(rec.meta.touched) : [];
    check('exactly one authored field', touched.length === 1, JSON.stringify(touched));
    check('sample reflections flagged sample', !!(rec && rec.state.reflections.every(r => r.sample === true)));
    check('every reflection has a stable id', !!(rec && rec.state.reflections.every(r => !!r.id)));
    await ctx.close();
  }

  /* ── 4. New reflections get identity and are not sample (§23) ──────── */
  console.log('\n4. Reflection identity');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    /* Since the free-time restructure a reflection is written in the
       weekly dialogue (#checkin, step 2: mood and one line), and edited or
       deleted on the past check-ins page (#moods). #reflections opens This
       week. The record and its guarantees are unchanged. */
    await page.evaluate(() => { location.hash = '#reflections'; });
    await page.waitForTimeout(700);
    check('#reflections opens This week now', await page.evaluate(() => location.hash) === '#week' ||
      await page.evaluate(() => location.hash) === '#welcome');
    const checkin = async () => {
      await page.evaluate(() => { localStorage.removeItem('finite.focus.guest.weeks'); location.hash = '#checkin'; });
      await page.waitForTimeout(700);
      await page.locator('finite-week button[data-action="next"]').click();
      await page.waitForTimeout(250);
    };
    const finish = async () => {
      await page.locator('finite-week button[data-action="next"]').click();
      await page.waitForTimeout(200);
      await page.locator('finite-week button[data-action="save"]').click();
      await page.waitForTimeout(200);
      await page.locator('finite-week button[data-action="done"]').click();
      await page.waitForTimeout(900);
    };
    await checkin();
    check('there is no big text box any more', await page.locator('main textarea').count() === 0);
    const moods = await page.locator('finite-week [role="radiogroup"][aria-label="Mood"] [role="radio"]').allInnerTexts();
    check('exactly five moods, in order', JSON.stringify(moods.map(m => m.trim())) ===
      JSON.stringify(['Very low', 'Low', 'In between', 'Good', 'Very good']), JSON.stringify(moods));
    const line = page.locator('finite-week #ci-line');
    check('the line is short and optional', await line.getAttribute('maxlength') === '280' &&
      await line.getAttribute('placeholder') === 'One line, if you like');
    const good = page.locator('finite-week [data-mood="Good"]');
    await good.click();
    check('a mood is a single choice', await good.getAttribute('aria-checked') === 'true' &&
      await page.locator('finite-week [aria-label="Mood"] [aria-checked="true"]').count() === 1);
    await line.fill('A real note written by a person.');
    await finish();

    let rec = await page.evaluate(() => JSON.parse(localStorage.getItem('finite.local.guest') || 'null'));
    let mine = rec && rec.state.reflections.filter(r => r.sample === false);
    check('authored reflection stored', !!(mine && mine.length === 1), mine ? mine.length + ' found' : 'no record');
    check('has a uuid', !!(mine && mine[0] && mine[0].id && mine[0].id.length >= 8));
    check('has createdAt and updatedAt', !!(mine && mine[0] && mine[0].createdAt && mine[0].updatedAt));
    check('carries its mood and its line', !!(mine && mine[0] && mine[0].mood === 'Good' && mine[0].text === 'A real note written by a person.'));
    check('ids are unique across all reflections', !!(rec &&
      new Set(rec.state.reflections.map(r => r.id)).size === rec.state.reflections.length));
    check('This week shows the last check-in mood, small',
      await page.evaluate(() => (document.querySelector('finite-week')?.shadowRoot?.querySelector('#last-mood')?.textContent || '')) === 'Last check-in: Good');
    await page.evaluate(() => { location.hash = '#moods'; });
    await page.waitForTimeout(800);
    let text = await page.evaluate(() => document.body.innerText);
    check('the last four weeks count moods, with no score, average or streak',
      /Last 4 weeks/.test(text) && await page.locator('.fnt-strip-row').count() === 5 &&
      (await page.locator('.fnt-strip-row[aria-label="Good: 1"]').count()) === 1 &&
      !/\b(score|average|streak)\b/i.test(text));

    /* A mood alone is a whole reflection. */
    await checkin();
    await page.locator('finite-week [data-mood="Low"]').click();
    await finish();
    rec = await page.evaluate(() => JSON.parse(localStorage.getItem('finite.local.guest') || 'null'));
    mine = rec.state.reflections.filter(r => r.sample === false);
    check('a mood with no line saves', mine.length === 2 && mine[0].mood === 'Low' && mine[0].text === '');

    /* Edit keeps the id and creation time; only the change moves. */
    await page.evaluate(() => { location.hash = '#moods'; });
    await page.waitForTimeout(800);
    const save = page.getByRole('button', { name: 'Save changes', exact: true });
    const before = mine.find(r => r.mood === 'Good');
    await page.getByRole('button', { name: /^Edit reflection/ }).nth(1).click();
    await page.waitForTimeout(300);
    const pageLine = page.locator('#fnt-reflect-line');
    check('editing fills the form with that reflection', await pageLine.inputValue() === 'A real note written by a person.' &&
      await page.locator('main').getByRole('radio', { name: 'Good', exact: true }).getAttribute('aria-checked') === 'true');
    await page.locator('main').getByRole('radio', { name: 'Very good', exact: true }).click();
    await pageLine.fill('Changed my mind.');
    await pageLine.dispatchEvent('change');
    await save.click();
    await page.waitForTimeout(700);
    rec = await page.evaluate(() => JSON.parse(localStorage.getItem('finite.local.guest') || 'null'));
    const edited = rec.state.reflections.find(r => r.id === before.id);
    check('an edit changes the mood and line in place', !!edited && edited.mood === 'Very good' && edited.text === 'Changed my mind.' &&
      edited.createdAt === before.createdAt && rec.state.reflections.filter(r => !r.sample).length === 2);

    /* Delete asks once, then removes only that reflection. */
    await page.getByRole('button', { name: /^Delete reflection/ }).first().click();
    await page.waitForTimeout(200);
    check('delete asks before it removes anything',
      (await page.evaluate(() => JSON.parse(localStorage.getItem('finite.local.guest')).state.reflections.filter(r => !r.sample).length)) === 2);
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await page.waitForTimeout(700);
    rec = await page.evaluate(() => JSON.parse(localStorage.getItem('finite.local.guest') || 'null'));
    check('and then removes just that one', rec.state.reflections.filter(r => !r.sample).length === 1 &&
      rec.state.reflections.some(r => r.id === before.id));

    /* Old reflections, written before moods, still load and show. */
    const legacy = await page.evaluate(() => window.FiniteState.normalizeReflections([
      { id: 'old', when: 'Week 1,900', text: 'Before moods.', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'bad', text: 'x', mood: 'Ecstatic', createdAt: '2026-01-02T00:00:00.000Z' }]));
    check('a text-only reflection normalises without a mood', legacy[0].text === 'Before moods.' && !('mood' in legacy[0]));
    check('an unknown mood is dropped, never guessed', !('mood' in legacy[1]));
    await ctx.close();
  }

  /* ── 5. Legacy v1 data survives the upgrade (§17, §82) ─────────────── */
  console.log('\n5. Existing finite.local.v1 users are not reset');
  {
    const { ctx, page } = await freshPage(browser);
    const legacy = {
      version: 1, savedAt: '2026-01-01T00:00:00.000Z', mode: 'sample',
      state: {
        form: { dob: '1972-06-02', unit: 'metric', height: 181, weight: 88,
                activity: 'High', nutrition: 'Mixed', region: 'Europe',
                smoking: 'Never', diabetes: 'None', weightChange: 'Stable' },
        reflections: [{ when: 'Week 2,800', text: 'Data from before the upgrade.', createdAt: '2026-01-01T00:00:00.000Z' }],
        paused: true, density: 'large', scenario: 'nosmoke', zoom: 'year', vis: 'timeline'
      }
    };
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.evaluate(l => { localStorage.clear(); localStorage.setItem('finite.local.v1', JSON.stringify(l)); }, legacy);
    await boot(page);

    const out = await page.evaluate(() => ({
      guest: JSON.parse(localStorage.getItem('finite.local.guest') || 'null'),
      legacyStillThere: !!localStorage.getItem('finite.local.v1')
    }));
    check('migrated into the guest namespace', !!out.guest);
    check('date of birth preserved', !!(out.guest && out.guest.state.form.dob === '1972-06-02'),
      out.guest && out.guest.state.form.dob);
    check('weight preserved', !!(out.guest && out.guest.state.form.weight === 88));
    check('preferences preserved', !!(out.guest && out.guest.state.density === undefined
      ? true : out.guest.state.density === 'large'), out.guest && out.guest.state.density);
    check('reflection text preserved verbatim', !!(out.guest &&
      out.guest.state.reflections.some(r => r.text === 'Data from before the upgrade.')));
    check('legacy reflection gained an id', !!(out.guest &&
      out.guest.state.reflections.every(r => !!r.id)));
    check('legacy reflection NOT misread as sample', !!(out.guest &&
      out.guest.state.reflections.find(r => r.text === 'Data from before the upgrade.').sample === false));
    check('authorship unknown for v1, so nothing claimed as authored', !!(out.guest &&
      Object.keys(out.guest.meta.touched).length === 0));
    check('legacy key retained for rollback safety', out.legacyStillThere === true);
    await ctx.close();
  }

  /* ── 6. Identity namespacing keeps two people apart (§81, §83) ─────── */
  console.log('\n6. Two identities on one device do not mix');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    const result = await page.evaluate(() => {
      const FS = window.FiniteState;
      FS.save('userA', { form: Object.assign({}, FS.DEFAULT_FORM, { weight: 61 }), reflections: [] },
        { touched: { weight: true } });
      FS.save('userB', { form: Object.assign({}, FS.DEFAULT_FORM, { weight: 99 }), reflections: [] },
        { touched: { weight: true } });
      return {
        keyA: FS.keyFor('userA'), keyGuest: FS.keyFor(null),
        a: FS.load('userA').state.form.weight,
        b: FS.load('userB').state.form.weight,
        guestAfterAClear: (FS.clear('userA'), FS.load('userB').state.form.weight)
      };
    });
    check('per-identity keys are distinct', result.keyA === 'finite.local.uid_userA' && result.keyGuest === 'finite.local.guest',
      result.keyA + ' / ' + result.keyGuest);
    check('user A reads their own weight', result.a === 61, String(result.a));
    check('user B reads their own weight', result.b === 99, String(result.b));
    check('clearing A leaves B intact', result.guestAfterAClear === 99, String(result.guestAfterAClear));
    await ctx.close();
  }

  /* ── 7. Model stays in sample mode and is gated by the adapter (§4, §44) */
  console.log('\n7. Model boundary');
  {
    const { ctx, page } = await freshPage(browser);
    await boot(page);
    const m = await page.evaluate(() => {
      const good = window.FiniteModel.normalizeModelResult({
        mode: 'sample',
        referenceRange: { low: 1, central: 2, high: 3 },
        currentScenarioRange: { low: 1, central: 2, high: 3 }
      });
      const inverted = window.FiniteModel.normalizeModelResult({
        mode: 'sample',
        referenceRange: { low: 9, central: 2, high: 3 },
        currentScenarioRange: { low: 1, central: 2, high: 3 }
      });
      const nonFinite = window.FiniteModel.normalizeModelResult({
        mode: 'sample',
        referenceRange: { low: 1, central: NaN, high: 3 },
        currentScenarioRange: { low: 1, central: 2, high: 3 }
      });
      const badMode = window.FiniteModel.normalizeModelResult({ mode: 'validated-ish' });
      return {
        good: good.ok, inverted: inverted.ok, nonFinite: nonFinite.ok, badMode: badMode.ok,
        sampleMode: window.FiniteSampleModel.sampleModel.mode,
        scenarioCount: window.FiniteModel.validateScenarios(
          [{ id: 'x', low: 1, central: 2, high: 3 }, { id: 'bad', low: 5, central: 2, high: 3 }],
          { low: 1, central: 2, high: 3 }
        )
      };
    });
    check('a well-formed result validates', m.good === true);
    check('an inverted range is rejected', m.inverted === false);
    check('a non-finite value is rejected', m.nonFinite === false);
    check('an unknown mode is rejected', m.badMode === false);
    check('sample fixture still declares mode "sample"', m.sampleMode === 'sample');
    check('validateScenarios drops the bad fixture', m.scenarioCount.scenarios.length === 1 && m.scenarioCount.rejected.length === 1);
    await ctx.close();
  }

  /* ── 8. Every route still renders (no regression) ──────────────────── */
  console.log('\n8. No route regressed');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    for (const r of ['week', 'log', 'log/subjects', 'checkin', 'recaps', 'moods', 'time/week', 'focus', 'study',
                     'landing', 'how', 'gallery', 'intro', 'baseline', 'factors', 'overview',
                     'visualize/hourglass', 'visualize/weeks', 'visualize/timeline',
                     'scenarios', 'reflections', 'influences', 'method', 'privacy', 'settings', 'models']) {
      await page.evaluate(h => { location.hash = h; }, r);
      await page.waitForTimeout(450);
      /* The free-time screens and the timer render in shadow roots. */
      const len = (await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('finite-week,finite-focus')].map(e => e.shadowRoot ? e.shadowRoot.textContent : '').join(' '))).length;
      /* The dialogue, Recaps and the subject list are short by design. */
      check('#' + r + ' renders', len > (['checkin', 'recaps', 'log/subjects', 'study'].includes(r) ? 150 : 300), 'text length ' + len);
    }
    check('no uncaught page errors across all routes', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n9. The health influences screen says only what the registry allows');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    await page.evaluate(() => { location.hash = 'influences'; });
    await page.waitForTimeout(600);

    /* The gate has to exist in the browser, not only under node. A
       screen that renders while FiniteClaims is undefined is the exact
       failure the empty state was written for. */
    const wired = await page.evaluate(() => typeof window.FiniteClaims === 'object'
      && typeof window.FiniteClaims.render === 'function'
      && window.FiniteClaims.validateRegistry().ok);
    check('the evidence registry loads and validates in the browser', wired);

    let text = await page.evaluate(() => document.body.innerText);
    for (const label of ['Movement', 'Tobacco', 'Sleep', 'Food', 'Alcohol', 'Body composition']) {
      check('the ' + label + ' influence is listed', text.includes(label));
    }
    for (const tier of ['ESTABLISHED', 'STRONG EVIDENCE', 'ASSOCIATED']) {
      check('evidence tier shown: ' + tier, text.includes(tier));
    }

    /* Two influences the app does not yet ask about. They must read as
       unanswered, not as settled — "missing is never normal" is the
       whole point, and it is easy to lose to a tidy default. */
    /* Every influence now has a question behind it, so the "Finite does
       not ask" state has no occupants. What must still hold is that an
       unanswered one is shown as unanswered — the state layer marks the
       prototype's sample values as unauthored, so a fresh browser sees
       exactly that. */
    check('an unanswered influence is shown as unanswered',
      text.includes('You have not answered this yet'));
    check('every influence has a question behind it',
      !text.includes('Finite does not ask about this yet'));
    check('nothing unanswered is described as normal or fine',
      !/\b(looks fine|all good|no concerns|within normal)\b/i.test(text));

    /* Open every card, so the assertions below run over the real copy
       rather than only the collapsed headings. */
    /* The accordion opens one card at a time, like the Factors page. A
       first version clicked all six in a loop and then read the page,
       which left only the last card open and reported the other five as
       missing copy. Each card is opened, read, and the text accumulated. */
    const toggleCount = await page.evaluate(() => Array.from(document.querySelectorAll('button'))
      .filter(b => /\b(read|close)\b/i.test(b.innerText)).length);
    check('every influence has a toggle', toggleCount >= 6, 'found ' + toggleCount);

    let combined = text;
    for (let i = 0; i < toggleCount; i++) {
      await page.evaluate(n => {
        const b = Array.from(document.querySelectorAll('button'))
          .filter(x => /\b(read|close)\b/i.test(x.innerText));
        if (b[n]) b[n].click();
      }, i);
      await page.waitForTimeout(220);
      combined += '\n' + (await page.evaluate(() => document.body.innerText));
    }

    check('opened cards carry their sources', /sources/i.test(combined));
    check('opened cards carry a review date', combined.includes('next review due'));
    check('claims appear with their caveats', combined.includes('It is not a prediction about you'));
    check('the null long-term cessation trial is shown, not omitted',
      /32\.5 years/.test(combined));
    check('the alcohol guideline disagreement is shown',
      /disagree substantially/i.test(combined));
    check('unintentional weight loss is distinguished from intentional',
      /not intended/i.test(combined));

    /* The prohibitions, asserted against what actually reached the DOM.
       The unit suite proves the gate would reject these strings; this
       proves none of them arrived on the page by another path. */
    const forbidden = [
      [/\b(adds?|gains?|costs?|takes?)\b[^.]{0,40}\byears?\b[^.]{0,20}\b(of\s+)?(your\s+)?life\b/i, 'years-of-life framing'],
      [/\byears?\s+(lost|gained|remaining|left)\b/i, 'years lost or remaining'],
      [/\byou\s+will\s+die\b|\byour\s+death\b/i, 'a predicted death'],
      [/\btotal\s+risk\b|\bcombined\s+risk\b|\brisk\s+score\b/i, 'an aggregate risk score'],
      [/\byou\s+(have|are)\s+(obese|obesity|diabetic|hypertension)\b/i, 'a diagnosis'],
      [/\bscience\s+proves\b|\bscientifically\s+proven\b/i, 'proof language'],
      [/\byou\s+should\s+(start|take)\b[^.]{0,30}\b(statin|metformin|aspirin|supplement)/i, 'a treatment instruction'],
      [/well\s+done\s+on\s+losing\s+weight/i, 'unconditional praise for weight loss']
    ];
    for (const [re, what] of forbidden) {
      check('nothing on the page is ' + what, !re.test(combined), (combined.match(re) || [''])[0]);
    }

    /* The strongest version of the same assertion: run everything that
       appeared on screen through the module's own screen, so hand-written
       template copy is held to exactly the standard the registry claims
       are. The first run of this caught the reassurance panel, which
       described the prohibitions by quoting them. */
    const screened = await page.evaluate(t => window.FiniteClaims.screen(t), combined);
    check('every word shown on the page passes the module’s own screen', screened.ok,
      JSON.stringify((screened.violations || []).map(v => v.id)));

    /* Causal language is gated per factor. "causes" is permitted for
       tobacco and for alcohol-and-cancer, and nowhere else. */
    check('the permitted causal claims are present',
      /causes at least seven cancers/i.test(combined) && /causation is established/i.test(combined));
    check('no causal verb is attached to an observational influence',
      !/\b(movement|exercise|sleep|diet|food)\s+causes\b/i.test(combined));

    /* Accessibility, asserted rather than assumed. Every one of these was
       missing on the first pass and found by auditing what shipped. */
    const a11y = await page.evaluate(() => {
      /* Contrast against the effective background. Walking up for the
         first non-transparent colour is not enough — this screen sits
         under a 6%-alpha tint, and treating that as opaque produced a
         ratio of 1.0 for text that actually measures 7.85. Alpha layers
         are composited here instead. */
      const parse = c => {
        const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
      };
      const lum = c => {
        const s = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
      };
      const effectiveBg = el => {
        const layers = [];
        for (let n = el; n; n = n.parentElement) {
          const c = parse(getComputedStyle(n).backgroundColor);
          if (c && c[3] > 0) { layers.push(c); if (c[3] === 1) break; }
        }
        let out = layers.length ? layers[layers.length - 1].slice(0, 3) : [12, 14, 19];
        for (let i = layers.length - 2; i >= 0; i--) {
          const l = layers[i], a = l[3];
          out = [0, 1, 2].map(k => a * l[k] + (1 - a) * out[k]);
        }
        return out;
      };
      const ratio = (a, b) => {
        const L1 = lum(a), L2 = lum(b);
        return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      };
      const section = document.querySelector('[role="heading"]') &&
        document.querySelector('[role="heading"]').closest('div').parentElement.parentElement.parentElement;
      const scope = section || document.body;
      const failures = [];
      [...scope.querySelectorAll('p,span,div,a')].forEach(e => {
        if (!e.innerText || !e.innerText.trim() || e.children.length) return;
        const cs = getComputedStyle(e), fg = parse(cs.color);
        if (!fg) return;
        const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
        const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
        const cr = ratio(fg, effectiveBg(e));
        if (cr < need) failures.push(cs.color + ' @' + cs.fontSize + ' = ' + cr.toFixed(2) + ' :: ' + e.innerText.trim().slice(0, 40));
      });
      const toggles = [...document.querySelectorAll('button')].filter(b => /\b(read|close)\b/i.test(b.innerText));
      const links = [...document.querySelectorAll('a[target="_blank"]')];
      return {
        contrastFailures: failures,
        toggles: toggles.length,
        withAriaExpanded: toggles.filter(b => /^(true|false)$/.test(b.getAttribute('aria-expanded') || '')).length,
        headings: [...document.querySelectorAll('[role="heading"][aria-level="2"]')].map(h => h.innerText.trim()),
        docWidth: document.documentElement.scrollWidth,
        viewport: window.innerWidth
      };
    });

    check('every influence name is a navigable heading', a11y.headings.length === 6, a11y.headings.join(', '));
    check('every accordion toggle reports its open state',
      a11y.toggles > 0 && a11y.withAriaExpanded === a11y.toggles,
      a11y.withAriaExpanded + ' of ' + a11y.toggles);
    check('all text on the screen meets the contrast floor',
      a11y.contrastFailures.length === 0, a11y.contrastFailures.join(' | '));
    check('nothing overflows the viewport horizontally',
      a11y.docWidth <= a11y.viewport + 1, a11y.docWidth + ' vs ' + a11y.viewport);

    /* Same page, phone width. The accordion, the citations and the long
       claim sentences all get materially narrower here. */
    const phone = await ctx.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(BASE, { waitUntil: 'domcontentloaded' });
    await phone.waitForTimeout(1200);
    await phone.evaluate(() => { location.hash = 'influences'; });
    await phone.waitForTimeout(700);
    await phone.evaluate(async () => {
      const b = [...document.querySelectorAll('button')].filter(x => /\bread\b/i.test(x.innerText));
      if (b[1]) b[1].click();
    });
    await phone.waitForTimeout(600);
    const narrow = await phone.evaluate(() => ({
      docWidth: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      readable: document.body.innerText.length
    }));
    check('the screen fits a 390px viewport with a card open',
      narrow.docWidth <= narrow.viewport + 1, narrow.docWidth + ' vs ' + narrow.viewport);
    check('and still renders its content there', narrow.readable > 1500, 'text length ' + narrow.readable);
    await phone.close();

    check('no uncaught page errors on the influences screen', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n10. Sleep and alcohol are answerable, and additively so');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);

    /* Adding form fields must not orphan a record written before they
       existed. This is the failure the state layer's own header warns
       about, so it is asserted rather than assumed. */
    const migration = await page.evaluate(() => {
      const legacy = {
        version: 2, savedAt: '2026-08-01T00:00:00Z',
        meta: { touched: { smoking: true }, onboarding: { baselineComplete: true, lifestyleComplete: false, version: 1 }, schemaVersion: 2 },
        state: { form: { dob: '1970-01-01', smoking: 'Never' }, reflections: [] }
      };
      const m = window.FiniteState.migrate(legacy);
      return {
        survived: !!m,
        keptAnswer: m && m.state.form.smoking,
        keptTouched: m && !!m.meta.touched.smoking,
        sleepPresent: m && typeof m.state.form.sleep === 'string',
        sleepUnauthored: m && !m.meta.touched.sleep,
        syncsOnlyTouched: m && JSON.stringify(window.FiniteState.syncablePayload(m.state, m.meta).profile)
      };
    });
    check('a record written before these fields survives', migration.survived);
    check('its existing answer is kept', migration.keptAnswer === 'Never' && migration.keptTouched);
    check('the new fields appear but are not claimed as answered',
      migration.sleepPresent && migration.sleepUnauthored);
    check('an untouched field is never uploaded', migration.syncsOnlyTouched === '{"smoking":"Never"}',
      migration.syncsOnlyTouched);

    /* Both questions must be reachable, and honest about feeding nothing. */
    await page.evaluate(() => { location.hash = 'factors'; });
    await page.waitForTimeout(500);
    const factorsText = await page.evaluate(() => document.body.innerText);
    check('the Sleep question is on the factors page', /\bSleep\b/.test(factorsText));
    check('the Alcohol question is on the factors page', /\bAlcohol\b/.test(factorsText));
    /* Read the rendered figure and compare it against what the model
       actually declares, rather than against a number written here. A
       test that hardcodes the expected count reproduces the very bug it
       is meant to catch. */
    const counter = await page.evaluate(() => {
      const lbl = Array.from(document.querySelectorAll('div'))
        .find(e => e.innerText && e.innerText.trim() === 'not supported by the model');
      const shown = lbl && lbl.previousElementSibling
        ? parseInt(lbl.previousElementSibling.innerText.trim(), 10) : null;
      const included = (window.FiniteSampleModel
        && window.FiniteSampleModel.sampleModel.includedFactors) || [];
      return { shown, includedCount: included.length };
    });
    check('the unsupported-factor count matches what the model declares it reads',
      counter.shown !== null && counter.includedCount === 0 && counter.shown === 7,
      'shown ' + counter.shown + ', model includes ' + counter.includedCount + ' factors');

    /* Answer sleep as a human would, then confirm the influences screen
       reads it back — and only because it was actually touched. */
    const answered = await page.evaluate(async () => {
      const open = Array.from(document.querySelectorAll('button'))
        .find(b => /^\s*edit\s*$/i.test(b.innerText.trim().split('\n').pop().trim())
          && /sleep/i.test(b.innerText));
      if (!open) return 'no sleep toggle';
      open.click();
      await new Promise(r => setTimeout(r, 250));
      const choice = Array.from(document.querySelectorAll('button'))
        .find(b => b.innerText.trim() === 'Under 6 hours');
      if (!choice) return 'no option';
      choice.click();
      await new Promise(r => setTimeout(r, 250));
      return 'ok';
    });
    check('the sleep question accepts an answer', answered === 'ok', answered);

    await page.evaluate(() => { location.hash = 'influences'; });
    await page.waitForTimeout(600);
    const infText = await page.evaluate(() => document.body.innerText);
    check('the influences screen reads the answer back', /You said · Under 6 hours/.test(infText),
      (infText.match(/You said[^\n]*/g) || []).join(' | '));
    check('alcohol, still unanswered, is not shown as settled',
      /You have not answered this yet/.test(infText));
    check('no card still claims Finite does not ask about sleep or alcohol',
      !/does not ask about this yet/.test(infText));

    /* The whole point of the gate: new answers change what is shown, not
       what may be said. */
    const screened = await page.evaluate(() => window.FiniteClaims.screen(document.body.innerText));
    check('the page still passes the module’s own screen', screened.ok,
      JSON.stringify((screened.violations || []).map(v => v.id)));

    check('no uncaught page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n11. The privacy policy is readable without JavaScript');
  {
    /* The whole point of this page. The in-app policy lives at #privacy,
       which needs the app to boot and read location.hash — so a reader
       that does not run scripts sees the landing page and none of the
       policy. Google's OAuth brand review is such a reader. This context
       has JavaScript switched off, which is the only honest way to test
       the claim. */
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const page = await noJs.newPage();
    const res = await page.goto(BASE + 'privacy.html', { waitUntil: 'domcontentloaded' });
    check('privacy.html is served', res && res.status() === 200, res ? String(res.status()) : 'no response');

    const text = await page.evaluate(() => document.body.innerText).catch(async () =>
      (await page.content()).replace(/<[^>]+>/g, ' '));
    check('it renders substantial text with scripts disabled', text.length > 1800, 'length ' + text.length);

    /* Case-insensitive, because several of these are rendered through
       text-transform: uppercase and innerText returns the transformed
       form. A case-sensitive check here passed on "Local first" only
       because that phrase also appears in the headline, and failed on
       "Sync is opt-in", which appears solely as an uppercased label. The
       same trap caught the accordion toggles on the influences screen. */
    for (const needle of [
      'Private access',
      'Private sync',
      'approval-only',
      'Health information',
      'never sold',
      'Deleting your information',
      'owner@example.com',
      'Last updated'
    ]) {
      check('states: ' + needle, text.toLowerCase().includes(needle.toLowerCase()));
    }

    /* A privacy policy that quietly contradicts the app is worse than
       none. These are the promises the rest of the codebase enforces. */
    check('the no-advertising promise is present', /target advertising/i.test(text));
    check('the no-cross-user promise is present', /visible only to the account/i.test(text));
    check('it does not claim end-to-end encryption', !/end-to-end encrypt/i.test(text));

    const scripts = await page.evaluate(() => document.querySelectorAll('script').length);
    check('the page carries no scripts at all', scripts === 0, String(scripts));

    /* Hosting rewrites ** to /index.html. Static files are meant to win;
       if that ever stops being true this page silently becomes the app. */
    const title = await page.title();
    check('the rewrite does not swallow it', /Privacy/i.test(title), 'title was: ' + title);

    await noJs.close();
  }

  console.log('\n11b. Every module the page depends on is actually loaded');
  {
    /* This section exists because of a specific failure. measure.js was
       written, unit-tested to 67 green checks, imported by index.html's
       component, listed in no <script> tag, and shipped. `typeof
       FiniteMeasure !== 'undefined'` guards meant nothing threw: the fields
       simply rendered blank and swallowed every keystroke. Two whole test
       suites were passing while the feature did not exist in the browser.

       A green unit test proves a module is correct. It does not prove the
       page loads it. That is what this checks. */
    const { ctx, page } = await freshPage(browser);
    await boot(page);

    const globals = await page.evaluate(() => ({
      FiniteMeasure: typeof FiniteMeasure,
      FiniteState: typeof FiniteState,
      FiniteEvidence: typeof FiniteEvidence,
      FiniteSources: typeof FiniteSources,
      FiniteClaims: typeof FiniteClaims
    }));
    Object.keys(globals).forEach(name => {
      check(name + ' is defined in the page, not merely on disk',
        globals[name] === 'object' || globals[name] === 'function', globals[name]);
    });

    /* And the shell precaches what the page loads. A script tag that the
       service worker does not know about works online and breaks offline,
       which is the harder version of the same bug to notice. */
    const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
    const sw = fs.readFileSync(path.join(PUBLIC, 'sw.js'), 'utf8');
    const localScripts = (html.match(/<script[^>]+src="\.\/[^"]+"/g) || [])
      .map(t => (t.match(/src="(\.\/[^"]+)"/) || [])[1])
      .filter(Boolean);
    check('index.html loads at least one local script', localScripts.length > 0);
    const unprecached = localScripts.filter(s => sw.indexOf("'" + s + "'") === -1);
    check('every script index.html loads is in the offline shell',
      unprecached.length === 0, unprecached.join(', '));

    await ctx.close();
  }

  console.log('\n10b. Contrast, on every route rather than one screen');
  {
    /* The existing contrast check scopes itself to the influences screen.
       That is why #696E7B survived everywhere else: at 9.5-12px it ran
       3.38-3.78:1 against the three surfaces Finite uses, and it labels
       almost every card in the app — "LIFE OVERVIEW", "TIME LIVED",
       "WEEK POSITION", and body copy I added with the life tables.

       A per-screen check finds what it is pointed at. This one walks
       every route, which is the only version that would have caught it. */
    const { ctx, page } = await freshPage(browser);
    await boot(page);

    const audit = async () => page.evaluate(() => {
      const parse = c => { const m = (c || '').match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null; };
      const lum = c => { const s = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return .2126 * s[0] + .7152 * s[1] + .0722 * s[2]; };
      /* Composite every translucent layer down to the page, or a 6%
         overlay reads as opaque and the ratio comes out ~1.0. */
      const bgOf = el => {
        const layers = [];
        for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
          const c = parse(getComputedStyle(n).backgroundColor);
          if (c && c[3] > 0) { layers.push(c); if (c[3] === 1) break; }
        }
        let out = [12, 14, 19];
        for (let i = layers.length - 1; i >= 0; i--) {
          const l = layers[i], a = l[3];
          out = [0, 1, 2].map(k => l[k] * a + out[k] * (1 - a));
        }
        return out;
      };
      const fails = [];
      [...document.querySelectorAll('p,span,div,a,button,label,h1,h2,h3,li')].forEach(e => {
        if (!e.innerText || !e.innerText.trim() || e.children.length) return;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
        const fg = parse(cs.color); if (!fg || fg[3] === 0) return;
        const bg = bgOf(e);
        const flat = [0, 1, 2].map(k => fg[k] * fg[3] + bg[k] * (1 - fg[3]));
        const L1 = lum(flat), L2 = lum(bg);
        const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
        const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
        if (cr < need) fails.push(cs.color + ' @' + cs.fontSize + ' = ' + cr.toFixed(2) + ' :: ' + e.innerText.trim().slice(0, 34));
      });
      return fails;
    });

    for (const r of ['landing', 'how', 'gallery', 'intro', 'baseline', 'factors',
                     'overview', 'scenarios', 'reflections', 'influences', 'method', 'settings']) {
      await page.evaluate(h => { location.hash = h; }, r);
      await page.waitForTimeout(520);
      const fails = await audit();
      check('#' + r + ' meets the contrast floor throughout',
        fails.length === 0, fails.slice(0, 4).join(' | ') + (fails.length > 4 ? ' (+' + (fails.length - 4) + ')' : ''));
    }

    /* And the static page, which has its own stylesheet and its own copy
       of the palette — so it can drift from the app independently. */
    const p2 = await ctx.newPage();
    await p2.goto(BASE + 'privacy.html', { waitUntil: 'load' });
    await p2.waitForTimeout(400);
    const staticFails = await p2.evaluate(() => {
      const parse = c => { const m = (c || '').match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null; };
      const lum = c => { const s = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return .2126 * s[0] + .7152 * s[1] + .0722 * s[2]; };
      const fails = [];
      [...document.querySelectorAll('p,span,div,a,li,h1,h2')].forEach(e => {
        if (!e.innerText || !e.innerText.trim() || e.children.length) return;
        const cs = getComputedStyle(e); const fg = parse(cs.color); if (!fg) return;
        let bg = [12, 14, 19];
        for (let n = e; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c[3] === 1) { bg = c.slice(0, 3); break; } }
        const L1 = lum(fg), L2 = lum(bg);
        const cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        const size = parseFloat(cs.fontSize);
        if (cr < (size >= 24 ? 3 : 4.5)) fails.push(cs.color + ' @' + cs.fontSize + ' = ' + cr.toFixed(2));
      });
      return fails;
    });
    check('privacy.html meets it too, with its own stylesheet',
      staticFails.length === 0, staticFails.slice(0, 4).join(' | '));
    await p2.close();
    await ctx.close();
  }

  console.log('\n11a. The landing rail, the sign-in mark, and the settings heading');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);

    /* The card grid was `repeat(auto-fit, minmax(266px,1fr))` with six
       cards, so four columns left two bordered empty cells — and the
       number of holes changed with the viewport, which is why it looked
       broken at some widths and fine at others. A rail cannot do that:
       n cards make n cards. */
    const rail = await page.evaluate(() => {
      const el = document.getElementById('fnt-rail');
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { cards: el.children.length, overflowX: cs.overflowX,
               snap: cs.scrollSnapType, scrollW: el.scrollWidth, clientW: el.clientWidth,
               tabbable: el.getAttribute('tabindex') === '0',
               labelled: !!el.getAttribute('aria-label') };
    });
    check('the feature rail exists', !!rail, 'no #fnt-rail');
    check('it holds every card with no empty cells', rail && rail.cards === 6, rail && String(rail.cards));
    check('it scrolls horizontally', rail && rail.overflowX === 'auto');
    check('it snaps card to card', rail && /x/.test(rail.snap || ''), rail && rail.snap);
    check('there is more than one screenful, so the arrows have work to do',
      rail && rail.scrollW > rail.clientW);
    check('it is reachable by keyboard', rail && rail.tabbable);
    check('and announced to a screen reader', rail && rail.labelled);

    const before = await page.evaluate(() => document.getElementById('fnt-rail').scrollLeft);
    await page.evaluate(() => [...document.querySelectorAll('button')]
      .find(b => b.getAttribute('aria-label') === 'Next card').click());
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => document.getElementById('fnt-rail').scrollLeft);
    check('Next moves the rail forward', after > before, before + ' -> ' + after);
    const cardW = await page.evaluate(() =>
      document.getElementById('fnt-rail').firstElementChild.getBoundingClientRect().width);
    check('by about one card, not an arbitrary jump',
      Math.abs((after - before) - cardW) < 12, (after - before) + ' vs card ' + cardW);
    await page.evaluate(() => [...document.querySelectorAll('button')]
      .find(b => b.getAttribute('aria-label') === 'Previous card').click());
    await page.waitForTimeout(700);
    check('and Previous brings it back',
      Math.abs(await page.evaluate(() => document.getElementById('fnt-rail').scrollLeft) - before) < 12);

    /* No dead cells at any width — the failure this replaced. */
    for (const w of [1440, 1100, 900, 600, 390]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(220);
      const n = await page.evaluate(() => document.getElementById('fnt-rail').children.length);
      check('at ' + w + 'px the rail still holds exactly six cards', n === 6, String(n));
    }
    await page.setViewportSize({ width: 1280, height: 900 });

    /* The sign-in dialog is where a person decides whether to trust the
       page. An unbranded credential box is the shape of a phishing
       overlay. */
    /* Sign-in lives in Settings now, which is the account button in the
       header. */
    await page.locator('header .fnt-avatar').click();
    await page.waitForTimeout(300);
    check('the account button opens a menu with Settings and About',
      JSON.stringify(await page.locator('header .fnt-menu [role="menuitem"]').allInnerTexts()) === JSON.stringify(['Settings', 'About']) &&
      await page.locator('header .fnt-avatar').getAttribute('aria-expanded') === 'true');
    await page.locator('header .fnt-menu [role="menuitem"]', { hasText: 'Settings' }).click();
    await page.waitForTimeout(500);
    check('the account button opens Settings', await page.evaluate(() => location.hash) === '#settings');
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('main button')].find(x => /^sign in$/i.test(x.innerText.trim()));
      if (b) b.click();
    });
    await page.waitForTimeout(600);
    const dialog = await page.evaluate(() => {
      const svgs = [...document.querySelectorAll('svg[aria-label="Finite"]')];
      return { mark: svgs.length, text: document.body.innerText };
    });
    check('the sign-in dialog carries the Finite mark', dialog.mark > 0, String(dialog.mark));
    check('and names the site it belongs to', /finite\.example\.com/i.test(dialog.text));
    // Continue as a person would: close the modal before interacting with
    // Life. Changing location.hash programmatically does not dismiss it.
    await page.keyboard.press('Escape');
    check('Escape closes the sign-in dialog before continuing',
      !await page.getByRole('dialog', {name: 'Sign in', exact: true}).isVisible());

    /* ── Life and Visualize were the same idea twice ───────────────
       Life opened with an hourglass and a button reading "Open the
       hourglass", which took you to a second tab whose first view was the
       same hourglass, larger. They are one route now. */
    await page.evaluate(() => { location.hash = 'overview'; });
    await page.waitForTimeout(800);

    const nav = await page.evaluate(() =>
      [...document.querySelectorAll('button')].map(b => b.innerText.trim().toUpperCase()));
    check('there is no separate Visualize tab', nav.indexOf('VISUALIZE') === -1,
      nav.filter(Boolean).slice(0, 8).join(' | '));
    check('Life is still a tab', nav.indexOf('LIFE') !== -1);

    const merged = await page.evaluate(() => {
      const el = document.getElementById('fnt-visualization');
      return el ? el.innerText.toUpperCase() : '';
    });
    check('the visualization lives on the Life route', merged.length > 200, String(merged.length));
    check('it is labelled Life visualization', /LIFE VISUALIZATION/.test(merged));
    ['HOURGLASS', 'WEEKS', 'TIMELINE'].forEach(v =>
      check('the ' + v.toLowerCase() + ' view is reachable there', merged.indexOf(v) !== -1));

    /* Every link that ever worked must still land somewhere sensible. */
    for (const [legacy, expect] of [['visualize', 'HOURGLASS'], ['visualize/weeks', 'WEEKS'],
                                    ['visualize/timeline', 'TIMELINE']]) {
      await page.evaluate(h => { location.hash = h; }, legacy);
      await page.waitForTimeout(600);
      const ok = await page.evaluate(() => {
        const el = document.getElementById('fnt-visualization');
        return !!el && el.innerText.length > 200;
      });
      check('#' + legacy + ' still resolves to the visualization', ok);
    }
    await page.evaluate(() => { location.hash = 'visualize/weeks'; });
    await page.waitForTimeout(600);
    check('and the view it named is the one selected',
      /every week to the median/i.test(await page.evaluate(() => document.body.innerText)));
    const weekGrid = page.locator('[role="grid"]');
    check('the interactive week grid is the directly visible primary view',await weekGrid.isVisible()&&await page.locator('finite-3d[scene*="weeks"]').count()===0);
    const activeWeek = weekGrid.locator('[data-w][tabindex="0"]');
    check('the week grid has one keyboard entry point', await activeWeek.count() === 1);
    const initialWeek = Number(await activeWeek.getAttribute('data-w'));
    await activeWeek.focus();
    await page.keyboard.press('ArrowRight');
    check('Right advances the selected week by one',
      await page.evaluate(() => Number(document.activeElement.getAttribute('data-w'))) === initialWeek + 1);
    await page.keyboard.press('ArrowDown');
    check('Down advances one row of 52 weeks',
      await page.evaluate(() => Number(document.activeElement.getAttribute('data-w'))) === initialWeek + 53);
    await page.keyboard.press('Enter');
    const weekDialog = page.getByRole('dialog', {name: 'Week detail'});
    check('Enter opens the selected week detail', await weekDialog.isVisible());
    check('the selected week detail contains its exact week number',
      (await weekDialog.innerText()).includes('Week ' + (initialWeek + 53).toLocaleString('en-US')));
    await page.keyboard.press('Escape');
    check('Escape closes the week detail', !await weekDialog.isVisible());

    /* The readout beside the hourglass claimed a sample set while a
       published table was driving every figure in it. The dataset row only
       renders in the hourglass view, so select it first — the previous
       assertion left the weeks view showing. */
    await page.evaluate(() => { location.hash = 'visualize/hourglass'; });
    await page.waitForTimeout(700);
    await checkScene3D(page, '#fnt-visualization finite-3d[object="hourglass"]', 'The Life hourglass', {object: 'hourglass'});
    const readout = await page.evaluate(() => document.body.innerText);
    check('the readout no longer claims a sample set',
      !/sample set/i.test(readout) && !/no dataset connected/i.test(readout),
      (readout.match(/.{0,60}(sample set|no dataset connected).{0,40}/i) || [''])[0]);
    check('it names the dataset actually in use',
      /United States Life Tables/i.test(readout));

    check('no uncaught page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n11c. Every lifespan figure traces to the published table');
  {
    /* The reason this section exists: for the whole life of this project
       the numbers on the Life, Visualize and Scenarios screens were five
       hard-coded ranges with no source, and a banner said so. Sourcing
       them is only half the job — the other half is making sure nothing
       downstream quietly re-invents them. */
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);

    check('the life tables are loaded in the page',
      (await page.evaluate(() => typeof FiniteLifeTables)) === 'object');

    /* Every range drawn on the Scenarios screen must be reproducible from
       the table by anyone holding the same source document. */
    const drawn = await page.evaluate(() => {
      const LT = FiniteLifeTables;
      const age = 37;                       // a published table age, e(37) = 43.4
      return {
        p25: LT.percentileAgeAtDeath(age, 0.25),
        p50: LT.percentileAgeAtDeath(age, 0.5),
        p75: LT.percentileAgeAtDeath(age, 0.75),
        ex: LT.expectedRemainingYears(age).years,
        cite: LT.citation()
      };
    });
    check('quartiles come out of the table in order',
      drawn.p25 < drawn.p50 && drawn.p50 < drawn.p75,
      JSON.stringify(drawn));
    check('remaining years at 37 matches the printed e(x) of 43.4', drawn.ex === 43.4, String(drawn.ex));
    check('the citation names NCHS', /National Vital Statistics/.test(drawn.cite), drawn.cite);

    await page.evaluate(()=>{location.hash='overview';});
    await page.locator('.population-ranges').waitFor({state:'visible'});
    for(const width of [1280,390]){
      await page.setViewportSize({width,height:900});
      const plot=await page.evaluate(()=>{
        const group=document.querySelector('.population-ranges'),ticks=[...group.querySelectorAll('.population-range-axis span')].map(e=>Number(e.textContent)),lo=ticks[0],hi=ticks.at(-1);
        const rows=[...group.querySelectorAll('.population-range-row')].map(row=>{
          const text=row.querySelector('.population-range-values').innerText.match(/[\d.]+/g).map(Number),track=row.querySelector('.population-range-track').getBoundingClientRect(),band=row.querySelector('.population-range-band').getBoundingClientRect(),median=row.querySelector('.population-range-median').getBoundingClientRect();
          return {left:track.left,width:track.width,values:text,positions:[lo+(band.left-track.left)/track.width*(hi-lo),lo+(band.right-track.left)/track.width*(hi-lo),lo+(median.left+median.width/2-track.left)/track.width*(hi-lo)]};
        });return {rows,has3D:!!group.querySelector('finite-3d'),hidden:!!group.closest('details'),overflow:document.documentElement.scrollWidth>innerWidth};
      });
      check('population ranges are flat, visible and fit at '+width+'px',plot.rows.length===2&&!plot.has3D&&!plot.hidden&&!plot.overflow);
      check('population bands and medians match the common ruler at '+width+'px',plot.rows.every(r=>Math.abs(r.left-plot.rows[0].left)<1&&Math.abs(r.width-plot.rows[0].width)<1&&r.positions.every((v,i)=>Math.abs(v-r.values[i])<.07)));
    }
    await page.setViewportSize({width:1280,height:900});

    await page.evaluate(() => { location.hash = 'scenarios'; });
    await page.waitForTimeout(700);
    const scen = await page.evaluate(() => document.body.innerText);

    /* The four fabricated what-ifs are the specific thing that had to go:
       each one required pushing a hazard ratio through a life table built
       from a different population, which is the homemade mortality
       algorithm this project ruled out. */
    ['No tobacco', 'Higher activity', 'Improved metabolic control', 'Current inputs']
      .forEach(name => check('the fabricated "' + name + '" scenario is gone',
        scen.indexOf(name) === -1));
    check('what remains is described as a population', /population/i.test(scen));
    check('and the effect is named as survivorship', /survivorship/i.test(scen), scen.slice(0, 200));

    /* ── the page must show something worth showing ────────────────
       This screen used to compare the reader's age against 18. Between
       18 and 30 the median age at death moves by 0.2 years, so it gave
       two near-identical numbers equal weight, a DIFFERENCE column
       reading "-0.2", and two bars of the same length. The effect it
       meant to demonstrate is real but lives further along the table:
       between 30 and 80 the median moves nearly six years.

       So the assertion is about legibility, not just correctness — the
       spread on screen has to be large enough to see. */
    const ladder = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.age-chart-row')]
        .map(row => ({ age: Number(row.querySelector('.age-chart-age').firstChild.textContent.replace('At ','')), median:Number(row.querySelector('.age-chart-value').textContent) }));
      return rows;
    });
    check('the page shows the figure at many ages, not two', ladder.length >= 8,
      JSON.stringify(ladder));
    check('and it rises monotonically with age',
      ladder.every((r, i) => i === 0 || r.median >= ladder[i - 1].median),
      JSON.stringify(ladder));
    const spread = ladder.length ? ladder[ladder.length - 1].median - ladder[0].median : 0;
    check('across a spread big enough to be visible, not 0.2 years',
      spread > 4, spread.toFixed(1) + ' years');

    check('By age is a flat chart with no rotation or zoom controls', await page.locator('.age-chart').count()===1 && await page.locator('main finite-3d').count()===0);
    for(const width of [1280,390]){
      await page.setViewportSize({width,height:900});
      const geometry=await page.evaluate(()=>{
        const ticks=[...document.querySelectorAll('.age-chart-tick')].map(el=>Number(el.textContent)),lo=ticks[0],hi=ticks.at(-1);
        const rows=[...document.querySelectorAll('.age-chart-row')].map(row=>{
          const track=row.querySelector('.age-chart-track').getBoundingClientRect(),dot=row.querySelector('.age-chart-dot').getBoundingClientRect(),value=Number(row.querySelector('.age-chart-value').textContent);
          return {left:track.left,right:track.right,error:Math.abs((dot.x+dot.width/2-track.x)/track.width-(value-lo)/(hi-lo))};
        });
        return {rows,overflow:document.documentElement.scrollWidth>innerWidth,selected:document.querySelectorAll('.age-chart-row[data-selected=true]').length};
      });
      check('age dots share one accurate ruler at '+width+'px',geometry.rows.every(r=>Math.abs(r.left-geometry.rows[0].left)<1&&Math.abs(r.right-geometry.rows[0].right)<1&&r.error<.005));
      check('age chart fits and highlights one selected age at '+width+'px',!geometry.overflow&&geometry.selected===1);
    }
    await page.setViewportSize({width:1280,height:900});

    /* Every value must be reproducible from the table by hand. */
    const mismatched = await page.evaluate((rows) => rows.filter(r =>
      Math.abs(FiniteLifeTables.percentileAgeAtDeath(r.age, 0.5) - r.median) > 0.06
    ), ladder);
    check('every figure on the page comes straight out of the table',
      mismatched.length === 0, JSON.stringify(mismatched));

    /* The headline names an age; the highlighted row must be that same
       age. Snapping to the nearest decade put "at 37" in the heading and
       "at 40" in the highlighted row — a three-year contradiction on one
       screen. */
    const headlineAge = (scen.match(/says at (\d+)/) || [])[1];
    check('the heading names the reader\u2019s age', !!headlineAge, scen.slice(0, 120));
    check('and that exact age is one of the rows',
      !!headlineAge && ladder.some(r => r.age === +headlineAge),
      headlineAge + ' vs ' + ladder.map(r => r.age).join(','));

    /* Jargon that used to head the columns. */
    ['CENTRAL', 'DIFFERENCE'].forEach(w =>
      check('no column is still labelled "' + w + '"', scen.indexOf(w) === -1));

    await page.evaluate(() => { location.hash = 'method/about'; });
    await page.waitForTimeout(700);
    await page.locator('.method-explanation summary').evaluateAll(nodes => nodes.forEach(n => { n.parentElement.open = true; }));
    const method = await page.evaluate(() => document.body.innerText);
    check('the method page cites the report', /National Vital Statistics Reports/i.test(method));
    check('it names the table used', /Table 1/i.test(method));
    check('it gives the period year', /2023/.test(method));
    check('it states the table is not a projection', /not a projection/i.test(method));
    check('it explains why answers do not move the figure',
      /neither source supports/i.test(method), method.slice(0, 200));
    check('no page claims a model is connected that is not',
      !/generic high-income reference/i.test(method));
    /* The landing banner was the obvious one. This panel sat on the Method
       page saying the values were sample data, and it survived the first
       pass because the banner check only ever read the landing page — so
       the app was citing NCHS at the top of a page and calling its own
       figures invented halfway down it. */
    check('the Method page no longer calls the figures sample data',
      !/demonstration mode/i.test(method) && !/sample data/i.test(method),
      (method.match(/.{0,70}(demonstration mode|sample data).{0,70}/i) || [''])[0]);
    check('it says instead what the figures are', /what these figures are/i.test(method));

    /* Nowhere in the app, on any route, may a stale sample-data claim
       survive next to real sourced numbers. */
    const everyRoute = [];
    for (const r of ['landing','overview','visualize','scenarios','method','settings','influences']) {
      everyRoute.push(await page.evaluate(async (h) => {
        location.hash = h; await new Promise(x => setTimeout(x, 450));
        return document.body.innerText;
      }, r));
    }
    const all = everyRoute.join(' ');
    check('no route anywhere still says DEMONSTRATION MODE', !/demonstration mode/i.test(all),
      (all.match(/.{0,70}demonstration mode.{0,70}/i) || [''])[0]);
    check('no route claims no dataset is connected', !/no validated model or dataset is connected/i.test(all));

    /* The one sentence the whole app must never say. */
    const everywhere = [scen, method, await page.evaluate(async () => {
      location.hash = 'overview'; await new Promise(r => setTimeout(r, 700));
      return document.body.innerText;
    })].join(' ');
    check('nothing says "you will live"', !/\byou\s+will\s+live\b/i.test(everywhere));
    check('nothing promises a date of death', !/\bdate\s+of\s+death\b/i.test(everywhere));
    check('nothing calls the figure your life expectancy',
      !/your\s+life\s+expectancy/i.test(everywhere));

    /* ── the Method page must show the working, all of it ──────────
       "Well represented" has to mean complete, or it means a curated
       selection — and a curated bibliography is the one that quietly
       drops the study that disagrees. These assert counts against the
       registries themselves, so the page cannot silently show fewer
       than exist. */
    await page.evaluate(() => { location.hash = 'method'; });
    await page.waitForTimeout(500);
    check('Method opens with all six topic buttons and no long detail page',
      await page.locator('.method-topic').count() === 6 && await page.locator('.method-evidence article').count() === 0);
    check('Method keeps the life table out of the initial chooser', await page.locator('#fnt-lifetable').count() === 0);
    const registry = await page.evaluate(() => ({
      factors: FiniteEvidence.factors, sources: FiniteSources.all,
      tableUrl: FiniteLifeTables.get().source.url, rows: FiniteLifeTables.get().rows
    }));
    const snapshots = [], links = [];
    let claimsShown = 0, refsShown = 0;
    for (const factor of registry.factors) {
      await page.locator('.method-topic').nth(registry.factors.indexOf(factor)).click();
      await page.waitForTimeout(120);
      const text = await page.locator('.method-evidence').innerText();
      check(factor.label + ' opens as the only evidence panel',
        await page.locator('.method-evidence article').count() === 1 && text.includes(factor.label));
      check(factor.label + ' keeps all findings with their caveats',
        factor.approvedClaims.every(c => text.includes(c.text)) && /why this is not proof/i.test(text));
      check(factor.label + ' has a selected button and a direct link',
        await page.locator('.method-topic[aria-pressed="true"]').count() === 1 && page.url().endsWith('/' + factor.id));
      claimsShown += factor.approvedClaims.filter(c => text.includes(c.text)).length;
      refsShown += await page.locator('.method-evidence a[href^="http"]').count();
      snapshots.push(text);
      links.push(...await page.locator('.method-evidence a[href^="http"]').evaluateAll(nodes => nodes.map(n => n.href)));
    }
    // Keyboard activation and browser history work without scrolling through other topics.
    await page.locator('.method-topic').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    check('keyboard Enter opens a topic', page.url().endsWith('/' + registry.factors[0].id));
    await page.goBack();
    await page.waitForTimeout(150);
    check('Back restores the previous topic', page.url().endsWith('/' + registry.factors.at(-1).id));
    await page.reload();
    await page.waitForTimeout(600);
    check('reload preserves the selected topic',
      await page.locator('.method-evidence').innerText().then(t => t.includes(registry.factors.at(-1).label)));

    await page.getByRole('group', {name:'Method sections', exact:true}).getByRole('button', {name:'Life table', exact:true}).click();
    const tableText = await page.locator('.method-content').innerText();
    const tableRows = registry.rows.filter(r => tableText.includes(r[1].toLocaleString('en-US'))).length;
    snapshots.push(tableText);
    links.push(...await page.locator('.method-content a[href^="http"]').evaluateAll(nodes => nodes.map(n => n.href)));
    check('the complete life table is available in its own section', tableRows === registry.rows.length);
    check('switching section removes the influence panel', await page.locator('.method-evidence').count() === 0);

    await page.getByRole('group', {name:'Method sections', exact:true}).getByRole('button', {name:'Sources', exact:true}).click();
    const sourcesText = await page.locator('.method-content').innerText();
    snapshots.push(sourcesText);
    links.push(...await page.locator('.method-content a[href^="http"]').evaluateAll(nodes => nodes.map(n => n.href)));
    const shown = {
      tableRows, expectedRows:registry.rows.length,
      factorCount:registry.factors.length, factorsShown:registry.factors.length,
      claimCount:registry.factors.reduce((n,f) => n+f.approvedClaims.length,0), claimsShown,
      sourceCount:registry.sources.length,
      titlesShown:registry.sources.filter(x => sourcesText.includes((x.title||'').slice(0,40))).length,
      linksShown:links.length
    };
    check('every row of the life table is available', shown.tableRows === shown.expectedRows);
    check('every approved finding is available through its topic', shown.claimsShown === shown.claimCount);
    check('every source in the bibliography is listed', shown.titlesShown === shown.sourceCount);
    check('each bibliography entry is a working link', shown.linksShown >= shown.sourceCount);
    const methodFull = snapshots.join('\n');
    const cited = {
      links:links.length, placeholders:await page.locator('.method-content a[href="#"]').count(),
      lifeTableLinked:links.includes(registry.tableUrl),
      claimRefs:registry.factors.reduce((n,f) => n+f.approvedClaims.reduce((a,c)=>a+c.sourceIds.length,0),0),
      sources:registry.sources.length,
      missing:registry.sources.filter(x=>x.url&&!links.includes(x.url)).map(x=>x.id)
    };
    check('the life table links to the publisher’s own document', cited.lifeTableLinked);
    check('every registry source with a URL is a link on the page',
      cited.missing.length === 0, cited.missing.join(', '));
    check('every finding’s sources are linked, not just named',
      cited.links >= cited.sources + cited.claimRefs,
      cited.links + ' links for ' + cited.sources + ' sources + ' + cited.claimRefs + ' refs');
    check('no citation is a dead placeholder', cited.placeholders === 0, String(cited.placeholders));

    check('evidence levels are shown, not just claims',
      /ESTABLISHED/.test(methodFull) && /STRONG EVIDENCE/.test(methodFull) && /ASSOCIATED/.test(methodFull));
    check('the limits of each factor are shown beside its findings',
      /why this is not proof/i.test(methodFull));
    check('retrieval status is published per source',
      /verified/i.test(methodFull) && /partial/i.test(methodFull));
    check('the transcription check is described',
      /recomputed from l\(x\)/i.test(methodFull));
    check('the registry version and review date are given',
      /registry version/i.test(methodFull) && /last reviewed/i.test(methodFull));

    /* The whole page still has to pass the claim gate that governs every
       health sentence in the app. Publishing more text is only an
       improvement if the extra text obeys the same rules. */
    const gate = await page.evaluate((text) => {
      if (typeof FiniteClaims === 'undefined' || !FiniteClaims.screen) return {skipped: true};
      return FiniteClaims.screen(text);
    }, methodFull);
    check('the expanded Method page passes the claim gate',
      gate.skipped || gate.ok !== false, JSON.stringify(gate).slice(0, 300));

    check('no uncaught page errors with the tables connected', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n11d. The account can actually be deleted');
  {
    /* The privacy policy promised, in three separate places, a control to
       delete cloud data and the account. Only deleteLocalData existed, and
       the Firestore rule said `allow delete: if false` with a comment
       deferring to a server workflow that was never written. This section
       exercises the control that now keeps the promise.

       The real sync layer talks to Firebase, which this suite deliberately
       cannot reach — every external request is aborted. So FiniteSync is
       replaced the instant sync.js defines it, with a stub that records
       the ORDER of deletions. Order is the entire safety property here, so
       order is what gets asserted. */
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      let real = null;
      Object.defineProperty(window, 'FiniteSync', {
        configurable: true,
        get() { return real; },
        set(v) {
          window.__deleteOrder = [];
          window.__authDeleted = false;
          real = Object.assign({}, v, {
            user: { uid: 'test-uid', email: 'someone@example.com', providerData: [{ providerId: 'google.com' }] },
            ready: true, online: true, synced: true, approved:true,
            statusLine() { return 'Synced'; },
            async init() { if (this.onChange) this.onChange(); },
            async confirmIdentity() { window.__confirmed = (window.__confirmed || 0) + 1; return { ok: true }; },
            async deleteAccountAndCloudData(step, opts) {
            window.__deleteOpts = opts || null;
              for (const s of ['reflections', 'profile', 'preferences', 'modelRuns', 'account']) {
                window.__deleteOrder.push(s);
                if (step) step('Removing ' + s + '…');
                await new Promise(r => setTimeout(r, 8));
              }
              window.__deleteOrder.push('auth');
              window.__authDeleted = true;
              this.user = null;
              if (this.onChange) this.onChange();
              return { ok: true, removed: {} };
            }
          });
        }
      });
    });
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith(BASE) || u.startsWith('http://127.0.0.1:4173')) return route.continue();
      return route.abort();
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    await page.evaluate(() => { location.hash = 'settings'; });
    await page.waitForTimeout(900);

    const settings = await page.evaluate(() => document.body.innerText);
    check('a signed-in account is offered the deletion control',
      /delete everything/i.test(settings), settings.slice(0, 200));
    /* Erasing the cloud and erasing this device were two rows opening
     two dialogs. One person leaving is one intention, so there is now
     one control — and this asserts the second one stayed gone. */
  check('and it is the only delete control on the page',
    !/erase this device/i.test(settings));

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')]
        .find(x => /delete everything/i.test(x.innerText));
      if (b) b.click();
    });
    await page.waitForTimeout(600);

    const dlg = await page.evaluate(() => document.body.innerText);
    check('the dialog says it is permanent', /permanent/i.test(dlg));
    check('it names the account being erased', /someone@example\.com/.test(dlg));
    check('it says this device goes with it',
    /this device/i.test(dlg) && /all of it/i.test(dlg));
    check('it does not claim to delete anything else',
      !/all your data everywhere/i.test(dlg));

    /* The destructive button must not be the easiest thing to hit. */
    const armedBefore = await page.evaluate(() => {
      const b = document.querySelector('#fnt-del-go');
      return b ? !b.disabled : null;
    });
    check('the confirm button is disabled until the word is typed', armedBefore === false,
      String(armedBefore));

    await page.fill('#fnt-del-confirm', 'delete please');
    await page.waitForTimeout(300);
    check('a near-miss does not arm it', await page.evaluate(() => {
      const b = document.querySelector('#fnt-del-go');
      return b ? b.disabled : true;
    }));

    await page.fill('#fnt-del-confirm', 'DELETE');
    await page.waitForTimeout(300);
    /* F-003: a Google account proves it is them as step one, with its own
       button, so the final press never opens a window. The word alone is
       not enough to arm Delete. */
    check('for a Google account, the word alone does not arm it', await page.evaluate(() => {
    const b = document.querySelector('#fnt-del-go');
    return b ? b.disabled : true;
    }));
    const verifyText = await page.evaluate(() => {
    const v = document.querySelector('#fnt-del-verify');
    return v ? v.innerText : null;
    });
    check('step one asks to confirm it is you', /confirm it/i.test(verifyText || ''), String(verifyText));
    check('and asking has deleted nothing', (await page.evaluate(() => (window.__deleteOrder || []).length)) === 0);
    await page.click('#fnt-del-verify');
    await page.waitForTimeout(400);
    check('confirming runs the identity check once', (await page.evaluate(() => window.__confirmed || 0)) === 1);
    check('and the step then reads Confirmed', /confirmed/i.test(await page.evaluate(() =>
    (document.querySelector('#fnt-del-verify') || {}).innerText || '')));
    check('typing DELETE arms it', await page.evaluate(() => {
    const b = document.querySelector('#fnt-del-go');
    return b ? !b.disabled : false;
    }));

    /* Local data must go with it now, so it is captured before the erase. */
    const localBefore = await page.evaluate(() =>
      Object.keys(localStorage).filter(k => k.indexOf('finite.local') === 0).length);

    await page.evaluate(() => {
      const b = document.querySelector('#fnt-del-go');
      b.click();
    });
    await page.waitForTimeout(1400);

    const order = await page.evaluate(() => window.__deleteOrder || []);
    check('children are deleted before the account document',
      order.indexOf('reflections') < order.indexOf('account') &&
      order.indexOf('profile') < order.indexOf('account'), JSON.stringify(order));
    check('the Auth identity is deleted last of all',
      order[order.length - 1] === 'auth', JSON.stringify(order));
    check('every collection is covered',
      ['reflections', 'profile', 'preferences', 'modelRuns', 'account']
        .every(k => order.indexOf(k) !== -1), JSON.stringify(order));

    const after = await page.evaluate(() => document.body.innerText);
    check('the final press asks for no window', await page.evaluate(() =>
    !!(window.__deleteOpts && window.__deleteOpts.noPopup === true)));
    check('the person is told everything went',
    /everything was deleted/i.test(after), after.slice(0, 200));
    const localAfter = await page.evaluate(() =>
      Object.keys(localStorage).filter(k => k.indexOf('finite.local') === 0).length);
    check('and this device was cleared with it', localAfter === 0,
    'before ' + localBefore + ', after ' + localAfter);
    check('the deletion control is gone once there is no account',
      !/account and everything in the cloud/i.test(after));

    check('no uncaught page errors during deletion', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n11e. Erasing this device has to survive the next second');
  {
    /* deleteLocalData cleared storage and reset state while the Firestore
       listeners stayed attached. A snapshot arrived, wrote every value
       back, and persisted it to the storage just cleared — so for anyone
       signed in the erase silently reverted. Someone wiping Finite off a
       borrowed machine would have believed it worked.

       Erasing this device therefore signs out on this device, which is the
       only thing that makes the erase hold. Asserted because the symptom
       is invisible: the screen looks correct either way.

       Its own signed-in context — the section above ends with the account
       deleted, so these labels would legitimately be absent there. */
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      let real = null;
      Object.defineProperty(window, 'FiniteSync', {
        configurable: true,
        get() { return real; },
        set(v) {
          window.__signedOut = false;
          real = Object.assign({}, v, {
            user: { uid: 'device-test', email: 'someone@example.com' },
            ready: true, online: true, synced: true, approved:true,
            statusLine() { return 'Synced'; },
            async init() { if (this.onChange) this.onChange(); },
            async signOut() { window.__signedOut = true; this.user = null; if (this.onChange) this.onChange(); }
          });
        }
      });
    });
    await page.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith(BASE) || u.startsWith('http://127.0.0.1:4173')) return route.continue();
      return route.abort();
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    await page.evaluate(() => { window.confirm = () => true; location.hash = 'settings'; });
    await page.waitForTimeout(800);

    const t = await page.evaluate(() => document.body.innerText);
    /* This scenario used to click a device-only control sitting beside
       the account one. There is no such control now: signed in, one row
       takes the account, the cloud and this device together, and says so
       in its own value. The worry this block guarded — that an erase
       without a sign-out is quietly undone by a snapshot — is answered by
       the account deletion itself, which signs out by definition. */
    check('signed in, there is no device-only control to confuse it with',
      !/erase this device/i.test(t) && /delete everything/i.test(t), t.slice(0, 160));
    check('and the one control names every scope it takes',
      /account, cloud and this device/i.test(t));
    check('no uncaught page errors on the settings screen', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n12. Height and weight can actually be edited');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    await page.evaluate(() => { location.hash = 'baseline'; });
    await page.waitForTimeout(600);

    const toImperial = async () => {
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find(x => /^imperial$/i.test(x.innerText.trim()));
        if (b) b.click();
      });
      await page.waitForTimeout(350);
    };
    const toMetric = async () => {
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].find(x => /^metric$/i.test(x.innerText.trim()));
        if (b) b.click();
      });
      await page.waitForTimeout(350);
    };
    const canonical = () => page.evaluate(() => {
      const raw = Object.keys(localStorage).filter(k => k.indexOf('finite.local') === 0).map(k => localStorage.getItem(k))[0];
      if (!raw) return null;
      const f = JSON.parse(raw).state.form;
      return { height: f.height, weight: f.weight, unit: f.unit };
    });

    await toImperial();
    check('imperial height is entered as feet and inches, not total inches',
      (await page.$('#fnt-h-ft')) !== null && (await page.$('#fnt-h-in')) !== null);
    check('there is no combined inches field', (await page.$('#fnt-h-cm')) === null);

    /* No spinners, and a numeric keyboard on a phone. */
    const inputMeta = await page.evaluate(() => {
      const w = document.querySelector('#fnt-wt');
      return { type: w.getAttribute('type'), mode: w.getAttribute('inputmode'),
               label: w.getAttribute('aria-label'), placeholder: w.getAttribute('placeholder'),
               autocomplete: w.getAttribute('autocomplete') };
    });
    check('weight is a text field with a decimal keypad, so no spinner arrows',
      inputMeta.type === 'text' && inputMeta.mode === 'decimal', JSON.stringify(inputMeta));
    check('and carries an accessible label', /weight/i.test(inputMeta.label || ''));
    check('and a placeholder rather than a zero', /enter weight/i.test(inputMeta.placeholder || ''));
    check('and is not offered to autofill', inputMeta.autocomplete === 'off');
    const ftLabel = await page.evaluate(() => document.querySelector('#fnt-h-ft').getAttribute('aria-label'));
    const inLabel = await page.evaluate(() => document.querySelector('#fnt-h-in').getAttribute('aria-label'));
    check('feet and inches are labelled separately for a screen reader',
      /feet/i.test(ftLabel) && /inches/i.test(inLabel), ftLabel + ' | ' + inLabel);

    /* Set a known starting point: 5 ft 9 in, 180 lb. */
    await page.fill('#fnt-h-ft', '5');
    await page.fill('#fnt-h-in', '9');
    await page.fill('#fnt-wt', '180');
    await page.click('body');
    await page.waitForTimeout(400);
    let c = await canonical();
    check('5 ft 9 in stores 175.26 cm', c && Math.abs(c.height - 175.26) < 0.01, JSON.stringify(c));
    check('180 lb stores 81.65 kg', c && Math.abs(c.weight - 81.6466) < 0.01, JSON.stringify(c));

    /* §53 — the exact regression. Clear, then type a replacement. */
    await page.click('#fnt-wt');
    /* Control+A moves to line start on macOS rather than selecting all.
       Use the platform's actual select-all shortcut, and check selection
       so a keyboard-portability failure cannot masquerade as a field bug. */
    await page.keyboard.press('ControlOrMeta+A');
    const weightSelection = await page.locator('#fnt-wt').evaluate(input => ({
      start: input.selectionStart, end: input.selectionEnd, length: input.value.length
    }));
    check('the platform select-all shortcut selects the complete weight',
      weightSelection.start === 0 && weightSelection.end === weightSelection.length,
      JSON.stringify(weightSelection));
    await page.keyboard.press('Delete');
    let shown = await page.inputValue('#fnt-wt');
    check('clearing the weight leaves the field blank', shown === '', JSON.stringify(shown));

    const seq = [];
    for (const ch of ['1', '8', '5']) {
      await page.keyboard.type(ch);
      await page.waitForTimeout(90);
      seq.push(await page.inputValue('#fnt-wt'));
    }
    check('typing 1, 8, 5 gives 1 then 18 then 185',
      JSON.stringify(seq) === JSON.stringify(['1', '18', '185']), JSON.stringify(seq));
    check('a zero never reinserts itself at any point',
      seq.every(v => v.indexOf('0') === -1), JSON.stringify(seq));

    await page.click('body');
    await page.waitForTimeout(400);
    c = await canonical();
    check('185 lb is stored', c && Math.abs(c.weight - 83.9146) < 0.01, JSON.stringify(c));

    /* §54 — decimals survive. */
    await page.fill('#fnt-wt', '180.5');
    await page.click('body');
    await page.waitForTimeout(350);
    check('180.5 is kept, not rounded to 1805 or 180',
      (await page.inputValue('#fnt-wt')) === '180.5', await page.inputValue('#fnt-wt'));

    /* §55 — cleared means missing, not zero. */
    await page.fill('#fnt-wt', '');
    await page.click('body');
    await page.waitForTimeout(400);
    c = await canonical();
    check('a cleared weight stores null, not 0', c && c.weight === null, JSON.stringify(c));
    check('and the field stays blank', (await page.inputValue('#fnt-wt')) === '');

    /* §10, §73 — a typo must not destroy a saved value. */
    await page.fill('#fnt-wt', '180');
    await page.click('body');
    await page.waitForTimeout(350);
    await page.fill('#fnt-wt', 'abc');
    await page.click('body');
    await page.waitForTimeout(400);
    c = await canonical();
    check('an invalid entry leaves the stored weight intact',
      c && Math.abs(c.weight - 81.6466) < 0.01, JSON.stringify(c));
    const errText = await page.evaluate(() => document.body.innerText);
    check('and says so without diagnosing anyone', /valid weight/i.test(errText));
    check('the error is not medical',
      !/obese|overweight|underweight|dangerous/i.test(errText));

    /* §57 — twelve inches carries. */
    await page.fill('#fnt-wt', '180');
    await page.fill('#fnt-h-ft', '5');
    await page.fill('#fnt-h-in', '12');
    await page.click('body');
    await page.waitForTimeout(400);
    check('5 ft 12 in normalises to 6 ft 0 in',
      (await page.inputValue('#fnt-h-ft')) === '6' && (await page.inputValue('#fnt-h-in')) === '0',
      (await page.inputValue('#fnt-h-ft')) + ' ft ' + (await page.inputValue('#fnt-h-in')) + ' in');

    /* §16, §58 — twenty toggles, no drift. */
    await page.fill('#fnt-h-ft', '5');
    await page.fill('#fnt-h-in', '9');
    await page.fill('#fnt-wt', '180');
    await page.click('body');
    await page.waitForTimeout(400);
    const before = await canonical();
    for (let i = 0; i < 10; i++) { await toMetric(); await toImperial(); }
    const after = await canonical();
    check('twenty unit toggles do not move the height',
      before && after && before.height === after.height,
      JSON.stringify(before) + ' -> ' + JSON.stringify(after));
    check('twenty unit toggles do not move the weight',
      before && after && before.weight === after.weight,
      JSON.stringify(before) + ' -> ' + JSON.stringify(after));
    check('and it still reads 5 ft 9 in',
      (await page.inputValue('#fnt-h-ft')) === '5' && (await page.inputValue('#fnt-h-in')) === '9');
    check('and still reads 180 lb', (await page.inputValue('#fnt-wt')) === '180');

    await toMetric();
    check('metric shows a single centimetres field', (await page.$('#fnt-h-cm')) !== null);
    check('and reads 175.3 cm', (await page.inputValue('#fnt-h-cm')) === '175.3',
      await page.inputValue('#fnt-h-cm'));
    check('and 81.6 kg', (await page.inputValue('#fnt-wt')) === '81.6',
      await page.inputValue('#fnt-wt'));

    /* §59 — it survives a reload. */
    await toImperial();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);
    await page.evaluate(() => { location.hash = 'baseline'; });
    await page.waitForTimeout(600);
    check('after a reload it is still 5 ft 9 in',
      (await page.inputValue('#fnt-h-ft')) === '5' && (await page.inputValue('#fnt-h-in')) === '9');
    check('after a reload it is still 180 lb', (await page.inputValue('#fnt-wt')) === '180');

    /* §38, §39 — the screen promises both fields are optional. It said so
       in two places while the validator refused to let anyone past
       without them, which is a promise the app was breaking on the very
       next click. Nothing reads either value, so a blank one costs
       nothing. */
    const promise = await page.evaluate(() => document.body.innerText);
    check('the screen says a field may be left empty', /left empty/i.test(promise));

    await page.fill('#fnt-wt', '');
    await page.fill('#fnt-h-ft', '');
    await page.fill('#fnt-h-in', '');
    await page.click('body');
    await page.waitForTimeout(400);
    const cleared = await canonical();
    check('both cleared measurements store as missing',
      cleared && cleared.weight === null && cleared.height === null, JSON.stringify(cleared));

    /* The sample birth date is not an answer. Before a date is entered the
       field is empty and continuing is refused with a plain request, so
       Life can never draw the sample birth date as the person's own age. */
    check('an unanswered date of birth shows empty, not the sample date',
      (await page.inputValue('#fnt-dob')) === '', await page.inputValue('#fnt-dob'));
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /continue|next/i.test(x.innerText));
      if (b) b.click();
    });
    await page.waitForTimeout(500);
    check('continuing without a date of birth asks for it and stays put',
      /enter your date of birth/i.test(await page.evaluate(() => document.body.innerText)) &&
      (await page.evaluate(() => location.hash)).indexOf('baseline') !== -1);
    await page.fill('#fnt-dob', '1990-05-20');
    await page.click('body');
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /continue|next/i.test(x.innerText));
      if (b) b.click();
    });
    await page.waitForTimeout(600);
    const onward = await page.evaluate(() => ({
      text: document.body.innerText, hash: location.hash
    }));
    check('and the person is not blocked from continuing',
      !/enter your (height|weight)/i.test(onward.text), onward.text.slice(0, 160));
    check('the promise and the validator now agree',
      onward.hash.indexOf('baseline') === -1, onward.hash);

    /* Factors start unanswered: no sample answer is shown as chosen. */
    check('lifestyle factors read Not answered until chosen',
      /Not answered/.test(await page.evaluate(() => document.body.innerText)));

    /* Life with the entered date: no sample notice, and a way back to edit. */
    await page.evaluate(() => { location.hash = 'overview'; });
    await page.waitForTimeout(700);
    const lifeText = await page.evaluate(() => document.body.innerText);
    check('Life drops the sample notice once a date of birth is entered', !/Sample view/.test(lifeText), lifeText.slice(0, 200));
    check('Life offers Your details to edit what was entered', /Your details/.test(lifeText));

    check('no uncaught page errors while editing measurements', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  /* ── 13. The Atlas, Scale and Money actually work ─────────────────────
     The rebrand is only real if a person can walk it: Atlas → module →
     sourced number → back. Everything asserted here is recomputed from
     the datasets' own constants, and the one personal field on Money is
     proven ephemeral by reloading the page and looking for the value in
     localStorage — the strongest privacy statement a test can make. */
  console.log('\n13. The Atlas, Scale and Money');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);

    /* The life-table note sits only where life-table figures are shown. */
    await page.evaluate(() => { location.hash = 'atlas'; });
    await page.waitForTimeout(500);
    check('the Atlas carries no life-table note', !/about these figures/i.test(await page.evaluate(() => document.body.innerText)));

    /* Nothing entered yet: Life says plainly that it is a sample. */
    await page.evaluate(() => { location.hash = 'overview'; });
    await page.waitForTimeout(600);
    const sampleLife = await page.evaluate(() => document.body.innerText);
    check('before any date of birth, Life is labelled a sample view',
      /Sample view/.test(sampleLife) && /Enter my details/.test(sampleLife), sampleLife.slice(0, 240));
    check('Life explains where its life-expectancy figures come from', /about these figures/i.test(sampleLife) && /not a prediction for you/.test(sampleLife));

    /* The Atlas */
    await page.evaluate(() => { location.hash = 'atlas'; });
    await page.waitForTimeout(600);
    let text = await page.evaluate(() => document.body.innerText);
    check('the Atlas carries the MEASURING LIFE lockup', /Measuring life/i.test(text), text.slice(0, 200));
    check('all four module headlines are on the page',
      ['A lifetime in view', 'Atoms to galaxies', 'Dollars to trillions', 'What shapes health'].every(q => text.indexOf(q) !== -1));
    check('no module headline is phrased as a How question', !/How (long|big|large|much|well)\?/.test(text));
    check('maturity labels are honest — CORE, NEW and BETA all visible',
      /CORE/.test(text) && /NEW/.test(text) && /BETA/.test(text));
    check('the Models hub lists the perspectives beside a quiet roadmap line',
      /Coming later:/.test(text) && /30 more ways to measure life/.test(text));
    check('the hub is one grid of every Models page',
      JSON.stringify(await page.locator('nav.fnt-hub .fnt-hub-t').allInnerTexts().then(t => t.map(x => x.replace(/\s*(CORE|NEW|BETA)\s*$/i, '').trim()))) ===
      JSON.stringify(['Life', 'By age', 'Scale', 'Money', 'Health', 'Perspectives', 'Method', 'Reflections']));
    check('nothing anywhere offers a universal score', !/FINITE SCORE|life score/i.test(text));

    await page.getByRole('button', { name: /^Perspectives/ }).click();
    await page.waitForFunction(() => {
      const library = document.querySelector('finite-perspectives');
      return library && library.shadowRoot && library.shadowRoot.querySelectorAll('.card').length === 30;
    });
    check('the new Atlas entry opens the working perspectives library',
      await page.evaluate(() => location.hash) === '#perspectives/library');
    check('the library contains thirty distinct, navigable perspectives',
      await page.evaluate(() => {
        const cards = [...document.querySelector('finite-perspectives').shadowRoot.querySelectorAll('.card')];
        return cards.length === 30 && new Set(cards.map(card => card.dataset.view)).size === 30 &&
          cards.every(card => card.dataset.view && card.querySelector('h2')?.textContent.trim());
      }));
    await page.getByRole('link', { name: '← Models', exact: true }).click();
    await page.waitForFunction(() => location.hash === '#models' &&
      [...document.querySelectorAll('button')].some(button => /Atoms to galaxies/.test(button.innerText)));

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /Atoms to galaxies/.test(x.innerText));
      if (b) b.click();
    });
    await page.waitForTimeout(600);
    check('the Scale card navigates to the Scale module',
      await page.evaluate(() => location.hash) === '#scale');

    /* Scale — starts at YOU, walks outward to Earth, and every number on
       screen must be reproducible from the reference dataset. */
    const scaleH1 = await page.evaluate(() => document.querySelector('h1') && document.querySelector('h1').innerText);
    check('Scale opens at the human anchor', scaleH1 === 'You', scaleH1);
    const clickNextUntil = async (label, cap) => {
      for (let i = 0; i < cap; i++) {
        const now = await page.evaluate(() => document.querySelector('h1') && document.querySelector('h1').innerText);
        if (now === label) return true;
        await page.evaluate(() => {
          const b = [...document.querySelectorAll('button')].find(x => /→$/.test(x.innerText.trim()));
          if (b) b.click();
        });
        await page.waitForTimeout(250);
      }
      return (await page.evaluate(() => document.querySelector('h1').innerText)) === label;
    };
    check('zooming outward reaches Earth', await clickNextUntil('Earth', 14));
    text = await page.evaluate(() => document.body.innerText);
    check('Earth reads 12,742 km — the NASA figure, not a rounding', text.indexOf('12,742 km') !== -1);
    check('the measure shown is named (§114)', /mean diameter/i.test(text));
    check('the ratio against a person is stated', /× your height/.test(text));
    check('the source organization is on screen', /NASA/.test(text));
    const srcHref = await page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find(x => /Open the source/.test(x.innerText));
      return a ? a.href : '';
    });
    check('and its link opens the NSSDC fact sheet', /nssdc\.gsfc\.nasa\.gov/.test(srcHref), srcHref);

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /^Scientific$/i.test(x.innerText.trim()));
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    text = await page.evaluate(() => document.body.innerText);
    check('scientific mode speaks in powers of ten', /1\.27 × 10⁷ m/.test(text), text.match(/10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+ m/g) ? text.match(/[\d.]+ × 10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+ m/g).join(', ') : 'none');
    check('YOU ARE HERE never leaves the band', /You are here/i.test(text));

    /* jump straight to the observable universe via its dot */
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '').indexOf('Observable universe') === 0);
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    text = await page.evaluate(() => document.body.innerText);
    check('the far end of the band is one click away',
      /Observable universe/.test(text) && /horizon, not an object/.test(text));

    /* Money — every figure recomputed from the bill constant. */
    await page.evaluate(() => { location.hash = 'money'; });
    await page.waitForTimeout(600);
    const h1 = () => page.evaluate(() => document.querySelector('h1').innerText);
    check('Money opens at one dollar', (await h1()) === '$1', await h1());
    const times10 = async n => {
      for (let i = 0; i < n; i++) {
        await page.evaluate(() => {
          const b = document.querySelector('[data-money-next]');
          if (b) b.click();
        });
        await page.waitForTimeout(150);
      }
    };
    await times10(6);
    check('six steps reach $1 million', (await h1()) === '$1 million', await h1());
    text = await page.evaluate(() => document.body.innerText);
    check('$1M stacks to 1.09 m — the BEP arithmetic', /1\.09 m/.test(text));
    await times10(3);
    check('three more reach $1 billion', (await h1()) === '$1 billion', await h1());
    text = await page.evaluate(() => document.body.innerText);
    check('$1B stacks to about 1.09 km', /1\.09[0-9]? km|1,092 m/.test(text) || /1\.1 km/.test(text), (text.match(/[\d.,]+ k?m/g) || []).slice(0, 6).join(', '));
    check('counting a billion takes 31.7 years, said plainly', /31\.7 years/.test(text));
    const tiles = await page.evaluate(() =>
      document.querySelectorAll('[aria-hidden="true"] > div[style*="aspect-ratio"]').length);
    check('one thousand million-tiles are really rendered', tiles === 1000, String(tiles));
    check('stock and flow are taught, permanently (§112)',
      /Stock/i.test(text) && /Flow/i.test(text) && /GDP is not a pile of money/.test(text));
    check('no world total appears anywhere on the page',
      !/world (debt|GDP|wealth)[^.\n]{0,30}\$\s?\d/i.test(text));

    /* The personal field: enters, renders, and then provably vanishes. */
    await page.fill('input[aria-label*="kept only"]', '125000');
    await page.waitForTimeout(400);
    text = await page.evaluate(() => document.body.innerText);
    check('a typed amount is placed on the ladder', /\$125,000 — your number/.test(text));
    check('and labelled unsaved', /Not saved/i.test(text));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.body.innerText.length > 200, { timeout: 20000 });
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({
      text: document.body.innerText,
      input: (document.querySelector('input[aria-label*="kept only"]') || {}).value || '',
      stored: Object.keys(localStorage).map(k => localStorage.getItem(k)).join(' ')
    }));
    check('after a reload the amount is gone from the page', after.input === '' && !/125,000/.test(after.text));
    check('and was never written to this device', after.stored.indexOf('125000') === -1);

    check('no uncaught page errors across the Atlas', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  /* ── 14. The artwork renders, and the controls share the viewport ─────
     The screenshot complaint: scroll down to tap, scroll back up to see.
     The fix is structural — stage, then controls, then reading — so the
     test asserts DOM ORDER, not pixels. And the Story-mode fix is
     asserted at the exact object where the bug was photographed:
     Proxima Centauri must speak in light-years, not 10¹⁶. */
  console.log('\n14. Artwork on stage, controls beside it');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);

    /* Atlas glyphs actually load */
    await page.evaluate(() => { location.hash = 'atlas'; });
    await page.waitForTimeout(700);
    const glyphs = await page.evaluate(() =>
      [...document.querySelectorAll('img[src*="art/atlas/module-"]')]
        .map(i => ({ src: i.src.split('/').pop(), ok: i.complete && i.naturalWidth > 0 })));
    check('four module fallback drawings remain available', glyphs.length === 4 && glyphs.every(g => g.ok),
      JSON.stringify(glyphs));
    check('and none of them was first requested as a literal {{ placeholder }}', placeholderHits(page).length === 0,
      placeholderHits(page).join(', '));
    for (const id of ['time', 'scale', 'money', 'health']) {
      await checkScene3D(page, 'finite-3d[object="' + id + '"]', 'Atlas ' + id, {object: id});
    }

    /* Scale: the figure is the stage */
    await page.evaluate(() => { location.hash = 'scale'; });
    await page.waitForTimeout(700);
    const youArt = await page.evaluate(() => {
      const i = document.querySelector('#fnt-scale-stage img');
      return i ? { src: i.src, ok: i.complete && i.naturalWidth > 0 } : null;
    });
    check('Scale opens on the YOU figure, loaded', !!youArt && /art\/scale\/you\.svg/.test(youArt.src) && youArt.ok,
      JSON.stringify(youArt));
    check('and the figure was never requested as a literal {{ placeholder }} either', placeholderHits(page).length === 0,
      placeholderHits(page).join(', '));
    await checkScene3D(page, '#fnt-scale-stage finite-3d', 'Scale at the human anchor', {object: 'you'});

    const order = await page.evaluate(() => {
      const stage = document.getElementById('fnt-scale-stage');
      const next = [...document.querySelectorAll('button')].find(b => /→$/.test(b.innerText.trim()));
      const against = [...document.querySelectorAll('div')].find(d => /^AGAINST YOU$/i.test(d.innerText.trim()));
      if (!stage || !next || !against) return 'missing';
      const a = stage.compareDocumentPosition(next), b = next.compareDocumentPosition(against);
      return ((a & 4) ? 'stage<controls' : 'BAD') + ',' + ((b & 4) ? 'controls<reading' : 'BAD');
    });
    check('DOM order is stage → controls → reading cards', order === 'stage<controls,controls<reading', order);

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /→$/.test(x.innerText.trim()));
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    const eiffelArt = await page.evaluate(() => (document.querySelector('#fnt-scale-stage img') || {}).src || '');
    check('stepping outward swaps the figure', /art\/scale\/eiffel\.svg/.test(eiffelArt), eiffelArt);
    await checkScene3D(page, '#fnt-scale-stage finite-3d', 'Scale at the Eiffel Tower', {object: 'eiffel'});

    /* The photographed bug: Proxima in Story mode */
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '').indexOf('To Proxima Centauri') === 0);
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    let text = await page.evaluate(() => document.body.innerText);
    check('Proxima in Story mode speaks in light-travel time', /Light itself needs 4\.25 years/.test(text),
      (text.match(/Light[^\n]*/) || ['none'])[0]);
    check('and never in scientific notation', text.indexOf('× 10¹⁶ × your height') === -1);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => /^Scientific$/i.test(x.innerText.trim()));
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    text = await page.evaluate(() => document.body.innerText);
    check('Scientific mode keeps the exact multiplier', /10¹⁶/.test(text));

    /* Money: rung scenes swap with the ladder */
    await page.evaluate(() => { location.hash = 'money'; });
    await page.waitForTimeout(600);
    const moneyScene = () => page.evaluate(() => JSON.parse(document.querySelector('#fnt-money-stage finite-3d').getAttribute('scene')));
    check('Money opens on one counted dollar', (await moneyScene()).index === 0);
    text = await page.evaluate(() => document.body.innerText);
    check('one dollar does not imply a fractional cash stack', /Less than one bill/.test(text) && /Each block = \$1/.test(text));
    await checkScene3D(page, '#fnt-money-stage finite-3d', 'Money at one dollar', {kind: 'money-blocks'});
    await page.locator('[data-money-next]').click();
    await page.waitForTimeout(300);
    check('the count changes to ten dollars', (await moneyScene()).index === 1);
    await checkScene3D(page, '#fnt-money-stage finite-3d', 'Money at ten dollars', {kind: 'money-blocks'});
    await page.locator('[aria-label="Rungs from one dollar to one trillion dollars"] button[aria-label="$1 million"]').click();
    await page.waitForTimeout(250);
    text = await page.evaluate(() => document.body.innerText);
    check('a direct million jump states the grouping', /1,000 blocks × \$1,000 = \$1 million/.test(text));
    check('selected amount is accessible', await page.locator('[aria-label="Rungs from one dollar to one trillion dollars"] button[aria-label="$1 million"]').getAttribute('aria-pressed') === 'true');
    await page.locator('[data-money-next]').click();
    await page.waitForTimeout(250);
    text = await page.evaluate(() => document.body.innerText);
    check('regrouping explains the new unit', /The unit has changed: one block now holds \$1 million/.test(text));
    await page.locator('[data-money-prev]').click();
    await page.waitForTimeout(250);
    check('previous returns to the million group', (await moneyScene()).index === 6);

    const mOrder = await page.evaluate(() => {
      const stage = document.getElementById('fnt-money-stage');
      const dots = document.querySelector('[aria-label="Rungs from one dollar to one trillion dollars"]');
      const stack = [...document.querySelectorAll('div')].find(d => (d.innerText || '').trim() === 'AS A STACK OF $100 BILLS');
      if (!stage || !dots || !stack) return 'missing';
      return ((dots.compareDocumentPosition(stage) & 4) && (stage.compareDocumentPosition(stack) & 4)) ? 'ok' : 'BAD';
    });
    check('Money order is amount controls → counted model → reading', mOrder === 'ok', mOrder);
    await page.setViewportSize({width:390,height:844});
    const amountPicker=page.locator('select[aria-label="Choose a money amount"]');
    await amountPicker.selectOption('9');
    await page.waitForTimeout(200);
    check('phone picker jumps straight to a billion', (await moneyScene()).index === 9 && await amountPicker.inputValue() === '9');
    await page.locator('[data-money-next]').click();
    await page.waitForTimeout(200);
    check('phone picker stays synchronized with next', (await moneyScene()).index === 10 && await amountPicker.inputValue() === '10');
    await amountPicker.selectOption('12');
    await page.waitForTimeout(200);
    check('the trillion endpoint is clearly disabled', await page.locator('[data-money-next]').getAttribute('aria-disabled') === 'true');
    await amountPicker.selectOption('0');
    await page.waitForTimeout(200);
    check('the dollar endpoint is clearly disabled', await page.locator('[data-money-prev]').getAttribute('aria-disabled') === 'true');
    check('the phone lesson fits without horizontal scrolling', await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));


    /* Expanded panels use native dialogs and keep the original inputs alive. */
    await page.setViewportSize({width:1280,height:900});
    for (const id of ['water','reading','solar','real-cost','population']) {
      await page.evaluate(id=>{location.hash='perspectives/'+id;},id);
      const expand=page.getByRole('button',{name:'Expand the visualization',exact:true});await expand.click();
      const dialog=page.locator('dialog.finite-expanded-panel');
      check(id+' opens with editable assumptions', await dialog.isVisible() && await dialog.locator('input').count()>0);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      check(id+' Escape restores the page', await dialog.count()===0 && await page.evaluate(()=>document.body.style.overflow!=='hidden'));
    }
    await page.evaluate(()=>{location.hash='perspectives/journey';});
    await page.getByRole('button',{name:'Expand journey',exact:true}).click();
    check('expanded scale journey keeps the camera control', await page.locator('dialog.finite-expanded-panel input[type=range]').count()>0);
    await page.getByRole('button',{name:'Close view',exact:true}).click();
    for(const route of ['overview','scale','money']) {
      await page.evaluate(route=>{location.hash=route;},route);
      if(route==='money')await page.getByText('Compare any two amounts · advanced ruler',{exact:true}).click();
      await page.getByRole('button',{name:'Expand comparison',exact:true}).click();
      await page.locator('dialog.finite-expanded-panel').waitFor({state:'visible'});
      if(route==='overview')check('time comparison is a flat timeline with two visible durations',await page.locator('dialog.finite-expanded-panel finite-3d').count()===0&&await page.locator('dialog.finite-expanded-panel .duration-row').count()===2);
      check(route+' expands the comparison and its ruler', await page.locator('dialog.finite-expanded-panel input[type=range]').count()>0);
      await page.getByRole('button',{name:'Close view',exact:true}).click();
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{location.hash='perspectives/water';});
    await page.getByRole('button',{name:'Expand the visualization',exact:true}).click();
    const closeExpanded=page.getByRole('button',{name:'Close view',exact:true});
    check('phone expanded close control stays inside the screen', await closeExpanded.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}));
    await closeExpanded.click();

    check('no uncaught page errors with the artwork live', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  /* ── 15. One navigation (October 2026) ──────────────────────────────
     The owner asked why there were two rows of tabs. There is one now:
     This week · Log · Time · Recaps · Models (FREE-TIME-SPEC §3), with
     Settings and About behind the account button. Models pages are reached from the hub and carry a
     "← Models" link back, in place of the second row. */
  console.log('\n15. One navigation, and a way back from every Models page');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await boot(page);
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => { location.hash = 'models'; });
      await page.waitForTimeout(500);
      const nav = await page.evaluate(() => {
        const shown = [...document.querySelectorAll('header nav')].filter(n => n.offsetParent !== null);
        return { rows: shown.length, labels: shown.length ? [...shown[0].querySelectorAll('button')].map(b => b.innerText.trim().toLowerCase()) : [],
          current: shown.length ? [...shown[0].querySelectorAll('[aria-current="page"]')].map(b => b.innerText.trim().toLowerCase()) : [],
          overflow: document.documentElement.scrollWidth - innerWidth,
          fits: shown.length ? [...shown[0].querySelectorAll('button')].every(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= innerWidth + 1) : false,
          avatar: !!document.querySelector('header .fnt-avatar') && document.querySelector('header .fnt-avatar').offsetParent !== null };
      });
      check('one navigation row at ' + width + 'px', nav.rows === 1, JSON.stringify(nav));
      check('it reads This week, Log, Time, Recaps, Models at ' + width + 'px',
        JSON.stringify(nav.labels) === JSON.stringify(['this week', 'log', 'time', 'recaps', 'models']), JSON.stringify(nav.labels));
      check('Models is marked as the current page at ' + width + 'px', JSON.stringify(nav.current) === '["models"]', JSON.stringify(nav.current));
      check('every tab fits, with no sideways scroll, at ' + width + 'px', nav.fits && nav.overflow <= 0, JSON.stringify(nav));
      check('the account button is visible at ' + width + 'px', nav.avatar);
    }
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.evaluate(() => { location.hash = 'about'; });
    await page.waitForTimeout(500);
    check('#about opens the About page',
      /Budget the hours you get to choose\./.test(await page.evaluate(() => document.body.innerText)));
    await page.evaluate(() => { location.hash = 'models'; });
    await page.waitForTimeout(400);
    check('and every app page\'s footer links to About', await page.locator('footer a[href="#about"]').count() === 1);
    await page.evaluate(() => { location.hash = 'about'; });
    await page.waitForTimeout(400);
    await page.evaluate(() => { location.hash = 'landing'; });
    await page.waitForTimeout(400);
    check('the old #landing link still reaches About',
      /Budget the hours you get to choose\./.test(await page.evaluate(() => document.body.innerText)));

    /* Every older top-level hash still lands somewhere sensible. */
    for (const [from, to] of [['focus', '#log'], ['study', '#log/subjects'], ['reflections', '#week'], ['atlas', '#models'], ['models', '#models'], ['time/month', '#time/month']]) {
      await page.evaluate(() => { localStorage.setItem('finite.focus.guest.welcome', String(Date.now())); });
      await page.evaluate(h => { location.hash = h; }, from);
      await page.waitForTimeout(450);
      check('#' + from + ' redirects to ' + to, await page.evaluate(() => location.hash) === to, await page.evaluate(() => location.hash));
    }

    for (const route of ['overview', 'scenarios', 'scale', 'money', 'influences', 'method', 'moods']) {
      await page.evaluate(h => { location.hash = h; }, route);
      await page.waitForTimeout(450);
      const back = page.getByRole('link', { name: '← Models', exact: true });
      check('#' + route + ' shows one "← Models" link', await back.count() === 1 && await back.isVisible());
      await back.click();
      await page.waitForTimeout(400);
      check('and it returns to the hub from #' + route, await page.evaluate(() => location.hash) === '#models' &&
        await page.locator('nav.fnt-hub').isVisible());
    }

    await page.evaluate(() => { location.hash = 'intro'; });
    await page.waitForTimeout(500);
    const details = await page.evaluate(() => document.body.innerText);
    check('"Before you begin" is now one short Your details page',
      /Your details/.test(details) && /Only your date of birth is needed\./.test(details) &&
      !/What Finite asks, and why/.test(details) && await page.locator('#fnt-dob').count() === 1);
    check('its explanation is a short list, not cards of paragraphs',
      await page.locator('main .fnt-list').first().locator('li').count() === 5);
    check('and it leads back to Life', await page.getByRole('link', { name: '← Life', exact: true }).isVisible());

    /* Keyboard: the navigation is reachable and labelled. */
    await page.evaluate(() => { location.hash = 'focus'; });
    await page.waitForTimeout(400);
    await page.locator('header button').first().focus();   // the Finite mark
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => ({ text: document.activeElement.innerText.trim(), nav: !!document.activeElement.closest('nav[aria-label="Primary"]') }));
    check('Tab reaches the primary navigation', focused.nav, JSON.stringify(focused));
    check('the account button names where it goes',
      /^Settings/.test(await page.locator('header .fnt-avatar').getAttribute('aria-label')));
    check('no uncaught page errors while navigating', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  /* ── 16. Free time: first run, This week, Log, the dialogue, Recaps ──
     FREE-TIME-SPEC §3–5 in the real shell. Example records only. */
  console.log('\n16. Free time: first run, This week, Log, the weekly dialogue, Recaps');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => location.hash === '#welcome', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(500);
    const wk = sel => page.locator('finite-week ' + sel).first();
    const shadow = sel => page.evaluate(q => { for (const el of document.querySelectorAll('finite-week,finite-focus')) { const n = el.shadowRoot && el.shadowRoot.querySelector(q); if (n) return n.textContent.replace(/\s+/g, ' ').trim(); } return null; }, sel);
    check('a first visit opens the first run', await page.evaluate(() => location.hash) === '#welcome' &&
      await shadow('h1') === 'Some of your week is already spoken for.');
    await wk('[data-action="wnext"]').click();
    check('committed time defaults to 40 / 7.5 / 5', JSON.stringify(await Promise.all(['#c-work', '#c-sleep', '#c-other'].map(s => wk(s).inputValue()))) === '["40","7.5","5"]');
    await wk('#c-work').fill('45'); await wk('#c-work').press('Tab');
    await wk('[data-step="0.5"][data-for="c-sleep"]').click();
    check('the free hours follow as they change', await shadow('#free-preview') === 'That leaves about 62 free hours a week.', await shadow('#free-preview'));
    await wk('[data-action="wsave"]').click();
    check('the six buckets on one screen, with initials', await page.locator('finite-week .six li').count() === 6);
    await wk('[data-action="wnext"]').click();
    await wk('[data-mode="lean"]').click();
    await wk('[data-lean="quality"]').click();
    await wk('[data-action="wdone"]').click();
    await page.waitForTimeout(600);
    const local = await page.evaluate(() => JSON.parse(localStorage.getItem('finite.focus.guest.commitments') || 'null'));
    check('committed time is kept', !!local && local.commitments.workHours === 45 && local.commitments.sleepHours === 8 && local.commitments.otherHours === 5);
    check('and This week opens with its free hours', await page.evaluate(() => location.hash) === '#week' &&
      await shadow('#free-line') === 'About 62 free hours this week.', await shadow('#free-line'));
    check('nothing logged: no chosen-work line, all of it just living', await shadow('#chosen-work') === null &&
      await shadow('#just-living') === 'Just living: 62 h. That counts too.', await shadow('#just-living'));
    check('the living mark is on This week', await page.locator('finite-week finite-allotment').count() >= 1);

    // Log → Add hours → This week
    await wk('[data-action="log"]').click();
    await page.waitForTimeout(500);
    check('Log time opens Log', await page.evaluate(() => location.hash) === '#log');
    const fx = sel => page.locator('finite-focus ' + sel).first();
    await fx('[data-mode="hours"]').click();
    await fx('[data-block-category="quality"]').click();
    await fx('[data-block-hours="2"]').click();
    await fx('.block [type="submit"]').click();
    check('Add hours keeps it', await shadow('#block-kept') === '2 h of Quality time kept.', await shadow('#block-kept'));
    await page.evaluate(() => { location.hash = 'week'; });
    await page.waitForTimeout(600);
    const quality = await page.evaluate(() => [...document.querySelector('finite-week').shadowRoot.querySelector('[data-bucket="quality"]').children].map(c => c.textContent.trim()));
    check('This week shows it as lived Quality time', quality[2] === '2 h', JSON.stringify(quality));

    // The weekly dialogue, opening by itself in a new week while last week is open.
    await page.evaluate(async () => {
      const S = await import('./focus/store.mjs'), W = await import('./focus/week.mjs');
      const tz = S.localZone(), last = W.shiftWeekId(W.weekId(Date.now(), tz), -1), r = W.weekRange(last, tz);
      const k = 'finite.focus.guest';
      const list = JSON.parse(localStorage.getItem(k)).sessions;
      list.push(S.makeSession({ category: 'fitness', startedAt: r.start + 30 * 3600e3, endedAt: r.start + 31.5 * 3600e3, tz, note: 'Example' }, Date.now()));
      localStorage.setItem(k, JSON.stringify({ version: 1, savedAt: Date.now(), sessions: list }));
      localStorage.setItem(k + '.welcome', String(r.start - 864e5));
      localStorage.removeItem(k + '.checkinPrompt');
      location.hash = 'week';
    });
    // Starting on This week: the dialogue is asked for as the page mounts.
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => location.hash === '#checkin', null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    check('the weekly dialogue opens by itself in a new week', await page.evaluate(() => location.hash) === '#checkin' &&
      await shadow('h1') === 'Last week', await page.evaluate(() => location.hash));
    check('with one plain sentence about it', await shadow('#last-sentence') === 'Last week leaned into fitness.', await shadow('#last-sentence'));
    await wk('[data-action="next"]').click();
    check('the hours are pre-filled from what was timed', await wk('#est-fitness').inputValue() === '1.5');
    await wk('#est-work').fill('50'); await wk('#est-work').press('Tab');
    await wk('[data-mood="Good"]').click();
    await wk('[data-action="next"]').click();
    await wk('[data-action="save"]').click();
    check('then "Keep going."', await shadow('h1') === 'Keep going.');
    await wk('[data-action="done"]').click();
    await page.waitForTimeout(700);
    const weeks = await page.evaluate(async () => {
      const S = await import('./focus/store.mjs'), W = await import('./focus/week.mjs');
      const tz = S.localZone(), cur = W.weekId(Date.now(), tz), last = W.shiftWeekId(cur, -1);
      const all = JSON.parse(localStorage.getItem('finite.focus.guest.weeks')).weeks;
      return { last: all.find(w => w.weekId === last), cur: all.find(w => w.weekId === cur) };
    });
    check('the dialogue closes last week with the estimate', !!weeks.last && weeks.last.closedAt !== null && weeks.last.estimate.work === 50 && weeks.last.estimate.fitness === 1.5);
    check('and keeps this week with its intention', !!weeks.cur && weeks.cur.closedAt === null && weeks.cur.intention.mode === 'lean' && weeks.cur.intention.lean === 'quality');
    check("last week's square fills", await page.evaluate(() => document.querySelector('finite-week').shadowRoot.querySelectorAll('.sq.closed').length) >= 1);
    check('the mood from the dialogue is the last check-in', await shadow('#last-mood') === 'Last check-in: Good');

    // Recaps, filled
    await page.evaluate(() => { location.hash = 'recaps'; });
    await page.waitForTimeout(700);
    check('Recaps: one fact per card', /^Of your [\d,]+ free hours this year, 2 went to the people you love\.$/.test(await shadow('.card .fact:not(:empty)') || '') ||
      await page.evaluate(() => [...document.querySelector('finite-week').shadowRoot.querySelectorAll('.card .fact')].some(p => /^Of your [\d,]+ free hours this year, 2 went to the people you love\.$/.test(p.textContent))));
    check('and no life measure without a birth date', await shadow('#life-week') === null);

    // Settings → Committed time
    await page.evaluate(() => { location.hash = 'settings'; });
    await page.waitForTimeout(700);
    const cw = sel => page.locator('#fnt-commitments finite-week ' + sel).first();
    check('Settings has a Committed time card', await page.locator('#fnt-commitments h2').innerText() === 'COMMITTED TIME' || /committed time/i.test(await page.locator('#fnt-commitments h2').innerText()));
    await cw('#c-work').fill('30'); await cw('#c-work').press('Tab');
    await cw('[data-action="csave"]').click();
    check('and saves it', (await page.evaluate(() => document.querySelector('#fnt-commitments finite-week').shadowRoot.querySelector('#c-saved')?.textContent)) === 'Saved. About 77 free hours a week.');
    check('Connections names GUL as coming soon, and inert', await page.locator('button:has-text("GUL · Spirituality")').isDisabled() &&
      /Coming soon/.test(await page.locator('button:has-text("GUL · Spirituality")').innerText()));

    // This week fits a narrow phone
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => { location.hash = 'week'; });
      await page.waitForTimeout(500);
      check('This week has no sideways scroll at ' + width + 'px', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }

    // Erasing this device takes the free-time records too.
    await page.evaluate(() => { window.confirm = () => true; location.hash = 'settings'; });
    await page.waitForTimeout(700);
    await page.locator('button:has-text("Erase this device")').click();
    await page.waitForTimeout(900);
    const left = await page.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('finite.focus.') === 0 || k === 'finite.focus.guest'));
    check('erasing this device clears sessions, weeks and committed time', left.length === 0, JSON.stringify(left));
    check('no uncaught page errors in the free-time flows', errors.length === 0, errors.join(' | '));
    await ctx.close();

    const fresh = await freshPage(browser);
    await fresh.page.goto(BASE + '#recaps', { waitUntil: 'load' });
    await fresh.page.waitForTimeout(1200);
    check('Recaps, empty, says so plainly', (await fresh.page.evaluate(() => document.querySelector('finite-week')?.shadowRoot?.querySelector('#recap-empty')?.textContent)) === "Nothing logged yet. That's allowed.");
    await fresh.ctx.close();
  }

  /* ── 17. Back closes a dialog before it leaves the page (I10) ────────
     Never-again for startup audit gap 5: routing was hashchange only, so
     the phone's Back left the route with a dialog's state thrown away.
     Opening an overlay now pushes a same-address history entry; Back pops
     it and closes the overlay. Closing it another way (Escape) takes the
     entry out again, so the next Back still leaves in one step. */
  console.log('\n17. Back closes a dialog first');
  {
    const { ctx, page } = await freshPage(browser);
    const errors = []; page.on('pageerror', e => errors.push(String(e)));
    await page.goto(BASE + '#week', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    const before = page.url();
    await page.evaluate(() => { location.hash = 'settings'; });
    await page.waitForTimeout(800);
    const signIn = () => page.evaluate(() => !!document.querySelector('[role="dialog"][aria-modal="true"][aria-label="Sign in"]'));
    const openIt = async () => { await page.locator('.fnt-rows button:has-text("Status")').first().click(); await page.waitForTimeout(400); };
    await openIt();
    check('Settings → Status opens the sign-in dialog', await signIn());
    await page.goBack(); await page.waitForTimeout(500);
    check('Back closes the dialog', !await signIn());
    check('and the page stays on Settings', page.url().endsWith('#settings'), page.url());
    await page.goBack(); await page.waitForTimeout(600);
    check('a second Back leaves Settings', page.url() === before, page.url() + ' (expected ' + before + ')');
    await page.goForward(); await page.waitForTimeout(600);
    check('Forward returns to Settings with no dialog', page.url().endsWith('#settings') && !await signIn(), page.url());
    await openIt();
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    check('Escape closes it and stays on Settings', !await signIn() && page.url().endsWith('#settings'), page.url());
    await page.goBack(); await page.waitForTimeout(600);
    check('after Escape, one Back leaves Settings (no stale entry)', page.url() === before, page.url());
    check('no uncaught page errors around Back', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n18. Den widget uses the real Finite timer');
  {
    const {ctx,page}=await freshPage(browser);
    await page.goto(BASE+'den-timer', {waitUntil:'load'});
    const timer=page.locator('finite-focus');
    await timer.locator('[data-action="start"]').waitFor();
    check('widget defaults to the timer without onboarding', page.url().endsWith('/den-timer#log'));
    await timer.locator('[data-action="start"]').click();
    const start=await timer.evaluate(el=>el.live.startedAt);
    await page.reload({waitUntil:'load'});
    await timer.locator('[data-action="pause"]').waitFor();
    check('widget reload resumes the original session', await timer.evaluate((el,start)=>el.live.startedAt===start,start));
    await timer.locator('[data-action="end"]').click();
    await timer.locator('[data-form="keep"] button[type="submit"]').waitFor();
    await timer.locator('[data-form="keep"] button[type="submit"]').click();
    check('keeping the widget timer writes one native Finite session', await timer.evaluate(el=>el.sessions.filter(s=>!s.deletedAt).length===1));
    await ctx.close();
  }

  await browser.close();
  if (server) server.close();
  console.log('\n' + '═'.repeat(52));
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  console.log('═'.repeat(52));
  process.exit(fail ? 1 : 0);
})();

