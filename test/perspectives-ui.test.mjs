import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
import * as data from '../public/perspectives/data.mjs';
import * as models from '../public/perspectives/models.mjs';
import {renderVisual} from '../public/perspectives/visuals.mjs';

// Execute production element classes inside their own browser realm. Only ESM
// plumbing is removed; calculations and chart markup are the real pure modules.
const sources=Object.fromEntries(['journey','explorer'].map(name=>[name,readFileSync(new URL(`../public/perspectives/${name}.mjs`,import.meta.url),'utf8')]));
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} should equal ${expected}`);
function browser(t,{reduced=false,speech=false,viewer=false}={}){
  const errors=[],storageWrites=[],clipboard=[],frames=new Map(),timers=new Map();
  const vc=new VirtualConsole();vc.on('jsdomError',error=>errors.push(error));
  const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://finite.test/#atlas',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
  const w=dom.window;let next=1,now=0,frameRequests=0,speechCancels=0;
  w.__perspectiveDeps={...data,...models,renderVisual};
  w.eval(readFileSync(new URL('../public/model/format.js', import.meta.url), 'utf8')); // the page loads it before the modules
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.eval(readFileSync(new URL('../public/expand-view.mjs',import.meta.url),'utf8').replace(/^export /gm,''));

  if(viewer)w.customElements.define('finite-3d',class extends w.HTMLElement{set sceneData(value){this.assignedScene=value;}get sceneData(){return this.assignedScene;}});
  const motion=new w.EventTarget();motion.matches=reduced;motion.media='(prefers-reduced-motion: reduce)';
  w.matchMedia=()=>motion;
  w.performance.now=()=>now;
  w.requestAnimationFrame=callback=>{frameRequests++;const id=next++;frames.set(id,callback);return id;};
  w.cancelAnimationFrame=id=>frames.delete(id);
  w.setTimeout=(callback,delay=0)=>{const id=next++;timers.set(id,{callback,delay});return id;};
  w.clearTimeout=id=>timers.delete(id);
  w.HTMLElement.prototype.setPointerCapture=function(id){this.capturedPointer=id;};
  w.HTMLElement.prototype.releasePointerCapture=function(){delete this.capturedPointer;};
  for(const method of ['setItem','removeItem','clear']){
    const original=w.Storage.prototype[method];
    w.Storage.prototype[method]=function(...args){storageWrites.push({method,args});return original.apply(this,args);};
  }
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{clipboard.push(text);}}});
  if(speech){
    w.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
    w.speechSynthesis={speak(){},cancel(){speechCancels++;}};
  }
  for(const name of ['journey','explorer']){
    const dependencies=name==='journey'?'SCALE,clamp,fmt,compact':'MODELS,LENSES,SPECS,defaults,calculate,fmt,compact,renderVisual';
    const code=sources[name].replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'').replaceAll('import.meta.url',JSON.stringify(`https://finite.test/perspectives/${name}.mjs`));
    w.eval(`(()=>{const {${dependencies}}=window.__perspectiveDeps;${code}\n})();`);
  }
  const env={w,dom,frames,timers,errors,storageWrites,clipboard,motion,
    get frameRequests(){return frameRequests;},get speechCancels(){return speechCancels;},
    frame(ms=10000){now+=ms;const pending=[...frames];frames.clear();for(const [,callback] of pending)callback(now);},
    timer(){const entry=timers.entries().next().value;if(entry){timers.delete(entry[0]);entry[1].callback();}},
    mount(view='library',attributes={}){const el=w.document.createElement('finite-perspectives');el.setAttribute('standalone','true');el.setAttribute('view',view);for(const [key,value] of Object.entries(attributes))el.setAttribute(key,String(value));w.document.body.append(el);return el;},
    journey(height=1.7){const el=w.document.createElement('finite-scale-journey');el.setAttribute('human-height',String(height));w.document.body.append(el);return el;},
    input(el,field,value,type='input'){const input=el.shadowRoot.querySelector(`[data-field="${field}"]`);assert.ok(input,`field ${field} is present`);input.value=String(value);input.dispatchEvent(new w.Event(type,{bubbles:true}));return input;},
    pointer(scene,type,values={}){const ev=new w.Event(type,{bubbles:true,cancelable:true});for(const [key,value] of Object.entries({button:0,isPrimary:true,pointerId:1,clientX:0,...values}))Object.defineProperty(ev,key,{value});scene.dispatchEvent(ev);},
    key(scene,key){scene.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));}
  };
  t.after(()=>{
    w.document.body.replaceChildren();
    try{
      assert.deepEqual(storageWrites,[],'perspective interactions must not write, delete, or clear storage');
      assert.deepEqual(errors,[],'custom elements must not produce browser errors');
    }finally{dom.window.close();}
  });
  return env;
}

