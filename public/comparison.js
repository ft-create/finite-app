/* A self-contained web component: pointer frames never rerender the app,
 * write profile state, or enter cloud sync. All measurement data stays local. */
(function () {
  'use strict';
  if (!window.customElements || customElements.get('finite-comparison')) return;
  const M = window.FiniteComparison;
  const F = window.FiniteFormat;
  // Resolve from the component script, including when embedded under /finite/.
  const assetRoot = new URL('.', document.currentScript?.src || document.baseURI);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const YEAR = 365.25 * 86400;
  const TIME = [
    ['second','One second',1],['minute','One minute',60],['hour','One hour',3600],
    ['day','One day',86400],['week','One week',604800],['year','One year',YEAR],
    ['decade','Ten years',10*YEAR],['eighty','80 years (reference)',80*YEAR],['century','One century',100*YEAR]
  ].map(([id,label,value]) => ({id,label,value,unit:'s',measure:'Duration; a year is 365.25 days.',source:{org:'FINITE',dataset:'Unit arithmetic; reference durations, not a lifespan prediction'}}));

  class FiniteComparisonElement extends HTMLElement {
    static get observedAttributes() { return ['human-height','reduced-motion']; }
    connectedCallback() {
      if (!M || !F) { this.textContent='Comparison is unavailable. The references below still work.'; return; }
      if (this.initialized) return;
      this.initialized=true;this.rotating=false;this.threeReady=false;
      if (!this.shadowRoot) this.attachShadow({mode:'open'});
      this.mode=this.getAttribute('mode') || 'scale';
      this.motion=matchMedia('(prefers-reduced-motion: reduce)');
      this.entries=this.getEntries();
      if (!this.entries.length) { this.shadowRoot.textContent='Reference data is unavailable.'; return; }
      const configs = {
        scale:{title:'From an atom to a galaxy.',intro:'Choose two things. Drag to move between their sizes.',a:'you',b:'hydrogen',presets:[['Human / atom','you','hydrogen'],['Human / galaxy','you','milkyway'],['Earth / Sun','earth','sun']]},
        money:{title:'A million is not almost a billion.',intro:'Two amounts on one ruler. Each tenfold zoom changes what fits.',a:'1e6',b:'1e9',presets:[['Million / billion','1e6','1e9'],['Billion / trillion','1e9','1e12'],['Dollar / million','1e0','1e6']]},
        time:{title:'A day inside a life',intro:'Two spans of time on one timeline. Zoom from a day to a life.',a:'day',b:'eighty',presets:[['Day / 80 years','day','eighty'],['Second / day','second','day'],['Week / year','week','year']]}
      };
      this.config=configs[this.mode] || configs.scale;
      this.a=this.find(this.config.a);this.b=this.find(this.config.b);
      this.lo=Math.log10(Math.min(...this.entries.map(e=>e.value)))-0.3;
      this.hi=Math.log10(Math.max(...this.entries.map(e=>e.value)))+0.4;
      this.exponent=M.clamp(M.fit(this.a,this.b),this.lo,this.hi);
      this.render();
      const expand=document.createElement('button');expand.type='button';expand.className='expand-panel';expand.textContent='Expand comparison';
      this.shadowRoot.querySelector('.explorer').prepend(expand);
      expand.addEventListener('click',async()=>{if(this.expanding||this.expandedPanel)return;this.expanding=true;this.stop();try{const {expandPanel}=await import(new URL('expand-view.mjs',assetRoot));if(this.isConnected)this.expandedPanel=expandPanel(this.shadowRoot.querySelector('.explorer'),{title:'The '+this.mode+' comparison',trigger:expand,onClose:()=>this.expandedPanel=null});}finally{this.expanding=false;}});
      this.bind();this.updatePair();this.draw();
    }
    disconnectedCallback() {
      this.expandedPanel?.close();
      this.stop();if(this.abort)this.abort.abort();
      // React may remove and reconnect a host; preserve the scene and rebind it.
      this.initialized=false;
    }
    get reducedMotion() { return this.getAttribute('reduced-motion')==='true'||!!this.motion?.matches; }
    attributeChangedCallback(name,old,value) {
      if(old===value)return;
      if(name==='reduced-motion'){if(this.ui&&this.isConnected){if(this.reducedMotion)this.stop();this.draw();}return;}
      if (!this.initialized || this.mode!=='scale' || !this.shadowRoot) return;
      const aId=this.a.id,bId=this.b.id;this.entries=this.getEntries();this.a=this.find(aId);this.b=this.find(bId);
      this.updatePair();this.draw();
    }
    getEntries() {
      if (this.mode==='time') return TIME;
      if (this.mode==='money') return (window.FiniteMoney?.rungs || []).map((e,i)=>({id:'1e'+i,label:F.money(e.value),value:e.value,unit:'USD',measure:'Amount in US dollars; length on the ruler represents amount, not banknote size.',source:{org:'FINITE',dataset:'Powers of ten; exact arithmetic'}}));
      const height=Number(this.getAttribute('human-height'));
      return (window.FiniteScaleRef?.entries || []).map(e=>({...e,label:e.id==='you' && !M.positive(height)?'Human (1.70 m reference)':e.label,value:e.id==='you' && M.positive(height)?height:e.metres,unit:'m',measure:e.id==='you'?(M.positive(height)?'Your provided height.':'Reference height: 1.70 m. Add yours under Your details.'):e.id==='proton'?'RMS charge radius, approximately 0.84 femtometres; this comparison uses radius, not diameter.':e.measure}));
    }
    find(id) { return this.entries.find(e=>e.id===id) || this.entries[0]; }
    format(value) {
      if(this.mode==='scale')return F.length(value).human;
      if(this.mode==='money')return F.money(value);
      for(const [unit,seconds] of [['years',YEAR],['days',86400],['hours',3600],['minutes',60]])if(value>=seconds){const n=F.number(value/seconds,{maximumFractionDigits:2});return n+' '+(n==='1'?unit.slice(0,-1):unit);}
      return F.number(value,{maximumFractionDigits:2})+(value===1?' second':' seconds');
    }
    render() {
      if(this.mode==='time'){this.renderTime();return;}
      const options=this.entries.map(e=>`<option value="${esc(e.id)}">${esc(e.label)}</option>`).join('');
      const shape=this.mode==='scale'?'<circle r="120" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>':'<rect x="-70" y="-120" width="140" height="240" rx="4" fill="currentColor" fill-opacity=".12" stroke="currentColor" vector-effect="non-scaling-stroke"/>';
      // Model size and the adjacent span share a 240-unit ruler. Guides stay flat.
      const object=(key,x,color)=>`<g transform="translate(${x},180)" style="color:${color}"><g id="shape-${key}" class="fallback-object">${shape}<image id="art-${key}" x="-110" y="-110" width="220" height="220"/></g><path id="span-${key}" class="span" stroke="${color}" fill="none"/><circle id="marker-${key}" r="4" class="marker" stroke="${color}" visibility="hidden"/></g>`;
      this.shadowRoot.innerHTML=`<link rel="stylesheet" href="${esc(new URL('comparison.css',assetRoot).href)}"><section class="explorer" aria-label="${esc(this.mode)} comparison explorer">
        <div class="intro"><div class="eyebrow">Finite / compare</div><h2>${esc(this.config.title)}</h2><p>${esc(this.config.intro)}</p>
        <div class="choices"><label><span class="a">A · First quantity</span><select id="first">${options}</select></label><label><span class="b">B · Second quantity</span><select id="second">${options}</select></label></div>
        <div class="presets">${this.config.presets.map((p,i)=>`<button type="button" data-preset="${i}">${esc(p[0])}</button>`).join('')}</div></div>
        <div class="readout"><div class="ratio" id="ratio"></div><div class="ratio-detail" id="ratio-detail"></div></div>
        <div class="stage" id="stage"><div class="stage-labels"><div><strong class="a" id="label-a"></strong><small id="status-a"></small></div><div><strong class="b" id="label-b"></strong><small id="status-b"></small></div></div>
        <div class="scene-viewport" id="scene-viewport">${this.mode==='scale'?`<finite-3d id="three" interactive="false" reduced-motion="true" tabindex="-1" aria-label="3D references. In Rotate mode, drag or use the arrow keys; Home resets."></finite-3d>`:''}<svg viewBox="0 0 900 360" aria-hidden="true"><defs><pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" class="grid"/></pattern><clipPath id="viewport"><rect width="900" height="360"/></clipPath></defs><g clip-path="url(#viewport)"><rect width="900" height="360" fill="url(#grid)"/><path d="M0 180H900" class="axis" opacity=".3"/>${object('a',265,'#8E8F8A')}${object('b',635,'#111111')}</g><path d="M844 60h12m-6 0v240m-6 0h12" class="axis" fill="none"/><text x="850" y="40" text-anchor="middle" font-size="12" fill="#2A2B28">Ruler</text></svg></div>
        <div class="stage-note"><span id="gesture-help">Drag left to zoom in, right to zoom out</span><span id="camera-note"></span></div></div>
        <div class="view-controls" ${this.mode==='money'?'hidden':''}><button type="button" id="rotate" aria-pressed="false" disabled>Rotate objects</button><button type="button" id="reset-rotation" hidden>Reset rotation</button><p id="three-status" role="status">Reference drawing shown while 3D loads.</p></div><div class="controls"><label class="zoom-label" for="zoom">Zoom / ruler span <output id="span-value"></output></label><input class="zoom" id="zoom" type="range" min="${this.lo}" max="${this.hi}" step="0.01" value="${this.exponent}"><div class="ends"><span>Smaller scale</span><span>Larger scale</span></div><div class="actions"><button type="button" id="focus-a">Focus A</button><button type="button" id="fit">Fit both</button><button type="button" id="focus-b">Focus B</button><button class="journey" type="button" id="journey">Travel A → B</button></div></div>
        <div class="details"><p>Both spans share one scale. A dashed marker is smaller than a pixel. Models show what is measured, not its exact shape.</p><details><summary>Measurements and sources</summary><div class="source-list" id="sources"></div></details></div><div class="sr-only" id="announcement" role="status" aria-live="polite"></div>
      </section>`;
      this.ui={};this.shadowRoot.querySelectorAll('[id]').forEach(e=>this.ui[e.id]=e);
    }
    renderTime() {
      const options=this.entries.map(e=>`<option value="${esc(e.id)}">${esc(e.label)}</option>`).join('');
      this.shadowRoot.innerHTML=`<link rel="stylesheet" href="${esc(new URL('comparison.css',assetRoot).href)}"><section class="explorer time-comparison" aria-label="time comparison explorer">
      <div class="intro"><div class="eyebrow">Finite / time in perspective</div><h2>${esc(this.config.title)}</h2><p>${esc(this.config.intro)}</p>
      <div class="choices"><label><span class="a">First duration</span><select id="first">${options}</select></label><label><span class="b">Second duration</span><select id="second">${options}</select></label></div>
      <div class="presets">${this.config.presets.map((p,i)=>`<button type="button" data-preset="${i}">${esc(p[0])}</button>`).join('')}</div></div>
      <div class="readout"><div class="ratio" id="ratio"></div><div class="ratio-detail" id="ratio-detail"></div></div>
      <div class="stage" id="stage"><div class="time-window" id="camera-note"></div><div class="scene-viewport" id="scene-viewport"><div id="time-plot" class="flat-time-plot"><div id="time-fallback"></div></div></div>
      <div class="stage-labels"><div><strong class="a" id="label-a"></strong><small id="status-a"></small></div><div><strong class="b" id="label-b"></strong><small id="status-b"></small></div></div><div class="stage-note"><span id="gesture-help">Drag to change the time shown, or use the slider below.</span></div></div>
      <div class="view-controls" hidden><button id="rotate" disabled>Rotate objects</button><button id="reset-rotation" hidden>Reset rotation</button><p id="three-status"></p></div>
      <div class="controls"><label class="zoom-label" for="zoom">Time shown from the start <output id="span-value"></output></label><input class="zoom" id="zoom" type="range" min="${this.lo}" max="${this.hi}" step=".01" value="${this.exponent}"><div class="ends"><span>Look closer</span><span>See more time</span></div><div class="actions"><button type="button" id="focus-a"></button><button type="button" id="fit">Show both durations</button><button type="button" id="focus-b"></button><button class="journey" type="button" id="journey">Zoom from shorter to longer</button></div></div>
      <div class="details"><p>Both bars start together, on one scale. An arrow means it runs on. 80 years is a reference, not a prediction.</p><details><summary>Measurements and sources</summary><div class="source-list" id="sources"></div></details></div><div class="sr-only" id="announcement" role="status" aria-live="polite"></div></section>`;
      this.ui={};this.shadowRoot.querySelectorAll('[id]').forEach(e=>this.ui[e.id]=e);
    }
    get travelLabel(){return this.mode==='time'?'Zoom from shorter to longer':'Travel A → B';}
    drawTime() {
      const span=Math.pow(10,this.exponent),pixels=this.ui['time-fallback'].clientWidth||900;
      const rows=[this.a,this.b].map((entry,i)=>({label:(i?'B':'A')+' · '+entry.label,seconds:entry.value}));
      const marks=rows.map((row,i)=>{
        const ratio=row.seconds/span,subpixel=ratio*pixels<1,key=i?'b':'a',color=i?'#111111':'#111111';
        const status=this.format(row.seconds)+(subpixel?' · shorter than one pixel here':ratio>1?' · continues beyond this view':' · fully visible');
        this.ui['status-'+key].textContent=status;
        return `<div class="duration-row"><div class="duration-name" style="color:${color}">${esc(row.label)}</div><div class="duration-track" aria-label="${esc(status)}"><span class="${subpixel?'duration-locator':'duration-bar'}" style="width:${Math.min(1,ratio)*100}%;background:${color}"></span>${ratio>1?`<span class="duration-overflow" style="color:${color}">→</span>`:''}</div></div>`;
      });
      this.ui['time-fallback'].innerHTML=marks.join('')+`<div class="duration-axis"><span>Start · 0</span><span>${esc(this.format(span/2))}</span><span>${esc(this.format(span))}</span></div>`;
      this.ui.zoom.value=String(this.exponent);this.ui['span-value'].textContent=this.format(span);
      this.ui.zoom.setAttribute('aria-valuetext',this.format(span)+' shown from the same starting point');
      this.ui['camera-note'].textContent='This view shows '+this.format(span)+' from the same starting point.';
    }
    bind() {
      this.abort=new AbortController();const signal=this.abort.signal;
      const on=(el,event,fn)=>el.addEventListener(event,fn,{signal});
      on(this.ui.first,'change',()=>this.choose(this.ui.first.value,this.b.id));
      on(this.ui.second,'change',()=>this.choose(this.a.id,this.ui.second.value));
      this.shadowRoot.querySelectorAll('[data-preset]').forEach(b=>on(b,'click',()=>{const p=this.config.presets[Number(b.dataset.preset)];this.choose(p[1],p[2]);}));
      on(this.ui.zoom,'input',()=>{this.stop();this.exponent=Number(this.ui.zoom.value);this.schedule();});
      on(this.ui.zoom,'change',()=>this.announce());
      on(this.ui['focus-a'],'click',()=>this.animate(Math.log10(this.a.value)+Math.log10(1.25)));
      on(this.ui['focus-b'],'click',()=>this.animate(Math.log10(this.b.value)+Math.log10(1.25)));
      on(this.ui.fit,'click',()=>this.animate(M.fit(this.a,this.b)));
      on(this.ui.journey,'click',()=>{
        if(this.traveling){this.stop();return;}
        const start=this.mode==='time'?Math.min(this.a.value,this.b.value):this.a.value,end=this.mode==='time'?Math.max(this.a.value,this.b.value):this.b.value;
        this.exponent=M.clamp(Math.log10(start)+Math.log10(1.25),this.lo,this.hi);this.draw();
        this.animate(Math.log10(end)+Math.log10(1.25),5000,true);
      });
      on(this.ui.stage,'pointerdown',e=>{if(this.rotating || e.button!==0 || !e.isPrimary)return;this.stop();this.drag={id:e.pointerId,x:e.clientX,start:this.exponent};this.ui.stage.setPointerCapture(e.pointerId);this.ui.stage.classList.add('dragging');});
      on(this.ui.stage,'pointermove',e=>{if(!this.drag || e.pointerId!==this.drag.id)return;this.exponent=M.camera(this.drag.start,e.clientX-this.drag.x,this.lo,this.hi);this.schedule();});
      const end=()=>{this.drag=null;this.ui.stage.classList.remove('dragging');this.announce();};
      on(this.ui.stage,'pointerup',end);on(this.ui.stage,'pointercancel',end);on(this.ui.stage,'lostpointercapture',end);
      if(this.ui.three){
      on(this.ui.three,'finite-3d-ready',()=>this.setThreeReady(true));
      on(this.ui.three,'finite-3d-unavailable',()=>this.setThreeReady(false));
      on(this.ui.rotate,'click',()=>this.setRotation(!this.rotating));
      on(this.ui['reset-rotation'],'click',()=>{this.ui.three.reset?.();this.draw();});
      if(this.ui.three.dataset.ready==='true')this.setThreeReady(true);
      else if(this.ui.three.dataset.unavailable==='true')this.setThreeReady(false);
      }
      on(this.motion,'change',()=>{this.stop();this.draw();});
      on(document,'visibilitychange',()=>{if(document.hidden)this.stop();});
      if(window.ResizeObserver){this.resizeObserver=new ResizeObserver(()=>this.schedule());this.resizeObserver.observe(this.ui.stage);signal.addEventListener('abort',()=>this.resizeObserver.disconnect(),{once:true});}
    }
    setThreeReady(ready) {
      this.threeReady=ready;this.ui['scene-viewport'].classList.toggle('three-ready',ready);this.ui.rotate.disabled=!ready;
      this.ui['three-status'].textContent=ready?'3D objects · measurement guides stay fixed':'3D is unavailable on this device. Reference drawings and measurements remain available.';
      if(this.mode==='time')this.ui.rotate.disabled=true;
      if(!ready&&this.rotating)this.setRotation(false);
    }
    setRotation(enabled) {
      if(this.mode==='time')return;
      this.stop();this.drag=null;this.rotating=!!enabled&&this.threeReady;this.ui.stage.classList.remove('dragging');this.ui.stage.classList.toggle('rotating',this.rotating);
      this.ui.rotate.setAttribute('aria-pressed',String(this.rotating));this.ui['reset-rotation'].hidden=!this.rotating;this.ui.three.setAttribute('interactive',String(this.rotating));this.ui.three.tabIndex=this.rotating?0:-1;
      this.ui['gesture-help'].textContent=this.rotating?'Drag or use the arrow keys to turn · Home resets':'Drag left to zoom in, right to zoom out';
      this.draw();if(this.rotating)(this.ui.three.shadowRoot?.querySelector('canvas')||this.ui.three).focus({preventScroll:true});
    }
    choose(a,b) {this.stop();this.a=this.find(a);this.b=this.find(b);this.updatePair();this.animate(M.fit(this.a,this.b));}
    updatePair() {
      this.ui.first.value=this.a.id;this.ui.second.value=this.b.id;
      const {ratio,orders}=M.compare(this.a,this.b);
      const factor=F.human(ratio>1?ratio:1/ratio,{sig:3});
      this.ui.ratio.textContent=(ratio>1?'B':'A')+' = '+factor+' × '+(ratio>1?'A':'B');
      if(ratio===1)this.ui.ratio.textContent='A and B measure the same amount';
      this.ui['ratio-detail'].textContent=this.b.label+' / '+this.a.label+' · '+Math.abs(orders).toFixed(2)+' orders of magnitude apart';
      if(this.mode==='time'){
        const small=this.a.value<=this.b.value?this.a:this.b,large=small===this.a?this.b:this.a,factor=large.value/small.value;
        const units={second:'seconds',minute:'minutes',hour:'hours',day:'days',week:'weeks',year:'years',decade:'ten-year spans',eighty:'80-year spans',century:'centuries'};
        const count=F.number(factor,{maximumFractionDigits:2});
        this.ui.ratio.textContent=factor===1?'Both choices cover the same amount of time.':large.label.replace(' (reference)','')+' = '+(Number.isInteger(factor)?'':'about ')+count+' '+units[small.id]+'.';
        this.ui['ratio-detail'].textContent='Both bars start together. Zoom changes how much time fits in the view.';
        this.ui['focus-a'].textContent='Focus on '+this.a.label.toLowerCase();this.ui['focus-b'].textContent='Focus on '+this.b.label.toLowerCase();
      }
      [['a',this.a],['b',this.b]].forEach(([key,e])=>{
        this.ui['label-'+key].textContent=key.toUpperCase()+' · '+e.label;
        const image=this.ui['art-'+key];
        if(!image)return;
        if(this.mode==='scale')image.setAttribute('href',new URL('art/scale/'+e.id+'.svg',assetRoot).href);
        else image.removeAttribute('href');
      });
      this.ui.sources.innerHTML=[this.a,this.b].map((e,i)=>`<div><strong>${i?'B':'A'} · ${esc(e.label)} · ${esc(this.format(e.value))}</strong><p>${esc(e.measure)}</p>${e.note?'<p>'+esc(e.note)+'</p>':''}<p>${esc(e.source.org)} · ${esc(e.source.dataset)}</p>${/^https:\/\//.test(e.source.url||'')?'<a target="_blank" rel="noopener noreferrer" href="'+esc(e.source.url)+'">Open source ↗</a>':''}</div>`).join('');
      this.shadowRoot.querySelectorAll('[data-preset]').forEach(b=>{const p=this.config.presets[Number(b.dataset.preset)];b.setAttribute('aria-pressed',String(this.a.id===p[1]&&this.b.id===p[2]));});
    }
    schedule() {if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.draw();});}
    draw() {
      if(!this.isConnected)return;
      if(this.mode==='time'){this.drawTime();return;}
      const svg=this.ui.stage.querySelector('svg');const screenScale=Math.min(svg.clientWidth/900,svg.clientHeight/360)||1;const items=[];
      [['a',this.a],['b',this.b]].forEach(([key,e])=>{
        const p=M.project(e.value,this.exponent,240);const below=p.pixels*screenScale<1;
        const h=Math.min(p.pixels,720);const shape=this.ui['shape-'+key];
        shape.setAttribute('transform','scale('+Math.min(p.pixels/240,4)+')');
        shape.setAttribute('visibility',below||p.pixels>720?'hidden':'visible');
        if(!below&&p.pixels>=1&&p.pixels<=720)items.push({id:this.mode==='scale'?e.id:this.mode==='money'?'money':'hourglass',size:p.pixels,x:key==='a'?-185:185,y:0});
        this.ui['span-'+key].setAttribute('d',below?'':`M-130 ${-h/2}h-10m5 0v${h}m-5 0h10`);
        this.ui['marker-'+key].setAttribute('visibility',below?'visible':'hidden');
        this.ui['status-'+key].textContent=below?'Below one screen pixel':p.pixels>360?'Extends beyond this view':this.format(e.value);
      });
      if(this.ui.three){this.ui.three.setAttribute('reduced-motion',String(this.reducedMotion));
      this.ui.three.sceneData={type:'objects',items,frame:{width:900,height:360},interactive:this.rotating};}
      this.ui.zoom.value=String(this.exponent);
      const span=this.format(Math.pow(10,this.exponent));
      this.ui['span-value'].textContent=span;
      this.ui.zoom.setAttribute('aria-valuetext','Ruler span '+span);
      this.ui['camera-note'].textContent='Ruler: '+span;
    }
    animate(target,duration=450,journey=false) {
      this.stop();target=M.clamp(target,this.lo,this.hi);
      if(this.reducedMotion){this.exponent=target;this.draw();this.announce();return;}
      const start=this.exponent,at=performance.now();this.traveling=journey;this.ui.journey.textContent=journey?(this.mode==='time'?'Pause zoom':'Pause journey'):this.travelLabel;
      const tick=now=>{const t=M.clamp((now-at)/duration,0,1);const ease=t*t*(3-2*t);this.exponent=start+(target-start)*ease;this.draw();if(t<1&&this.isConnected)this.animation=requestAnimationFrame(tick);else{this.animation=0;this.traveling=false;this.ui.journey.textContent=this.travelLabel;this.announce();}};
      this.animation=requestAnimationFrame(tick);
    }
    announce(){if(this.ui)this.ui.announcement.textContent=this.ui.ratio.textContent+'. '+this.ui['camera-note'].textContent;}
    stop(){cancelAnimationFrame(this.animation);cancelAnimationFrame(this.frame);this.animation=0;this.frame=0;this.traveling=false;if(this.ui)this.ui.journey.textContent=this.travelLabel;}
  }
  customElements.define('finite-comparison',FiniteComparisonElement);
})();
