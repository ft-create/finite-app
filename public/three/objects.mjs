import * as THREE from '../vendor/three/three.module.js';

/** Original, local procedural sculptures for FINITE. No scene, renderer or loop.
 * createObject() owns all its resources. Dispose unique geometries, materials and
 * textures when removing the returned group; nothing is shared between calls.
 * Scientific references are identity sculptures, not calibrated scale diagrams.
 */
const COLORS = {cyan:0x111111,purple:0x8e8f8a,pearl:0x111111,navy:0x18394a,ink:0x202634,silver:0xb0bdcc,lavender:0xb2a4e4,gold:0xc2b58e};
const TAU=Math.PI*2;
const vector=value=>value?.isVector3?value:new THREE.Vector3(...value);
const finite=(n,fallback=0)=>Number.isFinite(Number(n))?Number(n):fallback;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function seeded(seed){let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};}
function hash(value){let n=2166136261;for(const c of value)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}

function context(id,options){
  const materialCache=new Map(),geometryCache=new Map();
  const ctx={id,options,low:options.quality==='low',random:seeded(hash(id)),
    mat(name,settings={}){if(!materialCache.has(name))materialCache.set(name,new THREE.MeshStandardMaterial({color:COLORS[name]??COLORS.pearl,roughness:.42,metalness:.14,...settings}));return materialCache.get(name);},
    physical(name,settings={}){if(!materialCache.has(name))materialCache.set(name,new THREE.MeshPhysicalMaterial({color:COLORS[name]??COLORS.pearl,roughness:.1,metalness:0,...settings}));return materialCache.get(name);},
    geo(name,create){if(!geometryCache.has(name))geometryCache.set(name,create());return geometryCache.get(name);}
  };
  return ctx;
}
function mesh(group,geometry,material,position=[0,0,0],scale=null){
  const object=new THREE.Mesh(geometry,material);object.position.copy(vector(position));if(scale)object.scale.copy(vector(scale));object.castShadow=!material.transparent;object.receiveShadow=true;group.add(object);return object;
}
function sphere(group,ctx,r,position=[0,0,0],material=ctx.mat('cyan'),scale=null){
  const geo=ctx.geo('sphere',()=>new THREE.SphereGeometry(1,ctx.low?16:24,ctx.low?10:16));
  const s=scale?scale.map(n=>n*r):[r,r,r];return mesh(group,geo,material,position,s);
}
function smallSphere(group,ctx,r,position,material){return mesh(group,ctx.geo('small-sphere',()=>new THREE.SphereGeometry(1,10,6)),material,position,[r,r,r]);}
function block(group,ctx,size,position=[0,0,0],material=ctx.mat('pearl')){return mesh(group,ctx.geo('box',()=>new THREE.BoxGeometry(1,1,1)),material,position,size);}
function rod(group,ctx,a,b,r=.012,material=ctx.mat('silver'),r2=r){
  a=vector(a);b=vector(b);const direction=b.clone().sub(a),length=direction.length();if(length<1e-9)return null;
  const geo=r===r2?ctx.geo('rod',()=>new THREE.CylinderGeometry(1,1,1,ctx.low?6:8)):new THREE.CylinderGeometry(r2/r,1,1,10);
  const object=mesh(group,geo,material,a.clone().add(b).multiplyScalar(.5),[r,length,r]);object.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());return object;
}
function hoop(group,ctx,r,tube=.007,material=ctx.mat('silver'),rotation=[Math.PI/2,0,0],position=[0,0,0]){
  const object=mesh(group,new THREE.TorusGeometry(r,tube,ctx.low?3:5,ctx.low?40:64),material,position);object.rotation.set(...rotation);return object;
}
function tube(group,ctx,points,r,material,segments=40,closed=false){
  const path=new THREE.CatmullRomCurve3(points.map(vector),closed);return mesh(group,new THREE.TubeGeometry(path,ctx.low?Math.ceil(segments*.7):segments,r,ctx.low?5:7,closed),material);
}
function instances(group,ctx,items,material,shape='octa'){
  if(!items.length)return null;
  const geometry=ctx.geo('particle-'+shape,()=>shape==='tetra'?new THREE.TetrahedronGeometry(1):new THREE.OctahedronGeometry(1));
  const object=new THREE.InstancedMesh(geometry,material,items.length),dummy=new THREE.Object3D();
  items.forEach((item,i)=>{dummy.position.copy(vector(item.position));dummy.scale.setScalar(item.radius);dummy.rotation.set(i*1.618,i*.73,i*.37);dummy.updateMatrix();object.setMatrixAt(i,dummy.matrix);if(item.color!==undefined)object.setColorAt(i,new THREE.Color(item.color));});
  object.instanceMatrix.needsUpdate=true;if(object.instanceColor)object.instanceColor.needsUpdate=true;object.computeBoundingBox();object.computeBoundingSphere();group.add(object);return object;
}