test('all 30 model screens mount a calculated result or the dedicated scale camera',async t=>{
  const env=browser(t);
  for(const {id} of data.MODELS)await t.test(id,()=>{
    const el=env.mount(id);
    if(id==='scale'){
      assert.equal(el.view,'journey');
      const flight=el.shadowRoot.querySelector('finite-scale-journey');
      assert.ok(flight?.shadowRoot.querySelector('#scene svg'));
      assert.ok(flight.shadowRoot.querySelector('#measure').textContent);
    }else{
      assert.ok(el.result,`${id} produced a result`);
      assert.ok(el.shadowRoot.querySelector('#result-value').textContent.trim());
      assert.equal(el.shadowRoot.querySelector('#result-unit').textContent,el.result.unit);
      assert.ok(el.shadowRoot.querySelector('#visual svg'),`${id} has a rendered diagram`);
      const viewer=el.shadowRoot.querySelector('#visual finite-3d');
      if(['water','reading','million-billion'].includes(id)){
        assert.equal(viewer.sceneData.type,'chart');assert.equal(viewer.sceneData.result,el.result);assert.ok(el.shadowRoot.querySelector('.measurement-view svg'));
      }else{assert.equal(viewer,null);assert.ok(el.shadowRoot.querySelector('.primary-chart svg'),'statistical charts are directly readable');}
      assert.equal(el.shadowRoot.querySelector('#input-error').hidden,true);
      assert.equal(el.shadowRoot.querySelector('[data-action="reflect"]').disabled,false);
    }
    el.remove();
  });
});

test('number and select edits recompute the visible result, and reset restores the example',t=>{
  const env=browser(t),el=env.mount('real-cost');
  assert.equal(el.result.value,10);
  env.input(el,'price',500);
  assert.equal(el.result.value,20);
  assert.equal(el.shadowRoot.querySelector('#result-value').textContent,'20');
  assert.equal(env.timers.size,1,'result announcements are debounced');
  env.input(el,'price',750);
  assert.equal(env.timers.size,1,'later input replaces the pending announcement');
  env.timer();
  assert.match(el.shadowRoot.querySelector('#announcer').textContent,/30 working hours/);
  el.shadowRoot.querySelector('[data-action="reset"]').click();
  assert.equal(el.result.value,10);
  el.setAttribute('view','light');
  env.input(el,'destination','moon','change');
  near(el.result.value,1.2822203819416964);
  assert.equal(el.result.params.destination,'moon');
  assert.match(el.shadowRoot.querySelector('#announcer').textContent,/one-way travel/);
});

test('flat statistical charts update immediately and flag invalid edits',t=>{
 const env=browser(t,{viewer:true}),el=env.mount('real-cost');
 assert.equal(el.shadowRoot.querySelector('#visual finite-3d'),null);assert.equal(el.result.value,10);
 const first=el.shadowRoot.querySelector('.primary-chart').innerHTML;env.input(el,'price',500);assert.equal(el.result.value,20);assert.notEqual(el.shadowRoot.querySelector('.primary-chart').innerHTML,first);
 env.input(el,'price','');assert.equal(el.result,null);assert(el.shadowRoot.querySelector('.result').classList.contains('stale'));
});

