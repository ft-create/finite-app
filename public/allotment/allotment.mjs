/* <finite-allotment> — the living Allotment.
 *
 * The square is this week's free hours. One vertical and one horizontal
 * gutter cut it into three unequal parts:
 *   left, full height ...... People & home   (quality + home)
 *   right, top ............. Body & spirit   (fitness + meditation + spirituality)
 *   right, bottom .......... Chosen work     (work beyond the usual hours)
 * Free hours nobody logged ("Just living") are the plain ground around the
 * parts. `detail` splits the three regions into the six buckets.
 *
 * Motion (docs/brand/identity/MOTION.md, FREE-TIME-SPEC §4): it moves only
 * when its data changes or replay() is called; ease-out, never under 600 ms;
 * no region below 18 % so the silhouette survives; reduced motion jumps.
 * Ink by default; one hint, inside an ink outline, when a bucket is finished.
 *
 * No dependencies. The layout maths is exported and tested in Node
 * (test/allotment.test.mjs); the element only registers in a browser.
 *
 *   <script type="module" src="./allotment/allotment.mjs"></script>
 *   <finite-allotment free="46" parts='{"work":6,"home":8,"quality":12,
 *     "fitness":3,"meditation":1,"spirituality":2}'></finite-allotment>
 */

export const BUCKETS = [
  { id: 'work', label: 'Work', initial: 'W', hint: '#222BA5', region: 'work', on: '#E4E4E0' },
  { id: 'home', label: 'Home', initial: 'H', hint: '#7A5536', region: 'people', on: '#E4E4E0' },
  { id: 'quality', label: 'Quality time', initial: 'Q', hint: '#C75179', region: 'people', on: '#111111' },
  { id: 'fitness', label: 'Fitness', initial: 'F', hint: '#C6CF2F', region: 'body', on: '#111111' },
  { id: 'meditation', label: 'Meditation', initial: 'M', hint: '#FFFFFF', region: 'body', on: '#111111' },
  { id: 'spirituality', label: 'Spirituality', initial: 'S', hint: '#6EA353', region: 'body', on: '#111111' },
];
export const REGIONS = [
  { id: 'people', label: 'People and home', buckets: ['quality', 'home'] },
  { id: 'body', label: 'Body and spirit', buckets: ['fitness', 'meditation', 'spirituality'] },
  { id: 'work', label: 'Chosen work', buckets: ['work'] },
];

/* Geometry, in units of the mark's side (100). The horizontal gutter is
   drawn 8 % thinner than the vertical one: a horizontal gap of the same
   width reads heavier, so this is what makes the two read equal. */
export const GEOMETRY = {
  side: 100,
  gutter: 8,            // vertical gutter, master
  gutterRatio: 0.92,    // horizontal = gutter × ratio (optical)
  smallGutter: 100 / 6, // the small-size cut (16–29 px): 4 of 24 units, both gutters, no optical ratio
  smallBelow: 30,       // rendered px below which the small cut is used
  minShare: 0.18,       // no region below 18 % of the drawing
  minBucket: 0.12,      // in detail view, no bucket below 12 % of its region's length
  minScale: 0.35,       // Just living never shrinks the parts below 35 % of the side
};

/* The still, balanced frame used by the icon and the brand marks
   (People & home 54 %, Body & spirit 19 %, Chosen work 27 %). */
export const STILL_PARTS = { work: 27, home: 24, quality: 30, fitness: 9, meditation: 4, spirituality: 6 };

export const MOTION = { duration: 760, minDuration: 600, hintDuration: 600, ease: [0.22, 1, 0.36, 1] };

const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);

export function normaliseParts(parts) {
  const out = {};
  for (const b of BUCKETS) out[b.id] = num(parts && parts[b.id]);
  return out;
}

export function regionHours(parts) {
  const p = normaliseParts(parts);
  const out = {};
  for (const r of REGIONS) out[r.id] = r.buckets.reduce((s, id) => s + p[id], 0);
  return out;
}

/* Shares that sum to 1 with every entry ≥ min. Entries under the floor are
   pinned to it and the rest share what is left in proportion. Empty input
   falls back to equal shares. */
