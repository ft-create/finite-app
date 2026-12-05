import * as THREE from '../vendor/three/three.module.js';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)
const colors={purple:0x8E8F8A,cyan:0x111111,ink:0xFFFFFF,muted:0x74756F}; /* Concrete: ash lived, ink remaining, white now, grey beyond */
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number(v)||0));
const material=color=>new THREE.MeshStandardMaterial({color,metalness:.3,roughness:.33});
function box(group,x,y,z,w,h,d,color){const mesh=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.001,w),Math.max(.001,h),Math.max(.001,d)),material(color));mesh.position.set(x,y,z);group.add(mesh);return mesh;}
function label(text,x,y,z=.25,color='#2A2B28'){return{text,position:[x,y,z],color};}
const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const number=value=>{
  const n=finite(value),a=Math.abs(n);
  return a && (a<.001||a>=1e7)?n.toExponential(3):globalThis.FiniteFormat.number(n,{maximumFractionDigits:3});
};
const ageNumber=value=>globalThis.FiniteFormat.number(value,{minimumFractionDigits:1,maximumFractionDigits:1});
function sphere(group,x,y,color,r=.085){const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,20,14),material(color));mesh.position.set(x,y,.15);group.add(mesh);return mesh;}

// Supplemental original-app comparisons. Horizontal position carries every
// quantity; neither camera rotation nor object depth changes the arithmetic.
function additionalScene(spec){
  const group=new THREE.Group(),labels=[],frame={width:10,height:6};
  let note='';
  const rail=(x0,x1,y,z=-.12)=>box(group,(x0+x1)/2,y,z,x1-x0,.024,.025,colors.muted);
  const axis=(lo,hi,y,x0=-3.9,width=7.8,log=false)=>{
    rail(x0,x0+width,y);
    for(let i=0;i<=4;i++){
      const x=x0+width*i/4,value=lo+(hi-lo)*i/4;
      box(group,x,y,-.1,.018,.14,.04,colors.muted);
      labels.push(label(log?`10^${number(value)}`:number(value),x,y-.33,.1));
    }
  };
  if(spec.kind==='ranges'){
    const rows=(Array.isArray(spec.rows)?spec.rows:[]).filter(r=>r&&[r.low,r.mid,r.high].every(v=>typeof v==='number'&&Number.isFinite(v))&&r.low<=r.mid&&r.mid<=r.high);
    const lo=Math.floor(Math.min(60,...rows.map(r=>Number(r.low)))/5)*5,hi=Math.ceil(Math.max(100,...rows.map(r=>Number(r.high)))/5)*5;
    const x=v=>-3.9+(v-lo)/(hi-lo)*7.8;
    rows.forEach((row,i)=>{
      const y=1.35-i*2.45,color=i?colors.purple:colors.cyan,low=Number(row.low),mid=Number(row.mid),high=Number(row.high);
      rail(-3.9,3.9,y);
      if(high>low){const band=box(group,(x(low)+x(high))/2,y,0,x(high)-x(low),.3,.32,color);band.userData={type:'interval',low,high};}
      const marker=box(group,x(mid),y,.18,.035,.65,.5,colors.ink);marker.userData={type:'median',value:mid};
      labels.push(label(row.label||`Population ${i+1}`,-.5,y+1,.3,i?'#8E8F8A':'#111111'));
      labels.push(label(`${ageNumber(low)}–${ageNumber(high)} years · median ${ageNumber(mid)}`,0,y-.7,.35));
    });
    axis(lo,hi,-2.7);
    labels.push(label('Age in years · common linear ruler',0,-3.7,.2));
    frame.height=8.2;
    group.userData.quantity={encoding:'linear-interval-position',lo,hi,rows:rows.map(r=>({low:Number(r.low),mid:Number(r.mid),high:Number(r.high)}))};
    note='Band: the middle half. White mark: the median. Population figures, not predictions. Depth is decorative.';
  }else if(spec.kind==='by-age'){
    const rows=(Array.isArray(spec.rows)?spec.rows:[]).filter(r=>r&&[r.age,r.median].every(v=>typeof v==='number'&&Number.isFinite(v))&&r.age>=0&&r.median>=r.age);
    const values=rows.map(r=>Number(r.median)),lo=Math.floor(Math.min(...values,1000)),hi=Math.max(lo+1,Math.ceil(Math.max(...values,0)));
    const start=-1.8,width=5.7,x=v=>start+(v-lo)/(hi-lo)*width,step=6.6/Math.max(1,rows.length-1);
    rows.forEach((row,i)=>{
      const y=3.4-i*step,color=row.selected?colors.cyan:colors.purple;
      rail(start,start+width,y);
      const marker=sphere(group,x(Number(row.median)),y,color,row.selected?.10:.075);
      marker.userData={type:'median',age:Number(row.age),value:Number(row.median)};
      labels.push(label(`At ${number(row.age)}`,-3.35,y,.25,row.selected?'#111111':'#2A2B28'));
      labels.push(label(ageNumber(row.median),x(Number(row.median)),y+.32,.35,row.selected?'#111111':'#2A2B28'));
    });
    if(!rows.length)labels.push(label('No published entries for this view.',0,.5));
    axis(lo,hi,-3.8,start,width);
    labels.push(label(`Median age · linear ruler starts at ${number(lo)}`,0,-4.7,.15));
    frame.height=10.4;
    group.userData.quantity={encoding:'linear-median-position',lo,hi,rows:rows.map(r=>({age:Number(r.age),median:Number(r.median),selected:!!r.selected}))};
    note='The median at each starting age. Dark dot: your age. The ruler starts above zero.';
  }else{
    const amount=Math.max(0,finite(spec.amount)),references=[1e6,1e9,1e12],names=['$1 million','$1 billion','$1 trillion'];
    // Work in logarithms directly, so a tiny positive amount cannot underflow
    // before its ratio is positioned on the ruler.
    const logs=references.map(ref=>Math.log10(Math.max(Number.MIN_VALUE,amount))-Math.log10(ref));
    const lo=Math.floor(Math.min(0,...logs)),hi=Math.max(lo+1,Math.ceil(Math.max(0,...logs))),x=v=>-1.75+(v-lo)/(hi-lo)*5.6;
    logs.forEach((exponent,i)=>{
      const y=1.05-i*1.08;
      rail(-1.75,3.85,y);
      const marker=sphere(group,x(exponent),y,i===0?colors.cyan:colors.purple,.11);
      marker.userData={type:'ratio',reference:references[i],logRatio:exponent};
      labels.push(label(`Of ${names[i]}`,-3.18,y,.25));
      const ratio=amount/references[i],ratioLabel=ratio>=1?`${number(ratio)} ×`:ratio>0?`${number(ratio*100)}%`:`10^${number(exponent)} ×`;
      labels.push(label(ratioLabel,x(exponent),y+.37,.35,i===0?'#111111':'#8E8F8A'));
    });
    box(group,x(0),0,-.18,.018,3.2,.035,colors.cyan);
    labels.push(label('1 × = equal to the reference',x(0),2.11,.3,'#111111'));
    axis(lo,hi,-1.91,-1.75,5.6,true);
    labels.push(label('Ratio to each reference · logarithmic positions',0,-2.66,.15));
    group.userData.quantity={encoding:'log-ratio-position',amount,references,logRatios:logs,lo,hi};
    note='Each row compares your amount with a reference. Steps multiply. Sizes are decorative.';
  }
  group.updateMatrixWorld(true);
  return{group,labels,frame,note};
}

