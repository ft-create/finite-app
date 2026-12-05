'use strict';
/* Performance never-again: the app re-renders every second, and fmt() runs
   about 48 times per render. It used to call n.toLocaleString(locale,
   options), which builds a brand-new Intl.NumberFormat on every call, and
   that construction was one of the largest costs of the tick. fmt now reuses
   one formatter per digit count.

   Two things are pinned here:
   1. The output is byte-for-byte what toLocaleString produced, for every
      kind of input fmt can see, including the non-number fallback.
   2. Formatters are built once per digit count, not once per call. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PUB = path.join(__dirname, '..', 'public');
const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const FiniteFormat = require('../public/model/format.js');

/* Pull the real fmt method and the formatter declarations out of the
   component script, so the test exercises the shipped code, not a copy. */
function extract() {
  const method = html.match(/\n  fmt\(n,d\)\{\n[\s\S]*?\n  \}\n/);
  assert.ok(method, 'fmt(n,d) method not found in public/index.html');
  const decls = html.match(/const FMT_FORMATTERS = new Map\(\);\nconst INTEGER_FORMAT = [^\n]*\n/);
  assert.ok(decls, 'FMT_FORMATTERS / INTEGER_FORMAT declarations not found');
  const integer = html.match(/const integer=n=>([^;\n]*);/);
  assert.ok(integer, 'money integer formatter not found');
  return { method: method[0], decls: decls[0], integer: integer[1] };
}

/* Build fmt against a counting Intl so construction can be measured. */
function build(IntlImpl) {
  const { method, decls, integer } = extract();
  const factory = new Function('Intl', 'FiniteFormat',
    decls + 'class C {' + method + '}\n' +
    'const c = new C();\n' +
    'return { fmt: (n, d) => c.fmt(n, d), integer: n => (' + integer + ') };');
  return factory(IntlImpl, FiniteFormat);
}

function countingIntl() {
  const counter = { numberFormats: 0 };
  const NF = function (...args) { counter.numberFormats++; return new Intl.NumberFormat(...args); };
  return { counter, Intl: Object.assign(Object.create(Intl), { NumberFormat: NF }) };
}

test('index.html and Finite.dc.html still carry the same fmt', () => {
  assert.equal(fs.readFileSync(path.join(PUB, 'Finite.dc.html'), 'utf8'), html);
});

test('fmt returns exactly what toLocaleString returned', () => {
  const { fmt } = build(Intl);
  const original = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const numbers = [0, -0, 1, -1, 0.5, 1.005, 2.675, 12.345, 76.1, 79.95, 84.25, 99.999,
    1234.5678, 1e6, 123456789.987, -42.42, 1e21, 1e-7, Number.MAX_SAFE_INTEGER,
    NaN, Infinity, -Infinity];
  for (const d of [0, 1, 2, 3, undefined]) {
    for (const n of numbers) {
      assert.equal(fmt(n, d), original(n, d), 'fmt(' + n + ', ' + d + ')');
    }
  }
  /* Non-numbers never reach the cached path; String.prototype.toLocaleString
     ignores its arguments, so a string comes back unchanged as before. */
  assert.equal(fmt('81.2', 1), '81.2'.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  assert.equal(fmt(12n, 0), (12n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }));
  /* An invalid digit count still throws the same RangeError. */
  assert.throws(() => fmt(1, 101), RangeError);
  assert.throws(() => (1).toLocaleString('en-US', { minimumFractionDigits: 101, maximumFractionDigits: 101 }), RangeError);
});

test('the money block count formats exactly as before', () => {
  const { integer } = build(Intl);
  for (const n of [0, 1, 10, 999, 1000, 1e6, 1e9, 1e12, 1234.5, 2.5, 3.5, -7.5]) {
    assert.equal(integer(n), new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n));
  }
});

test('formatters are built once per digit count, not once per call', () => {
  const { counter, Intl: CountingIntl } = countingIntl();
  const { fmt, integer } = build(CountingIntl);
  const atLoad = counter.numberFormats;            // INTEGER_FORMAT, built once
  assert.equal(atLoad, 1);
  /* Ten simulated one-second ticks, 48 calls each, across three digit counts. */
  for (let tick = 0; tick < 10; tick++) {
    for (let i = 0; i < 48; i++) fmt(70 + i / 7 + tick, i % 3);
    integer(1e6 + tick);
  }
  assert.equal(counter.numberFormats - atLoad, 3, 'one formatter per digit count');
});