export function clampShares(values, min = GEOMETRY.minShare) {
  const keys = Object.keys(values);
  const n = keys.length;
  if (!n) return {};
  const floor = Math.min(min, 1 / n);
  const total = keys.reduce((s, k) => s + num(values[k]), 0);
  const raw = {};
  for (const k of keys) raw[k] = total > 0 ? num(values[k]) / total : 1 / n;
  const pinned = new Set();
  for (let pass = 0; pass < n; pass++) {
    const freeKeys = keys.filter((k) => !pinned.has(k));
    const room = 1 - pinned.size * floor;
    const freeTotal = freeKeys.reduce((s, k) => s + raw[k], 0);
    let changed = false;
    for (const k of freeKeys) {
      const v = freeTotal > 0 ? (raw[k] / freeTotal) * room : room / freeKeys.length;
      if (v < floor - 1e-12) { pinned.add(k); changed = true; }
    }
    if (!changed) {
      const out = {};
      for (const k of keys) out[k] = pinned.has(k) ? floor : freeTotal > 0 ? (raw[k] / freeTotal) * room : room / freeKeys.length;
      return out;
    }
  }
  const out = {};
  for (const k of keys) out[k] = 1 / n;
  return out;
}

/* How much of the free hours the parts cover (0–1), and whether the week
   ran fuller than its free hours. Without a free figure the parts are the
   whole drawing. */
export function coverage(parts, free) {
  const total = Object.values(regionHours(parts)).reduce((s, v) => s + v, 0);
  const f = num(free);
  if (!f) return { logged: total, free: 0, cover: total > 0 ? 1 : 0, justLiving: 0, overfull: false };
  return { logged: total, free: f, cover: Math.min(1, total / f), justLiving: Math.max(0, f - total), overfull: total > f + 1e-9 };
}

/* Split a length into pieces proportional to `weights` (clamped so none is
   under `min` of the whole), separated by `gap`. */
function split(start, length, gap, weights, min) {
  const keys = Object.keys(weights);
  const room = length - gap * (keys.length - 1);
  const shares = clampShares(weights, min);
  const out = {};
  let at = start;
  for (const k of keys) {
    const size = room * shares[k];
    out[k] = [at, size];
    at += size + gap;
  }
  return out;
}

/* The drawing, in a 0–100 box. Returns rectangles keyed by region (or by
   bucket when `detail`), the frame of the free hours when Just living is
   drawn, and the numbers behind them.

   Areas are exact: the left part's width is solved so that, with both
   gutters taken out, each region's area is its share of the inked area. */
export function layout({ parts, free, detail = false, small = false, still = false, ground = true } = {}) {
  const p = normaliseParts(still ? STILL_PARTS : parts);
  const hours = regionHours(p);
  const sum = hours.people + hours.body + hours.work;
  const open = sum <= 0;                       // nothing logged: the parts are drawn open
  const shares = clampShares(open ? regionHours(STILL_PARTS) : hours);
  const cov = still ? { cover: 1, overfull: false, justLiving: 0, free: 0, logged: sum } : coverage(p, free);
  const drawGround = ground && !small && !open && !still && cov.free > 0 && cov.cover < 1;
  const scale = drawGround ? Math.max(GEOMETRY.minScale, Math.sqrt(cov.cover)) : 1;
  const S = GEOMETRY.side * scale;
  const o = (GEOMETRY.side - S) / 2;           // centred: Just living is the ground around the parts
  const gv = (small ? GEOMETRY.smallGutter : GEOMETRY.gutter) * Math.max(scale, 0.6);
  const gh = small ? gv : gv * GEOMETRY.gutterRatio;

  const W = S - gv;                            // inkable width
  const H = S - gh;                            // inkable height of the right column
  const a = shares.people;
  const k = H / S;
  const lw = (a * k * W) / (1 - a + a * k);
  const rw = W - lw;
  const q = shares.body / (shares.body + shares.work);
  const th = H * q;

  const box = {
    people: { x: o, y: o, w: lw, h: S },
    body: { x: o + lw + gv, y: o, w: rw, h: th },
    work: { x: o + lw + gv, y: o + th + gh, w: rw, h: H - th },
  };

  let rects;
  if (!detail || small) {
    rects = REGIONS.map((r) => ({ id: r.id, region: r.id, ...box[r.id] }));
  } else {
    const weights = (ids) => Object.fromEntries(ids.map((id) => [id, open ? 1 : p[id]]));
    // Each region splits along its longer side, so no bucket becomes a sliver.
    const cut = (r, ids) => {
      const across = r.w > r.h;
      const parts = split(across ? r.x : r.y, across ? r.w : r.h, (across ? gv : gh) * 0.75, weights(ids), GEOMETRY.minBucket);
      return ids.map((id) => ({ id, region: REGIONS.find((g) => g.buckets.includes(id)).id,
        x: across ? parts[id][0] : r.x, y: across ? r.y : parts[id][0], w: across ? parts[id][1] : r.w, h: across ? r.h : parts[id][1] }));
    };
    rects = [...cut(box.people, ['quality', 'home']), ...cut(box.body, ['fitness', 'meditation', 'spirituality']), { id: 'work', region: 'work', ...box.work }];
  }
  return {
    rects,
    frame: drawGround ? { x: 0, y: 0, w: GEOMETRY.side, h: GEOMETRY.side } : null,
    scale, shares, hours, open,
    cover: cov.cover, justLiving: cov.justLiving, overfull: cov.overfull, free: cov.free,
    gutters: { v: gv, h: gh },
  };
}

