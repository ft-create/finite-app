// three.js is about 1 MB. The element is defined at once, but three.js and
// the scene builders load only when a 3D view first comes on screen, so a
// page without one (This week, Log) never fetches them (startup audit I1).
// test/page-weight.test.cjs holds this.
let THREE = null, createObject, createChartScene, createLegacyScene, loading = null;
const waiting = new Set();
export function loadEngine() {
  if (!loading) loading = Promise.all([
    import('../vendor/three/three.module.js'), import('./objects.mjs'), import('./chart-scenes.mjs'), import('./legacy-scenes.mjs')
  ]).then(([three, objects, charts, legacy]) => {
    THREE = three; createObject = objects.createObject; createChartScene = charts.createChartScene; createLegacyScene = legacy.createLegacyScene;
    const views = [...waiting]; waiting.clear(); views.forEach(request);
  }, error => {
    const views = [...waiting]; waiting.clear(); views.forEach(view => view.fail(error));
    throw error;
  });
  return loading;
}

// A single WebGL context serves every visible model. Each component receives a
// copy of its rendered frame, avoiding the browser's limit on WebGL contexts.
const pending = new Set();
let engine, unavailable = false, frame = 0;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const theme = {purple: 0x8E8F8A, cyan: 0x111111, ink: 0x111111};
// Labels are always ink on plaster so they stay legible. A series colour that
// is not already a text tone shows as a swatch on the label's left edge.
const TEXT_TONES = new Set(['#111111','#1D1E1C','#2A2B28','#3B3C39','#44453F']);

function renderer() {
  if (unavailable) throw new Error('3D graphics are unavailable');
  if (!engine) {
    try {
      const canvas = document.createElement('canvas');
      if (!canvas.getContext('webgl2', {alpha: true, antialias: true, preserveDrawingBuffer: true})) throw new Error('WebGL2 unavailable');
      engine = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power'});
      engine.setPixelRatio(1);
      engine.outputColorSpace = THREE.SRGBColorSpace;
      engine.toneMapping = THREE.ACESFilmicToneMapping;
      engine.toneMappingExposure = 1.15;
      engine.setClearColor(0xBDBEB9, 0);
      const room = new THREE.Scene();
      room.background = new THREE.Color(0xC7C8C3);
      const panels = [[-4, 5, 4, 0xffffff, 5], [5, 3, 0, 0x111111, 3], [0, -3, -5, 0x8e8f8a, 2]];
      for (const [x,y,z,color,power] of panels) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 7), new THREE.MeshBasicMaterial({color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide}));
        p.position.set(x,y,z); p.lookAt(0,0,0); room.add(p);
      }
      const pmrem = new THREE.PMREMGenerator(engine);
      engine.finiteEnvironment = pmrem.fromScene(room, .12).texture;
      pmrem.dispose(); disposeGroup(room);
      canvas.addEventListener('webglcontextlost', ev => {
        ev.preventDefault(); unavailable = true;
        document.dispatchEvent(new CustomEvent('finite-3d-context-lost'));
      });
    } catch (error) { unavailable = true; throw error; }
  }
  return engine;
}

