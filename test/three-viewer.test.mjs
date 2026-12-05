import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import * as REAL_THREE from '../public/vendor/three/three.module.js';

// Keep scene math, geometry, cameras, material disposal and raycasting real.
// Stub only browser scheduling/visibility, pixel transfer and the GPU boundary.
let harnessNumber=0;
async function harness({webgl=true,preload=true}={}){
  const dom=new JSDOM('<!doctype html><body></body>',{pretendToBeVisual:true,url:'http://localhost/'}),window=dom.window;
  window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
  const snapshots=new Map(),frames=new Map(),observers=new Set(),renders=[],engines=[];let frameId=0,webglRequests=0;
  const globals={window,document:window.document,HTMLElement:window.HTMLElement,customElements:window.customElements,CustomEvent:window.CustomEvent,AbortController:window.AbortController,devicePixelRatio:2,
    matchMedia:()=>Object.assign(new window.EventTarget(),{matches:false}),
    requestAnimationFrame:callback=>{frames.set(++frameId,callback);return frameId;},cancelAnimationFrame:id=>frames.delete(id),
    ResizeObserver:class{constructor(callback){this.callback=callback;}observe(target){this.target=target;}disconnect(){this.target=null;}},
    IntersectionObserver:class{constructor(callback){this.callback=callback;observers.add(this);}observe(target){this.target=target;}disconnect(){observers.delete(this);this.target=null;}}
  };
  for(const [name,value] of Object.entries(globals)){snapshots.set(name,Object.getOwnPropertyDescriptor(globalThis,name));Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});}
  Object.defineProperties(window.HTMLElement.prototype,{clientWidth:{configurable:true,get(){return this.dataset?.testWidth?Number(this.dataset.testWidth):640;}},clientHeight:{configurable:true,get(){return this.dataset?.testHeight?Number(this.dataset.testHeight):360;}}});
  window.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({x:0,y:0,left:0,top:0,right:640,bottom:360,width:640,height:360});
  window.HTMLCanvasElement.prototype.getContext=function(kind){if(kind==='webgl2'){webglRequests++;return webgl?{}:null;}if(kind==='2d')return{clearRect(){},drawImage(){}};return null;};
  window.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
  class Renderer{
    constructor({canvas}){this.domElement=canvas;engines.push(this);}
    setPixelRatio(ratio){this.pixelRatio=ratio;}
    setClearColor(){}
    setSize(width,height){this.domElement.width=width;this.domElement.height=height;}
    render(scene,camera){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);renders.push({scene,camera:camera.clone(),width:this.domElement.width,height:this.domElement.height});}
  }
  class Environment{constructor(renderer){this.renderer=renderer;}fromScene(){return{texture:new REAL_THREE.Texture()};}dispose(){}}
  const key=`__finiteViewerHarness${++harnessNumber}`;globalThis[key]={WebGLRenderer:Renderer,PMREMGenerator:Environment};
  const production=new URL('../public/three/viewer.mjs',import.meta.url);
  let source=await readFile(production,'utf8');
  // three.js is imported lazily (see loadEngine); hand it the real library with the GPU boundary stubbed.
  const lazy="import('../vendor/three/three.module.js')";assert(source.includes(lazy),'viewer.mjs loads three.js lazily');
  assert(!/^import\b/m.test(source),'viewer.mjs has no static import, so three.js is not fetched on first paint');
  source=`import * as REAL_THREE from '${new URL('../public/vendor/three/three.module.js',import.meta.url).href}';\n`+source.replace(lazy,`Promise.resolve({...REAL_THREE,...globalThis.${key}})`);
  for(const path of ['./objects.mjs','./chart-scenes.mjs','./legacy-scenes.mjs'])source=source.replace(`'${path}'`,JSON.stringify(new URL(path,production).href));
  const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  if(preload)await module.loadEngine();
  return{
    window,document:window.document,module,frames,renders,engines,get webglRequests(){return webglRequests;},
    create(spec){const element=window.document.createElement('finite-3d');if(spec)element.sceneData=spec;window.document.body.append(element);return element;},
    show(element,visible=true){for(const observer of observers)if(observer.target===element)observer.callback([{target:element,isIntersecting:visible}]);},
    drain(){let iterations=0,time=performance.now();while(frames.size){assert.equal(frames.size,1,'all pending models share exactly one scheduled frame');assert(++iterations<40,'viewer must not continuously request frames while idle');const current=[...frames.values()];frames.clear();for(const callback of current)callback(time+=100);}return iterations;},
    close(){window.document.body.replaceChildren();frames.clear();window.close();delete globalThis[key];for(const [name,descriptor] of snapshots)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  };
}
const maximum=group=>{const size=new REAL_THREE.Box3().setFromObject(group).getSize(new REAL_THREE.Vector3());return Math.max(size.x,size.y,size.z);};