/* The id of the rectangle a finished bucket lights: the bucket itself in
   detail view, otherwise its region. */
export function finishedTarget(finished, detail) {
  const b = BUCKETS.find((x) => x.id === finished);
  if (!b) return null;
  return detail ? b.id : b.region;
}

const fmt = (h) => {
  const r = Math.round(h * 2) / 2;
  return (Number.isInteger(r) ? String(r) : r.toFixed(1)) + ' h';
};

/* The accessible name: the split in words, in the brand voice. */
export function describe({ parts, free, finished = null, detail = false } = {}) {
  const p = normaliseParts(parts);
  const h = regionHours(p);
  const cov = coverage(p, free);
  const bits = [];
  if (cov.free) bits.push('About ' + fmt(cov.free).replace(' h', '') + ' free hours this week.');
  if (cov.logged <= 0) bits.push('Nothing logged yet.');
  else if (detail) bits.push(BUCKETS.map((b) => b.label + ' ' + fmt(p[b.id])).join(', ') + '.');
  else bits.push(REGIONS.map((r) => r.label + ' ' + fmt(h[r.id])).join(', ') + '.');
  if (cov.free && cov.logged > 0) {
    if (cov.overfull) bits.push('This week ran fuller than your free hours.');
    else if (cov.justLiving > 0) bits.push('Just living ' + fmt(cov.justLiving) + '.');
  }
  const b = BUCKETS.find((x) => x.id === finished);
  if (b) bits.push(b.label + ' finished.');
  return bits.join(' ');
}

/* cubic-bezier(x1, y1, x2, y2) as a function of t in 0–1. */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s) => ((ax * s + bx) * s + cx) * s;
  const dX = (s) => (3 * ax * s + 2 * bx) * s + cx;
  const Y = (s) => ((ay * s + by) * s + cy) * s;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const e = X(s) - t;
      if (Math.abs(e) < 1e-6) break;
      const d = dX(s);
      if (Math.abs(d) < 1e-6) break;
      s -= e / d;
    }
    let lo = 0, hi = 1;
    if (Math.abs(X(s) - t) > 1e-5) { s = t; for (let i = 0; i < 30; i++) { if (X(s) < t) lo = s; else hi = s; s = (lo + hi) / 2; } }
    return Y(s);
  };
}
export const ease = bezier(...MOTION.ease);

export function clampDuration(ms) {
  const v = Number(ms);
  return Number.isFinite(v) ? Math.max(MOTION.minDuration, v) : MOTION.duration;
}

/* Interpolate two layouts rectangle by rectangle (same ids). */
export function lerpRects(from, to, t) {
  const byId = new Map(from.map((r) => [r.id, r]));
  return to.map((r) => {
    const f = byId.get(r.id) || r;
    return { ...r, x: f.x + (r.x - f.x) * t, y: f.y + (r.y - f.y) * t, w: f.w + (r.w - f.w) * t, h: f.h + (r.h - f.h) * t };
  });
}

/* ── the element ─────────────────────────────────────────────────────── */

const NS = 'http://www.w3.org/2000/svg';
const Base = globalThis.HTMLElement || class {};
const cancelFrame = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
const parseJSON = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };

const CSS = `
:host{display:inline-block;width:var(--allotment-size,48px);aspect-ratio:1/1;color:var(--finite-ink,#111111);vertical-align:middle;line-height:0}
:host([hidden]){display:none}
svg{display:block;width:100%;height:100%;overflow:visible}
.part{fill:currentColor}
.part.open{fill:none;stroke:currentColor}
.frame{fill:none;stroke:var(--allotment-frame,#74756F);vector-effect:non-scaling-stroke}
.band-free{fill:none;stroke:var(--allotment-frame,#74756F);vector-effect:non-scaling-stroke}
.band-committed{fill:var(--allotment-committed,#8E8F8A)}
.hint{stroke:currentColor}
text{font-family:'IBM Plex Mono',ui-monospace,monospace;font-weight:500;fill:var(--allotment-on-ink,#BDBEB9);text-anchor:middle;dominant-baseline:central;pointer-events:none}
`;

