import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/three.module.js';
import { createChartScene } from '../public/three/chart-scenes.mjs';
import { MODELS } from '../public/perspectives/data.mjs';
import { calculate, defaults } from '../public/perspectives/models.mjs';

const run = (id, values = {}) => calculate(id, { ...defaults(id), ...values });
const near = (actual, expected, epsilon = 1e-6) => assert.ok(Math.abs(actual - expected) <= epsilon * Math.max(1, Math.abs(expected)), `${actual} should equal ${expected}`);
function dispose(scene) {
  const geometries = new Set(), materials = new Set();
  scene.group.traverse(o => { if (o.geometry) geometries.add(o.geometry); if (o.material) materials.add(o.material); });
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
}
function verify(scene) {
  assert.ok(scene.group instanceof THREE.Group);
  assert.ok(scene.group.children.length > 0, 'a scene has tangible geometry, including a zero baseline');
  assert.ok(scene.labels.length > 0);
  assert.ok(scene.note.length > 30, 'measurement conventions must accompany every scene');
  const bounds = new THREE.Box3().setFromObject(scene.group);
  for (const n of [...bounds.min.toArray(), ...bounds.max.toArray()]) assert.ok(Number.isFinite(n), 'world bounds remain finite');
  assert.ok(bounds.min.x > -scene.frame.width/2 && bounds.max.x < scene.frame.width/2, 'default geometry fits the horizontal frame');
  assert.ok(bounds.min.y > -scene.frame.height/2 && bounds.max.y < scene.frame.height/2, 'default geometry fits the vertical frame');
  scene.group.traverse(object => {
    for (const n of object.matrixWorld.elements) assert.ok(Number.isFinite(n));
    if (object.geometry) for (const attr of Object.values(object.geometry.attributes)) for (const n of attr.array) assert.ok(Number.isFinite(n), 'vertices and normals are finite');
    if (object.isInstancedMesh) for (const n of object.instanceMatrix.array) assert.ok(Number.isFinite(n), 'every instance transform is finite');
  });
  for (const label of scene.labels) {
    assert.ok(label.text.trim()); assert.equal(label.position.length, 3);
    label.position.forEach(n => assert.ok(Number.isFinite(n)));
    assert.ok(Math.abs(label.position[0]) <= scene.frame.width/2 && Math.abs(label.position[1]) <= scene.frame.height/2, 'labels have a place inside the scene frame');
  }
}
function scales(mesh) {
  return Array.from({ length: mesh?.count || 0 }, (_, i) => {
    const matrix = new THREE.Matrix4(); mesh.getMatrixAt(i, matrix);
    const pos = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
    matrix.decompose(pos, quaternion, scale); return { pos, scale };
  });
}

test('all 30 default model results build bounded, finite 3D geometry without WebGL or mutation', async t => {
  for (const { id } of MODELS) await t.test(id, () => {
    const result = run(id), before = structuredClone(result), scene = createChartScene(result);
    try {
      verify(scene); assert.deepEqual(result, before);
      assert.equal(scene.group.userData.model, id);
      assert.ok(scene.group.userData.measurement.encoding, 'every model declares its quantitative encoding');
    } finally { dispose(scene); }
  });
});

test('week block widths preserve exact partial horizon and elapsed weeks', () => {
  const scene = createChartScene({ kind: 'weeks', plot: { total: 2.25, lived: 1.125 } });
  try {
    const baseline = scales(scene.group.getObjectByName('week-horizon')), elapsed = scales(scene.group.getObjectByName('elapsed-weeks'));
    assert.equal(baseline.length, 3); assert.equal(elapsed.length, 2);
    const unitWidth = baseline[0].scale.x;
    near(baseline.reduce((sum, x) => sum + x.scale.x / unitWidth, 0), 2.25);
    near(elapsed.reduce((sum, x) => sum + x.scale.x / unitWidth, 0), 1.125);
    near(baseline[2].scale.x / unitWidth, .25);
    assert.match(scene.note, /One block is one week\. A 52-block row is 364 days/);
  } finally { dispose(scene); }
});

test('book spines preserve fractional book equivalents without rounding up', () => {
  const scene = createChartScene({ kind: 'reading', plot: { count: 2.25 } });
  try {
    const whole = scene.group.getObjectByName('whole-books'), partial = scene.group.getObjectByName('partial-book');
    assert.equal(whole.count, 2); assert.equal(partial.count, 1);
    const scale = scales(partial)[0].scale;
    near(scale.x * scale.y * scale.z, .25);
    near(scene.group.userData.measurement.perBead, 1);
  } finally { dispose(scene); }
});

