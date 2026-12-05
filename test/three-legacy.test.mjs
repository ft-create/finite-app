import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/three.module.js';
import {createLegacyScene} from '../public/three/legacy-scenes.mjs';

const near=(a,b,tolerance=1e-6)=>assert(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),`${a} should equal ${b}`);
function dispose(scene){const found=new Set();scene.group.traverse(node=>{if(node.geometry)found.add(node.geometry);for(const material of [node.material].flat().filter(Boolean))found.add(material);});for(const resource of found)resource.dispose();}
function instance(mesh,index){const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),scale=new THREE.Vector3();mesh.getMatrixAt(index,matrix);matrix.decompose(position,new THREE.Quaternion(),scale);return{position,scale};}

test('legacy weeks preserve every selectable index and original reference thresholds',()=>{
  const scene=createLegacyScene({kind:'weeks',total:104,lived:10,low:80,mid:90});try{
    const blocks=scene.group.children.find(node=>node.isInstancedMesh);assert.equal(blocks.count,104);assert.deepEqual(Array.from(blocks.userData.weekIds),Array.from({length:104},(_,i)=>i));
    assert.deepEqual(scene.group.userData.quantity,{total:104,lived:10,low:80,mid:90});
    near(instance(blocks,0).position.x,instance(blocks,52).position.x);near(instance(blocks,0).position.y-instance(blocks,52).position.y,.145);
    near(instance(blocks,89).scale.z,1);near(instance(blocks,90).scale.z,.28);near(instance(blocks,90).scale.x,1);near(instance(blocks,90).scale.y,1);
    for(const [index,hex] of [[0,0x8e8f8a],[9,0x8e8f8a],[10,0xffffff],[11,0x111111],[79,0x111111],[80,0x74756f]]){const color=new THREE.Color();blocks.getColorAt(index,color);assert.equal(color.getHex(),hex);}
    assert.match(scene.note,/Dark: to the median/);assert.match(scene.note,/Low blocks: the range/);
  }finally{dispose(scene);}
});

test('week construction is bounded at twelve thousand and supports an empty horizon',()=>{
  for(const [total,expected] of [[-3,0],[0,0],[1,1],[12000,12000],[1e12,12000],[Infinity,12000]]){
    const scene=createLegacyScene({kind:'weeks',total,lived:0});try{assert.equal(scene.group.userData.quantity.total,expected);assert.equal(scene.group.children[0].count,expected);assert(Number.isFinite(scene.frame.width)&&Number.isFinite(scene.frame.height));}finally{dispose(scene);}
  }
});

test('one billion is exactly one thousand equally sized million-dollar cubes',()=>{
  const scene=createLegacyScene({kind:'million',total:1000});try{
    const blocks=scene.group.children.find(node=>node.isInstancedMesh);assert.equal(blocks.count,1000);
    const first=instance(blocks,0).scale;for(let i=0;i<1000;i++)assert.deepEqual(instance(blocks,i).scale.toArray(),first.toArray());
    const dimensions=blocks.geometry.parameters;near(dimensions.width,dimensions.height);near(dimensions.depth,.13);
    assert.match(scene.note,/Exactly one thousand/);assert.match(scene.note,/equal cube/);
  }finally{dispose(scene);}
});

test('ring arc angles encode each supplied fraction without a nonzero minimum',()=>{
  for(const fractions of [[0,.25,.5,1],[-2,.1,2,.8]]){
    const scene=createLegacyScene({kind:'rings',fractions});try{
      const expected=fractions.map(n=>Math.max(0,Math.min(1,n)));assert.deepEqual(scene.group.userData.fractions,expected);
      const arcs=scene.group.children.filter(node=>node.geometry?.type==='TorusGeometry'&&node.geometry.parameters.tube===.09);assert.equal(arcs.length,expected.filter(Boolean).length);
      expected.filter(Boolean).forEach((fraction,i)=>near(arcs[i].geometry.parameters.arc,Math.PI*2*fraction));
      assert.match(scene.note,/Outside in: life, year, month, day/);
    }finally{dispose(scene);}
  }
});