export class FiniteAllotment extends Base {
  static get observedAttributes() { return ['parts', 'free', 'detail', 'finished', 'intention', 'committed', 'still', 'motion', 'size', 'label']; }

  constructor() {
    super();
    this._parts = null; this._intention = null; this._free = 0; this._committed = 0;
    this._finished = null; this._detail = false;
    this._shown = null; this._raf = 0; this._hintRaf = 0; this._px = 0; this._connected = false;
  }

  get parts() { return this._parts || normaliseParts(null); }
  set parts(v) { this._parts = v ? normaliseParts(typeof v === 'string' ? parseJSON(v) : v) : null; this._update(true); }
  get intention() { return this._intention; }
  set intention(v) { this._intention = v ? normaliseParts(typeof v === 'string' ? parseJSON(v) : v) : null; }
  get free() { return this._free; }
  set free(v) { this._free = num(v); this._update(true); }
  get committed() { return this._committed; }
  set committed(v) { this._committed = num(v); this._update(false); }
  get detail() { return this._detail; }
  set detail(v) { const d = !!v; if (d === this._detail) return; this._detail = d; this._shown = null; this._update(false); }
  get finished() { return this._finished; }
  set finished(v) { this._finished = BUCKETS.some((b) => b.id === v) ? v : null; this._update(true); }