/** Each instance is one explicitly labelled monetary unit, never a banknote. */
function moneyBlocksScene(spec){
  const index=Math.max(0,Math.min(12,Math.round(finite(spec.index)))),unit=10**(index===0?0:Math.floor((index-1)/3)*3),amount=10**index,count=amount/unit;
  const group=new THREE.Group(),cols=count===1?1:10,rows=count<100?1:10,layers=count<1000?1:10,step=.52;
  const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(.47,.47,.47),material(colors.cyan),count),dummy=new THREE.Object3D(),tint=new THREE.Color();
  for(let i=0;i<count;i++){
    dummy.position.set((i%cols-(cols-1)/2)*step,(Math.floor(i/cols)%rows-(rows-1)/2)*step,(Math.floor(i/(cols*rows))-(layers-1)/2)*step);
    dummy.updateMatrix();blocks.setMatrixAt(i,dummy.matrix);
    // Alternate groups of ten, helping the eye count rows and layers.
    tint.setHex(Math.floor(i/10)%2?colors.purple:colors.cyan);blocks.setColorAt(i,tint);
  }
  blocks.userData={type:'money-blocks',unit,count,amount};group.add(blocks);
  group.userData.quantity={encoding:'count-times-unit',index,unit,count,amount,columns:cols,rows,layers};
  const size=count===1?1.8:count===10?7:8, unitScale=Math.cbrt(unit);
  group.scale.setScalar(unitScale);group.userData.quantity.unitScale=unitScale;
  return{group,labels:[],frame:{width:size*unitScale,height:(count===10?4:size)*unitScale},note:'Volume follows value. Block size is not a physical size of cash.'};
}