function proton(ctx){
  const g=new THREE.Group();
  const positions=[[-.16,-.07,.08],[.16,-.06,.07],[0,.16,-.09]];
  positions.forEach((p,i)=>sphere(g,ctx,.205,p,ctx.physical(['purple','cyan','lavender'][i],{roughness:.28,metalness:.25,clearcoat:.7})));
  const field=ctx.physical('field',{color:COLORS.cyan,transparent:true,opacity:.065,roughness:.25,depthWrite:false,side:THREE.FrontSide});sphere(g,ctx,.49,[0,0,0],field);
  const particles=Array.from({length:ctx.low?48:100},()=>{const u=ctx.random()*2-1,a=ctx.random()*TAU,r=.30+ctx.random()*.16;return{position:[r*Math.sqrt(1-u*u)*Math.cos(a),r*u,r*Math.sqrt(1-u*u)*Math.sin(a)],radius:.003+ctx.random()*.004};});
  instances(g,ctx,particles,ctx.mat('field-specks',{color:COLORS.cyan,emissive:COLORS.cyan,emissiveIntensity:.4}),'tetra');
  g.userData.scientificNote='A stylised proton. Quarks are not coloured balls; there is no hard surface.';return g;
}
function hydrogen(ctx){
  const g=new THREE.Group();sphere(g,ctx,.055,[0,0,0],ctx.mat('purple',{emissive:COLORS.purple,emissiveIntensity:.35}));
  const points=[];for(let i=0;i<(ctx.low?260:640);i++){
    // Product of uniforms gives the gamma-shaped radial weighting of a 1s cloud.
    const r=Math.min(.50,-Math.log(Math.max(1e-12,ctx.random()*ctx.random()*ctx.random()))*.075),u=ctx.random()*2-1,a=ctx.random()*TAU,s=Math.sqrt(1-u*u);
    points.push({position:[r*s*Math.cos(a),r*u,r*s*Math.sin(a)],radius:.0035+ctx.random()*.004,color:i%5?COLORS.cyan:COLORS.purple});
  }
  instances(g,ctx,points,ctx.mat('cloud',{color:0xffffff,emissive:COLORS.cyan,emissiveIntensity:.3,roughness:.32}),'tetra');
  g.userData.scientificNote='A stylised hydrogen cloud. The nucleus is enlarged; there is no orbit.';return g;
}
function water(ctx){
  const g=new THREE.Group(),angle=104.5*Math.PI/360;
  const oxygen=ctx.physical('oxygen',{color:COLORS.purple,roughness:.22,metalness:.08,clearcoat:1});
  sphere(g,ctx,.26,[0,0,0],oxygen);
  for(const side of [-1,1]){const end=[side*Math.sin(angle)*.46,Math.cos(angle)*.46,0];rod(g,ctx,[0,0,0],end,.055,ctx.mat('silver'));sphere(g,ctx,.16,end,ctx.physical('hydrogen-atoms',{color:COLORS.cyan,clearcoat:.8,roughness:.23}));}
  g.rotation.set(.15,-.25,-.25);g.userData.scientificNote='A water molecule, bond angle about 104.5°. Schematic.';return g;
}
function dna(ctx){
  const g=new THREE.Group(),a=[],b=[],turns=1.65,rows=19;
  for(let i=0;i<=100;i++){const t=i/100,angle=t*TAU*turns;a.push([.25*Math.cos(angle),(t-.5)*1.35,.25*Math.sin(angle)]);b.push([-.25*Math.cos(angle),(t-.5)*1.35,-.25*Math.sin(angle)]);}
  tube(g,ctx,a,.031,ctx.mat('cyan'),90);tube(g,ctx,b,.031,ctx.mat('purple'),90);
  for(let i=0;i<rows;i++){const t=(i+.5)/rows,angle=t*TAU*turns,y=(t-.5)*1.35,p=[.25*Math.cos(angle),y,.25*Math.sin(angle)],q=[-p[0],y,-p[2]];
    rod(g,ctx,p,[0,y,0],.023,ctx.mat(i%2?'lavender':'silver'));rod(g,ctx,[0,y,0],q,.023,ctx.mat(i%2?'silver':'lavender'));
    smallSphere(g,ctx,.043,p,ctx.mat('cyan'));smallSphere(g,ctx,.043,q,ctx.mat('purple'));
  }
  g.rotation.z=-.16;g.userData.scientificNote='A stylised DNA helix. Rungs show base pairs, not a sequence.';return g;
}
function redcell(ctx){
  const g=new THREE.Group(),segments=ctx.low?32:48,rings=ctx.low?12:18,positions=[],indices=[];
  // Symmetric biconcave disc, with continuous faces joined at the outer rim.
  for(const side of [-1,1])for(let ring=0;ring<=rings;ring++)for(let i=0;i<=segments;i++){
    const r=ring/rings,a=i/segments*TAU,z=side*.135*Math.sqrt(Math.max(0,1-r*r))*(.32+2.5*r*r-1.4*r**4);
    positions.push(.5*r*Math.cos(a),z,.5*r*Math.sin(a));
  }
  const face=(rings+1)*(segments+1);
  for(let s=0;s<2;s++)for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
    const a=s*face+j*(segments+1)+i,b=a+segments+1;s?indices.push(a,b,a+1,b,b+1,a+1):indices.push(a,a+1,b,b,a+1,b+1);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  mesh(g,geometry,ctx.physical('cell',{color:COLORS.purple,roughness:.37,metalness:.03,clearcoat:.35,side:THREE.DoubleSide}));g.rotation.set(.65,0,.22);
  g.userData.scientificNote='A stylised red blood cell. Not its natural colour.';return g;
}
function hair(ctx){
  const g=new THREE.Group(),path=[];for(let i=0;i<=48;i++){const t=i/48;path.push([Math.sin(t*2.7)*.13,(t-.5)*1.35,Math.sin(t*4)*.035]);}
  tube(g,ctx,path,.074,ctx.physical('hair',{color:0x456776,roughness:.27,metalness:.12,clearcoat:1}),70);
  for(let i=1;i<19;i++){const t=i/19,p=[Math.sin(t*2.7)*.13,(t-.5)*1.35,Math.sin(t*4)*.035];const ring=mesh(g,ctx.geo('cuticle-ring',()=>new THREE.TorusGeometry(.075,.004,3,ctx.low?18:28)),ctx.mat('cuticle',{color:COLORS.cyan,roughness:.46}),p);ring.rotation.set(Math.PI/2,0,-Math.cos(t*2.7)*.22);ring.scale.z=.78;}
  g.rotation.z=-.3;g.userData.scientificNote='An enlarged hair. Only its thickness is the reference.';return g;
}

