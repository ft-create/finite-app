'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const M = require('../public/model/comparison.js');
const S = require('../public/model/scale-reference.js');
const quantity = (value, unit='m') => ({value, unit});
const near = (a,b) => assert.ok(Math.abs(a-b) <= Math.max(Math.abs(b)*1e-10,1e-12), `${a} != ${b}`);

test('all source pairs preserve their ratio at every zoom', () => {
  for(const a of S.entries) for(const b of S.entries) {
    const comparison=M.compare(quantity(a.metres),quantity(b.metres));
    near(comparison.orders,Math.log10(b.metres/a.metres));
    for(const exp of [-16,0,10,27]) {
      const pa=M.project(a.metres,exp,240),pb=M.project(b.metres,exp,240);
      near(pb.pixels/pa.pixels,comparison.ratio);
      assert.ok(Number.isFinite(pa.pixels) && pa.pixels>0);
    }
  }
});
test('human, atom, galaxy and monetary comparisons are arithmetic', () => {
  near(M.compare(quantity(1.7),quantity(1.06e-10)).ratio,1.06e-10/1.7);
  near(M.compare(quantity(1.7),quantity(9.5e20)).ratio,9.5e20/1.7);
  assert.equal(M.compare(quantity(1e6,'USD'),quantity(1e9,'USD')).ratio,1000);
  assert.equal(M.compare(quantity(1,'s'),quantity(86400,'s')).ratio,86400);
});
test('invalid and incompatible quantities are refused',()=>{
  for(const v of [0,-1,NaN,Infinity,undefined,'7'])assert.throws(()=>M.compare(quantity(v),quantity(1)),RangeError);
  assert.throws(()=>M.compare(quantity(1,'s'),quantity(1,'m')),TypeError);
  assert.throws(()=>M.project(1,Infinity,240),RangeError);
});
test('tiny objects remain subpixel; large objects remain outside',()=>{
  const tiny=M.project(1.06e-10,Math.log10(1.7),240);
  assert.equal(tiny.status,'subpixel');assert.ok(tiny.pixels<1);
  assert.equal(M.project(1.7,-10,240).status,'outside');
  const fit=M.fit(quantity(1.7),quantity(9.5e20));
  near(M.project(9.5e20,fit,240).pixels,192);
  assert.equal(M.camera(0,1e9,-16,27),27);
  assert.equal(M.camera(0,-1e9,-16,27),-16);
  near(M.camera(2,64,-16,27),3);
});

function setup(mode='scale',reduced=false,height=null) {
  // In-memory DOM only: no browser launch, network, user profile or cloud.
  const dom=new JSDOM('<!doctype html><body></body>',{url:'https://finite.test/',runScripts:'outside-only'});
  const w=dom.window;let time=0,seq=0;const frames=new Map();
  Object.defineProperty(w.performance,'now',{value:()=>time});
  w.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq;};
  w.cancelAnimationFrame=id=>frames.delete(id);
  const media=new w.EventTarget();media.matches=reduced;w.matchMedia=()=>media;
  for(const file of ['model/format.js','model/scale-reference.js','model/money-scale.js','model/comparison.js','comparison.js'])w.eval(fs.readFileSync(path.join(__dirname,'../public',file),'utf8'));
  const host=w.document.createElement('finite-comparison');host.setAttribute('mode',mode);
  if(height!==null)host.setAttribute('human-height',height);
  w.document.body.appendChild(host);
  const ui=host.shadowRoot;
  const tick=(ms=500)=>{time+=ms;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time));};
  const click=id=>ui.getElementById(id).click();
  const choose=(id,value)=>{const el=ui.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));tick();};
  const pointer=(type,x,id=1)=>{const e=new w.Event(type);Object.assign(e,{clientX:x,pointerId:id,isPrimary:true,button:0});ui.getElementById('stage').dispatchEvent(e);};
  ui.getElementById('stage').setPointerCapture=()=>{};
  return {dom,w,host,ui,tick,click,choose,pointer,frames,media};
}
test('all three explorers mount and display sourced, finite comparisons',()=>{
  for(const mode of ['scale','money','time']){
    const x=setup(mode);assert.ok(x.ui.querySelector('h2').textContent);
    assert.ok(!/NaN|Infinity|undefined/.test(x.ui.textContent));
    assert.ok(x.ui.getElementById('sources').textContent.length>80);
    assert.equal(x.w.localStorage.length,0);x.dom.window.close();
  }
});
test('selecting presets, keyboard-compatible input and pointer drag update the scene',()=>{
  const x=setup();x.ui.querySelector('[data-preset="1"]').click();x.tick();
  assert.equal(x.ui.getElementById('second').value,'milkyway');
  assert.match(x.ui.getElementById('status-a').textContent,/Below one screen pixel/);
  x.choose('second','you');assert.equal(x.ui.getElementById('ratio').textContent,'A and B measure the same amount');
  const slider=x.ui.getElementById('zoom');slider.value='3';slider.dispatchEvent(new x.w.Event('input'));x.tick();
  const before=Number(slider.value);x.pointer('pointerdown',100);x.pointer('pointermove',164);x.tick();
  near(Number(slider.value),before+1);
  x.pointer('pointercancel',164);x.pointer('pointermove',228);x.tick();near(Number(slider.value),before+1);
  assert.equal(x.w.localStorage.length,0);x.dom.window.close();
});
test('journey is animated, interruptible, reduced-motion aware and cleaned up',()=>{
  const x=setup();x.click('journey');assert.equal(x.ui.getElementById('journey').textContent,'Pause journey');
  x.tick(1000);const intermediate=Number(x.ui.getElementById('zoom').value);
  x.click('journey');x.tick(5000);assert.equal(Number(x.ui.getElementById('zoom').value),intermediate);
  x.click('journey');x.host.remove();assert.equal(x.frames.size,0);
  x.w.document.body.appendChild(x.host);assert.ok(x.host.shadowRoot.querySelector('select'));x.click('focus-b');x.tick();
  x.dom.window.close();
  const r=setup('scale',true);r.click('journey');assert.equal(r.frames.size,0);assert.equal(r.ui.getElementById('journey').textContent,'Travel A → B');
  assert.match(r.ui.getElementById('status-a').textContent,/Extends beyond/);r.dom.window.close();
});
test('provided height updates the comparison, blank height uses an explicit reference',()=>{
  const x=setup('scale',true,'2');assert.match(x.ui.getElementById('sources').textContent,/Your provided height/);
  x.choose('second','you');x.host.setAttribute('human-height','0');
  assert.match(x.ui.getElementById('sources').textContent,/Reference height: 1.70 m/);
  assert.equal(x.w.localStorage.length,0);x.dom.window.close();
});
test('app integration and offline shell carry all three explorers',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
  assert.equal(html,fs.readFileSync(path.join(__dirname,'../public/Finite.dc.html'),'utf8'));
  for(const mode of ['scale','money','time'])assert.ok(html.includes('<finite-comparison mode="'+mode+'"'));
  const shell=fs.readFileSync(path.join(__dirname,'../public/sw.js'),'utf8');
  for(const asset of ['model/comparison.js','comparison.js','comparison.css'])assert.ok(shell.includes("'./"+asset+"'"));
});