test('probability beads represent percentage capacity including fractions, zero and saturation', () => {
  for (const [probability, trials] of [[0, 100], [100, 0], [1.25, 1], [100, 1], [50, 100000]]) {
    const result = run('chance', { probability, trials }), scene = createChartScene(result);
    try {
      verify(scene);
      const m = scene.group.userData.measurement;
      near(m.percentage, result.value); assert.equal(m.wholeBeads, Math.floor(result.value));
      const partial = scales(scene.group.getObjectByName('fractional-percentage-bead'));
      near(partial.length ? partial[0].scale.x * partial[0].scale.y * partial[0].scale.z : 0, m.remainder);
      if (probability === 50) { assert.equal(m.saturated, true); assert.match(scene.note, /never certain/); }
      if (result.value === 0) assert.equal(scene.group.getObjectByName('whole-percentage-beads'), undefined);
    } finally { dispose(scene); }
  }
});

test('the day sectors sum to 24 hours and preserve an entire zero-allocation remainder', () => {
  for (const values of [{}, { sleep: 0, work: 0, care: 0, travel: 0 }, { sleep: 24, work: 0, care: 0, travel: 0 }]) {
    const result = run('day', values), scene = createChartScene(result);
    try {
      verify(scene);
      near(scene.group.children.reduce((sum, arc) => sum + arc.userData.fraction, 0), 1);
      assert.deepEqual(scene.group.userData.measurement.fractions, result.plot.map(row => row.value / 24));
    } finally { dispose(scene); }
  }
});

test('cosmic calendar has exactly 365 blocks and labels its separate final-second zoom', () => {
  const result = run('cosmic-calendar'), scene = createChartScene(result);
  try {
    const blocks = scene.group.children.filter(o => o.isInstancedMesh);
    assert.equal(blocks.reduce((sum, o) => sum + o.count, 0), 365);
    assert.equal(scene.group.getObjectByName('calendar-today').count, 1);
    near(scene.group.userData.measurement.highlightedFraction, result.value);
    assert.equal(scene.group.userData.measurement.secondsInZoom, 1);
    assert.ok(scene.labels.some(label => label.text.includes('Final second, enlarged')));
  } finally { dispose(scene); }
});

test('linear bars use a shared zero, constant depth and no minimum visible value', () => {
  for (const [id, values] of [['real-cost', { price: 0 }], ['real-cost', { price: 100 }], ['energy', { watts: .001 }], ['light', { speed: .01 }]]) {
    const result = run(id, values), scene = createChartScene(result);
    try {
      verify(scene);
      const m = scene.group.userData.measurement;
      const bars = scene.group.children.filter(o => o.userData.axis === 'x');
      assert.equal(bars.length, m.values.filter(v => v > 0).length);
      for (const bar of bars) {
        near(bar.geometry.parameters.width, bar.userData.value / m.maximum * 8);
        near(bar.position.x - bar.geometry.parameters.width / 2, -4);
        near(bar.geometry.parameters.depth, .45);
      }
      assert.match(scene.note, /Depth is decorative/);
    } finally { dispose(scene); }
  }
});

test('compounding preserves negative growth and fractional-year samples on a single plane', () => {
  for (const values of [{ rate: -30 }, { years: 0 }, { years: 1 / 12 }, { initial: 0, monthly: 0, years: 100, rate: 30 }]) {
    const result = run('compound', values), scene = createChartScene(result);
    try {
      verify(scene);
      const m = scene.group.userData.measurement;
      assert.equal(m.encoding, 'linear-xy'); assert.deepEqual(m.points, result.plot);
      near(m.maxX, result.plot.at(-1).x);
      if (values.rate === -30) assert.ok(m.points.at(-1).total < m.points.at(-1).paid);
      assert.match(scene.note, /one plane/); assert.match(scene.note, /no smoothing/);
    } finally { dispose(scene); }
  }
});

test('the million-billion sculpture uses exactly 1000 equal unit cubes', () => {
  const scene = createChartScene(run('million-billion'));
  try {
    const billion = scene.group.getObjectByName('one-thousand-millions'), single = scene.group.children.find(o => !o.isInstancedMesh);
    assert.equal(billion.count, 1000);
    assert.deepEqual(billion.geometry.parameters, single.geometry.parameters);
    for (const { scale } of scales(billion)) near(scale.x * scale.y * scale.z, 1);
    assert.equal(scene.group.userData.measurement.unit, 1e6);
  } finally { dispose(scene); }
});