function mannequin(ctx,{walking=false,tone='pearl'}={}){
  const g=new THREE.Group(),skin=ctx.physical('mannequin-'+tone,{color:COLORS[tone],roughness:.4,metalness:.06,clearcoat:.22}),joint=ctx.mat('joint',{color:COLORS.cyan,roughness:.38});
  const part=(r,p,material,shape=[1,1,1])=>mesh(g,ctx.geo('anatomy-sphere',()=>new THREE.SphereGeometry(1,ctx.low?12:16,ctx.low?8:10)),material,p,shape.map(n=>n*r));
  part(.088,[0,.67,0],skin,[.82,1.1,.87]);rod(g,ctx,[0,.53,0],[0,.6,0],.032,skin);
  part(.2,[0,.375,0],skin,[.69,1,.39]);part(.128,[0,.165,0],skin,[1,.62,.67]);
  for(const side of [-1,1]){
    const hip=[side*.073,.12,0],knee=[side*.087,-.14,walking?side*.12:.006],ankle=[side*.088,-.43,walking?-side*.15:0];
    rod(g,ctx,hip,knee,.055,skin,.047);part(.047,knee,joint);rod(g,ctx,knee,ankle,.041,skin,.027);part(.034,ankle,skin);
    part(.05,[ankle[0],-.475,ankle[2]+.035],skin,[.68,.53,1.45]);
    const shoulder=[side*.15,.49,0],elbow=[side*.208,.29,walking?-side*.13:0],wrist=[side*.23,.087,walking?-side*.21:.025];
    part(.051,shoulder,skin);rod(g,ctx,shoulder,elbow,.038,skin,.032);part(.031,elbow,joint);rod(g,ctx,elbow,wrist,.027,skin,.02);part(.03,[wrist[0],wrist[1]-.035,wrist[2]],skin,[.7,1.3,.5]);
  }
  return g;
}
function people(ctx){const g=new THREE.Group();for(let i=0;i<3;i++){const person=mannequin(ctx,{tone:i===1?'pearl':i?'lavender':'cyan'});person.scale.setScalar(i===1?.74:.63);person.position.set((i-1)*.39,i===1?.05:0,i===1?.07:-.07);person.rotation.y=(1-i)*.2;g.add(person);}return g;}
function eiffel(ctx){
  const g=new THREE.Group(),metal=ctx.mat('tower',{color:COLORS.silver,metalness:.75,roughness:.34}),tiers=[[0,.43],[.44,.23],[.91,.12],[1.45,.036],[1.63,.012]];
  const corners=(y,r)=>[[-r,y,-r],[r,y,-r],[r,y,r],[-r,y,r]];
  for(let level=0;level<tiers.length-1;level++){
    const [y,r]=tiers[level],[yy,rr]=tiers[level+1],a=corners(y,r),b=corners(yy,rr);
    for(let i=0;i<4;i++){
      rod(g,ctx,a[i],b[i],level? .016:.024,metal);
      const next=(i+1)%4;rod(g,ctx,a[i],b[next],.0065,metal);rod(g,ctx,a[next],b[i],.0065,metal);
      rod(g,ctx,b[i],b[next],.013,metal);
      if(level<2){const midY=(y+yy)/2,midR=(r+rr)/2,mid=corners(midY,midR);rod(g,ctx,mid[i],mid[next],.008,metal);}
    }
  }
  for(const [y,r] of [[.44,.25],[.91,.135]])block(g,ctx,[r*2+.055,.033,r*2+.055],[0,y,0],ctx.mat('deck',{color:COLORS.purple,metalness:.65,roughness:.4}));
  rod(g,ctx,[0,1.57,0],[0,1.88,0],.006,metal);
  for(const axis of [0,1])for(const side of [-1,1]){
    const points=[];for(let i=0;i<=12;i++){const x=-.36+i*.06,y=.13+.19*Math.sin(i/12*Math.PI);points.push(axis?[side*.37,y,x]:[x,y,side*.37]);}tube(g,ctx,points,.012,metal,18);
  }
  g.rotation.y=.25;g.userData.scientificNote='The Eiffel Tower, simplified, antenna included.';return g;
}
function everest(ctx){
  const g=new THREE.Group(),n=ctx.low?26:40,positions=[],colors=[],indices=[],rock=new THREE.Color(0x626e87),snow=new THREE.Color(0xe3e9e9);
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=(i/n-.5)*1.6,z=(j/n-.5)*1.25;
    const p1=Math.max(0,1-Math.hypot((x+.05)*1.06,(z+.07)*1.65));
    const p2=Math.max(0,.63-Math.hypot((x-.34)*1.4,(z-.05)*2.1));
    const ridge=.04*Math.sin(x*41+z*11)*Math.sin(z*33-x*8)+.023*Math.sin(x*77-z*38);
    const y=Math.max(.005,Math.max(p1**1.26*.98,p2)*(.94+ridge));positions.push(x,y,z);
    const shade=clamp((y-.5)*4+.2*Math.sin(x*32+z*44),0,1),c=rock.clone().lerp(snow,shade);c.multiplyScalar(.84+ctx.random()*.2);colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;indices.push(a,b,a+1,b,b+1,a+1);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  mesh(g,geometry,ctx.mat('mountain',{vertexColors:true,color:0xffffff,roughness:.96,metalness:0,side:THREE.DoubleSide}));
  block(g,ctx,[1.6,.055,1.25],[0,-.025,0],ctx.mat('bedrock',{color:0x424b60,roughness:.94}));g.rotation.y=-.45;
  g.userData.scientificNote='A peak evoking Everest, not surveyed terrain. Summit height above sea level.';return g;
}