test('3D comparisons share the exact ruler and only instantiate visible reference objects',()=>{
  for(const mode of ['scale']){
    const x=setup(mode,true),viewer=x.ui.getElementById('three');
    for(const exp of [x.host.lo,0,6,x.host.hi]){
      x.host.exponent=exp;x.host.draw();
      const scene=viewer.sceneData;
      assert.equal(scene.type,'objects');assert.equal(scene.frame.width,900);assert.equal(scene.frame.height,360);assert.equal(scene.interactive,false);
      const visible=[['a',x.host.a],['b',x.host.b]].filter(([,e])=>{const p=M.project(e.value,exp,240).pixels;return p>=1&&p<=720;});
      assert.equal(scene.items.length,visible.length);
      visible.forEach(([key,entry],i)=>{const item=scene.items[i];near(item.size,M.project(entry.value,exp,240).pixels);assert.equal(item.x,key==='a'?-185:185);assert.equal(item.y,0);assert.equal(item.id,mode==='scale'?entry.id:mode==='money'?'money':'hourglass');});
    }
    const svg=x.ui.querySelector('.scene-viewport>svg');
    Object.defineProperties(svg,{clientWidth:{value:450},clientHeight:{value:250}});
    x.host.exponent=Math.log10(x.host.a.value*240/1.5);x.host.draw();
    assert.equal(viewer.sceneData.items.some(item=>item.x===-185),false,'subpixel references on a narrow screen do not become enlarged 3D objects');
    assert.equal(x.ui.getElementById('marker-a').getAttribute('visibility'),'visible');
    x.dom.window.close();
  }
});
test('3D rotation is separate from scale dragging and failure restores reference drawings',()=>{
  const x=setup('scale',true),viewer=x.ui.getElementById('three'),rotate=x.ui.getElementById('rotate'),viewport=x.ui.getElementById('scene-viewport');
  assert.equal(rotate.disabled,true);assert.equal(viewport.classList.contains('three-ready'),false);
  viewer.dispatchEvent(new x.w.CustomEvent('finite-3d-ready'));
  assert.equal(rotate.disabled,false);assert.equal(viewport.classList.contains('three-ready'),true);
  rotate.click();const before=x.host.exponent;
  assert.equal(viewer.sceneData.interactive,true);assert.equal(rotate.getAttribute('aria-pressed'),'true');
  let resets=0;viewer.reset=()=>resets++;assert.equal(x.ui.getElementById('reset-rotation').hidden,false);x.click('reset-rotation');assert.equal(resets,1);
  x.pointer('pointerdown',100);x.pointer('pointermove',164);x.tick();near(x.host.exponent,before);
  const zoom=x.ui.getElementById('zoom');zoom.value='3';zoom.dispatchEvent(new x.w.Event('input'));x.tick();near(x.host.exponent,3);
  viewer.dispatchEvent(new x.w.CustomEvent('finite-3d-unavailable'));
  assert.equal(viewport.classList.contains('three-ready'),false);assert.equal(rotate.disabled,true);assert.equal(viewer.sceneData.interactive,false);
  assert.match(x.ui.getElementById('three-status').textContent,/unavailable.*Reference drawings/);
  x.pointer('pointerdown',100);x.pointer('pointermove',164);x.tick();near(x.host.exponent,4);
  x.dom.window.close();
});
test('the app motion setting cancels comparison travel and propagates to the 3D scene',()=>{
  const x=setup();x.click('journey');assert.ok(x.frames.size>0);
  x.host.setAttribute('reduced-motion','true');assert.equal(x.frames.size,0);assert.equal(x.host.traveling,false);
  assert.equal(x.ui.getElementById('three').getAttribute('reduced-motion'),'true');
  x.click('focus-b');assert.equal(x.frames.size,0);near(x.host.exponent,Math.log10(x.host.b.value)+Math.log10(1.25));
  x.host.setAttribute('reduced-motion','false');assert.equal(x.ui.getElementById('three').getAttribute('reduced-motion'),'false');
  x.media.matches=true;x.media.dispatchEvent(new x.w.Event('change'));assert.equal(x.ui.getElementById('three').getAttribute('reduced-motion'),'true');
  x.dom.window.close();
});