  attributeChangedCallback(name, _old, value) {
    if (name === 'parts') this.parts = value;
    else if (name === 'intention') this.intention = value;
    else if (name === 'free') this.free = value;
    else if (name === 'committed') this.committed = value;
    else if (name === 'detail') this.detail = value !== null && value !== 'false';
    else if (name === 'finished') this.finished = value || null;
    else this._update(false);
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      const root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = CSS;
      this._svg = document.createElementNS(NS, 'svg');
      this._svg.setAttribute('viewBox', '0 0 100 100');
      this._svg.setAttribute('aria-hidden', 'true');
      this._svg.setAttribute('focusable', 'false');
      root.append(style, this._svg);
    }
    if (!this.hasAttribute('role')) this.setAttribute('role', 'img');
    this._connected = true;
    if (typeof ResizeObserver === 'function' && !this._ro) {
      this._ro = new ResizeObserver((entries) => {
        const w = Math.round(entries[0].contentRect.width);
        if (w && w !== this._px) { const was = this._small(); this._px = w; if (was !== this._small()) { this._shown = null; this._update(false); } }
      });
      this._ro.observe(this);
    }
    const start = this._intention && this._parts && !this.hasAttribute('still') ? this._intention : null;
    this._shown = null;
    if (start) { this._draw(this._layoutFor(start), null, 0); this._update(true); }
    else this._update(false);
  }

  disconnectedCallback() {
    this._connected = false;
    cancelFrame(this._raf); cancelFrame(this._hintRaf);
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
  }

  /* Replay the week: from the intention (or the still frame) to what was lived. */
  replay() {
    if (!this._connected) return;
    this._draw(this._layoutFor(this._intention || STILL_PARTS), null, 0);
    this._update(true);
  }

  _reduced() {
    const m = this.getAttribute('motion');
    if (m === 'reduced') return true;
    if (m === 'full') return false;
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  _small() {
    const s = this.getAttribute('size');
    if (s === 'small') return true;
    if (s === 'large') return false;
    return this._px > 0 && this._px < GEOMETRY.smallBelow;
  }
  _large() { return !this._small() && (this._px === 0 || this._px >= 160); }

  _layoutFor(parts) {
    return layout({ parts, free: this._free, detail: this._detail, small: this._small(), still: this.hasAttribute('still') });
  }

  _update(animate) {
    if (!this._connected || !this._svg) return;
    const still = this.hasAttribute('still');
    const parts = this._parts || normaliseParts(null);
    const next = this._layoutFor(parts);
    this.setAttribute('aria-label', this.getAttribute('label') || (still ? 'Finite' : describe({ parts, free: this._free, finished: this._finished, detail: this._detail })));
    const from = this._shown;
    const same = from && from.rects.length === next.rects.length && from.rects.every((r, i) => r.id === next.rects[i].id);
    cancelFrame(this._raf);
    if (!animate || !same || this._reduced()) { this._draw(next, this._finished, 1); return; }
    const ms = clampDuration(this.getAttribute('duration') || MOTION.duration);
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = ease(t);
      this._draw({ ...next, rects: lerpRects(from.rects, next.rects, e) }, t >= 1 ? this._finished : null, t >= 1 ? 0 : 1, true);
      if (t < 1) this._raf = requestAnimationFrame(step);
      else this._fadeHint();
    };
    this._raf = requestAnimationFrame(step);
  }

  _fadeHint() {
    const hint = this._svg.querySelector('.hint');
    if (!hint) return;
    if (this._reduced()) { hint.setAttribute('opacity', '1'); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / MOTION.hintDuration);
      hint.setAttribute('opacity', ease(t).toFixed(3));
      if (t < 1) this._hintRaf = requestAnimationFrame(step);
    };
    this._hintRaf = requestAnimationFrame(step);
  }

  _draw(L, finished, hintOpacity, midway = false) {
    const svg = this._svg;
    const small = this._small();
    const large = this._large();
    const band = this._committed > 0 && large && !this.hasAttribute('still');
    svg.setAttribute('viewBox', band ? '-14 0 114 100' : '0 0 100 100');
    this.style.aspectRatio = band ? '114 / 100' : '';
    while (svg.firstChild) svg.firstChild.remove();
    // Outlines are about 1.5–2 real pixels at any size: units per pixel = 100 / width.
    const perPx = 100 / (this._px || 96);
    const stroke = Math.min(8, Math.max(0.6, 1.75 * perPx));

    if (band) {
      const free = this._free || Math.max(0, 168 - this._committed);
      const total = Math.max(168, free + this._committed);
      const ch = (100 * this._committed) / total;
      svg.append(rect(-12, 100 - ch, 4, ch, 'band-committed'));
      const f = rect(-11.5, 0.5, 3, Math.max(0, 100 - ch - 3), 'band-free');
      f.setAttribute('stroke-width', '1');
      svg.append(f);
    }
    if (L.frame) {
      const f = rect(0.5, 0.5, 99, 99, 'frame');
      f.setAttribute('stroke-width', '1');
      svg.append(f);
    }
    for (const r of L.rects) {
      if (L.open) {
        const el = rect(r.x + stroke / 2, r.y + stroke / 2, r.w - stroke, r.h - stroke, 'part open');
        el.setAttribute('stroke-width', String(stroke));
        svg.append(el);
      } else svg.append(rect(r.x, r.y, r.w, r.h, 'part'));
    }
    const target = finishedTarget(finished, this._detail && !small);
    const lit = target && L.rects.find((r) => r.id === target);
    if (lit && !L.open) {
      const b = BUCKETS.find((x) => x.id === finished);
      const sw = stroke;
      const h = rect(lit.x + sw / 2, lit.y + sw / 2, lit.w - sw, lit.h - sw, 'hint');
      h.setAttribute('fill', b.hint);
      h.setAttribute('stroke-width', String(sw));
      h.setAttribute('opacity', String(hintOpacity));
      svg.append(h);
    }
    if (this._detail && large && !midway) {
      for (const r of L.rects) {
        const room = Math.min(r.w, r.h);
        if (room < 4) continue;
        const b = BUCKETS.find((x) => x.id === r.id);
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('font-size', Math.min(9, room * 0.7).toFixed(2));
        t.setAttribute('x', (r.x + r.w / 2).toFixed(2));
        t.setAttribute('y', (r.y + r.h / 2).toFixed(2));
        if (lit && lit.id === r.id) t.style.fill = b.on;
        if (L.open) t.style.fill = 'currentColor';
        t.textContent = b.initial;
        svg.append(t);
      }
    }
    this._shown = L;
  }
}

function rect(x, y, w, h, cls) {
  const el = document.createElementNS(NS, 'rect');
  el.setAttribute('x', x.toFixed(2));
  el.setAttribute('y', y.toFixed(2));
  el.setAttribute('width', Math.max(0, w).toFixed(2));
  el.setAttribute('height', Math.max(0, h).toFixed(2));
  el.setAttribute('class', cls);
  return el;
}

if (typeof customElements !== 'undefined' && !customElements.get('finite-allotment')) {
  customElements.define('finite-allotment', FiniteAllotment);
}