/** Duration bars share a linear start and clip at the visible time horizon. */
function durationScene(spec){
  const group=new THREE.Group(),labels=[],span=Math.max(Number.MIN_VALUE,finite(spec.span,1)),rows=(spec.rows||[]).slice(0,2),w=6.6,x0=-3.3;
  const pixels=Math.max(1,finite(spec.pixels,600));
  let unit='seconds',divisor=1;
  for(const [name,value] of [['years',365.25*86400],['days',86400],['hours',3600],['minutes',60]])if(span>=value){unit=name;divisor=value;break;}
  const measures=[];
  rows.forEach((row,i)=>{
    const duration=Math.max(0,finite(row.seconds)),ratio=duration/span,length=Math.min(1,ratio)*w,subpixel=ratio*pixels<1,y=.85-i*1.55,color=i?colors.cyan:colors.purple;
    box(group,0,y,-.22,w,.025,.03,colors.muted);
    if(!subpixel&&length>0){const bar=box(group,x0+length/2,y,0,length,.22,.46,color);bar.userData={type:'duration',seconds:duration,span,length};}
    else if(duration>0){const locator=box(group,x0,y,0,.015,.36,.04,color);locator.userData={type:'subpixel-locator',seconds:duration};}
    if(ratio>1){const arrow=new THREE.Mesh(new THREE.ConeGeometry(.11,.23,12),material(color));arrow.rotation.z=-Math.PI/2;arrow.position.set(3.48,y,0);group.add(arrow);}
    labels.push(label(row.label,-.6,y+.52,.3,i?'#111111':'#8E8F8A'));
    measures.push({seconds:duration,span,length,subpixel,clipped:ratio>1});
  });
  box(group,x0,.1,-.2,.018,2.7,.05,colors.ink);
  for(let i=0;i<=2;i++){const x=x0+w*i/2;box(group,x,-1.48,-.1,.012,.14,.02,colors.muted);labels.push(label(number(span/divisor*i/2),x,-1.87,.1));}
  labels.push(label(unit[0].toUpperCase()+unit.slice(1)+' from the same start',0,2.15,.1));
  group.userData.quantity={encoding:'linear-duration',span,rows:measures};
  return{group,labels,frame:{width:10,height:5.1},note:''};
}