test('measurement charts open when 3D is unavailable without losing the calculated result',t=>{
  const env=browser(t,{viewer:true}),el=env.mount('water');
  const viewer=el.shadowRoot.querySelector('#visual finite-3d');
  const measurement=el.shadowRoot.querySelector('.measurement-view');
  viewer.dispatchEvent(new env.w.CustomEvent('finite-3d-unavailable',{bubbles:true,composed:true}));
  assert.equal(measurement.open,true);
  assert.ok(measurement.querySelector('svg[role="img"]'));
  assert.ok(el.shadowRoot.querySelector('#metrics').textContent.trim());
  assert.equal(el.shadowRoot.querySelector('[data-action="reflect"]').disabled,false);
  measurement.open=false;
  viewer.dispatchEvent(new env.w.CustomEvent('finite-3d-ready',{bubbles:true,composed:true}));
  assert.equal(measurement.open,false,'renderer success does not override an explicit disclosure choice');
});

test('without a registered 3D element, the full measurement view is immediately available',t=>{
  const env=browser(t),el=env.mount('water');
  assert.equal(el.shadowRoot.querySelector('.measurement-view').open,true);
  assert.ok(el.shadowRoot.querySelector('.measurement-view svg'));
  assert.equal(el.shadowRoot.querySelector('finite-3d').sceneData.result,el.result,'scene data is ready for later custom-element upgrade');
});

test('library and journey illustrations are compact decorative 3D objects with image fallbacks',t=>{
  const env=browser(t,{viewer:true}),el=env.mount('library');
  const previews=[...el.shadowRoot.querySelectorAll('.card finite-3d')];
  assert.equal(previews.length,30);
  for(const preview of previews){
    assert.equal(preview.getAttribute('interactive'),'false');
    assert.equal(preview.getAttribute('aria-hidden'),'true');
    assert.ok(preview.hasAttribute('compact'));
    assert.ok(preview.hasAttribute('inert'),'decorative shadow controls never enter the tab order');
    assert.ok(preview.getAttribute('object'));
    assert.equal(preview.querySelector('img').alt,'');
  }
  assert.equal(el.shadowRoot.querySelector('[data-view="reading"] finite-3d').getAttribute('object'),'book');
  assert.equal(el.shadowRoot.querySelector('.journey-banner finite-3d').getAttribute('object'),'you');
  el.setAttribute('view','journeys');
  assert.equal(el.shadowRoot.querySelectorAll('.journey-card finite-3d').length,3);
});

test('invalid edits mark the previous display stale and block reflection until corrected',t=>{
  const env=browser(t),el=env.mount('day'),drafts=[];
  el.addEventListener('finite-perspective-reflect',ev=>drafts.push(ev.detail));
  const blank=env.input(el,'sleep','');
  assert.equal(el.result,null);
  assert.equal(el.shadowRoot.querySelector('#input-error').hidden,false);
  assert.match(el.shadowRoot.querySelector('#input-error').textContent,/sleep/i);
  assert.ok(el.shadowRoot.querySelector('.result').classList.contains('stale'));
  assert.equal(blank.getAttribute('aria-invalid'),'true');
  assert.equal(el.shadowRoot.querySelector('[data-action="reflect"]').disabled,true);
  el.shadowRoot.querySelector('[data-action="reflect"]').click();
  assert.equal(drafts.length,0);
  env.input(el,'sleep',8);
  assert.equal(el.result.value,5);
  assert.equal(el.shadowRoot.querySelector('.result').classList.contains('stale'),false);
  assert.equal(el.shadowRoot.querySelector('[data-action="reflect"]').disabled,false);
  env.input(el,'work',24);
  assert.equal(el.result,null,'individually valid inputs can still overfill one day');
  assert.match(el.shadowRoot.querySelector('#input-error').textContent,/hours/);
});

test('library search and lens filtering combine and clear without changing stored data',t=>{
  const env=browser(t),el=env.mount(),root=el.shadowRoot;
  assert.equal(root.querySelectorAll('.card').length,30);
  root.querySelector('[data-lens="money"]').click();
  assert.equal(root.querySelectorAll('.card').length,data.MODELS.filter(m=>m.lens==='money').length);
  assert.equal(root.querySelector('[data-lens="money"]').getAttribute('aria-pressed'),'true');
  const search=root.querySelector('#search');search.value='compounding';search.dispatchEvent(new env.w.Event('input',{bubbles:true}));
  assert.equal(root.querySelectorAll('.card').length,1);
  assert.equal(root.querySelector('.card').dataset.view,'compound');
  search.value='no possible matching perspective';search.dispatchEvent(new env.w.Event('input',{bubbles:true}));
  assert.equal(root.querySelectorAll('.card').length,0);
  assert.match(root.querySelector('#count').textContent,/0 perspectives/);
  root.querySelector('[data-action="clear-search"]').click();
  assert.equal(el.shadowRoot.querySelectorAll('.card').length,30);
  assert.equal(el.shadowRoot.querySelector('#search').value,'');
  assert.equal(el.lens,'all');
});

