import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { JSDOM } from 'jsdom';
import * as THREE from '../public/vendor/three/three.module.js';
import LT from '../public/model/life-tables.js';
import { createLegacyScene } from '../public/three/legacy-scenes.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),`${a} should equal ${b}`);
const spread=age=>({label:`People who reached ${age}`,low:LT.percentileAgeAtDeath(age,.25),mid:LT.percentileAgeAtDeath(age,.5),high:LT.percentileAgeAtDeath(age,.75)});
const ages=[18,30,37,40,50,60,70,80,90];
const ladder=()=>ages.map(age=>({age,median:LT.percentileAgeAtDeath(age,.5),selected:age===37}));
function dispose(scene){const resources=new Set();scene.group.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);});for(const r of resources)r.dispose();}
function checkScene(scene){
  assert.ok(scene.group instanceof THREE.Group);assert.ok(scene.group.children.length);assert.ok(scene.labels.length);
  const bounds=new THREE.Box3().setFromObject(scene.group);
  for(const n of [...bounds.min.toArray(),...bounds.max.toArray()])assert.ok(Number.isFinite(n));
  assert.ok(bounds.min.x>=-scene.frame.width/2&&bounds.max.x<=scene.frame.width/2);
  assert.ok(bounds.min.y>=-scene.frame.height/2&&bounds.max.y<=scene.frame.height/2);
  scene.group.traverse(o=>{for(const n of o.matrix.elements)assert.ok(Number.isFinite(n));if(o.geometry)for(const a of Object.values(o.geometry.attributes))for(const n of a.array)assert.ok(Number.isFinite(n));});
  for(const l of scene.labels){assert.ok(l.text);assert.ok(l.position.every(Number.isFinite));assert.ok(Math.abs(l.position[1])<=scene.frame.height/2);}
}

test('population range geometry preserves published quartiles on one linear age ruler',()=>{
  const rows=[spread(18),spread(37)],scene=createLegacyScene({kind:'ranges',rows});
  try{
    checkScene(scene);const q=scene.group.userData.quantity;
    assert.deepEqual(q.rows,rows.map(({low,mid,high})=>({low,mid,high})));
    const bands=scene.group.children.filter(o=>o.userData.type==='interval'),markers=scene.group.children.filter(o=>o.userData.type==='median');
    rows.forEach((row,i)=>{near(bands[i].geometry.parameters.width,(row.high-row.low)/(q.hi-q.lo)*7.8);near(markers[i].position.x,-3.9+(row.mid-q.lo)/(q.hi-q.lo)*7.8);});
    assert.match(scene.note,/Population figures, not predictions/);assert.match(scene.note,/Depth is decorative/);
    const firstReading=scene.labels[1],secondTitle=scene.labels[2];assert.ok(firstReading.position[1]-secondTitle.position[1]>=.74,'range labels have at least 22px of separation at a 300px scene width');
  }finally{dispose(scene);}
});

test('population intervals extend the ruler for late ages without clipping or inflating a zero span',()=>{
  for(const rows of [[spread(18),spread(99)],[{label:'Equal endpoints',low:90,mid:90,high:90}]]){
    const scene=createLegacyScene({kind:'ranges',rows});try{
      checkScene(scene);const q=scene.group.userData.quantity;assert.ok(q.hi>=Math.max(...rows.map(r=>r.high)));
      if(rows.length===1)assert.equal(scene.group.children.filter(o=>o.userData.type==='interval').length,0);
    }finally{dispose(scene);}
  }
});

test('By age median positions match the published table without a synthetic minimum bar length',()=>{
  const rows=ladder(),before=structuredClone(rows),scene=createLegacyScene({kind:'by-age',rows});
  try{
    checkScene(scene);assert.deepEqual(rows,before);
    const q=scene.group.userData.quantity,markers=scene.group.children.filter(o=>o.userData.type==='median');
    assert.equal(markers.length,9);assert.deepEqual(q.rows,rows);assert.ok(q.lo>0);
    markers.forEach((marker,i)=>{near(marker.userData.value,LT.percentileAgeAtDeath(ages[i],.5));near(marker.position.x,-1.8+(rows[i].median-q.lo)/(q.hi-q.lo)*5.7);});
    near(markers[0].position.y-markers.at(-1).position.y,6.6);
    assert.ok(markers[0].position.y-markers[1].position.y>=.8,'nine rows remain distinct on a narrow screen');
    assert.match(scene.note,/starts above zero/);
    assert.ok(scene.labels.some(l=>l.text===rows[2].median.toFixed(1)),'visible median labels use one decimal while positions retain full precision');
  }finally{dispose(scene);}
});