test('shared timelines, logarithmic references and event spacing retain model quantities', () => {
  for (const id of ['shared-years', 'solar', 'human-scale', 'deep-time', 'scale', 'heartbeat', 'breathing']) {
    const result = run(id), scene = createChartScene(result);
    try {
      verify(scene);
      const m = scene.group.userData.measurement;
      if (id === 'shared-years') near(m.shared, Math.min(...result.plot.map(p => p.value)));
      if (id === 'solar') { assert.deepEqual(m.values, result.plot.map(p => p.value)); assert.deepEqual(m.diameters, result.plot.map(p => p.diameter)); assert.match(scene.note, /Planet sizes are not/); }
      if (id === 'human-scale') near(m.values[1], result.plot.ratio);
      if (['heartbeat', 'breathing'].includes(id)) {
        near(m.period, 60 / result.plot.rate);
        assert.equal(m.eventTimes[0], 0);
        assert.ok(m.eventTimes.every((time, i) => time < 10 && Math.abs(time - i * m.period) < 1e-8));
      }
    } finally { dispose(scene); }
  }
});

test('dense solar and logarithmic labels retain readable phone spacing without moving measured x positions', () => {
  for(const id of ['solar','deep-time','scale']){
    const result=run(id),scene=createChartScene(result);
    try{
      verify(scene);
      const markers=scene.group.children.filter(o=>o.geometry?.type==='SphereGeometry');
      const measure=scene.group.userData.measurement;
      assert.ok(markers.length>5);
      for(let i=0;i<markers.length;i++){
        const expected=id==='solar'?-1.65+measure.values[i]/measure.maximum*5.1:-1.8+(Math.log10(measure.values[i])-measure.lo)/(measure.hi-measure.lo)*5.8;
        near(markers[i].position.x,expected);
        if(i)assert.ok(markers[i-1].position.y-markers[i].position.y>=.83,'rows use at least 24px at a 300px scene width');
      }
      const pixelsPerUnit=Math.min(300/scene.frame.width,320/scene.frame.height);
      assert.ok((markers[0].position.y-markers[1].position.y)*pixelsPerUnit>=24);
      assert.ok(scene.frame.height>=8.8&&scene.frame.height<=10.4);
    }finally{dispose(scene);}
  }
  const small=createChartScene(run('human-scale'));
  try{assert.equal(small.frame.height,6,'the two-row comparison keeps its compact frame');}finally{dispose(small);}
});

test('valid extreme horizons and zero quantities stay bounded and never invent units', () => {
  const cases = [
    ['life-weeks', { age: 0, horizon: 130 }], ['life-weeks', { age: 100, horizon: 80 }],
    ['seasons', { age: 80, horizon: 80 }], ['habit', { days: 0 }], ['reading', { minutes: 0 }],
    ['reclaimed', { years: 0 }], ['together', { visits: 0 }], ['generations', { ago: 0 }],
    ['water', { litres: 0 }], ['energy', { watts: 0 }], ['steps', { steps: 0 }],
    ['population', { part: 0 }], ['population', { part: 100 }], ['earth-clock', { history: 4540000000 }],
    ['solar', { sun: .01 }], ['solar', { sun: 10 }], ['human-scale', { object: 'proton', height: 2.5 }],
    ['attention', { minutes: 0 }], ['attention', { awake: 24, minutes: 1440 }],
    ['recurring', { years: 0 }], ['shared-years', { ageA: 120, ageB: 120 }]
  ];
  for (const [id, values] of cases) {
    const result = run(id, values), scene = createChartScene(result);
    try {
      verify(scene);
      if (scene.group.userData.measurement.encoding === 'bead-volume' && result.plot.count === 0) assert.equal(scene.group.children.filter(o => o.isInstancedMesh).length, 0);
    } finally { dispose(scene); }
  }
});


test('held rulers make changed amounts grow instead of renormalizing',()=>{
  for(const id of ['real-cost','journey-distance','shared-years','compound','water']){
    const initial=run(id),first=createChartScene(initial),input={...initial.params};
    const key={ 'real-cost':'price','journey-distance':'distance','shared-years':'milestoneA',compound:'monthly',water:'litres'}[id];
    input[key]*=1.2;
    const next=calculate(id,input),second=createChartScene(next,{reference:first.group.userData.measurement});
    try{
      const a=first.group.userData.measurement,b=second.group.userData.measurement;
      if(a.maximum)assert.equal(b.maximum,a.maximum);
      if(a.maxY)assert.equal(b.maxY,a.maxY);
      if(a.encoding==='sphere-volume'){near(b.radius/a.radius,Math.cbrt(1.2));assert.deepEqual(second.frame,first.frame);}
    }finally{dispose(first);dispose(second);}
  }
});

test('water spheres preserve cubic volume and remove the zero quantity',()=>{
  for(const litres of [0,2,20]){
    const s=createChartScene(run('water',{litres}));try{
      const m=s.group.userData.measurement;near(4/3*Math.PI*m.radius**3,m.volume);
      near(4/3*Math.PI*m.referenceRadius**3,2500);
      assert.equal(s.group.children.filter(o=>o.userData.type==='water-volume').length,litres?2:1);
    }finally{dispose(s);}
  }
});