test('navigation events contain only the destination and sharing excludes entered assumptions',async t=>{
  const env=browser(t),el=env.mount('real-cost',{'baseline-age':61,'baseline-dob':'1965-04-12'}),events=[];
  env.w.document.body.addEventListener('finite-perspective-navigate',ev=>events.push({detail:ev.detail,bubbles:ev.bubbles,composed:ev.composed}));
  env.input(el,'price',987654);
  env.input(el,'pay',4321);
  el.shadowRoot.querySelector('[data-action="share"]').click();
  await Promise.resolve();
  assert.equal(env.clipboard[0],'https://finite.test/#perspectives/real-cost');
  el.shadowRoot.querySelector('[data-view="library"]').click();
  assert.equal(events.length,1);
  assert.deepEqual(Object.keys(events[0].detail),['view']);
  assert.equal(events[0].detail.view,'library');
  assert.equal(events[0].bubbles,true);
  assert.equal(events[0].composed,true);
  assert.equal(el.view,'library');
  const count=events.length;el.navigate('unrecognised-route');assert.equal(events.length,count);
});

test('reflection emits an editable scenario draft rather than saving it',t=>{
  const env=browser(t),el=env.mount('real-cost'),events=[];
  env.w.document.body.addEventListener('finite-perspective-reflect',ev=>events.push(ev));
  env.input(el,'price',500);
  el.shadowRoot.querySelector('[data-action="reflect"]').click();
  assert.equal(events.length,1);
  assert.deepEqual(Object.keys(events[0].detail),['text']);
  assert.match(events[0].detail.text,/The hours behind a price/);
  assert.match(events[0].detail.text,/20 working hours \(scenario\)/);
  assert.ok(events[0].detail.text.includes(models.SPECS['real-cost'].prompt));
  assert.equal(events[0].bubbles,true);
  assert.equal(events[0].composed,true);
  assert.equal(env.storageWrites.length,0);
});

test('baseline is opt-in and passive profile updates preserve an edited example',t=>{
  const env=browser(t),el=env.mount('life-weeks',{'baseline-age':60,'baseline-height':1.8});
  assert.equal(el.result.params.age,35);
  env.input(el,'age',42);
  env.input(el,'horizon',92);
  el.setAttribute('baseline-age','61');
  assert.equal(el.result.params.age,42);
  assert.equal(el.result.params.horizon,92);
  assert.equal(el.useBaseline,false);
  const toggle=el.shadowRoot.querySelector('#use-baseline');
  assert.ok(toggle);toggle.checked=true;toggle.dispatchEvent(new env.w.Event('change',{bubbles:true}));
  assert.equal(el.result.params.age,61);
  assert.equal(el.useBaseline,true);
  env.input(el,'horizon',95);
  el.setAttribute('baseline-age','62');
  assert.equal(el.result.params.age,61,'a passive profile update must not overwrite the active scenario');
  assert.equal(el.result.params.horizon,95);
});

test('guided model journeys navigate through their advertised sequence',t=>{
  const env=browser(t),el=env.mount('journeys');
  el.shadowRoot.querySelector('[data-journey="ordinary-day"]').click();
  assert.equal(el.view,'day');
  assert.equal(el.activeJourney,'ordinary-day');
  assert.match(el.shadowRoot.querySelector('.journey-progress').textContent,/1 of 5/);
  el.shadowRoot.querySelector('[data-step="1"]').click();
  assert.equal(el.view,'life-weeks');
  el.shadowRoot.querySelector('[data-step="0"]').click();
  assert.equal(el.view,'day');
  el.shadowRoot.querySelector('[data-action="leave-journey"]').click();
  assert.equal(el.activeJourney,null);
  assert.equal(el.shadowRoot.querySelector('.journey-progress'),null);
});