// Coarse original outlines expressed as longitude / latitude pairs. Deliberately
// cartographic approximations, with no network texture or third-party image.
const CONTINENTS=[
  [[-168,71],[-143,72],[-126,60],[-124,49],[-128,40],[-117,31],[-111,28],[-99,16],[-87,18],[-80,25],[-81,32],[-66,45],[-54,51],[-60,64],[-80,73],[-109,76]],
  [[-81,12],[-66,11],[-51,4],[-35,-6],[-40,-22],[-53,-34],[-68,-55],[-76,-47],[-73,-24],[-81,-5]],
  [[-53,83],[-21,79],[-19,64],[-43,59],[-61,68]],
  [[-17,36],[2,38],[16,33],[33,31],[43,12],[51,11],[43,-13],[33,-25],[19,-35],[11,-28],[8,-5],[-7,5],[-17,16]],
  [[-11,36],[-9,44],[-3,49],[6,54],[5,60],[18,71],[32,70],[38,59],[49,53],[36,42],[26,40],[21,35],[13,45],[2,42]],
  [[30,71],[56,73],[91,78],[133,72],[174,64],[163,51],[141,43],[130,31],[121,20],[111,5],[101,1],[95,19],[81,8],[70,24],[57,26],[48,14],[37,31],[40,47]],
  [[112,-12],[130,-11],[142,-10],[153,-26],[146,-39],[126,-34],[114,-24]],
  [[47,-13],[51,-17],[49,-25],[44,-24]],
  [[130,33],[138,36],[143,43],[146,43],[141,33]],
  [[166,-34],[178,-39],[171,-47],[164,-45]],
  [[-180,-73],[-130,-69],[-72,-63],[-40,-76],[10,-70],[75,-68],[142,-70],[180,-73],[180,-90],[-180,-90]]
];
function inside(x,y,polygon){let yes=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if(((a[1]>y)!==(b[1]>y))&&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]))yes=!yes;}return yes;}
function earthTexture(ctx){
  const width=ctx.low?256:512,height=width/2,data=new Uint8Array(width*height*4),ocean=new THREE.Color(0x164d6a),land=new THREE.Color(0x8eaaa0),ice=new THREE.Color(0xd6e8e7);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const lon=x/(width-1)*360-180,lat=90-y/(height-1)*180,isLand=CONTINENTS.some(p=>inside(lon,lat,p));
    const variation=(Math.sin(lon*.23+lat*.37)+Math.sin(lon*.57-lat*.39))*.045;
    const c=(isLand?land:ocean).clone().multiplyScalar(.94+variation);
    if(Math.abs(lat)>76)c.lerp(ice,clamp((Math.abs(lat)-76)/12,0,1));
    else if(isLand&&lat>10&&lat<32&&lon>-18&&lon<57)c.lerp(new THREE.Color(COLORS.gold),.38);
    const offset=(y*width+x)*4;data[offset]=Math.round(c.r*255);data[offset+1]=Math.round(c.g*255);data[offset+2]=Math.round(c.b*255);data[offset+3]=255;
  }
  const texture=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);texture.colorSpace=THREE.LinearSRGBColorSpace;texture.flipY=true;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}
function earth(ctx,{atmosphere=true}={}){
  const g=new THREE.Group(),geometry=ctx.geo('earth-sphere',()=>new THREE.SphereGeometry(.49,ctx.low?32:48,ctx.low?20:30));
  const globeMaterial=ctx.mat('earth-globe',{color:0xffffff,map:earthTexture(ctx),roughness:.77,metalness:.02});
  const globe=mesh(g,geometry,globeMaterial);globe.rotation.y=.9;globe.rotation.z=.13;
  if(atmosphere){const shell=ctx.physical('atmosphere',{color:COLORS.cyan,transparent:true,opacity:.075,roughness:.4,side:THREE.BackSide,depthWrite:false,emissive:COLORS.cyan,emissiveIntensity:.35});sphere(g,ctx,.502,[0,0,0],shell);}
  g.userData.scientificNote='A simplified Earth. The atmosphere is exaggerated.';return g;
}
function sun(ctx){
  const g=new THREE.Group(),geometry=new THREE.SphereGeometry(.45,ctx.low?28:44,ctx.low?18:28),position=geometry.attributes.position,colors=[];
  const hot=new THREE.Color(0xf2d5a2),cool=new THREE.Color(0xdd9978);
  for(let i=0;i<position.count;i++){const x=position.getX(i),y=position.getY(i),z=position.getZ(i),f=.5+.23*Math.sin(x*87+y*29)*Math.sin(z*73-y*47)+.16*Math.sin(z*41+x*55);const c=cool.clone().lerp(hot,f);colors.push(c.r,c.g,c.b);}
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));mesh(g,geometry,ctx.mat('sun-surface',{color:0xffffff,vertexColors:true,emissive:0xe9aa75,emissiveIntensity:.8,roughness:1,metalness:0}));
  sphere(g,ctx,.469,[0,0,0],ctx.mat('corona',{color:0xf3c99c,emissive:0xf3c99c,emissiveIntensity:.6,transparent:true,opacity:.07,depthWrite:false,side:THREE.BackSide}));
  g.userData.scientificNote='A stylised Sun. Its colour and corona are interpretive.';return g;
}
function moon(ctx){const g=new THREE.Group(),geo=new THREE.IcosahedronGeometry(.49,ctx.low?2:3),positions=geo.attributes.position;
  for(let i=0;i<positions.count;i++){const v=new THREE.Vector3().fromBufferAttribute(positions,i),noise=1+.012*Math.sin(v.x*67+v.y*43)*Math.sin(v.z*81-v.x*37);v.multiplyScalar(noise);positions.setXYZ(i,v.x,v.y,v.z);}geo.computeVertexNormals();mesh(g,geo,ctx.mat('moon',{color:0xb6becb,roughness:1}));return g;}
