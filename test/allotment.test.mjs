// The living Allotment: layout maths and the element's contract.
// Run: node --test test/allotment.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import {
  layout, clampShares, coverage, describe, regionHours, ease, bezier, clampDuration,
  lerpRects, finishedTarget, GEOMETRY, STILL_PARTS, MOTION, BUCKETS, REGIONS,
} from '../public/allotment/allotment.mjs';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const area = (r) => r.w * r.h;
const week = { work: 6, home: 8, quality: 12, fitness: 3, meditation: 1, spirituality: 2 };

test('buckets and regions follow the free-time spec', () => {
  assert.deepEqual(BUCKETS.map((b) => b.id), ['work', 'home', 'quality', 'fitness', 'meditation', 'spirituality']);
  assert.deepEqual(BUCKETS.map((b) => b.initial).join(''), 'WHQFMS');
  assert.deepEqual(BUCKETS.map((b) => b.hint), ['#222BA5', '#7A5536', '#C75179', '#C6CF2F', '#FFFFFF', '#6EA353']);
  assert.deepEqual(REGIONS.map((r) => r.id), ['people', 'body', 'work']);
  assert.deepEqual(regionHours(week), { people: 20, body: 6, work: 6 });
});

test('shares sum to one and no region falls below 18 %', () => {
  for (const v of [{ a: 1, b: 0, c: 0 }, { a: 100, b: 1, c: 1 }, { a: 0, b: 0, c: 0 }, { a: 5, b: 3, c: 2 }, { a: 1, b: 1, c: 98 }]) {
    const s = clampShares(v);
    assert.ok(close(Object.values(s).reduce((x, y) => x + y, 0), 1), JSON.stringify(v));
    for (const k in s) assert.ok(s[k] >= GEOMETRY.minShare - 1e-9, k + ' ' + s[k]);
  }
  assert.deepEqual(clampShares({ a: 1, b: 0, c: 0 }), { a: 0.64, b: 0.18, c: 0.18 });
  const s = clampShares({ a: 5, b: 3, c: 2 });
  assert.ok(close(s.a, 0.5) && close(s.b, 0.3) && close(s.c, 0.2), 'shares above the floor are untouched');
});

test('the three parts sit where the mark says: left tall, right top, right bottom', () => {
  const L = layout({ parts: week });
  const [people, body, work] = L.rects;
  assert.deepEqual(L.rects.map((r) => r.id), ['people', 'body', 'work']);
  assert.ok(close(people.x, 0) && close(people.y, 0) && close(people.h, 100));
  assert.ok(close(body.x, work.x) && close(body.w, work.w));
  assert.ok(close(body.y, 0) && close(work.y + work.h, 100));
  assert.ok(close(body.x - (people.x + people.w), GEOMETRY.gutter), 'vertical gutter');
  assert.ok(close(work.y - (body.y + body.h), GEOMETRY.gutter * GEOMETRY.gutterRatio), 'horizontal gutter, optically thinner');
  assert.ok(close(body.x + body.w, 100));
});

test('areas are exact: each part is its share of the inked area', () => {
  for (const parts of [week, STILL_PARTS, { work: 30, home: 10, quality: 10, fitness: 10, meditation: 5, spirituality: 5 }]) {
    const L = layout({ parts });
    const ink = L.rects.reduce((s, r) => s + area(r), 0);
    for (const r of L.rects) assert.ok(close(area(r) / ink, L.shares[r.id], 1e-9), r.id);
  }
});

test('the still frame is the balanced master: 54 / 19 / 27', () => {
  const L = layout({ still: true });
  const ink = L.rects.reduce((s, r) => s + area(r), 0);
  assert.deepEqual(L.rects.map((r) => Math.round((area(r) / ink) * 100)), [54, 19, 27]);
  assert.equal(L.frame, null);
  assert.equal(L.scale, 1);
});