test('invalid table rows are omitted and empty or identical ranges remain finite',()=>{
  for(const spec of [
    {kind:'ranges',rows:[null,{low:NaN,mid:80,high:90},{low:90,mid:80,high:70}]},
    {kind:'by-age',rows:[null,{age:40,median:null},{age:90,median:80}]},
    {kind:'by-age',rows:[{age:18,median:90},{age:30,median:90}]},
    {kind:'ranges',rows:[]}
  ]){const scene=createLegacyScene(spec);try{checkScene(scene);assert.ok(scene.group.userData.quantity.hi>scene.group.userData.quantity.lo);}finally{dispose(scene);}}
});

test('money positions preserve exact ratios across tiny, ordinary and very large positive amounts',()=>{
  for(const amount of [Number.MIN_VALUE,1e-200,2,125000,1e6,1e9,1e12,1e15,Number.MAX_VALUE]){
    const scene=createLegacyScene({kind:'money-ratios',amount});try{
      checkScene(scene);const q=scene.group.userData.quantity,markers=scene.group.children.filter(o=>o.userData.type==='ratio');
      assert.equal(q.amount,amount);assert.deepEqual(q.references,[1e6,1e9,1e12]);
      markers.forEach((marker,i)=>{const expected=Math.log10(amount)-Math.log10(q.references[i]);near(marker.userData.logRatio,expected);near(marker.position.x,-1.75+(expected-q.lo)/(q.hi-q.lo)*5.6);});
      assert.match(scene.note,/Steps multiply/);assert.match(scene.note,/decorative/);
      assert.ok(!scene.labels.some(l=>l.text==='0%'),'positive amounts never round down to zero in ratio labels');
      if(amount===2)assert.ok(scene.labels.some(l=>l.text==='2.000e-4%'));
      if(amount===125000)assert.ok(scene.labels.some(l=>l.text==='12.5%'));
    }finally{dispose(scene);}
  }
});

test('gallery timeline preserves the declared non-personal demonstration fractions',()=>{
  const scene=createLegacyScene({kind:'timeline',age:39,low:82,mid:82,high:100});try{
    checkScene(scene);assert.deepEqual(scene.group.userData.quantity,{age:39,low:82,mid:82,high:100});
    const elapsed=scene.group.children.find(o=>o.material.color.getHex()===0x8e8f8a);near(elapsed.geometry.parameters.width,8.4*.39);
  }finally{dispose(scene);}
});

test('both app shells match, compile, and retain dimensional views while the age comparison stays flat and readable',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.equal(html,readFileSync(new URL('../public/Finite.dc.html',import.meta.url),'utf8'));
  const dom=new JSDOM(html),doc=dom.window.document;
  try{
    new Script(doc.querySelector('script[data-dc-script]').textContent);
    assert.equal(doc.querySelector('finite-3d[scene="{{ money.yourSceneData }}"]'),null);
    assert.equal(doc.querySelector('sc-if[value="{{ isWeeks }}"] finite-3d'),null);
    assert.equal(doc.querySelector('sc-if[value="{{ isTimeline }}"] finite-3d'),null);
    const rows=doc.querySelector('sc-for[list="{{ byAgeLadder }}"]');assert.equal(rows.closest('details'),null,'exact age values remain visible and accessible');assert.equal(rows.children.length,1);
    assert.equal(doc.querySelector('sc-for[list="{{ ranges }}"]').closest('details'),null);assert.ok(doc.querySelector('.population-ranges'));assert.equal(doc.querySelector('finite-3d[scene="{{ populationRangeSceneData }}"]'),null);
    assert.equal(doc.querySelector('sc-for[list="{{ money.yourBars }}"]').closest('details'),null);
    assert.match(html,/populationRangeTicks,/);assert.equal(doc.querySelector('sc-if[value="{{ atScenarios }}"] finite-3d'),null);assert.ok(doc.querySelector('.age-chart[role=table]'));assert.ok(doc.querySelector('sc-for[list="{{ byAgeTicks }}"]'));assert.match(html,/ageAxisPosition\(r.m\)/);assert.match(html,/yourBars:yourValid/);
  }finally{dom.window.close();}
});