function earthmoon(ctx){
  const g=new THREE.Group(),planet=earth(ctx,{atmosphere:false}),satellite=moon(ctx);planet.scale.setScalar(.44);planet.position.set(-.38,0,0);satellite.scale.setScalar(.12);satellite.position.set(.42,.11,.1);g.add(planet,satellite);
  hoop(g,ctx,.80,.0025,ctx.mat('orbit',{color:COLORS.purple,roughness:.7}),[Math.PI/2,.10,0],[-.38,0,0]);
  g.userData.scientificNote='Earth and Moon. Sizes roughly to scale; the distance is not.';return g;
}
function astronomicalUnit(ctx){
  const g=new THREE.Group(),star=sun(ctx),planet=earth(ctx,{atmosphere:false});star.scale.setScalar(.32);star.position.x=-.46;planet.scale.setScalar(.11);planet.position.x=.49;g.add(star,planet);
  rod(g,ctx,[-.26,0,0],[.38,0,0],.004,ctx.mat('ray',{color:COLORS.cyan,emissive:COLORS.cyan,emissiveIntensity:.65}));
  for(let i=0;i<5;i++){const x=-.18+i*.11;smallSphere(g,ctx,.008,[x,0,0],ctx.mat('ray'));}
  g.userData.scientificNote='Sun and Earth, one astronomical unit apart. Not to scale.';return g;
}
function solarSystem(ctx){
  const g=new THREE.Group(),star=sun(ctx);star.scale.setScalar(.20);g.add(star);
  const palette=[0x9b9aa7,0xc1b3a0,COLORS.cyan,0xad8d99,0xb2a5a0,0xc9b998,0x87b8c1,0x798dc5];
  for(let i=0;i<8;i++){const radius=.20+i*.065,angle=.9+i*2.28,planetRadius=[.011,.016,.017,.013,.04,.035,.025,.024][i];hoop(g,ctx,radius,.0018,ctx.mat('solar-orbit',{color:0x586174,metalness:.25,roughness:.8}));
    const p=[Math.cos(angle)*radius,0,Math.sin(angle)*radius];smallSphere(g,ctx,planetRadius,p,ctx.mat('planet-'+i,{color:palette[i],roughness:.65}));if(i===5)hoop(g,ctx,planetRadius*1.7,.0035,ctx.mat('saturn-ring',{color:palette[i],roughness:.7}),[Math.PI/2+.3,0,0],p);
  }
  g.rotation.set(.35,0,-.18);g.userData.scientificNote='The solar system, compressed. Not to scale.';return g;
}
function lightyear(ctx){
  const g=new THREE.Group(),mat=ctx.mat('light-path',{color:COLORS.cyan,emissive:COLORS.cyan,emissiveIntensity:.7,roughness:.25});
  rod(g,ctx,[-.53,0,0],[.53,0,0],.008,mat);
  for(let i=0;i<=12;i++){const x=-.53+i*1.06/12;rod(g,ctx,[x,-.05,0],[x,.05,0],i===0||i===12?.006:.0035,ctx.mat('silver'));}
  const pulse=[];for(let i=0;i<=80;i++){const t=i/80;pulse.push([-.5+t,Math.sin(t*TAU*2)*.065,Math.cos(t*TAU*2)*.065]);}tube(g,ctx,pulse,.003,ctx.mat('purple',{emissive:COLORS.purple,emissiveIntensity:.4}),80);
  sphere(g,ctx,.043,[.53,0,0],ctx.mat('photon',{color:COLORS.pearl,emissive:COLORS.cyan,emissiveIntensity:.65}));g.rotation.set(.2,-.3,-.24);
  g.userData.scientificNote='A light path in twelve equal steps. The spiral is decoration.';return g;
}
function proxima(ctx){
  const g=new THREE.Group(),star=sun(ctx);star.scale.setScalar(.55);g.add(star);const orbit=hoop(g,ctx,.53,.003,ctx.mat('purple'),[Math.PI/2+.25,0,.3]);
  smallSphere(g,ctx,.035,[.48,.06,.22],ctx.mat('proxima-planet',{color:COLORS.cyan,roughness:.78}));g.userData.scientificNote='A red dwarf like Proxima Centauri. Planet and orbit are schematic.';return g;
}
function galaxy(ctx,{andromeda=false}={}){
  const g=new THREE.Group(),items=[],count=ctx.low?650:1450,arms=andromeda?2:4;
  for(let i=0;i<count;i++){
    const radius=Math.sqrt(ctx.random())*.52,arm=i%arms,scatter=(ctx.random()-.5)*(.10+radius*.45),angle=arm*TAU/arms+radius*8.7+scatter;
    const bulge=Math.exp(-radius*12),y=(ctx.random()-.5)*(.014+bulge*.12);
    items.push({position:[Math.cos(angle)*radius,y,Math.sin(angle)*radius],radius:(.0019+ctx.random()**5*.007)*(1+bulge*.35),color:i%11===0?COLORS.purple:i%5===0?COLORS.cyan:COLORS.pearl});
  }
  instances(g,ctx,items,ctx.mat('stellar-disc',{color:0xffffff,emissive:COLORS.pearl,emissiveIntensity:.55,roughness:.4}),'tetra');
  sphere(g,ctx,.06,[0,0,0],ctx.mat('galactic-core',{color:COLORS.pearl,emissive:COLORS.gold,emissiveIntensity:.7,roughness:1}),[1,.48,1]);
  sphere(g,ctx,.12,[0,0,0],ctx.mat('core-haze',{color:COLORS.lavender,emissive:COLORS.lavender,emissiveIntensity:.35,transparent:true,opacity:.045,depthWrite:false}),[1,.2,1]);
  g.rotation.set(andromeda?.76:.40,andromeda?.2:0,-.21);
  g.userData.scientificNote='A spiral galaxy. The points are not a star count.';return g;
}
function universe(ctx){
  const g=new THREE.Group(),items=[],count=ctx.low?520:1200;
  // Filamentary structure, sampled around several gently twisting curves.
  for(let i=0;i<count;i++){
    const branch=i%9,t=ctx.random(),angle=branch*TAU/9+t*1.8,r=(t-.5)*.86;
    const p=[Math.cos(angle)*r+(ctx.random()-.5)*.11,Math.sin(t*TAU+branch)*.20+(ctx.random()-.5)*.1,Math.sin(angle)*r+(ctx.random()-.5)*.11];
    items.push({position:p,radius:.002+ctx.random()**4*.006,color:i%4?COLORS.cyan:COLORS.purple});
  }
  instances(g,ctx,items,ctx.mat('cosmic-web',{color:0xffffff,emissive:COLORS.cyan,emissiveIntensity:.45}),'tetra');
  g.userData.scientificNote='The cosmic web. Not a galaxy count, and not an edge.';return g;
}

