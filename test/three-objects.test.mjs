import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/three.module.js';
import { createObject, knownObjectIds } from '../public/three/objects.mjs';

const dimensions=object=>new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
const maximum=size=>Math.max(size.x,size.y,size.z);
const resources=object=>{
  const found={geometries:new Set(),materials:new Set(),textures:new Set()};
  object.traverse(node=>{
    if(node.geometry)found.geometries.add(node.geometry);
    for(const material of [node.material].flat().filter(Boolean)){
      found.materials.add(material);
      for(const value of Object.values(material))if(value?.isTexture)found.textures.add(value);
    }
  });
  return found;
};
const dispose=object=>{for(const set of Object.values(resources(object)))for(const resource of set)resource.dispose();};

test('every catalog object is centered and preserves calibrated caller scaling',()=>{
  for(const id of knownObjectIds)for(const quality of ['normal','low']){
    const object=createObject(id,{quality});
    assert.deepEqual(object.scale.toArray(),[1,1,1],`${id}: caller transform starts at identity`);
    assert(Math.abs(maximum(dimensions(object))-1)<1e-6,`${id}: unit bounds`);
    const center=new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());
    assert(center.length()<1e-6,`${id}: centered bounds`);
    object.scale.setScalar(2.3);
    assert(Math.abs(maximum(dimensions(object))-2.3)<1e-5,`${id}: caller size means actual maximum dimension`);
    object.traverse(node=>{
      if(node.geometry)assert([...node.geometry.attributes.position.array].every(Number.isFinite),`${id}: valid geometry`);
    });
    dispose(object);
  }
});

test('hourglass progress conserves volume and removes empty sand compartments',()=>{
  for(const progress of [0,.001,.1,.5,.9,.999,1]){
    const object=createObject('hourglass',{progress}),volume=object.userData.sandVolumes;
    assert(Math.abs(volume.upper+volume.lower-volume.total)<1e-12);
    assert(Math.abs(volume.lower/volume.total-progress)<1e-12);
    assert.equal(Boolean(object.getObjectByName('sand-upper')),progress<1);
    assert.equal(Boolean(object.getObjectByName('sand-lower')),progress>0);
    dispose(object);
  }
});

test('objects own independent disposable materials, geometries and procedural maps',()=>{
  const first=createObject('earth'),second=createObject('earth'),a=resources(first),b=resources(second);
  for(const name of Object.keys(a))for(const resource of a[name])assert(!b[name].has(resource),`${name} must not be shared across viewers`);
  assert.equal(a.textures.size,1);
  for(const texture of a.textures){assert(texture.isDataTexture);assert(texture.flipY,'north remains at the top');}
  dispose(first);dispose(second);
});

test('procedural particles are deterministic and instanced',()=>{
  for(const id of ['hydrogen','milkyway','universe']){
    const first=createObject(id),second=createObject(id);let a,b;
    first.traverse(node=>{if(node.isInstancedMesh)a=node;});second.traverse(node=>{if(node.isInstancedMesh)b=node;});
    assert(a&&b,`${id}: instanced particles`);
    assert.deepEqual(a.instanceMatrix.array,b.instanceMatrix.array,`${id}: stable procedural construction`);
    dispose(first);dispose(second);
  }
});

test('catalog stays within a bounded geometry budget',()=>{
  for(const id of knownObjectIds){
    const object=createObject(id);let triangles=0;
    object.traverse(node=>{if(node.geometry)triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3*(node.isInstancedMesh?node.count:1);});
    assert(triangles<=15000,`${id}: ${triangles} triangles exceeds the per-object ceiling`);dispose(object);
  }
});

test('unknown identifiers, including prototype names, use a real fallback object',()=>{
  for(const id of ['unlisted','constructor','toString','__proto__',null]){
    const object=createObject(id);assert(object.isGroup);assert.equal(object.userData.resolvedId,'hourglass');dispose(object);
  }
});