/** The original Life views retain their existing population-table arithmetic. */
export function createLegacyScene(spec){
  if(spec.kind==='money-blocks')return moneyBlocksScene(spec);
  if(spec.kind==='durations')return durationScene(spec);
  if(['ranges','by-age','money-ratios'].includes(spec.kind))return additionalScene(spec);
  const group=new THREE.Group(),labels=[];
  let frame={width:10,height:6},note='Depth is decorative.';
  if(spec.kind==='weeks'||spec.kind==='million'){
    const total=Math.max(0,Math.min(12000,Math.ceil(Number(spec.total)||0))),cols=spec.kind==='million'?40:52,rows=Math.max(1,Math.ceil(total/cols)),step=.145;
    const lived=clamp(spec.lived,0,total),low=clamp(spec.low??total,0,total),mid=clamp(spec.mid??total,0,total);
    const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(.11,.11,.13),material(0xffffff),Math.max(1,total));
    const dummy=new THREE.Object3D(),color=new THREE.Color();
    blocks.count=total;blocks.userData.weekIds=[];
    for(let i=0;i<total;i++){
      dummy.position.set((i%cols-(cols-1)/2)*step,((rows-1)/2-Math.floor(i/cols))*step,0);
      const focused=spec.decade!=null&&(Math.floor(i/52)<spec.decade||Math.floor(i/52)>=spec.decade+10);
      dummy.scale.set(1,1,i>=mid?.28:1);dummy.updateMatrix();blocks.setMatrixAt(i,dummy.matrix);
      color.setHex(spec.kind==='million'?colors.cyan:i<lived?colors.purple:i===Math.floor(lived)?colors.ink:i<low?colors.cyan:colors.muted);
      if(focused)color.multiplyScalar(.23);blocks.setColorAt(i,color);blocks.userData.weekIds.push(i);
    }
    group.add(blocks);frame={width:cols*step+1.5,height:rows*step+1.2};
    labels.push(label(spec.kind==='million'?'1 cube = $1 million · 1,000 cubes = $1 billion':'One block = one seven-day week',0,rows*step/2+.35));
    if(spec.kind==='weeks'){
      for(let r=0;r<rows;r+=10)labels.push(label(String(r*52),-cols*step/2-.4,((rows-1)/2-r)*step));
      note='One block, one week. Pale: lived. Dark: to the median. Low blocks: the range.';
    }else note='Each equal cube is $1 million. Exactly one thousand make $1 billion.';
    group.userData.quantity={total,lived,low,mid};
  }else if(spec.kind==='rings'){
    const values=(spec.fractions||[.42,.7,.45,.3]).map(x=>clamp(x));
    const radii=[2.4,1.85,1.3,.75],names=['Life','Year','Month','Day'];
    values.forEach((f,i)=>{
      const r=radii[i],color=[colors.purple,colors.cyan,0x000000,colors.ink][i];
      const rail=new THREE.Mesh(new THREE.TorusGeometry(r,.045,10,100),material(colors.muted));rail.position.z=(3-i)*.12;group.add(rail);
      if(f>0){const arc=new THREE.Mesh(new THREE.TorusGeometry(r,.09,12,Math.max(6,Math.ceil(100*f)),Math.PI*2*f),material(color));arc.rotation.z=Math.PI/2-Math.PI*2*f;arc.position.z=(3-i)*.12;group.add(arc);}
    });
    const center=new THREE.Mesh(new THREE.SphereGeometry(.15,20,14),material(colors.ink));group.add(center);
    frame={width:7,height:6};note='Outside in: life, year, month, day. Arc length is the share elapsed.';group.userData.fractions=values;
  }else if(spec.kind==='timeline'){
    const high=Number.isFinite(Number(spec.high))?clamp(spec.high,1,1000):100,age=clamp(spec.age,0,high),low=clamp(spec.low,0,high),mid=clamp(spec.mid,0,high),w=8.4;
    box(group,0,0,-.18,w,.18,.35,colors.muted);
    if(age>0)box(group,-w/2+w*age/high/2,0,.05,w*age/high,.22,.4,colors.purple);
    if(low>age)box(group,-w/2+w*(age+low)/high/2,0,.05,w*(low-age)/high,.22,.4,colors.cyan);
    for(let i=Math.max(age,low);i<high;i+=1){const length=Math.min(.6,high-i);const dash=box(group,-w/2+w*(i+length/2)/high,0,0,w*length/high,.14,.2,colors.cyan);dash.userData.interval=[i,i+length];}
    const now=-w/2+w*age/high;box(group,now,0,.1,.026,1,.6,colors.ink);labels.push(label('Now · '+age.toFixed(1),now,.85,.3));
    labels.push(label('Median · '+mid.toFixed(1),-w/2+w*mid/high,-1,.2));
    for(let year=0;year<=high;year+=10){const x=-w/2+w*year/high;box(group,x,-.3,0,.013,.16,.1,colors.muted);labels.push(label(String(year),x,-.65));}
    frame={width:10,height:3.1};note='Length is years from birth, on one ruler. Depth is decorative.';group.userData.quantity={age,low,mid,high};
  }else{
    box(group,0,0,0,3,1,.6,colors.cyan);labels.push(label('A measured quantity',0,1));
  }
  return{group,labels,frame,note};
}