test('time uses durations on a shared timeline with a plain-language relationship',()=>{
  const x=setup('time',true);
  assert.equal(x.ui.getElementById('ratio').textContent,'80 years = 29,220 days.');
  assert.equal(x.ui.querySelector('finite-3d'),null);
  assert.equal(x.ui.querySelectorAll('.duration-row').length,2);
  assert.equal(x.ui.querySelector('.view-controls').hidden,true);
  assert.equal(x.ui.querySelector('[object="hourglass"]'),null);
  assert.match(x.ui.getElementById('status-a').textContent,/shorter than one pixel/);
  assert.match(x.ui.getElementById('span-value').textContent,/years/);
  x.click('focus-a');assert.match(x.ui.getElementById('status-b').textContent,/continues beyond/);
  assert.match(x.ui.getElementById('span-value').textContent,/days/);
  assert.ok(x.ui.querySelector('.duration-bar'));assert.ok(x.ui.querySelector('.duration-overflow'));
  assert.ok(x.ui.getElementById('time-fallback').textContent.includes('One day'));
  assert.equal(x.w.localStorage.length,0);x.dom.window.close();
});
test('time zoom travels from shorter to longer even when the selections are reversed',()=>{
  const x=setup('time',true);x.choose('first','eighty');x.choose('second','day');
  assert.equal(x.ui.getElementById('ratio').textContent,'80 years = 29,220 days.');
  x.click('journey');near(x.host.exponent,Math.log10(80*365.25*86400*1.25));
  assert.equal(x.ui.getElementById('journey').textContent,'Zoom from shorter to longer');
  x.choose('second','eighty');assert.match(x.ui.getElementById('ratio').textContent,/same amount/);
  assert.equal(x.frames.size,0);x.dom.window.close();
});

test('money comparison uses the flat ruler without a decorative model',()=>{const x=setup('money',true);assert.equal(x.ui.querySelector('finite-3d'),null);assert.equal(x.ui.querySelector('.view-controls').hidden,true);assert.ok(x.ui.querySelector('svg'));x.dom.window.close();});

test('the guides and the 3D scene are given one height',()=>{
  const css=fs.readFileSync(path.join(__dirname,'../public/comparison.css'),'utf8');
  /* The stage states the height once. The guide drawing and the 3D scene both
     read it from there, because a model that does not share the guides' box
     is drawn at another scale and sits off the ruler it is measured by. */
  assert.match(css,/\.stage\{[^}]*--stage-height:/);
  assert.match(css,/\.stage svg\{[^}]*height:var\(--stage-height\)/);
  assert.match(css,/\.scene-viewport finite-3d\{[^}]*--scene-height:var\(--stage-height\)/);
  /* Never a percentage: inside the viewer it resolves against an auto height,
     becomes auto itself, and the canvas settles at its own 2:1 default. */
  assert.ok(!/--scene-height:\s*100%/.test(css),'--scene-height must be a length');
  /* And nowhere else either. Every stylesheet that lays a 3D scene under a
     drawing has to pin the scene height to the drawing height, or the model
     leaves the ruler. */
  const dir=path.join(__dirname,'../public');
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):(e.name.endsWith('.css')?[path.join(d,e.name)]:[]));
  for(const file of walk(dir)){
    const text=fs.readFileSync(file,'utf8');
    assert.ok(!/--scene-height:\s*[0-9.]+%/.test(text),path.relative(dir,file)+' sets --scene-height to a percentage');
  }
});