test('three.js loads only when a view first comes on screen, then paints the views that waited',async()=>{
  const h=await harness({preload:false});try{
    const host=h.create({type:'object',id:'hourglass',progress:.4});
    assert.equal(h.frames.size,0);assert.equal(h.engines.length,0);
    h.show(host);assert.equal(h.frames.size,0,'nothing to paint until three.js has arrived');
    await h.module.loadEngine();
    assert.equal(h.frames.size,1,'the waiting view is scheduled once three.js arrives');
    h.drain();assert.equal(host.dataset.ready,'true');assert.equal(h.renders.length,1);
  }finally{h.close();}
});

test('many hosts create one lazy WebGL renderer and stop scheduling while idle',async()=>{
  const h=await harness();try{
    const hosts=Array.from({length:11},()=>h.create({type:'object',id:'hourglass',progress:.4}));
    assert.equal(h.engines.length,0,'offscreen hosts do not allocate a WebGL context');assert.equal(h.frames.size,0);
    hosts.forEach(host=>h.show(host));assert.equal(h.frames.size,1,'many requests share a scheduled frame');
    assert.equal(h.drain(),3,'eleven hosts are painted in bounded batches of four');
    assert.equal(h.engines.length,1);assert.equal(h.webglRequests,1);assert.equal(h.renders.length,11);assert.equal(h.frames.size,0);
    hosts.forEach(host=>assert.equal(host.dataset.ready,'true'));
    const before=h.renders.length;h.drain();assert.equal(h.renders.length,before,'no continuous idle rendering');
  }finally{h.close();}
});

test('offscreen and disconnected hosts release pending work; hidden documents wait',async()=>{
  const h=await harness();try{
    const first=h.create({type:'object',id:'water'});h.show(first);h.show(first,false);h.drain();assert.equal(h.renders.length,0);
    const removed=h.create({type:'object',id:'earth'});h.show(removed);removed.remove();h.drain();assert.equal(h.renders.length,0);
    Object.defineProperty(h.document,'hidden',{configurable:true,value:true});h.show(first);assert.equal(h.frames.size,0);
    Object.defineProperty(h.document,'hidden',{configurable:true,value:false});h.document.dispatchEvent(new h.window.Event('visibilitychange'));h.drain();assert.equal(h.renders.length,1);
  }finally{h.close();}
});

test('disconnect disposes each owned resource once and reconnect reconstructs cleanly',async()=>{
  const h=await harness();try{
    const host=h.create({type:'object',id:'earth'});h.show(host);h.drain();const old=host.content;
    const resources=new Set();old.traverse(node=>{if(node.geometry)resources.add(node.geometry);for(const material of [node.material].flat().filter(Boolean)){resources.add(material);for(const value of Object.values(material))if(value?.isTexture)resources.add(value);}});
    const disposed=new Map();for(const resource of resources)resource.addEventListener('dispose',()=>disposed.set(resource,(disposed.get(resource)||0)+1));
    host.remove();assert.equal(host.content,null);assert.equal(host.scene,null);assert.equal(disposed.size,resources.size);assert([...disposed.values()].every(n=>n===1));
    h.document.body.append(host);h.show(host);h.drain();assert.notEqual(host.content,old);assert.equal(host.dataset.ready,'true');assert.equal(h.engines.length,1);
  }finally{h.close();}
});