test('timeline uses one linear age axis with explicit non-quantitative depth',()=>{
  const scene=createLegacyScene({kind:'timeline',age:25,low:70,mid:85,high:100});try{
    assert.deepEqual(scene.group.userData.quantity,{age:25,low:70,mid:85,high:100});
    const elapsed=scene.group.children.find(node=>node.material.color.getHex()===0x8e8f8a),future=scene.group.children.find(node=>node.material.color.getHex()===0x111111&&node.geometry.parameters.depth===.4);
    near(elapsed.geometry.parameters.width,8.4*.25);near(elapsed.position.x,-4.2+8.4*.25/2);
    near(future.geometry.parameters.width,8.4*.45);near(future.position.x,-4.2+8.4*(25+70)/200);
    const now=scene.labels.find(item=>item.text.startsWith('Now')),median=scene.labels.find(item=>item.text.startsWith('Median'));
    near(now.position[0],-4.2+8.4*.25);near(median.position[0],-4.2+8.4*.85);assert.match(scene.note,/Depth is decorative/);
  }finally{dispose(scene);}
});

test('scrubbing past the lower reference keeps uncertainty dashes out of elapsed time',()=>{
  const scene=createLegacyScene({kind:'timeline',age:80,low:70,mid:85,high:100});try{
    const nowX=-4.2+8.4*.8,dashes=scene.group.children.filter(node=>node.material.color.getHex()===0x111111&&node.geometry.parameters.depth===.2);
    assert(dashes.length>0);for(const dash of dashes)assert(dash.position.x-dash.geometry.parameters.width/2>=nowX-1e-6,'the ink future range cannot cover ash elapsed years');
  }finally{dispose(scene);}
});

test('invalid or extreme timeline horizons remain finite and bounded',()=>{
  for(const high of [Infinity,-Infinity,NaN,-4,0,1e12]){
    const scene=createLegacyScene({kind:'timeline',age:35,low:70,mid:85,high});try{
      const quantity=scene.group.userData.quantity;assert(Number.isFinite(quantity.high));assert(quantity.high>=1&&quantity.high<=1000);
      assert(scene.group.children.length<=1110,'timeline subdivision has a fixed upper bound');
      const bounds=new THREE.Box3().setFromObject(scene.group);assert([...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite));
      assert(quantity.age<=quantity.high&&quantity.low<=quantity.high&&quantity.mid<=quantity.high);
    }finally{dispose(scene);}
  }
});


test('duration bars preserve time ratios, clip at the viewport and mark subpixel durations honestly',()=>{
  const day=86400,years=80*365.25*day;
  for(const span of [day/2,day*1.25,years*1.25]){
    const scene=createLegacyScene({kind:'durations',span,pixels:600,rows:[{label:'One day',seconds:day},{label:'80 years',seconds:years}]});
    const q=scene.group.userData.quantity;
    assert.equal(q.encoding,'linear-duration');
    q.rows.forEach((row,i)=>{assert.equal(row.seconds,i?years:day);assert.equal(row.length,Math.min(1,row.seconds/span)*6.6);assert.equal(row.clipped,row.seconds>span);assert.equal(row.subpixel,row.seconds/span*600<1);});
    const bars=scene.group.children.filter(x=>x.userData.type==='duration');
    assert.equal(bars.length,q.rows.filter(x=>!x.subpixel).length);
    if(span>years)assert.equal(scene.group.children.filter(x=>x.userData.type==='subpixel-locator').length,1);
    assert.ok(scene.labels.some(l=>l.text.includes('same start')));
  }
});


test('money blocks conserve every dollar with exact counts and explicit regrouping',()=>{
  for(let index=0;index<=12;index++){
    const scene=createLegacyScene({kind:'money-blocks',index});try{
      const q=scene.group.userData.quantity,mesh=scene.group.children.find(x=>x.isInstancedMesh);
      assert.equal(q.unit*q.count,10**index);assert(Math.abs(scene.group.scale.x**3/q.unit-1)<1e-12);assert.equal(mesh.count,q.count);
      assert.equal(q.columns*q.rows*q.layers,q.count);
      const locations=new Set();
      for(let i=0;i<mesh.count;i++){const p=instance(mesh,i);assert.deepEqual(p.scale.toArray(),[1,1,1]);locations.add(p.position.toArray().join(','));}
      assert.equal(locations.size,q.count);
      if([4,7,10].includes(index)){assert.equal(q.unit,10**(index-1));assert.equal(q.count,10);}
      assert.match(scene.note,/block size is not a physical size/i);
    }finally{dispose(scene);}
  }
});
