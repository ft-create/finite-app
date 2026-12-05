'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {JSDOM} = require('jsdom');
const exportExperiment = require('../scripts/export-experiment.cjs');
const root = path.resolve(__dirname, '../public');

function loadBrief(publicRoot, url) {
  const prefix = new URL(url).pathname.startsWith('/finite/') ? '/finite' : '';
  const html = fs.readFileSync(path.join(publicRoot, prefix, 'designbrief/index.html'), 'utf8');
  const dom = new JSDOM(html, {url, runScripts: 'outside-only'});
  const w = dom.window;
  let sequence = 0;
  const frames = new Map();
  w.matchMedia = () => Object.assign(new w.EventTarget(), {matches: false});
  w.requestAnimationFrame = fn => {frames.set(++sequence, fn); return sequence;};
  w.cancelAnimationFrame = id => frames.delete(id);
  for (const script of w.document.querySelectorAll('script[src]')) {
    const url = new URL(script.src);
    assert.equal(url.origin, w.location.origin);
    const file = path.join(publicRoot, url.pathname);
    assert.ok(fs.existsSync(file), 'Script exists: ' + url.pathname);
    // jsdom has no module loader or WebGL. Keep checking the exported module
    // path, while the dedicated 3D/browser suites exercise its rendering.
    if (script.type === 'module') continue;
    Object.defineProperty(w.document, 'currentScript', {configurable: true, value: script});
    w.eval(fs.readFileSync(file, 'utf8'));
  }
  Object.defineProperty(w.document, 'currentScript', {configurable: true, value: null});
  return {dom, w, doc: w.document, frames};
}

test('brief works at both hosts with or without trailing slash; all assets are local', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'finite-brief-'));
  try {
    exportExperiment(path.join(temp, 'finite'));
    for (const [directory, origin, prefix] of [[root, 'https://finite.test', ''], [temp, 'https://experiment.test', '/finite']]) {
      for (const suffix of ['', '/']) {
        const x = loadBrief(directory, origin + prefix + '/designbrief' + suffix);
        assert.equal(x.doc.querySelectorAll('.experiment-panel:not([hidden])').length, 1);
        assert.equal(x.doc.getElementById('preview-fallback').hidden, true);
        for (const scene of x.doc.querySelectorAll('finite-comparison')) {
          for (const asset of scene.shadowRoot.querySelectorAll('link[href], image[href]')) {
            const url = new URL(asset.getAttribute('href'));
            assert.equal(url.origin, origin);
            assert.ok(fs.existsSync(path.join(directory, url.pathname)), url.pathname);
          }
          assert.ok(!/NaN|Infinity|undefined/.test(scene.shadowRoot.textContent));
        }
        assert.equal(x.w.localStorage.length, 0);
        assert.equal(x.doc.querySelectorAll('script[src*="firebase"],script[src*="auth"],script[src*="react"]').length, 0);
        x.dom.window.close();
      }
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(temp, 'finite/bundle-manifest.json')));
    for (const [file, hash] of Object.entries(manifest.files)) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(temp, 'finite', file))).digest('hex'), hash);
  } finally {fs.rmSync(temp, {recursive: true, force: true});}
});

test('tabs support keyboard navigation and stop journeys when a panel is hidden', () => {
  const x = loadBrief(root, 'https://finite.test/designbrief/');
  const scene = x.doc.querySelector('finite-comparison');
  scene.shadowRoot.getElementById('journey').click();
  assert.equal(scene.traveling, true);
  const tab = x.doc.getElementById('tab-scale');
  tab.dispatchEvent(new x.w.KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
  assert.equal(scene.traveling, false);
  assert.equal(x.doc.getElementById('panel-scale').hidden, true);
  assert.equal(x.doc.activeElement.id, 'tab-time');
  assert.equal(x.doc.getElementById('tab-time').getAttribute('aria-selected'), 'true');
  x.doc.activeElement.dispatchEvent(new x.w.KeyboardEvent('keydown', {key: 'End', bubbles: true}));
  assert.equal(x.doc.activeElement.id, 'tab-money');
  x.doc.activeElement.dispatchEvent(new x.w.KeyboardEvent('keydown', {key: 'Home', bubbles: true}));
  assert.equal(x.doc.activeElement.id, 'tab-scale');
  x.dom.window.close();
});

test('optional height uses centimetres, rejects out-of-range input and clears to reference', () => {
  const x = loadBrief(root, 'https://finite.test/designbrief');
  const height = x.doc.getElementById('preview-height');
  const scene = x.doc.querySelector('finite-comparison');
  const change = value => {height.value = value; height.dispatchEvent(new x.w.Event('input'));};
  change('182');assert.equal(scene.a.value, 1.82);
  assert.match(scene.shadowRoot.getElementById('sources').textContent, /Your provided height/);
  change('999');assert.equal(scene.a.value, 1.7);assert.equal(height.getAttribute('aria-invalid'), 'true');
  change('');assert.equal(scene.a.value, 1.7);assert.equal(height.getAttribute('aria-invalid'), 'false');
  assert.equal(x.w.localStorage.length, 0);assert.equal(x.w.sessionStorage.length, 0);
  assert.equal(x.w.location.href, 'https://finite.test/designbrief');
  x.dom.window.close();
});

/* A brief that names a palette but never shows the logo is describing
   something the reader cannot check. GUL opens on its flower; this one
   opens on the Allotment (the free-hours identity, 18 October 2026): the
   still icon in the hero, the living mark before the palette, and none of
   the retired marks or colours. */
;(function () {
  const fs = require('fs'), path = require('path');
  const pub = path.join(__dirname, '..', 'public');
  const brief = fs.readFileSync(path.join(pub, 'designbrief', 'index.html'), 'utf8');
  const shown = brief.indexOf('<img class="tile" src="/icons/finite-allotment-tile.svg');
  const living = brief.indexOf('<finite-allotment');
  const swatches = brief.indexOf('<div class="swatches">');
  const ok = shown !== -1 && living !== -1 && swatches !== -1 && shown < swatches && living < swatches
    && /Ink until a week is finished/.test(brief)
    && /Moves only when time is logged/.test(brief)
    && /No part below 18 %/.test(brief)
    && /Further reflection/.test(brief)
    && !/hourglass:|Sora 200|Open Ring|finite-ring\.svg|finite-mark\.svg/.test(brief)
    && !/#2233C9|#B0305C|#B5D334|#1F7A74|teal/i.test(brief)
    && ['finite-allotment-tile.svg', 'finite-allotment.svg', 'finite-allotment-wordmark.svg', 'finite-allotment-mark.svg']
      .every(f => fs.existsSync(path.join(pub, 'icons', f)))
    && fs.existsSync(path.join(pub, 'allotment', 'allotment.mjs'));
  if (!ok) { console.error('FAIL  the brief must show the Allotment before the palette, and no retired mark or colour'); process.exit(1); }
  console.log('   ok  the brief shows the Allotment, before the palette, and says what it carries');
})();