test('transform-only object updates reuse geometry, preserve opacity and lock comparison zoom',async()=>{
  const h=await harness();try{
    const host=h.create({type:'objects',frame:{width:4,height:2},items:[{id:'hourglass',x:-1,size:.8,opacity:.5},{id:'earth',x:1,size:1,opacity:1}]});h.show(host);h.drain();
    const original=host.content,first=host.objectNodes[0],cameraWidth=host.camera.right-host.camera.left;
    let translucent;first.traverse(node=>{if(node.material?.userData?.finiteOriginal?.opacity<1)translucent=node.material;});assert(translucent,'glass retains its base opacity');
    const base=translucent.userData.finiteOriginal.opacity;assert(Math.abs(translucent.opacity-base*.5)<1e-12);
    host.sceneData={type:'objects',frame:{width:8,height:3},items:[{id:'hourglass',x:-2,size:1.3,opacity:.25},{id:'earth',x:2,size:.7,opacity:.6}]};h.drain();
    assert.equal(host.content,original);assert.equal(host.objectNodes[0],first);assert.equal(first.position.x,-2);assert.equal(first.scale.x,1.3);
    assert(Math.abs(translucent.opacity-base*.25)<1e-12,'opacity multiplies the original once, not cumulatively');assert.equal(translucent.depthWrite,false);
    assert(host.camera.right-host.camera.left>cameraWidth,'updated frame controls the orthographic camera');
    const span=host.camera.right-host.camera.left;host.canvas.dispatchEvent(new h.window.KeyboardEvent('keydown',{key:'+',bubbles:true}));h.drain();assert.equal(host.camera.right-host.camera.left,span,'comparison zoom cannot distort its external ruler');
    host.sceneData={...host.sceneData,items:host.sceneData.items.map(item=>({...item,opacity:1}))};h.drain();assert.equal(translucent.opacity,base,'restoring opacity preserves translucent glass');
  }finally{h.close();}
});

test('equal data does not rebuild; changing an object or geometry option does rebuild',async()=>{
  const h=await harness();try{
    const host=h.create({type:'object',id:'hourglass',progress:.2});h.show(host);h.drain();const first=host.content;
    host.sceneData={type:'object',id:'hourglass',progress:.2};h.drain();assert.equal(host.content,first);
    host.sceneData={type:'object',id:'hourglass',progress:.8};h.drain();assert.notEqual(host.content,first);assert.equal(host.content.userData.sandProgress,.8);
    host.sceneData={type:'objects',items:[{id:'hourglass',progress:.2,size:1}]};h.drain();const before=host.objectNodes[0];
    host.sceneData={type:'objects',items:[{id:'hourglass',progress:.8,size:1}]};h.drain();assert.notEqual(host.objectNodes[0],before,'geometry-affecting options invalidate the cached object');assert.equal(host.objectNodes[0].userData.sandProgress,.8);
  }finally{h.close();}
});

test('legacy week raycasting emits a typed, in-range selection and ignores empty space',async()=>{
  const h=await harness();try{
    const host=h.create({type:'legacy',kind:'weeks',total:104,lived:25,low:75,mid:90});h.show(host);h.drain();
    host.yaw=0;host.pitch=0;host.paint();const blocks=host.content.children.find(node=>node.isInstancedMesh),index=37,matrix=new REAL_THREE.Matrix4();blocks.getMatrixAt(index,matrix);
    const point=new REAL_THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(blocks.matrixWorld).project(host.camera),selected=[];
    host.addEventListener('finite-3d-select',event=>selected.push(event.detail));
    host.pick({clientX:(point.x+1)*320,clientY:(1-point.y)*180});assert.deepEqual(selected,[{type:'week',index}]);assert(Number.isInteger(selected[0].index)&&selected[0].index<104);
    host.pick({clientX:0,clientY:0});assert.equal(selected.length,1,'empty space is not a week');
    host.sceneData={type:'object',id:'earth'};h.drain();host.pick({clientX:320,clientY:180});assert.equal(selected.length,1,'object scenes do not emit week selections');
  }finally{h.close();}
});