test('scale camera keyboard and pointer controls change scale and return to the supplied human height',t=>{
  const env=browser(t),el=env.journey(2),scene=el.shadowRoot.querySelector('#scene'),initial=el.exponent;
  env.key(scene,'ArrowRight');assert.equal(env.frames.size,1);env.frame();
  near(el.exponent,initial+.5);
  env.key(scene,'Home');env.frame();near(el.exponent,Math.log10(2)+.1);
  const atHome=el.exponent;
  env.pointer(scene,'pointerdown',{clientX:50});
  assert.equal(scene.capturedPointer,1);
  env.pointer(scene,'pointermove',{clientX:95,pointerId:2});near(el.exponent,atHome);
  env.pointer(scene,'pointermove',{clientX:95});env.frame();near(el.exponent,atHome+1);
  env.pointer(scene,'pointermove',{clientX:100000});env.frame();near(el.exponent,el.hi);
  env.pointer(scene,'pointerup',{clientX:100000});
  assert.equal(el.drag,null);
  assert.equal(scene.classList.contains('dragging'),false);
  el.shadowRoot.querySelector('#home').click();env.frame();
  near(el.exponent,Math.log10(2)+.1);
  assert.equal(el.chapter,13);
  assert.match(el.shadowRoot.querySelector('#chapter-title').textContent,/Return to the scale of a life/);
  assert.match(el.shadowRoot.querySelector('#camera').getAttribute('aria-valuetext'),/Human|human/);
});

test('reduced motion skips animated travel and coalesces direct input into one draw',t=>{
  const env=browser(t,{reduced:true}),el=env.journey(),scene=el.shadowRoot.querySelector('#scene');
  assert.equal(env.frames.size,0);
  env.key(scene,'ArrowRight');assert.equal(env.frames.size,0);
  el.shadowRoot.querySelector('#next').click();assert.equal(env.frames.size,0);
  assert.equal(el.chapter,1);
  const camera=el.shadowRoot.querySelector('#camera');
  camera.value='5';camera.dispatchEvent(new env.w.Event('input',{bubbles:true}));
  camera.value='6';camera.dispatchEvent(new env.w.Event('input',{bubbles:true}));
  assert.ok(env.frames.size<=1,'direct changes may schedule one draw, not an animation loop');
  env.frame();assert.equal(env.frames.size,0);near(el.exponent,6);
  el.shadowRoot.querySelector('#play').click();
  assert.equal(env.frames.size,0);
  assert.equal(env.timers.size,1);
  env.timer();assert.equal(env.frames.size,0);
  assert.equal(env.timers.size,1,'only the next reading pause is scheduled');
  el.shadowRoot.querySelector('#play').click();assert.equal(env.timers.size,0);
});

test('both app shells bind the existing motion setting into the perspective element',()=>{
  for(const name of ['index.html','Finite.dc.html']){
    const shell=readFileSync(new URL(`../public/${name}`,import.meta.url),'utf8');
    assert.match(shell,/<finite-perspectives\b[^>]*reduced-motion="\{\{ perspectiveReducedMotion \}\}"/,name);
    assert.match(shell,/perspectiveReducedMotion:\s*st\.paused\s*\?\s*'true'\s*:\s*'false'/,name);
  }
});

test('the original motion setting skips travel while chapter controls and Play remain usable',t=>{
  const env=browser(t),explorer=env.mount('journey',{'reduced-motion':'true'});
  const el=explorer.shadowRoot.querySelector('finite-scale-journey');
  assert.equal(el.getAttribute('reduced-motion'),'true');
  assert.equal(el.reducedMotion,true);
  el.ui.next.click();assert.equal(el.chapter,1);assert.equal(env.frames.size,0);
  near(el.exponent,Math.log10(data.SCALE.find(s=>s.id==='earth').value)+.1);
  el.ui.play.click();assert.equal(el.playing,true);assert.equal(env.frames.size,0);
  assert.equal(env.timers.size,1);
  env.timer();assert.equal(el.chapter,2);assert.equal(env.frames.size,0);
  assert.equal(env.timers.size,1,'instant transitions keep the story’s reading pauses');
});