function request(view) {
  if (!view.isConnected || (!view.visible && !view.expanded) || document.hidden) return;
  if (!THREE) { waiting.add(view); loadEngine().catch(() => {}); return; }
  pending.add(view);
  if (!frame) frame = requestAnimationFrame(flush);
}
function flush(timestamp) {
  frame = 0;
  // Geometry is built lazily, and a small batch prevents a library full of
  // thumbnails from monopolizing one frame on a phone.
  const batch = [...pending].slice(0, 4);
  for (const view of batch) { pending.delete(view); view.paint(timestamp); }
  if (pending.size && !frame) frame = requestAnimationFrame(flush);
}
export function disposeGroup(group) {
  if (!group) return;
  const geometries = new Set(), materials = new Set(), textures = new Set();
  group.traverse?.(node => {
    if (node.geometry) geometries.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : node.material ? [node.material] : []) {
      materials.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach(x => x.dispose()); materials.forEach(x => x.dispose()); geometries.forEach(x => x.dispose());
}
function lighting(scene) {
  scene.add(new THREE.HemisphereLight(0xdce9ff, 0xc7c8c3, 2.2));
  for (const [x,y,z,color,power] of [[4,6,8,0xfff7ed,3.5],[-5,2,1,theme.cyan,2.2],[3,1,-5,theme.purple,3]]) {
    const light = new THREE.DirectionalLight(color, power); light.position.set(x,y,z); scene.add(light);
  }
}

export class Finite3D extends HTMLElement {
  static get observedAttributes() { return ['kind','object','progress','scene','reduced-motion','interactive','compact']; }
  constructor() {
    super(); this.attachShadow({mode:'open'});
    this.visible = false; this.yaw = -.25; this.pitch = .12; this.zoom = 1; this.dirty = true; this.signature = '';
    this.shadowRoot.innerHTML = `<style>
      :host{display:block;position:relative;min-width:0;--scene-height:360px;color:#2A2B28;font:400 12px/1.55 'Hanken Grotesk',system-ui,sans-serif;isolation:isolate}
      *{box-sizing:border-box}[hidden]{display:none!important}.scene{position:relative;width:100%;height:var(--scene-height);min-height:100px;overflow:hidden;border-radius:18px;background:radial-gradient(ellipse at 50% 55%,rgba(17,17,17,.065),transparent 70%)}
      canvas{display:block;width:100%;height:100%;outline:none;touch-action:pan-y;cursor:grab}canvas:active{cursor:grabbing}canvas:focus-visible{outline:2px solid #111111;outline-offset:-3px;border-radius:18px}.labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}.label{position:absolute;transform:translate(-50%,-50%);padding:2px 5px;background:rgba(228,228,224,.9);border-radius:4px;border-left:3px solid transparent;font-size:11px;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis;color:#1D1E1C;font-variant-numeric:tabular-nums}
      .toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 3px 0;flex-wrap:wrap}.hint{font-size:11px;color:#3B3C39}.buttons{display:flex;gap:6px}button{background:#E4E4E0;border:1px solid #74756F;color:#111111;font:inherit;border-radius:999px;min-height:36px;padding:7px 12px;cursor:pointer}button:hover{background:#D1D2CD;border-color:#111111}button:focus-visible{outline:2px solid #111111;outline-offset:3px}.note{font-size:11px;color:#3B3C39;margin:8px 0 0;line-height:1.7}.fallback{position:absolute;inset:0;display:grid;place-items:center}.fallback ::slotted(*){max-width:100%;max-height:100%}.status{position:absolute;left:16px;bottom:14px;font-size:10px;letter-spacing:.08em;color:#3B3C39;max-width:calc(100% - 32px)}
      :host([data-ready=true]) .fallback,:host([data-ready=true]) .status{display:none}:host([data-unavailable=true]) canvas,:host([data-unavailable=true]) .labels,:host([data-unavailable=true]) .toolbar{display:none}:host([data-unavailable=true]) .scene{min-height:140px}:host([compact]) .toolbar,:host([compact]) .note,:host([compact]) .status,:host([interactive=false]) .toolbar{display:none}:host([compact]) .scene{background:none;border-radius:0;min-height:0}:host([data-panel-expanded]) [data-action=expand]{display:none}:host([compact]) .labels{display:none}:host([compact]) canvas{pointer-events:none}:host([interactive=false]) canvas{cursor:inherit;pointer-events:none}
      @media(max-width:600px){:host{--scene-height:320px}.hint{font-size:10px}.label{font-size:10px}button{min-height:40px;padding:8px 11px}.note{font-size:11px}}
      .expanded-view{width:min(1440px,96vw);max-width:96vw;height:94dvh;max-height:94dvh;margin:auto;padding:20px;border:1px solid #74756F;border-radius:22px;background:#BDBEB9;color:#111111;overflow:auto;overscroll-behavior:contain}.expanded-view::backdrop{background:rgba(3,5,9,.85);backdrop-filter:blur(9px)}.expanded-heading{position:sticky;top:-20px;z-index:5;background:#BDBEB9;padding:10px 0;display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:16px}.expanded-heading h2{font:400 18px/1.4 'Hanken Grotesk',system-ui,sans-serif;margin:0}.expanded-view .scene{height:calc(94dvh - 210px);min-height:220px}.expanded-view .note{font-size:12px;max-width:90ch}.expanded-view button{min-height:44px}.buttons{flex-wrap:wrap}.expanded-view .view-content{max-width:none}
      @media(max-width:600px){.expanded-view{padding:14px;width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0}.expanded-view .scene{height:calc(100dvh - 270px)}.expanded-heading h2{font-size:15px}}
      @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
    </style><div class="view-content"><div class="scene"><canvas tabindex="0" role="img" aria-label="3D model. Drag or use the arrow keys to turn. Plus and minus zoom. Home resets."></canvas><div class="labels" aria-hidden="true"></div><div class="fallback"><slot></slot></div><span class="status" role="status">Loading 3D…</span></div><div class="toolbar"><span class="hint">Drag to turn · Pinch to zoom</span><div class="buttons"><button type="button" data-action="expand" aria-expanded="false">Expand</button><button type="button" data-action="zoom-in" aria-label="Zoom in">+</button><button type="button" data-action="zoom-out" aria-label="Zoom out">−</button><button type="button" data-action="fit-values" hidden>Fit values</button><button type="button" data-action="front">Front</button><button type="button" data-action="reset">Reset</button></div></div><p class="scale-status note" role="status" hidden></p><p class="note" data-note hidden></p></div><dialog class="expanded-view" aria-label="Full view"><header class="expanded-heading"><h2>Full view</h2><button type="button" data-action="close">Close view</button></header></dialog>`;
    this.canvas = this.shadowRoot.querySelector('canvas'); this.labelLayer = this.shadowRoot.querySelector('.labels');
  }
  connectedCallback() {
    this.upgradeProperty('sceneData');
    this.abort?.abort(); this.abort = new AbortController(); const {signal} = this.abort;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.addEventListener('finite-3d-context-lost', () => this.fail(), {signal});
    document.addEventListener('finite-3d-context-lost', () => this.fail(), {signal});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) request(this); }, {signal});
    this.motion.addEventListener('change', () => { this.drag = null; request(this); }, {signal});
    this.shadowRoot.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.action === 'expand') { this.expand(); return; }
      if (b.dataset.action === 'close') { this.closeExpanded(); return; }
      if (b.dataset.action === 'zoom-in') { this.zoom=clamp(this.zoom*1.3,.25,8); request(this); return; }
      if (b.dataset.action === 'zoom-out') { this.zoom=clamp(this.zoom/1.3,.25,8); request(this); return; }
      if (b.dataset.action === 'fit-values') { this.referenceMeasurement=null;this.signature='';this.dirty=true;this.reset();request(this);return; }
      if (b.dataset.action === 'front') { this.yaw = 0; this.pitch = 0; this.zoom = 1; }
      else this.reset();
      request(this);
    }, {signal}));
    this.shadowRoot.querySelector('dialog').addEventListener('close',()=>this.restoreExpanded(),{signal});
    this.bindPointer(signal);
    this.resize = new ResizeObserver(() => request(this)); this.resize.observe(this); this.resize.observe(this.shadowRoot.querySelector('.scene'));
    this.visibility = new IntersectionObserver(entries => {
      for (const entry of entries) { this.visible = entry.isIntersecting; if (this.visible) request(this); else pending.delete(this); }
    }, {rootMargin:'120px'}); this.visibility.observe(this);
    this.dataset.ready = 'false';
  }
  disconnectedCallback() {
    this.closeExpanded(); this.abort?.abort(); this.resize?.disconnect(); this.visibility?.disconnect(); pending.delete(this); waiting.delete(this);
    this.cameraTravel=null;disposeGroup(this.content); this.content = null; this.scene = null; this.signature = ''; this.dirty = true; this.visible = false;
  }
  expand() {
    if(this.expanded || this.hasAttribute('compact') || this._spec?.type==='objects')return;
    const dialog=this.shadowRoot.querySelector('dialog'), content=this.shadowRoot.querySelector('.view-content');
    if(typeof dialog.showModal!=='function')return;
    this.returnFocus=this.shadowRoot.activeElement || this.shadowRoot.querySelector('[data-action=expand]');
    this.savedOverflow=document.body.style.overflow;
    dialog.querySelector('h2').textContent=this.getAttribute('aria-label') || 'Full view';
    dialog.append(content); this.expanded=true; document.body.style.overflow='hidden';
    this.shadowRoot.querySelector('[data-action=expand]').hidden=true;
    try{dialog.showModal();}catch{this.restoreExpanded();return;}
    request(this);
  }
  closeExpanded(){const dialog=this.shadowRoot.querySelector('dialog');if(dialog?.open)dialog.close();this.restoreExpanded();}
  restoreExpanded(){
    if(!this.expanded)return;
    this.expanded=false;const dialog=this.shadowRoot.querySelector('dialog'),content=dialog.querySelector('.view-content');
    if(content)this.shadowRoot.insertBefore(content,dialog);
    document.body.style.overflow=this.savedOverflow||'';
    this.shadowRoot.querySelector('[data-action=expand]').hidden=false;
    if(this.isConnected)this.returnFocus?.focus({preventScroll:true});
    request(this);
  }
  upgradeProperty(name) { if (Object.prototype.hasOwnProperty.call(this,name)) { const value = this[name]; delete this[name]; this[name] = value; } }
  attributeChangedCallback(name, old, value) {
    if (old === value) return;
    if (name === 'interactive') this.updateInteractivity();
    else if (name === 'reduced-motion') {this.drag = null;if(this.reduced)this.cameraTravel=null;}
    else this.dirty = true;
    request(this);
  }
  get sceneData() { return this._data; }
  set sceneData(data) { this._data = data; this.dirty = true; this.updateInteractivity(); request(this); }
  get interactive() { return !this.hasAttribute('compact') && this.getAttribute('interactive') !== 'false' && this._data?.interactive !== false; }
  get reduced() { return this.getAttribute('reduced-motion') === 'true' || this.motion?.matches; }
  updateInteractivity() { if (!this.canvas) return; this.canvas.tabIndex = this.interactive ? 0 : -1; this.shadowRoot.querySelector('.toolbar').hidden = !this.interactive || this._data?.type === 'objects'; this.canvas.style.pointerEvents = this.interactive ? 'auto' : 'none'; this.canvas.style.touchAction=this.interactive?'none':'pan-y'; }
  reset() { const chart=['chart','legacy'].includes(this._spec?.type); this.yaw = chart ? -.36 : -.25; this.pitch = chart ? .32 : .12; this.zoom = 1; }
  bindPointer(signal) {
    const pointers = new Map();
    this.canvas.addEventListener('pointerdown', ev => {
      if (!this.interactive || ev.button !== 0) return;
      ev.stopPropagation(); this.canvas.setPointerCapture(ev.pointerId); pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
      this.drag = {x:ev.clientX,y:ev.clientY,yaw:this.yaw,pitch:this.pitch};
      if (pointers.size === 2) { const [a,b] = [...pointers.values()]; this.pinch = {distance:Math.hypot(a.x-b.x,a.y-b.y),zoom:this.zoom}; }
    }, {signal});
    this.canvas.addEventListener('pointermove', ev => {
      if (!pointers.has(ev.pointerId) || !this.interactive) return;
      ev.stopPropagation(); pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
      if (pointers.size === 2 && this.pinch && this._spec?.type !== 'objects') { const [a,b] = [...pointers.values()]; this.zoom = clamp(this.pinch.zoom * Math.hypot(a.x-b.x,a.y-b.y) / Math.max(1,this.pinch.distance), .25, 8); }
      else if (this.drag) { this.yaw = this.drag.yaw + (ev.clientX-this.drag.x)*.008; this.pitch = clamp(this.drag.pitch + (ev.clientY-this.drag.y)*.006,-1.15,1.15); }
      request(this);
    }, {signal});
    const end = ev => { if(ev.type==='pointerup'&&this.drag&&Math.hypot(ev.clientX-this.drag.x,ev.clientY-this.drag.y)<5)this.pick(ev); pointers.delete(ev.pointerId); this.drag = null; this.pinch = null; };
    for (const event of ['pointerup','pointercancel','lostpointercapture']) this.canvas.addEventListener(event,end,{signal});
    this.canvas.addEventListener('keydown', ev => {
      if (!this.interactive) return;
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','=','-'].includes(ev.key)) return;
      ev.preventDefault(); ev.stopPropagation();
      if (ev.key === 'Home') this.reset();
      else if (ev.key === '+' || ev.key === '=') { if(this._spec?.type !== 'objects') this.zoom = clamp(this.zoom*1.15,.25,8); }
      else if (ev.key === '-') { if(this._spec?.type !== 'objects') this.zoom = clamp(this.zoom/1.15,.25,8); }
      else if (ev.key === 'ArrowLeft') this.yaw -= .13;
      else if (ev.key === 'ArrowRight') this.yaw += .13;
      else this.pitch = clamp(this.pitch+(ev.key === 'ArrowUp'?-.13:.13),-1.15,1.15);
      request(this);
    }, {signal});
  }
  readSpec() {
    if (this._data) return this._data;
    if (this.hasAttribute('scene')) { try { return JSON.parse(this.getAttribute('scene')); } catch {} }
    return {type:'object', id:this.getAttribute('object') || this.getAttribute('kind') || 'hourglass', progress:finite(this.getAttribute('progress'),.42)};
  }
  build() {
    const spec = this.readSpec(), firstView = !this._spec;
    const previousSpec=this._spec, previousFrame=this.displayFrame || this.sceneFrame; this._spec = spec; if(firstView) this.reset();
    const key = spec.type === 'objects' ? JSON.stringify(['objects', spec.items.map(x => [x.id,x.progress,x.quality])]) : JSON.stringify(spec);
    if (key !== this.signature || !this.content) {
      disposeGroup(this.content);
      this.scene = new THREE.Scene(); lighting(this.scene);
      this.pivot = new THREE.Group(); this.scene.add(this.pivot); this.labelSpecs = [];
      this.sceneFrame = spec.frame || {width:2,height:1.5};
      if(spec.type!=='chart'){this.shadowRoot.querySelector('[data-action=fit-values]').hidden=true;this.shadowRoot.querySelector('.scale-status').hidden=true;this.referenceMeasurement=null;this.referenceKey=null;}
      if (spec.type === 'chart') {
        const refKey=spec.result?.id || spec.result?.kind; if(this.referenceKey!==refKey){this.referenceMeasurement=null;this.referenceKey=refKey;}
        const chart = createChartScene(spec.result,{reference:this.referenceMeasurement});
        const held=['linear-length','linear-xy','shared-linear-length','sphere-volume','linear-orbit-position'].includes(chart.group.userData.measurement?.encoding);
        if(held&&!this.referenceMeasurement)this.referenceMeasurement=chart.group.userData.measurement;
        this.shadowRoot.querySelector('[data-action=fit-values]').hidden=!held;
        const scaleStatus=this.shadowRoot.querySelector('.scale-status');scaleStatus.hidden=!held;scaleStatus.textContent=chart.needsFit?'Part of it runs past the edge. Choose Fit values.':'The ruler holds still as you change inputs.'; this.content = chart.group; this.labelSpecs = chart.labels || []; this.sceneFrame = chart.frame || {width:10,height:6}; this.note = chart.note || '';
      } else if (spec.type === 'legacy') {
        const chart = createLegacyScene(spec); this.content = chart.group; this.labelSpecs = chart.labels || []; this.sceneFrame = chart.frame || {width:10,height:6}; this.note = chart.note || '';
      } else if (spec.type === 'objects') {
        this.content = new THREE.Group();
        this.objectNodes = spec.items.map(item => { const object = createObject(item.id,item); this.content.add(object); return object; }); this.note = '';
      } else {
        this.content = createObject(spec.id,{progress:spec.progress}); this.sceneFrame = {width:1.65,height:1.35}; this.note = this.hasAttribute('compact') ? '' : this.content.userData.note || this.content.userData.scientificNote || '';
      }
      this.pivot.add(this.content); this.signature = key;
      this.labelLayer.replaceChildren(...this.labelSpecs.map(item => { const el = document.createElement('span'); el.className='label'; el.textContent=item.text; if(item.color && !TEXT_TONES.has(String(item.color).toUpperCase())) el.style.borderLeftColor=item.color; return el; }));
      const note = this.shadowRoot.querySelector('[data-note]'); note.textContent=this.note; note.hidden=!this.note;
      if(spec.kind==='money-blocks' && previousSpec?.kind==='money-blocks' && previousSpec.index!==spec.index && previousFrame && !this.reduced)this.cameraTravel={from:{...previousFrame},to:{...this.sceneFrame},start:null};
      else if(spec.kind!=='money-blocks')this.cameraTravel=null;
      this.camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,10000); this.camera.position.set(0,0,2000); this.camera.lookAt(0,0,0);
    }
    if (spec.type === 'objects') {
      spec.items.forEach((item,i) => {
        const node=this.objectNodes[i], size=Math.max(.0001,finite(item.size,1)), opacity=clamp(finite(item.opacity,1),0,1); node.scale.setScalar(size); node.position.set(finite(item.x),finite(item.y),finite(item.z)); node.visible=item.visible!==false && size>.0001 && opacity>0;
        node.traverse(part=>{for(const m of Array.isArray(part.material)?part.material:part.material?[part.material]:[]){if(!m.userData.finiteOriginal)m.userData.finiteOriginal={opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite};const base=m.userData.finiteOriginal;m.opacity=base.opacity*opacity;m.transparent=base.transparent||opacity<1;m.depthWrite=base.depthWrite&&opacity>.95;}});
      });
      this.sceneFrame=spec.frame || {width:900,height:430};
    }
    this.updateInteractivity(); this.dirty = false;
  }
  paint(timestamp=performance.now()) {
    if (!this.isConnected || (!this.visible && !this.expanded) || document.hidden) return;
    try {
      const r = renderer();
      if (this.dirty || !this.scene) this.build();
      const area=this.shadowRoot.querySelector('.scene'), width=Math.round(area.clientWidth), height=Math.round(area.clientHeight);
      if (!width || !height) return;
      const dpr=Math.min(devicePixelRatio||1,this.hasAttribute('compact')?1.3:1.75); const pw=Math.round(width*dpr),ph=Math.round(height*dpr);
      if (this.canvas.width!==pw || this.canvas.height!==ph) { this.canvas.width=pw;this.canvas.height=ph; }
      let fitFrame=this.sceneFrame;
      if(this.cameraTravel){const travel=this.cameraTravel;if(travel.start==null)travel.start=timestamp;const t=clamp((timestamp-travel.start)/900,0,1),f=t*t*(3-2*t);fitFrame={width:Math.exp(Math.log(travel.from.width)*(1-f)+Math.log(travel.to.width)*f),height:Math.exp(Math.log(travel.from.height)*(1-f)+Math.log(travel.to.height)*f)};if(t===1||this.reduced){this.cameraTravel=null;fitFrame=this.sceneFrame;}else request(this);}
      this.displayFrame={...fitFrame};
      const aspect=width/height, fw=fitFrame.width, fh=fitFrame.height;
      const distance=Math.max(2000,this.sceneFrame.width*4,this.sceneFrame.height*4);this.camera.position.z=distance;this.camera.far=distance*5;this.camera.lookAt(0,0,0);
      const h=Math.max(fh,fw/aspect)/(this._spec.type === 'objects' ? 1 : this.zoom), w=h*aspect;
      Object.assign(this.camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2}); this.camera.updateProjectionMatrix();
      if (this._spec.type === 'objects') { this.pivot.rotation.set(0,0,0); this.objectNodes.forEach(node=>node.rotation.set(this.pitch,this.yaw,0)); }
      else this.pivot.rotation.set(this.pitch,this.yaw,0);
      this.scene.environment=r.finiteEnvironment;
      r.setSize(pw,ph,false); r.render(this.scene,this.camera);
      const ctx=this.canvas.getContext('2d'); ctx.clearRect(0,0,pw,ph); ctx.drawImage(r.domElement,0,0);
      if(this.hasAttribute('aria-label'))this.canvas.setAttribute('aria-label',this.getAttribute('aria-label').replace(/[.\s]+$/,'')+(this.interactive?'. Drag or use the arrow keys to turn; Home resets.':'.'));
      this.pivot.updateMatrixWorld(true);
      this.labelSpecs.forEach((item,i)=>{const p=new THREE.Vector3(...item.position).applyMatrix4(this.pivot.matrixWorld).project(this.camera);const label=this.labelLayer.children[i];label.style.left=(p.x+1)*width/2+'px';label.style.top=(1-p.y)*height/2+'px';label.hidden=Math.abs(p.x)>1.05||Math.abs(p.y)>1.05;});
      if (this.dataset.ready!=='true') { this.dataset.ready='true'; delete this.dataset.unavailable; this.dispatchEvent(new CustomEvent('finite-3d-ready',{bubbles:true,composed:true})); }
    } catch (error) { this.fail(error); }
  }
  fail(error) {
    if (this.dataset.unavailable==='true') return;
    this.dataset.ready='false'; this.dataset.unavailable='true';
    if(error)this.dataset.error=String(error.message||error).slice(0,160);
    this.shadowRoot.querySelector('.status').textContent='3D is unavailable on this device. The chart below still works.';
    this.dispatchEvent(new CustomEvent('finite-3d-unavailable',{bubbles:true,composed:true}));
  }
  pick(event) {
    if(this._spec?.type!=='legacy'||this._spec?.kind!=='weeks'||!this.content)return;
    const rect=this.canvas.getBoundingClientRect(),pointer=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    const ray=new THREE.Raycaster();ray.setFromCamera(pointer,this.camera);
    const hit=ray.intersectObject(this.content,true).find(x=>x.instanceId!=null&&x.object.userData.weekIds);
    if(hit)this.dispatchEvent(new CustomEvent('finite-3d-select',{detail:{type:'week',index:hit.object.userData.weekIds[hit.instanceId]},bubbles:true,composed:true}));
  }
}
if (!customElements.get('finite-3d')) customElements.define('finite-3d',Finite3D);
