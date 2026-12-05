import * as THREE from '../vendor/three/three.module.js';
import { SCALE, C, YEAR_SECONDS } from '../perspectives/data.mjs';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)

// These scenes are measurements, not simulations. Every visual encoding is
// described in the caption. Geometry can be built and checked without WebGL.
const COLORS = { purple: '#8E8F8A', cyan: '#111111', ink: '#111111', muted: '#3B3C39', rail: '#2A2B28', warm: '#9A9B96' };
const finite = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, finite(v)));
const positive = v => Math.max(0, finite(v));
const pretty = v => {
  const n = finite(v), a = Math.abs(n);
  /* Never a raw "1.234e+19": write a × 10ⁿ with superscript digits, and at
     most three significant figures everywhere else. */
  if (a && (a < .0001 || a >= 1e15)) {
    const [m, e] = n.toExponential(2).split('e');
    const sup = String(Number(e)).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
    return m.replace(/\.?0+$/, '') + ' × 10' + sup;
  }
  return globalThis.FiniteFormat.number(n, a >= 1000 ? { maximumFractionDigits: 0 } : { maximumSignificantDigits: 3 });
};
const short = v => {
  const n = finite(v);
  for (const [divisor, suffix] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']]) if (Math.abs(n) >= divisor) return pretty(n / divisor) + suffix;
  return pretty(n);
};
const niceUnit = n => n <= 1 ? 1 : Math.ceil(n / 10 ** Math.floor(Math.log10(n))) * 10 ** Math.floor(Math.log10(n));
const duration = s => s < 60 ? `${pretty(s)} s` : s < 3600 ? `${pretty(s / 60)} min` : s < 86400 ? `${pretty(s / 3600)} h` : s < YEAR_SECONDS ? `${pretty(s / 86400)} days` : `${short(s / YEAR_SECONDS)} years`;
const DEPTH = 'Depth is decorative.';

function material(color, opacity = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness: .56, metalness: .16, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
}
function scene(result) {
  const group = new THREE.Group();
  group.name = `perspective-${result.id || result.kind || 'chart'}`;
  group.userData = { model: result.id, kind: result.kind, measurement: {} };
  return { group, labels: [], note: '', frame: { width: 10, height: 6 } };
}
function label(s, text, x, y, z = .55, color = COLORS.ink) { s.labels.push({ text: String(text), position: [x, y, z], color }); }
function mesh(s, geometry, color, x = 0, y = 0, z = 0, opacity = 1) {
  const m = new THREE.Mesh(geometry, material(color, opacity));
  m.position.set(x, y, z); s.group.add(m); return m;
}
function box(s, x, y, width, height, depth = .34, color = COLORS.purple, z = 0, opacity = 1) {
  if (!(width > 0 && height > 0 && depth > 0)) return null;
  return mesh(s, new THREE.BoxGeometry(width, height, depth), color, x, y, z, opacity);
}
function orb(s, x, y, radius = .12, color = COLORS.purple, z = 0) {
  return mesh(s, new THREE.SphereGeometry(radius, 20, 14), color, x, y, z);
}
function wire(s, points, color = COLORS.rail, radius = .012) {
  for (let i = 1; i < points.length; i++) {
    const a = new THREE.Vector3(...points[i - 1]), b = new THREE.Vector3(...points[i]);
    const d = b.clone().sub(a), length = d.length();
    if (!length) continue;
    const rod = mesh(s, new THREE.CylinderGeometry(radius, radius, length, 7), color);
    rod.position.copy(a.add(b).multiplyScalar(.5));
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
}
function instances(s, geometry, color, transforms, name) {
  if (!transforms.length) return null;
  const inst = new THREE.InstancedMesh(geometry, material(color), transforms.length);
  inst.name = name;
  const temp = new THREE.Object3D();
  transforms.forEach(({ position, scale = [1, 1, 1] }, i) => {
    temp.position.set(...position); temp.scale.set(...scale); temp.updateMatrix(); inst.setMatrixAt(i, temp.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere(); s.group.add(inst); return inst;
}
function axis(s, max, unit, y = -1.65, x0 = -4, width = 8) {
  wire(s, [[x0, y, 0], [x0 + width, y, 0]]);
  for (let i = 0; i <= 4; i++) {
    const x = x0 + width * i / 4;
    wire(s, [[x, y - .055, 0], [x, y + .055, 0]]);
    label(s, short(max * i / 4), x, y - .29, .1, COLORS.muted);
  }
  label(s, `${unit} · linear scale`, 0, y - .75, .1, COLORS.muted);
}
function comparison(s, rows, unit) {
  const actualMax=Math.max(1e-300,...rows.map(r=>positive(r.value)));
  const max = s.reference?.maximum || actualMax; s.needsFit=actualMax>max*(1+1e-9);
  rows.forEach((row, i) => {
    const y = 1.15 - i * 1.25, amount = positive(row.value), length = amount / max * 8;
    const color = row.color || (i ? COLORS.cyan : COLORS.purple);
    wire(s, [[-4, y, -.23], [4, y, -.23]]);
    const bar = box(s, -4 + length / 2, y, length, .38, .45, color);
    if (bar) bar.userData = { value: amount, length, max, axis: 'x', depthDecorative: true };
    label(s, row.label, -1.75, y + .48, .35, color);
    label(s, `${pretty(amount)} ${unit}`, 2.5, y + .48, .35);
  });
  axis(s, max, unit);
  s.group.userData.measurement = { encoding: 'linear-length', values: rows.map(r => positive(r.value)), maximum: max, unit, depthDecorative: true };
  s.note = `Bar length is ${unit}, on one scale from zero. ${DEPTH}`;
}

function weeks(s, r) {
  const total = positive(r.plot?.total), lived = positive(r.plot?.lived);
  const count = Math.ceil(total), columns = 52, rows = Math.max(1, Math.ceil(count / columns));
  const dx = 8.45 / columns, dy = Math.min(.18, 3.9 / rows), w = dx * .76, h = dy * .64;
  const base = [], elapsed = [];
  for (let i = 0; i < count; i++) {
    const amount = clamp(total - i), used = clamp(lived - i, 0, amount);
    const x = -4.225 + (i % columns) * dx, y = 1.78 - Math.floor(i / columns) * dy;
    base.push({ position: [x + w * amount / 2, y, -.07], scale: [w * amount, h, .12] });
    if (used > 0) elapsed.push({ position: [x + w * used / 2, y, .03], scale: [w * used, h, .13] });
  }
  instances(s, new THREE.BoxGeometry(1, 1, 1), COLORS.rail, base, 'week-horizon');
  instances(s, new THREE.BoxGeometry(1, 1, 1), COLORS.purple, elapsed, 'elapsed-weeks');
  label(s, `${pretty(lived)} weeks elapsed`, -2.4, 2.3, .15, COLORS.purple);
  label(s, `${pretty(total)} weeks in this horizon`, 2, 2.3, .15);
  label(s, 'One block = seven days · 52 blocks per row', 0, -2.4, .15, COLORS.muted);
  s.group.userData.measurement = { encoding: 'week-width', total, lived, slots: count, partialFinal: total ? total - Math.floor(total) : 0 };
  s.note = `One block is one week. A 52-block row is 364 days. ${DEPTH}`;
}

function annulus(s, cx, cy, radius, start, fraction, color, thickness = .5) {
  const f = clamp(fraction); if (!f) return;
  // Clockwise from twelve. Circular geometry itself preserves the exact angle;
  // curve segmentation changes tessellation only, never the measured fraction.
  const a = Math.PI / 2 - start * Math.PI * 2, b = a - f * Math.PI * 2, inner = radius - thickness;
  const shape = new THREE.Shape();
  shape.moveTo(radius * Math.cos(a), radius * Math.sin(a));
  shape.absarc(0, 0, radius, a, b, true);
  shape.lineTo(inner * Math.cos(b), inner * Math.sin(b));
  shape.absarc(0, 0, inner, b, a, false); shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, { depth: .32, bevelEnabled: false, curveSegments: 96 });
  geom.translate(0, 0, -.16);
  const arc = mesh(s, geom, color, cx, cy); arc.userData = { fraction: f, start, depthDecorative: true }; return arc;
}
function day(s, r) {
  const colors = [COLORS.purple, COLORS.cyan, COLORS.warm, '#3B3C39', COLORS.rail];
  let start = 0;
  const rows = r.plot || [];
  rows.forEach((row, i) => {
    const fraction = positive(row.value) / 24;
    annulus(s, -2.1, 0, 1.88, start, fraction, colors[i % colors.length]); start += fraction;
    label(s, `${row.label} · ${pretty(row.value)} h`, 2.15, 1.4 - i * .64, .2, colors[i % colors.length] === COLORS.rail ? COLORS.muted : colors[i % colors.length]);
  });
  label(s, '24 hours', -2.1, 0, .3);
  s.group.userData.measurement = { encoding: 'arc-fraction', denominator: 24, fractions: rows.map(row => positive(row.value) / 24) };
  s.note = `Arc length is hours out of 24, not time of day. ${DEPTH}`;
}
function calendar(s, r) {
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const earthDay = Math.floor((1 - 4.54e9 / 13.8e9) * 365), early = [], late = [], now = [];
  let ordinal = 0;
  monthDays.forEach((n, m) => {
    const x0 = -4.14 + (m % 4) * 2.22, y0 = 1.82 - Math.floor(m / 4) * 1.03;
    label(s, months[m], x0 + .75, y0 + .24, .15, COLORS.muted);
    for (let d = 0; d < n; d++) {
      const entry = { position: [x0 + (d % 7) * .23, y0 - Math.floor(d / 7) * .145, 0], scale: [.17, .092, .12] };
      (ordinal === 364 ? now : ordinal >= earthDay ? late : early).push(entry); ordinal++;
    }
  });
  instances(s, new THREE.BoxGeometry(1, 1, 1), COLORS.rail, early, 'calendar-before-earth');
  instances(s, new THREE.BoxGeometry(1, 1, 1), COLORS.purple, late, 'calendar-earth-onward');
  instances(s, new THREE.BoxGeometry(1, 1, 1), COLORS.cyan, now, 'calendar-today');
  const f = clamp(r.value);
  box(s, 0, -1.75, 8.2, .22, .17, COLORS.rail);
  box(s, 4.1 - 8.2 * f / 2, -1.75, 8.2 * f, .22, .19, COLORS.purple, .12);
  label(s, `Final second, enlarged · ${pretty(r.params?.life)} years = ${pretty(r.value)} seconds`, 0, -1.25, .25);
  label(s, '23:59:59', -3.5, -2.16, .25, COLORS.muted); label(s, 'Midnight', 3.55, -2.16, .25, COLORS.muted);
  s.group.userData.measurement = { encoding: 'calendar-and-linear-zoom', days: 365, secondsInZoom: 1, lifetimeSeconds: positive(r.value), highlightedFraction: f };
  s.note = `One block is one day. Pale blocks begin when Earth forms. ${DEPTH}`;
}
function clock(s, r) {
  const f = clamp(r.plot?.fraction);
  annulus(s, -1.2, .15, 1.85, 0, 1, COLORS.rail, .2);
  const selected = annulus(s, -1.2, .15, 1.85, 1 - f, f, COLORS.purple, .2);
  if (selected) selected.position.z = .025;
  for (let i = 0; i < 24; i++) {
    const a = Math.PI / 2 - i / 24 * Math.PI * 2;
    wire(s, [[-1.2 + 1.46 * Math.cos(a), .15 + 1.46 * Math.sin(a), .1], [-1.2 + 1.56 * Math.cos(a), .15 + 1.56 * Math.sin(a), .1]], COLORS.muted);
  }
  label(s, '4.54 billion years', -1.2, .26); label(s, 'One 24-hour day', -1.2, -.18, .25, COLORS.muted);
  label(s, 'Midnight', -1.2, 2.37, .2);
  label(s, `${pretty(r.value)} s`, 2.55, .6, .2, COLORS.purple);
  label(s, 'before midnight', 2.55, .09, .2, COLORS.muted);
  s.group.userData.measurement = { encoding: 'arc-fraction', fraction: f, denominator: 86400 };
  s.note = `The pale arc is your span, just before midnight. ${DEPTH}`;
}

function countBeads(s, r, unit, books=false) {
  const count = positive(r.plot?.count ?? r.value), perBead = niceUnit(count / 160), equivalent = count / perBead, n = Math.ceil(equivalent);
  const positions = [], partial = [];
  for (let i = 0; i < n; i++) {
    const fraction = clamp(equivalent - i), base = { position: [-3.95 + (i % 20) * .415, 1.48 - Math.floor(i / 20) * .415, 0], scale: books ? [fraction,1,1] : Array(3).fill(Math.cbrt(fraction)) };
    (fraction === 1 ? positions : partial).push(base);
  }
  instances(s, books?new THREE.BoxGeometry(.23,.32,.18):new THREE.SphereGeometry(.145, 12, 10), COLORS.purple, positions, books?'whole-books':'whole-count-beads');
  instances(s, books?new THREE.BoxGeometry(.23,.32,.18):new THREE.SphereGeometry(.145, 20, 14), COLORS.cyan, partial, books?'partial-book':'partial-count-bead');
  if (!n) wire(s, [[-3.5, 0, 0], [3.5, 0, 0]]);
  label(s, `${pretty(count)} ${unit}`, 0, 2.26, .25);
  label(s, `One ${books?'book block':'full bead'} = ${pretty(perBead)} ${unit}`, 0, -2.36, .25, COLORS.muted);
  s.group.userData.measurement = { encoding: books?'book-width':'bead-volume', count, perBead, beadCount: n, lastFraction: n ? equivalent - (n - 1) : 0 };
  if(books){s.note='Each block is the stated number of books. A thin one is a part.';return;}
  s.note = 'Each bead is the stated amount. The last bead holds any remainder.';
}
function waterVolume(s,r){
  const volume=positive(r.plot?.volume), reference=2500, radius=v=>Math.cbrt(3*v/(4*Math.PI)),a=radius(volume),b=radius(reference);
  const make=(v,rad,x,color)=>{if(!v)return;const m=orb(s,x,rad-b,rad,color,0);m.userData={type:'water-volume',volume:v,radius:rad};};
  make(volume,a,-a-1,COLORS.cyan);make(reference,b,b+1,COLORS.purple);
  const extent=Math.max(a,b), width=4*extent+6,height=4*extent+5;
  s.frame=s.reference?.frame || {width,height};
  s.needsFit=width>s.frame.width*(1+1e-9)||height>s.frame.height*(1+1e-9);
  label(s,'Your water · '+pretty(volume)+' m³',-a-1,-b-1,.3,COLORS.cyan);
  label(s,'Pool equivalent · 2,500 m³',b+1,-b-1,.3,COLORS.purple);
  s.group.userData.measurement={encoding:'sphere-volume',volume,reference,radius:a,referenceRadius:b,frame:{...s.frame}};
  s.note='Volume is water. The pale sphere holds one 50 × 25 × 2 m pool.';
}

function hundred(s, r, population) {
  const fraction = clamp(r.plot?.fraction), quantity = fraction * 100, whole = [], partial = [], empty = [];
  for (let i = 0; i < 100; i++) {
    const f = clamp(quantity - i), position = [-3.92 + (i % 10) * .38, 1.7 - Math.floor(i / 10) * .38, 0];
    if (f) (f === 1 ? whole : partial).push({ position, scale: Array(3).fill(Math.cbrt(f)) });
    if (f < 1) empty.push({ position, scale: [1, 1, 1] });
  }
  instances(s, new THREE.SphereGeometry(.135, 12, 10), COLORS.purple, whole, 'whole-percentage-beads');
  instances(s, new THREE.SphereGeometry(.135, 24, 16), COLORS.cyan, partial, 'fractional-percentage-bead');
  // An unfilled outline denotes unused percentage capacity, not an extra bead.
  if (empty.length) {
    const outlines = instances(s, new THREE.SphereGeometry(.138, 8, 6), COLORS.rail, empty, 'unused-percentage-outlines');
    outlines.material.wireframe = true;
  }
  const saturated = !population && quantity === 100 && finite(r.params?.probability) < 100;
  const percentLabel = saturated ? '≈100' : quantity < 100 && quantity > 99.999999 ? '>99.999999' : pretty(quantity);
  label(s, `${percentLabel}%`, 2.15, 1.2, .2, COLORS.purple);
  label(s, population ? 'of the supplied group' : 'at least one success', 2.15, .65, .2);
  label(s, population ? `One bead = ${short(finite(r.params?.group) / 100)} people` : `${pretty(r.params?.trials)} independent tries`, 2.15, -.2, .2, COLORS.muted);
  label(s, population ? `${short(r.value)} people-equivalents` : `${pretty(r.params?.probability)}% per try`, 2.15, -.75, .2, COLORS.cyan);
  s.group.userData.measurement = { encoding: 'bead-volume', fraction, percentage: quantity, perBead: 1, wholeBeads: Math.floor(quantity), remainder: quantity % 1, saturated };
  s.note = `One bead is one percentage point. ${population ? 'Counts may be fractional.' : saturated ? 'Shown as 100%, never certain.' : 'A probability, not a tally.'}`;
}

function curve(s, r, repeated) {
  const points = Array.isArray(r.plot) ? r.plot : [], actualX=Math.max(0,...points.map(p=>positive(p.x))),actualY=Math.max(1,...points.flatMap(p=>[positive(p.total),positive(p.paid)])),maxX=s.reference?.maxX || actualX,maxY=s.reference?.maxY || actualY;
  s.needsFit=actualX>maxX*(1+1e-9)||actualY>maxY*(1+1e-9);
  const x = v => -3.5 + finite(v) / Math.max(1e-300, maxX) * 7.3, y = v => -1.5 + finite(v) / maxY * 3.5;
  for (let i = 0; i <= 4; i++) {
    const yy = -1.5 + i / 4 * 3.5, xx = -3.5 + i / 4 * 7.3;
    wire(s, [[-3.5, yy, -.1], [3.8, yy, -.1]]);
    wire(s, [[xx, -1.5, -.1], [xx, 2, -.1]]);
    label(s, short(maxY * i / 4), -4.12, yy, 0, COLORS.muted);
    if (maxX || i === 0) label(s, pretty(maxX * i / 4), xx, -1.87, 0, COLORS.muted);
  }
  const path = key => points.map(p => [x(p.x), y(p[key]), .12]);
  if (!repeated) {
    const ribbon = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      ribbon.push(x(a.x), y(a.total), .1, x(a.x), y(a.paid), .1, x(b.x), y(b.total), .1,
        x(a.x), y(a.paid), .1, x(b.x), y(b.paid), .1, x(b.x), y(b.total), .1);
    }
    if (ribbon.length) {
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(ribbon, 3)); geometry.computeVertexNormals();
      mesh(s, geometry, COLORS.purple, 0, 0, 0, .24);
    }
    wire(s, path('paid'), COLORS.cyan, .026);
  }
  wire(s, path('total'), COLORS.purple, .036);
  if (points.length) { const last = points.at(-1); orb(s, x(last.x), y(last.total), .072, COLORS.purple, .12); }
  label(s, 'Currency units', -2.5, 2.38, .15, COLORS.muted);
  label(s, repeated ? 'Cumulative expense' : 'Pale: balance · Dark: contributed', 1.65, 2.38, .15);
  label(s, 'Years from start · linear scale', 0, -2.36, .15, COLORS.muted);
  s.group.userData.measurement = { encoding: 'linear-xy', maxX, maxY, planeZ: .12, points: points.map(p => ({ x: p.x, total: p.total, paid: p.paid })) };
  s.note = `Linear axes, one plane, no smoothing. ${repeated ? 'The cost never changes.' : 'The gap is growth or loss.'}`;
}
function overlap(s, r) {
  const rows = r.plot || [], a = positive(rows[0]?.value), b = positive(rows[1]?.value), shared = Math.min(a, b), max = s.reference?.maximum || Math.max(1, a, b), len = v => v / max * 8;
  s.needsFit=Math.max(a,b)>max*(1+1e-9);
  rows.forEach((row, i) => {
    const y = i ? -.65 : .8, length = len(positive(row.value));
    box(s, -4 + length / 2, y, length, .3, .35, i ? COLORS.cyan : COLORS.purple);
    label(s, `${row.label}: ${pretty(row.value)} years`, -1, y + .45, .3, i ? COLORS.cyan : COLORS.purple);
  });
  box(s, -4 + len(shared) / 2, .075, len(shared), 1.45, .07, COLORS.purple, -.17, .2);
  if (shared) wire(s, [[-4 + len(shared), -.65, .1], [-4 + len(shared), .8, .1]], COLORS.ink);
  label(s, `${pretty(shared)} years shared`, 1.8, 1.9, .4);
  axis(s, max, 'Years from now');
  s.group.userData.measurement = { encoding: 'shared-linear-length', a, b, shared, maximum: max };
  s.note = `Both start now. The bridge is shared time. Milestones are chosen, not predicted.`;
}
function money(s, r) {
  const positions = [], step = .24;
  for (let z = 0; z < 10; z++) for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) positions.push({ position: [1.25 + (x - 4.5) * step, (y - 4.5) * step, (z - 4.5) * step] });
  instances(s, new THREE.BoxGeometry(.195, .195, .195), COLORS.purple, positions, 'one-thousand-millions');
  box(s, -2.7, 0, .195, .195, .195, COLORS.cyan);
  label(s, '1 million', -2.7, 1.55, .7, COLORS.cyan); label(s, '1 billion', 1.35, 1.9, 1.3, COLORS.purple);
  label(s, duration(1e6 / positive(r.params?.rate || 1)), -2.7, -1.75, .7, COLORS.cyan);
  label(s, duration(1e9 / positive(r.params?.rate || 1)), 1.35, -1.75, 1.3, COLORS.purple);
  label(s, 'At the selected counting rate', 0, -2.4, .7, COLORS.muted);
  s.group.userData.measurement = { encoding: 'equal-unit-cubes', unit: 1e6, leftCount: 1, rightCount: 1000, rate: finite(r.params?.rate) };
  s.note = 'Each cube is one million. 1,000 cubes make one billion.';
}
function logarithmic(s, r) {
  let rows, lo, hi, unit;
  if (r.kind === 'ratio') {
    const ratio = Math.max(Number.MIN_VALUE, finite(r.plot?.ratio, 1));
    rows = [{ label: 'Human height', value: 1, color: COLORS.cyan }, { label: 'Selected length', value: ratio }];
    lo = Math.min(-1, Math.floor(Math.log10(ratio))); hi = Math.max(1, Math.ceil(Math.log10(ratio))); unit = 'Human heights';
  } else if (r.kind === 'scale') {
    const names = { proton: 'Proton', hydrogen: 'Hydrogen atom', dna: 'DNA width', redcell: 'Red blood cell', you: 'Human height', earth: 'Earth', sun: 'Sun', lightyear: 'One light-year', milkyway: 'Milky Way', universe: 'Observable universe' };
    rows = SCALE.filter(v => Object.hasOwn(names, v.id)).map(v => ({ label: names[v.id], value: v.value, color: v.id === 'you' ? COLORS.cyan : COLORS.purple }));
    lo = -15; hi = 27; unit = 'Metres';
  } else {
    const names = { second: 'One second', day: 'One day', year: 'One year', lifetime: '80-year life', civilisation: '5,000 years', species: 'Homo sapiens', earth: 'Earth', universe: 'Universe' };
    rows = (r.plot || []).map(v => ({ label: names[v.label] || v.label, value: v.value, color: v.label === r.params?.reference ? COLORS.cyan : COLORS.purple }));
    lo = 0; hi = 18; unit = 'Seconds';
  }
  const x = v => -1.8 + (Math.log10(Math.max(Number.MIN_VALUE, v)) - lo) / (hi - lo) * 5.8;
  const dense = rows.length > 5, rowSpan = dense ? (rows.length - 1) * .84 : 3.2;
  const top = dense ? rowSpan / 2 : 1.65, bottom = top - rowSpan;
  if (dense) s.frame.height = Math.max(8.8, rowSpan + 2.8);
  for (let i = 0; i <= 3; i++) {
    const exp = lo + (hi - lo) * i / 3, xx = x(10 ** exp);
    wire(s, [[xx, dense ? bottom - .2 : -1.75, -.1], [xx, top + .2, -.1]]);
    label(s, `10^${pretty(exp)}`, xx, dense ? bottom - .65 : -2.14, .1, COLORS.muted);
  }
  rows.forEach((row, i) => {
    const yy = rows.length === 1 ? 0 : top - i / (rows.length - 1) * rowSpan;
    label(s, row.label, -3.03, yy, .2, row.color || COLORS.purple);
    orb(s, x(row.value), yy, .082, row.color || COLORS.purple);
  });
  label(s, `${unit} · logarithmic positions`, 0, dense ? top + .85 : 2.34, .2);
  s.group.userData.measurement = { encoding: 'log-position', lo, hi, values: rows.map(v => v.value), unit };
  s.note = 'Equal steps multiply, not add. Only left-to-right position is measured.';
}
function solar(s, r) {
  const rows = r.plot || [], actualMax=Math.max(1e-300,...rows.map(v=>v.value)),maximum=s.reference?.maximum || actualMax;
  s.needsFit=actualMax>maximum*(1+1e-9);
  const x = v => -1.65 + v / maximum * 5.1;
  const colors = ['#ABA6A0', '#CAA879', COLORS.cyan, '#C28169', '#B7977D', '#BDB29A', '#5E5F5A', '#6E6F6A'];
  const top = (rows.length - 1) * .84 / 2, bottom = -top;
  s.frame.height = 10.4;
  rows.forEach((row, i) => {
    const yy = top - i * .84;
    wire(s, [[-1.65, yy, -.15], [3.45, yy, -.15]]);
    orb(s, x(row.value), yy, .17, colors[i]);
    if (row.label === 'Saturn') {
      const ring = mesh(s, new THREE.TorusGeometry(.255, .022, 6, 28), colors[i], x(row.value), yy);
      ring.rotation.x = .55;
    }
    label(s, row.label, -3.35, yy, .2, colors[i]);
  });
  for (let i=0;i<=4;i++){const value=maximum*i/4,xx=x(value);wire(s,[[xx,bottom-.24,-.18],[xx,top+.24,-.18]]);label(s,short(value),xx,bottom-.7,.2,COLORS.muted);}
  label(s, `Model Sun diameter: ${pretty(r.params?.sun)} m`, 0, top + .85, .2);
  label(s, 'Distance from the model Sun · linear metres', 0, bottom - 1.85, .2, COLORS.muted);
  s.group.userData.measurement = { encoding: 'linear-orbit-position', maximum, values: rows.map(v => v.value), diameters: rows.map(v => v.diameter) };
  s.note = 'Position is distance from the Sun, to scale. Planet sizes are not.';
}
function rhythm(s, r, breath) {
  const rate = Math.max(.001, finite(r.plot?.rate, 1)), period = 60 / rate, count = Math.ceil(10 / period);
  wire(s, [[-4, 0, 0], [4, 0, 0]], COLORS.rail, .025);
  for (let i = 0; i < count; i++) {
    const x = -4 + i * period / 10 * 8;
    orb(s, x, 0, .095, i % 2 ? COLORS.purple : COLORS.cyan);
    wire(s, [[x, -.42, 0], [x, .42, 0]], i % 2 ? COLORS.purple : COLORS.cyan, .023);
  }
  label(s, `${pretty(period)} seconds per ${breath ? 'breath' : 'beat'}`, 0, 1.6, .25);
  label(s, `${pretty(rate)} per minute · supplied constant rate`, 0, .96, .25, COLORS.muted);
  axis(s, 10, 'Seconds', -1.3);
  s.group.userData.measurement = { encoding: 'linear-event-spacing', period, windowSeconds: 10, eventTimes: Array.from({ length: count }, (_, i) => i * period) };
  s.note = 'Each mark starts one interval. Arithmetic, not a body recording.';
}
function attention(s, r) {
  const f = clamp(r.plot?.fraction), awake = positive(r.params?.awake);
  box(s, 0, .2, 8, .62, .42, COLORS.rail);
  box(s, -4 + 8 * f / 2, .2, 8 * f, .62, .44, COLORS.purple, .04);
  label(s, `${pretty(f * 100)}% of waking time`, 0, 1.72, .3, COLORS.purple);
  label(s, `${pretty(f * awake)} selected hours · ${pretty((1 - f) * awake)} other hours`, 0, 1.05, .3);
  axis(s, awake, 'Hours awake', -.92);
  s.group.userData.measurement = { encoding: 'linear-fraction', fraction: f, total: awake };
  s.note = `The pale length is your share of a ${pretty(awake)}-hour waking day.`;
}

/** Build a disposable THREE.Group and DOM-label descriptions; no renderer or browser globals. */
export function createChartScene(result = {}, view = {}) {
  const s = scene(result); s.reference=view.reference;
  switch (result.kind) {
    case 'weeks': weeks(s, result); break;
    case 'day': day(s, result); break;
    case 'calendar': calendar(s, result); break;
    case 'clock': clock(s, result); break;
    case 'seasons': countBeads(s, result, 'occurrences'); break;
    case 'habit': countBeads(s, result, 'practice sessions'); break;
    case 'reading': countBeads(s, result, 'book equivalents',true); break;
    case 'room': countBeads(s, result, 'session equivalents'); break;
    case 'people': countBeads(s, result, 'visits'); break;
    case 'generations': countBeads(s, result, 'generational intervals'); break;
    case 'chance': hundred(s, result, false); break;
    case 'population': hundred(s, result, true); break;
    case 'compound': curve(s, result, false); break;
    case 'repeat': curve(s, result, true); break;
    case 'overlap': overlap(s, result); break;
    case 'money': money(s, result); break;
    case 'time': case 'ratio': case 'scale': logarithmic(s, result); break;
    case 'solar': solar(s, result); break;
    case 'heart': rhythm(s, result, false); break;
    case 'breath': rhythm(s, result, true); break;
    case 'attention': attention(s, result); break;
    case 'light': comparison(s, [{ label: 'At the speed of light', value: positive(result.plot?.distance) / C, color: COLORS.cyan }, { label: `At ${pretty(result.params?.speed)}% of light speed`, value: result.value, color: COLORS.purple }], 'seconds'); s.note += ' Both times cover the same selected one-way distance.'; break;
    case 'distance': case 'steps': comparison(s, [{ label: 'Your cumulative distance', value: result.value }, { label: 'Earth at the equator', value: 40075 }], 'km'); break;
    case 'cost': comparison(s, [{ label: 'Purchase time equivalent', value: result.plot?.hours }, { label: 'One selected working day', value: result.plot?.day }], 'paid hours'); break;
    case 'stack': comparison(s, [{ label: 'Selected banknote stack', value: result.plot?.height }, { label: 'Eiffel Tower, including antenna', value: 330 }], 'metres'); s.note += ' The note thickness is a declared model assumption.'; break;
    case 'water': waterVolume(s,result); break;
    case 'energy': comparison(s, [{ label: 'Device across this horizon', value: result.plot?.energy }, { label: 'One 60 Wh battery equivalent', value: .06 }], 'kWh'); break;
    default: wire(s, [[-2, 0, 0], [2, 0, 0]]); label(s, 'See the chart below.', 0, .7); s.note = 'The chart below has the exact figures.';
  }
  s.group.updateMatrixWorld(true);
  return s;
}