test('changing the original motion setting cancels active frames without replacing the journey',t=>{
  const env=browser(t),explorer=env.mount('journey',{'reduced-motion':'false'});
  const el=explorer.shadowRoot.querySelector('finite-scale-journey');
  el.ui.next.click();env.frame(100);assert.equal(env.frames.size,1);
  const position=el.exponent;
  explorer.setAttribute('reduced-motion','true');
  assert.equal(explorer.shadowRoot.querySelector('finite-scale-journey'),el);
  assert.equal(el.chapter,1);
  near(el.exponent,position);
  assert.equal(env.frames.size,0);
  assert.equal(env.timers.size,0);
  assert.equal(el.playing,false);
  el.ui.play.click();assert.equal(env.frames.size,0);assert.equal(env.timers.size,1);
  explorer.setAttribute('reduced-motion','false');
  assert.equal(el.reducedMotion,false);
  el.ui.next.click();assert.equal(env.frames.size,1,'motion can resume when neither preference requests reduction');
  // A pending input redraw is also cleared when the setting changes.
  el.ui.camera.value='4';el.ui.camera.dispatchEvent(new env.w.Event('input',{bubbles:true}));
  assert.equal(env.frames.size,1);
  explorer.setAttribute('reduced-motion','true');assert.equal(env.frames.size,0);
});

test('an explicit false app setting still honors the OS reduced-motion preference',t=>{
  const env=browser(t,{reduced:true}),explorer=env.mount('journey',{'reduced-motion':'false'});
  const el=explorer.shadowRoot.querySelector('finite-scale-journey');
  assert.equal(el.reducedMotion,true);
  el.ui.next.click();assert.equal(env.frames.size,0);
  env.key(el.ui.scene,'Home');assert.equal(env.frames.size,0);
  near(el.exponent,Math.log10(el.height)+.1);
});

test('disconnect cancels explorer announcements and scale animation, draw and story timers',t=>{
  const env=browser(t),explorer=env.mount('real-cost');
  env.input(explorer,'price',100);assert.equal(env.timers.size,1);
  explorer.remove();assert.equal(env.timers.size,0);
  env.input(explorer,'price',200);
  assert.equal(explorer.result.value,4,'detached controls no longer have active delegated listeners');
  assert.equal(env.timers.size,0);
  const animation=env.journey();env.key(animation.ui.scene,'ArrowRight');assert.equal(env.frames.size,1);
  animation.remove();assert.equal(env.frames.size,0);
  const draw=env.journey();draw.ui.camera.value='4';draw.ui.camera.dispatchEvent(new env.w.Event('input',{bubbles:true}));assert.equal(env.frames.size,1);
  draw.remove();assert.equal(env.frames.size,0);
  const story=env.journey();story.ui.play.click();env.frame();assert.equal(env.timers.size,1);
  story.remove();assert.equal(env.timers.size,0);assert.equal(story.playing,false);
  env.w.document.body.append(story);story.ui.next.click();env.frame();assert.equal(story.chapter,1,'reconnection attaches a single active listener set');
});

test('disconnect cancels narration and its fallback timeout',t=>{
  const env=browser(t,{reduced:true,speech:true}),el=env.journey();
  el.ui.narrate.click();
  assert.ok(el.utterance);
  assert.equal(env.timers.size,1);
  const utterance=el.utterance;
  el.remove();
  assert.equal(env.timers.size,0);
  assert.equal(env.speechCancels,1);
  assert.equal(utterance.onend,null);
  assert.equal(utterance.onerror,null);
});