test('the small cut widens both gutters and never draws ground or detail', () => {
  const L = layout({ parts: week, free: 46, small: true, detail: true });
  assert.equal(L.rects.length, 3);
  assert.equal(L.frame, null);
  assert.ok(close(L.gutters.v, GEOMETRY.smallGutter) && close(L.gutters.h, GEOMETRY.smallGutter));
  assert.ok(GEOMETRY.smallGutter >= 2 * GEOMETRY.gutter, 'at least twice the master gutter');
});

test('detail splits into six buckets inside the three regions', () => {
  const L = layout({ parts: week, detail: true });
  assert.deepEqual(L.rects.map((r) => r.id), ['quality', 'home', 'fitness', 'meditation', 'spirituality', 'work']);
  const three = layout({ parts: week });
  const box = Object.fromEntries(three.rects.map((r) => [r.id, r]));
  for (const r of L.rects) {
    const b = box[r.region];
    assert.ok(r.x >= b.x - 1e-9 && r.y >= b.y - 1e-9 && r.x + r.w <= b.x + b.w + 1e-9 && r.y + r.h <= b.y + b.h + 1e-9, r.id + ' inside ' + r.region);
    assert.ok(r.w > 0 && r.h > 0, r.id + ' never vanishes');
  }
  // Regions split along their longer side; a 1 h bucket is held at the
  // 12 % floor of its region, never a zero-width sliver.
  const tiny = layout({ parts: { ...week, meditation: 0 }, detail: true }).rects.find((r) => r.id === 'meditation');
  assert.ok(Math.min(tiny.w, tiny.h) > 0);
});

test('Just living is ground: the parts shrink inside the frame of free hours', () => {
  const L = layout({ parts: week, free: 46 });
  const c = coverage(week, 46);
  assert.equal(c.logged, 32);
  assert.equal(c.justLiving, 14);
  assert.ok(close(L.scale, Math.sqrt(32 / 46)));
  assert.deepEqual(L.frame, { x: 0, y: 0, w: 100, h: 100 });
  const left = Math.min(...L.rects.map((r) => r.x)), right = Math.max(...L.rects.map((r) => r.x + r.w));
  assert.ok(close(left, 100 - right), 'centred: the ground is around the parts');
  // Nearly nothing logged still leaves a readable drawing.
  assert.equal(layout({ parts: { work: 0.5 }, free: 60 }).scale, GEOMETRY.minScale);
  // Without free hours the parts are the whole square.
  assert.equal(layout({ parts: week }).frame, null);
});

test('a week fuller than its free hours fills the square and says so', () => {
  const L = layout({ parts: { ...week, work: 40 }, free: 46 });
  assert.equal(L.frame, null);
  assert.equal(L.scale, 1);
  assert.equal(L.overfull, true);
  assert.match(describe({ parts: { ...week, work: 40 }, free: 46 }), /ran fuller than your free hours/);
});

test('nothing logged: the parts are drawn open, at the balanced split', () => {
  const L = layout({ parts: {}, free: 46 });
  assert.equal(L.open, true);
  assert.equal(L.frame, null);
  assert.equal(describe({ parts: {}, free: 46 }), 'About 46 free hours this week. Nothing logged yet.');
});

test('the accessible name summarises the split in the brand voice', () => {
  assert.equal(describe({ parts: week, free: 46, finished: 'quality' }),
    'About 46 free hours this week. People and home 20 h, Body and spirit 6 h, Chosen work 6 h. Just living 14 h. Quality time finished.');
  assert.match(describe({ parts: week, detail: true }), /^Work 6 h, Home 8 h, Quality time 12 h, Fitness 3 h, Meditation 1 h, Spirituality 2 h\.$/);
  assert.doesNotMatch(describe({ parts: week, free: 46 }), /score|streak|wasted|left/i);
});