function hourglass(ctx){
  const g=new THREE.Group(),points=[];
  for(let i=0;i<=40;i++){const y=-.54+i*1.08/40,r=.037+.242*(Math.abs(y)/.54)**1.45;points.push(new THREE.Vector2(r,y));}
  const glass=ctx.physical('glass',{color:0xb2d8dd,roughness:.08,metalness:.02,transmission:.35,thickness:.035,transparent:true,opacity:.36,ior:1.45,depthWrite:false,side:THREE.DoubleSide});
  mesh(g,new THREE.LatheGeometry(points,ctx.low?24:36),glass);
  const metal=ctx.mat('hourglass-metal',{color:COLORS.silver,metalness:.8,roughness:.26});
  for(const y of [-.59,.59]){mesh(g,new THREE.CylinderGeometry(.35,.35,.045,32),metal,[0,y,0]);hoop(g,ctx,.281,.011,metal,[Math.PI/2,0,0],[0,y>0?.54:-.54,0]);}
  for(let i=0;i<3;i++){const angle=i/3*TAU+.6,p=[Math.cos(angle)*.315,0,Math.sin(angle)*.315];rod(g,ctx,[p[0],-.58,p[2]],[p[0],.58,p[2]],.014,metal);}
  const sand=ctx.mat('sand',{color:COLORS.purple,roughness:.8,metalness:0}),upperSand=ctx.mat('sand-remaining',{color:COLORS.cyan,roughness:.8,metalness:0}),progress=clamp(finite(ctx.options.progress,.5),0,1);
  // The upper sand follows the chamber profile r(y)=a+b(y/L)^p.
  // Integrate pi*r(y)^2 and invert by bisection; an equal-volume lower cone
  // scales in all three dimensions by cube-root(volume), rather than height.
  const a=.025,b=.229,L=.54,p=1.45,maxFill=.50;
  const volume=h=>Math.PI*(a*a*h+2*a*b*h**(p+1)/((p+1)*L**p)+b*b*h**(2*p+1)/((2*p+1)*L**(2*p)));
  const totalVolume=volume(maxFill),upperVolume=totalVolume*(1-progress),lowerVolume=totalVolume*progress;
  let low=0,high=maxFill;for(let i=0;i<44;i++){const mid=(low+high)/2;if(volume(mid)<upperVolume)low=mid;else high=mid;}const fillHeight=(low+high)/2;
  if(upperVolume>1e-10){const profile=[new THREE.Vector2(0,0)];for(let i=0;i<=30;i++){const y=fillHeight*i/30;profile.push(new THREE.Vector2(a+b*(y/L)**p,y));}profile.push(new THREE.Vector2(0,fillHeight));const upper=mesh(g,new THREE.LatheGeometry(profile,ctx.low?24:36),upperSand);upper.name='sand-upper';}
  const slope=.57,pileHeight=Math.cbrt(3*lowerVolume/(Math.PI*slope*slope)),pileRadius=slope*pileHeight;
  if(lowerVolume>1e-10){const lower=mesh(g,new THREE.ConeGeometry(pileRadius,pileHeight,ctx.low?24:36),sand,[0,-.535+pileHeight/2,0]);lower.name='sand-lower';}
  if(progress>0&&progress<1)rod(g,ctx,[0,0,0],[0,-.535+pileHeight,0],.003,sand);
  if(lowerVolume>1e-6){const grains=Array.from({length:ctx.low?25:65},()=>{const angle=ctx.random()*TAU,r=Math.sqrt(ctx.random())*pileRadius*.95;return{position:[r*Math.cos(angle),-.535+pileHeight*(1-r/pileRadius),r*Math.sin(angle)],radius:.0025};});instances(g,ctx,grains,sand,'tetra');}
  g.userData.sandProgress=progress;g.userData.sandVolumes={total:totalVolume,upper:upperVolume,lower:lowerVolume};
  g.userData.scientificNote='Pale sand is time lived. Dark sand runs to the median.';
  g.rotation.y=.17;return g;
}
function noteBundle(ctx,height=.23){
  const g=new THREE.Group(),paper=ctx.mat('banknote-paper',{color:0xc5d3c1,roughness:.87,metalness:0}),ink=ctx.mat('banknote-ink',{color:0x557979,roughness:.78});
  const layers=14;for(let i=0;i<layers;i++){const layer=block(g,ctx,[.71,height/layers*.88,.32],[Math.sin(i*.8)*.004,i*height/layers,Math.cos(i*.63)*.003],paper);layer.rotation.y=Math.sin(i*.7)*.005;}
  const top=height+.001;for(const z of [-.135,.135])block(g,ctx,[.644,.003,.007],[0,top,z],ink);for(const x of [-.322,.322])block(g,ctx,[.007,.003,.27],[x,top,0],ink);
  const medallion=hoop(g,ctx,.082,.0035,ink,[Math.PI/2,0,0],[0,top,0]);medallion.scale.x=.72;
  sphere(g,ctx,.055,[0,top+.003,0],ink,[.65,.05,1]);
  for(const x of [-.258,.258]){const coin=mesh(g,new THREE.CylinderGeometry(.032,.032,.003,18),ink,[x,top,.085]);}
  block(g,ctx,[.10,height+.015,.334],[.15,height/2,0],ctx.mat('currency-band',{color:COLORS.purple,roughness:.7}));
  return g;
}
function money(ctx,exponent=6){
  const g=new THREE.Group(),bundles=clamp(Math.round((exponent-2)/2),1,5);
  for(let i=0;i<bundles;i++){const bundle=noteBundle(ctx,.14+(i%2)*.025);bundle.position.set((i%2)*.14-.07,Math.floor(i/2)*.20,(i%2)*-.10);bundle.rotation.y=(i%2?-.11:.08);g.add(bundle);}
  g.rotation.y=-.25;g.userData.scientificNote='A stack of banknotes. The count is illustrative.';return g;
}
function clockObject(ctx){
  const g=new THREE.Group(),rim=ctx.mat('clock-rim',{color:COLORS.silver,metalness:.72,roughness:.23});
  const body=mesh(g,new THREE.CylinderGeometry(.46,.46,.085,48),ctx.mat('clock-case',{color:COLORS.ink,metalness:.45,roughness:.36}));body.rotation.x=Math.PI/2;
  hoop(g,ctx,.447,.021,rim,[0,0,0],[0,0,.047]);
  for(let i=0;i<60;i++){const angle=i/60*TAU,r=i%5===0?.387:.399;const tick=block(g,ctx,[i%5===0?.015:.005,i%5===0?.051:.022,.008],[Math.sin(angle)*r,Math.cos(angle)*r,.049],ctx.mat(i%5?'silver':'cyan'));tick.rotation.z=-angle;}
  for(const [angle,length,width,tone] of [[-Math.PI/3,.25,.017,'pearl'],[Math.PI/4,.33,.012,'pearl'],[Math.PI*.83,.36,.005,'purple']]){const hand=block(g,ctx,[width,length,.012],[Math.sin(angle)*length/2,Math.cos(angle)*length/2,.065],ctx.mat(tone));hand.rotation.z=-angle;}
  sphere(g,ctx,.025,[0,0,.078],rim,[1,1,.5]);g.rotation.y=-.15;return g;
}
function attention(ctx){
  const g=new THREE.Group(),shell=ctx.physical('eye',{color:COLORS.pearl,roughness:.21,clearcoat:1});sphere(g,ctx,.39,[0,0,0],shell,[1.22,.72,.61]);
  sphere(g,ctx,.177,[0,0,.225],ctx.physical('iris',{color:COLORS.cyan,metalness:.38,roughness:.2,clearcoat:1}),[1,1,.20]);
  sphere(g,ctx,.081,[0,0,.263],ctx.mat('pupil',{color:COLORS.ink,roughness:.18}),[1,1,.2]);
  for(let i=0;i<32;i++){const a=i/32*TAU;rod(g,ctx,[Math.cos(a)*.089,Math.sin(a)*.089,.263],[Math.cos(a)*.163,Math.sin(a)*.163,.246],.0025,ctx.mat(i%3?'purple':'silver'));}
  for(const side of [-1,1]){const pts=[];for(let i=0;i<=20;i++){const t=i/20;pts.push([(t-.5)*.89,side*Math.sin(t*Math.PI)*.22,Math.sin(t*Math.PI)*.145]);}tube(g,ctx,pts,.023,ctx.mat('lavender'),30);}
  g.rotation.y=-.2;g.userData.scientificNote='An eye, for attention. Not an anatomy model.';return g;
}
function heart(ctx){
  const g=new THREE.Group(),muscle=ctx.physical('heart-muscle',{color:COLORS.purple,roughness:.4,clearcoat:.28});
  sphere(g,ctx,.29,[-.10,.03,0],muscle,[.87,1.05,.74]);sphere(g,ctx,.27,[.12,.06,-.035],muscle,[.90,.91,.75]);
  const ventricle=sphere(g,ctx,.24,[.035,-.19,.01],muscle,[.85,1.10,.72]);ventricle.rotation.z=-.32;
  tube(g,ctx,[[-.06,.24,0],[-.08,.41,-.015],[.015,.48,-.04],[.14,.42,-.04],[.18,.29,-.06]],.058,ctx.mat('artery',{color:COLORS.cyan,roughness:.46}),30);
  for(const side of [-1,1])rod(g,ctx,[side*.11,.20,-.07],[side*.25,.38,-.10],.037,ctx.mat('vein',{color:COLORS.lavender,roughness:.43}));
  tube(g,ctx,[[.02,.23,.16],[-.05,.06,.20],[.03,-.14,.18],[.1,-.29,.10]],.012,ctx.mat('vessel',{color:COLORS.cyan}),24);
  g.rotation.set(.08,-.2,-.16);g.userData.scientificNote='A simplified heart. Not an anatomy reference.';return g;
}
function history(ctx){
  const g=new THREE.Group(),palette=[0x657783,0x8d98a0,0x667d86,COLORS.purple,0x71878c,0xb7bcba,0x8a94a7];
  for(let i=0;i<7;i++){const radius=.28+.03*Math.sin(i*1.3);mesh(g,new THREE.CylinderGeometry(radius*.95,radius,.10,24),ctx.mat('stratum-'+i,{color:palette[i],roughness:.88}),[Math.sin(i*.8)*.012,i*.10-.33,0]);}
  const spiral=[];for(let i=0;i<=100;i++){const t=i/100,a=t*TAU*2.6,r=.012+t*.18;spiral.push([r*Math.cos(a),r*Math.sin(a),.30]);}
  tube(g,ctx,spiral,.016,ctx.mat('fossil',{color:COLORS.pearl,roughness:.72}),100);g.rotation.y=-.16;g.userData.scientificNote='Rock layers and a fossil. Thickness is not geological time.';return g;
}
function sleep(ctx){
  const g=new THREE.Group(),wood=ctx.mat('bed-frame',{color:0x506575,roughness:.46,metalness:.18}),fabric=ctx.mat('bedding',{color:COLORS.pearl,roughness:.96,metalness:0});
  block(g,ctx,[.62,.09,.90],[0,-.18,0],wood);block(g,ctx,[.59,.075,.87],[0,-.105,0],fabric);
  block(g,ctx,[.65,.38,.055],[0,-.015,-.45],wood);
  for(const x of [-.25,.25])for(const z of [-.38,.38])rod(g,ctx,[x,-.40,z],[x,-.21,z],.023,wood);
  sphere(g,ctx,.18,[0,-.043,-.255],fabric,[1.3,.27,.58]);
  block(g,ctx,[.603,.055,.51],[0,-.042,.175],ctx.mat('blanket',{color:COLORS.purple,roughness:.98,metalness:0}));
  for(let i=0;i<9;i++)rod(g,ctx,[-.29+i*.073,-.010,-.075],[-.29+i*.073,-.010,.405],.0018,ctx.mat('weave',{color:COLORS.lavender,roughness:1}));
  g.rotation.set(.05,-.40,0);return g;
}
function energy(ctx){
  const g=new THREE.Group(),glass=ctx.physical('bulb-glass',{color:0xc7e5e4,transparent:true,opacity:.23,transmission:.24,thickness:.03,roughness:.1,ior:1.45,depthWrite:false});
  sphere(g,ctx,.30,[0,.15,0],glass,[1,1.16,1]);
  mesh(g,new THREE.CylinderGeometry(.115,.08,.18,24),glass,[0,-.20,0]);
  const metal=ctx.mat('socket',{color:COLORS.silver,metalness:.78,roughness:.29});mesh(g,new THREE.CylinderGeometry(.095,.084,.20,24),metal,[0,-.35,0]);
  for(let i=0;i<5;i++)hoop(g,ctx,.094-i*.002,.008,metal,[Math.PI/2,0,0],[0,-.27-i*.038,0]);
  sphere(g,ctx,.034,[0,-.467,0],ctx.mat('ink'),[1,.35,1]);
  const emitter=ctx.mat('filament',{color:COLORS.pearl,emissive:COLORS.cyan,emissiveIntensity:1.3,roughness:.5});
  tube(g,ctx,[[-.028,-.23,0],[-.073,.05,0],[-.033,.12,0],[.028,.02,0],[.074,.12,0],[.032,-.23,0]],.010,emitter,40);
  rod(g,ctx,[-.03,-.22,0],[-.03,-.30,0],.007,metal);rod(g,ctx,[.032,-.22,0],[.032,-.30,0],.007,metal);return g;
}
function book(ctx){
  const g=new THREE.Group(),paper=ctx.mat('pages',{color:COLORS.pearl,roughness:.9,metalness:0}),cover=ctx.mat('book-cover',{color:COLORS.purple,roughness:.64,metalness:.04});
  for(const side of [-1,1]){
    const half=new THREE.Group();half.position.x=side*.244;half.rotation.z=side*.13;
    block(half,ctx,[.475,.025,.67],[0,-.052,0],cover);
    for(let i=0;i<6;i++)block(half,ctx,[.449,.008,.639],[0,-.026+i*.009,0],paper);
    const positions=[],indices=[],segments=14;
    for(let row=0;row<=1;row++)for(let j=0;j<=segments;j++){const t=j/segments;positions.push((t-.5)*.449,.040+.028*Math.sin(t*Math.PI),row?.316:-.316);}
    for(let j=0;j<segments;j++)indices.push(j,j+segments+1,j+1,j+1,j+segments+1,j+segments+2);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();mesh(half,geo,ctx.mat('open-pages',{color:COLORS.pearl,roughness:.93,side:THREE.DoubleSide}));
    for(let row=0;row<8;row++)rod(half,ctx,[-.155,.069,-.20+row*.053],[.16,.069,-.20+row*.053],.0013,ctx.mat('book-ink',{color:0x96a7a9,roughness:1}));g.add(half);
  }
  rod(g,ctx,[0,-.055,-.34],[0,-.055,.34],.037,cover);const ribbon=block(g,ctx,[.024,.004,.49],[.085,.079,.18],ctx.mat('bookmark',{color:COLORS.cyan,roughness:.9}));ribbon.rotation.z=.1;
  g.rotation.set(.2,-.20,0);return g;
}

