'use strict';
/* I9 never-again (startup audit gap 8): one place names a locale.
   ~30 hard-coded 'en-US' literals and a 24-hour 'en-GB' Log beside 12-hour
   times elsewhere had drifted apart. Now public/model/format.js picks the
   locale once (English in the browser's region, en-US when there is none)
   and every date, time and Intl-grouped number goes through it. This test
   fails on a locale literal or a private clock choice anywhere else. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PUB = path.join(__dirname, '..', 'public');
const FORMAT = path.join(PUB, 'model', 'format.js');
const SRC = fs.readFileSync(FORMAT, 'utf8');

function sources(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['vendor', '_ds', 'node_modules'].includes(e.name) && !e.name.startsWith('.')) sources(p, out); }
    else if (/\.(m?js|html)$/.test(e.name) && p !== FORMAT) out.push(p);
  }
  return out;
}

/* format.js evaluated with a given navigator, as a browser would load it. */
function loadWith(navigator) {
  const ctx = { Intl, Map, JSON, Date, Math, String, isFinite, navigator };
  ctx.globalThis = ctx;
  vm.runInNewContext(SRC, ctx);
  return ctx.FiniteFormat;
}

test('no file outside model/format.js names a locale or picks its own clock', () => {
  const hits = [];
  for (const file of sources(PUB)) {
    const rel = path.relative(PUB, file);
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (/['"`]en(-[A-Za-z]{2,4})?['"`]/.test(line) && !/lang=["']en["']/.test(line)) hits.push(rel + ':' + (i + 1) + ' locale literal');
      if (/toLocale(Date|Time)?String\(\s*['"`]/.test(line)) hits.push(rel + ':' + (i + 1) + ' toLocale*String with a literal locale');
      if (/new Intl\.(DateTimeFormat|NumberFormat)\(\s*['"`]/.test(line)) hits.push(rel + ':' + (i + 1) + ' Intl with a literal locale');
      /* One 12/24-hour choice: the locale's. Only store.mjs reads hours back as numbers. */
      if (/hourCycle|hour12/.test(line) && rel !== path.join('focus', 'store.mjs')) hits.push(rel + ':' + (i + 1) + ' a private hour cycle');
    });
  }
  assert.deepEqual(hits, []);
});

test('the locale is English in the reader\'s region, with en-US as the fallback', () => {
  assert.equal(loadWith({ languages: ['en-GB'], language: 'en-GB' }).LOCALE, 'en-GB');
  assert.equal(loadWith({ languages: ['fr-CA', 'fr'], language: 'fr-CA' }).LOCALE, 'en-CA');
  assert.equal(loadWith({ languages: ['de-DE'], language: 'de-DE' }).LOCALE, 'en-DE');
  assert.equal(loadWith({ languages: ['ar'], language: 'ar' }).LOCALE, 'en-US', 'no region: the fallback');
  assert.equal(loadWith({ languages: ['not a tag'] }).LOCALE, 'en-US');
  assert.equal(loadWith(undefined).LOCALE, 'en-US', 'no navigator at all');
  assert.equal(loadWith({ languages: ['en-US'] }).FIXED_LOCALE, 'en-US');
});

test('times use one clock per reader: 12-hour in the US, 24-hour in Britain, everywhere', () => {
  const at = Date.UTC(2026, 9, 13, 18, 5); // 14:05 in Toronto
  const us = loadWith({ languages: ['en-US'] }), gb = loadWith({ languages: ['en-GB'] });
  assert.match(us.time(at, { timeZone: 'America/Toronto' }), /^2:05\sPM$/);
  assert.equal(gb.time(at, { timeZone: 'America/Toronto' }), '14:05');
  assert.equal(gb.time(new Date(at), { timeZone: 'UTC' }), '18:05', 'a Date or ms');
  assert.equal(us.date(new Date(2026, 9, 13), { month: 'short', day: 'numeric' }), 'Oct 13');
  assert.equal(gb.date(new Date(2026, 9, 13), { month: 'short', day: 'numeric' }), '13 Oct');
});

test('numbers keep one grouping whatever the region, so they agree with human()', () => {
  for (const nav of [{ languages: ['en-US'] }, { languages: ['de-DE'] }, { languages: ['en-IN'] }]) {
    const F = loadWith(nav);
    assert.equal(F.integer(1234567.6), '1,234,568');
    assert.equal(F.number(1234.5), '1,234.5');
    assert.equal(F.number(2.345, { maximumFractionDigits: 2 }), '2.35');
    assert.equal(F.human(1234), '1,234');
  }
});

test('formatters are built once per option set', () => {
  let built = 0;
  const CountingIntl = Object.assign(Object.create(Intl), {
    NumberFormat: function (...a) { built++; return new Intl.NumberFormat(...a); },
    DateTimeFormat: function (...a) { built++; return new Intl.DateTimeFormat(...a); }
  });
  const ctx = { Intl: CountingIntl, Map, JSON, Date, Math, String, isFinite, navigator: { languages: ['en-US'] } };
  ctx.globalThis = ctx;
  vm.runInNewContext(SRC, ctx);
  const F = ctx.FiniteFormat, base = built;
  for (let i = 0; i < 50; i++) { F.integer(i); F.time(i * 6e4); F.date(i, { month: 'long' }); }
  assert.equal(built - base, 3);
});