test('3D scale journey uses the same visible sizes and centred frame as its measurement guides',t=>{
  const env=browser(t,{reduced:true}),el=env.journey(2),viewer=el.shadowRoot.querySelector('#three');
  for(const exponent of [-15,0,6,20,27]){
    el.exponent=exponent;el.draw();
    const scene=viewer.sceneData;
    assert.equal(scene.type,'objects');assert.equal(scene.frame.width,900);assert.equal(scene.frame.height,430);assert.equal(scene.interactive,false);
    const visible=el.entries.filter(e=>{const size=e.value/10**exponent*280;return size>=1&&size<1200;});
    assert.equal(scene.items.length,visible.length);
    visible.forEach((entry,i)=>{const item=scene.items[i];assert.equal(item.id,entry.id);near(item.size,entry.value/10**exponent*280);assert.equal(item.x,0);assert.equal(item.y,0);});
  }
  assert.equal(viewer.getAttribute('reduced-motion'),'true');
  const svg=el.shadowRoot.querySelector('.scene-viewport>svg');
  Object.defineProperties(svg,{clientWidth:{value:450},clientHeight:{value:260}});
  el.exponent=Math.log10(el.height*280/1.5);el.draw();
  assert.equal(viewer.sceneData.items.some(item=>item.id==='you'),false,'mobile subpixel references remain a locator');
  assert.equal(el.shadowRoot.querySelector('#human-dot').getAttribute('visibility'),'visible');
});
test('journey rotation stops scale gestures, keeps the slider usable, and safely falls back',t=>{
  const env=browser(t,{reduced:true}),el=env.journey(),ui=el.shadowRoot,viewer=ui.querySelector('#three'),rotate=ui.querySelector('#rotate'),scene=ui.querySelector('#scene');
  assert.equal(rotate.disabled,true);assert.equal(ui.querySelector('#viewport').classList.contains('three-ready'),false);
  viewer.dispatchEvent(new env.w.CustomEvent('finite-3d-ready'));rotate.click();
  assert.equal(viewer.sceneData.interactive,true);assert.equal(rotate.getAttribute('aria-pressed'),'true');
  let resets=0;viewer.reset=()=>resets++;assert.equal(ui.querySelector('#reset-rotation').hidden,false);ui.querySelector('#reset-rotation').click();assert.equal(resets,1);
  const start=el.exponent;
  env.pointer(scene,'pointerdown',{clientX:20});env.pointer(scene,'pointermove',{clientX:65});env.key(scene,'ArrowRight');env.frame();near(el.exponent,start);
  const slider=ui.querySelector('#camera');slider.value='6';slider.dispatchEvent(new env.w.Event('input'));env.frame();near(el.exponent,6);
  viewer.dispatchEvent(new env.w.CustomEvent('finite-3d-unavailable'));
  assert.equal(rotate.disabled,true);assert.equal(viewer.sceneData.interactive,false);assert.equal(ui.querySelector('#viewport').classList.contains('three-ready'),false);
  assert.match(ui.querySelector('#three-status').textContent,/unavailable.*Reference drawings/);
  env.key(scene,'Home');near(el.exponent,Math.log10(1.7)+.1);
  el.remove();env.w.document.body.append(el);
  assert.match(el.shadowRoot.querySelector('#reference-source').textContent,/Human|human/,'reattaching preserves populated source text');
});


test('every perspective expands with its inputs and restores the same panel and focus',async t=>{
 const env=browser(t);
 for(const {id} of data.MODELS)await t.test(id,()=>{
  const el=env.mount(id),owner=id==='scale'?el.shadowRoot.querySelector('finite-scale-journey'):el,root=owner.shadowRoot;
  const button=root.querySelector(id==='scale'?'.expand-panel':'[data-action=fullscreen]');
  const panel=root.querySelector(id==='scale'?'section':'.workbench'),input=panel.querySelector('input'),before=input?.value;
  button.focus();button.click();const dialog=root.querySelector('dialog');assert(dialog?.open);assert(dialog.contains(panel));assert.equal(env.w.document.body.style.overflow,'hidden');
  assert.equal(input?.value,before);dialog.querySelector('header button').click();assert.equal(root.querySelector('dialog'),null);assert.equal(env.w.document.body.style.overflow,'');assert.equal(root.activeElement,button);
  button.click();el.remove();assert.equal(env.w.document.body.style.overflow,'');
 });
});
test('editing in an expanded workbench updates the result and reset releases the dialog',t=>{
 const env=browser(t),el=env.mount('real-cost'),root=el.shadowRoot;
 root.querySelector('[data-action=fullscreen]').click();env.input(el,'price',100);assert.equal(el.result.value,4);
 root.querySelector('[data-action=reset]').click();assert.equal(root.querySelector('dialog'),null);assert.equal(env.w.document.body.style.overflow,'');
});