const BUILDERS={proton,hydrogen,water,dna,redcell,hair,you:ctx=>mannequin(ctx),eiffel,everest,earth,scale:earth,earthmoon,sun,au:astronomicalUnit,solarsystem:solarSystem,lightyear,proxima,milkyway:ctx=>galaxy(ctx),andromeda:ctx=>galaxy(ctx,{andromeda:true}),universe,hourglass,money:ctx=>money(ctx),time:hourglass,clock:clockObject,attention,people,body:ctx=>mannequin(ctx),health:heart,history,movement:ctx=>mannequin(ctx,{walking:true}),sleep,energy,book};
export const knownObjectIds=Object.freeze([...Object.keys(BUILDERS),...Array.from({length:16},(_,n)=>`rung-1e${n}`)]);

/** Return a centered, max-dimension-one THREE.Group. options.quality='low'
 * lowers tessellation and particles. Unsupported IDs receive an hourglass.
 * userData.scientificNote explains deliberately schematic scientific objects.
 */
export function createObject(id,options={}){
  const requested=typeof id==='string'?id:'hourglass',rung=/^rung-1e(\d{1,3})$/.exec(requested),resolved=Object.hasOwn(BUILDERS,requested)?requested:rung?'money':'hourglass';
  const ctx=context(requested,options??{}),content=rung?money(ctx,clamp(finite(rung[1],6),0,100)):BUILDERS[resolved](ctx);
  content.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(content),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),maximum=Math.max(size.x,size.y,size.z);
  const group=new THREE.Group();group.name=`finite-${requested}`;group.userData={...content.userData,objectId:requested,resolvedId:resolved,normalized:true,normalization:'Full object bounds, including visible satellites and orbit geometry, fit within maximum dimension one.',sourceDimensions:[size.x,size.y,size.z]};
  // Leave the returned root transform at identity so viewers may set its scale
  // directly. The internal wrapper applies normalization before scene placement.
  const normalized=new THREE.Group(),offset=new THREE.Group();offset.position.copy(center).multiplyScalar(-1);offset.add(content);normalized.add(offset);group.add(normalized);if(maximum>0&&Number.isFinite(maximum))normalized.scale.setScalar(1/maximum);
  group.updateMatrixWorld(true);return group;
}