test('object dimensions and camera projection remain finite across host aspect ratios',async()=>{
  const h=await harness();try{
    const host=h.create({type:'object',id:'eiffel'});h.show(host);h.drain();host.yaw=0;host.pitch=0;host.paint();assert(Math.abs(maximum(host.content)-1)<1e-6);
    for(const [width,height] of [[285,320],[640,360],[1200,240]]){
      const area=host.shadowRoot.querySelector('.scene');area.dataset.testWidth=String(width);area.dataset.testHeight=String(height);host.paint();
      assert(host.camera.projectionMatrix.elements.every(Number.isFinite));assert(host.camera.left<host.camera.right&&host.camera.bottom<host.camera.top);
      const spanX=host.camera.right-host.camera.left,spanY=host.camera.top-host.camera.bottom;
      assert(spanX>=1.65-1e-10&&spanY>=1.35-1e-10,'both minimum frame dimensions fit');
      assert.equal(host.canvas.width,Math.round(width*1.75),'DPR is bounded');
    }
  }finally{h.close();}
});

test('WebGL failure leaves the supplied measurement fallback usable without retry loops',async()=>{
  const h=await harness({webgl:false});try{
    const host=h.create({type:'object',id:'earth'}),fallback=h.document.createElement('p');fallback.textContent='Earth reference: 12,742 kilometres';host.append(fallback);
    let unavailable=0;host.addEventListener('finite-3d-unavailable',()=>unavailable++);h.show(host);h.drain();
    assert.equal(host.dataset.unavailable,'true');assert.equal(host.dataset.ready,'false');assert.equal(unavailable,1);assert.equal(host.content,undefined);
    assert.equal(host.textContent,'Earth reference: 12,742 kilometres');assert(host.shadowRoot.querySelector('slot'));
    const second=h.create({type:'object',id:'water'});h.show(second);h.drain();assert.equal(second.dataset.unavailable,'true');assert.equal(h.webglRequests,1,'unsupported WebGL is detected once');assert.equal(h.frames.size,0);
  }finally{h.close();}
});


test('expanded models keep their canvas and restore focus and page scrolling on close and removal',async()=>{
 const h=await harness();try{
  const host=h.create({type:'object',id:'hourglass'});h.show(host);h.drain();
  const canvas=host.canvas,button=host.shadowRoot.querySelector('[data-action=expand]');button.focus();button.click();h.drain();
  assert.equal(host.shadowRoot.querySelector('dialog').open,true);assert.equal(host.canvas,canvas);assert.equal(h.document.body.style.overflow,'hidden');
  host.closeExpanded();h.drain();assert.equal(h.document.body.style.overflow,'');assert.equal(host.shadowRoot.activeElement,button);
  button.click();host.remove();assert.equal(h.document.body.style.overflow,'');assert.equal(host.expanded,false);
 }finally{h.close();}
});
test('money growth pulls back once, finishes at the correct scale, and respects reduced motion',async()=>{
 const h=await harness();try{
  const host=h.create({type:'legacy',kind:'money-blocks',index:3});h.show(host);h.drain();const oldWidth=host.displayFrame.width;
  host.sceneData={type:'legacy',kind:'money-blocks',index:4};const frames=h.drain();
  assert(frames>1&&frames<20);assert.equal(host.cameraTravel,null);assert(host.displayFrame.width>oldWidth);assert.deepEqual(host.displayFrame,host.sceneFrame);assert.equal(h.frames.size,0);
  host.setAttribute('reduced-motion','true');host.sceneData={type:'legacy',kind:'money-blocks',index:12};assert.equal(h.drain(),1);assert.equal(host.cameraTravel,null);assert.deepEqual(host.displayFrame,host.sceneFrame);assert(host.camera.far>host.camera.position.z);
 }finally{h.close();}
});