test('a finished bucket lights its region, or itself in detail', () => {
  assert.equal(finishedTarget('quality', false), 'people');
  assert.equal(finishedTarget('spirituality', false), 'body');
  assert.equal(finishedTarget('work', true), 'work');
  assert.equal(finishedTarget('home', true), 'home');
  assert.equal(finishedTarget('nope', false), null);
});

test('motion: ease-out, never under 600 ms', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  let last = 0;
  for (let t = 0.05; t <= 1; t += 0.05) { const v = ease(t); assert.ok(v >= last - 1e-9, 'monotone'); last = v; }
  assert.ok(ease(0.5) > 0.85, 'decelerates: most of the travel happens early');
  assert.ok(close(bezier(0, 0, 1, 1)(0.3), 0.3, 1e-4), 'the solver is exact on the linear curve');
  assert.deepEqual(MOTION.ease, [0.22, 1, 0.36, 1]);
  assert.equal(clampDuration(200), 600);
  assert.equal(clampDuration(900), 900);
  assert.equal(clampDuration('x'), MOTION.duration);
  assert.ok(MOTION.duration >= 600);
  const a = layout({ parts: { ...week, work: 1 } }).rects, b = layout({ parts: week }).rects;
  const mid = lerpRects(a, b, 0.5);
  for (const r of mid) assert.ok(r.w * r.h > 0);
  assert.deepEqual(lerpRects(a, b, 1), b);
});

test('the element draws, names itself and lights one hint (jsdom)', async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true });
  const w = dom.window;
  const keep = {};
  for (const k of ['HTMLElement', 'customElements', 'document', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame']) keep[k] = globalThis[k];
  Object.assign(globalThis, {
    HTMLElement: w.HTMLElement, customElements: w.customElements, document: w.document,
    matchMedia: () => ({ matches: true }), requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 0), cancelAnimationFrame: (id) => clearTimeout(id),
  });
  try {
    await import('../public/allotment/allotment.mjs?dom=' + Date.now());
    assert.ok(w.customElements.get('finite-allotment'));
    const el = w.document.createElement('finite-allotment');
    el.setAttribute('free', '46');
    el.setAttribute('parts', JSON.stringify(week));
    w.document.body.append(el);
    const parts = () => el.shadowRoot.querySelectorAll('rect.part');
    assert.equal(el.getAttribute('role'), 'img');
    assert.equal(parts().length, 3);
    assert.match(el.getAttribute('aria-label'), /^About 46 free hours this week\. People and home 20 h/);
    assert.equal(el.shadowRoot.querySelectorAll('rect.frame').length, 1, 'Just living drawn as ground');
    assert.equal(el.shadowRoot.querySelectorAll('rect.hint').length, 0, 'ink only by default');
    el.finished = 'quality';
    const hint = el.shadowRoot.querySelector('rect.hint');
    assert.equal(hint.getAttribute('fill'), '#C75179');
    assert.equal(el.shadowRoot.querySelectorAll('rect.hint').length, 1, 'one hint');
    el.detail = true;
    assert.equal(parts().length, 6);
    assert.deepEqual([...el.shadowRoot.querySelectorAll('text')].map((t) => t.textContent).sort().join(''), 'FHMQSW');
    el.setAttribute('size', 'small');
    assert.equal(parts().length, 3, 'small cut keeps three parts');
    assert.equal(el.shadowRoot.querySelectorAll('text').length, 0);
    const still = w.document.createElement('finite-allotment');
    still.setAttribute('still', '');
    w.document.body.append(still);
    assert.equal(still.getAttribute('aria-label'), 'Finite');
    assert.equal(still.shadowRoot.querySelectorAll('rect.part').length, 3);
  } finally {
    w.close();
    Object.assign(globalThis, keep);
  }
});

test('the module has no imports and the demo is not linked from the app', () => {
  const src = readFileSync(new URL('../public/allotment/allotment.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /^\s*import\s/m);
  const app = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /allotment\/demo\.html/);
});
