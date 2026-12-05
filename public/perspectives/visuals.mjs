import { SCALE, YEAR_SECONDS, C } from './data.mjs';
import { fmt, significant, scientific, plural } from './models.mjs';

// Pure, dependency-free charts. Geometry always encodes the declared quantity;
// labels and captions explain aggregation, nonlinear axes and enlarged details.
const P = { ink:'#111111', soft:'#2A2B28', mute:'#3B3C39', line:'#9C9D98', surface:'#D1D2CD', purple:'#8E8F8A', cyan:'#111111' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value, fallback=0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const limit = (value, lo=0, hi=1) => Math.max(lo, Math.min(hi, number(value)));
// Shared display rules: words to quadrillions, then 'a × 10ⁿ'; never a raw JS exponent.
const format = (value, digits=2) => fmt(number(value), digits);
const short = value => {
  const n=number(value), a=Math.abs(n);
  if (a && (a<.001 || a>=1e15)) return scientific(n,2);
  for (const [threshold,suffix] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'k']]) if(a>=threshold) return format(n/threshold,1)+suffix;
  return format(n,a<1?3:1);
};
// Chart labels carry at most three significant figures; large counts stay whole.
const precise = value => significant(number(value));
const time = seconds => {
  const s=number(seconds);
  if(s<1) return precise(s*1000)+' ms';
  if(s<60) return precise(s)+' s';
  if(s<3600) return format(s/60,2)+' min';
  if(s<86400) return format(s/3600,2)+' h';
  if(s<YEAR_SECONDS) return format(s/86400,2)+' days';
  return short(s/YEAR_SECONDS)+' years';
};
const label=(x,y,text,size=16,fill=P.soft,anchor='start',extra='')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" ${extra}>${escape(text)}</text>`;
const line=(x1,y1,x2,y2,color=P.line,width=1,extra='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" ${extra}/>`;
const box=(x,y,width,height,fill=P.surface,rx=0,extra='')=>`<rect x="${x}" y="${y}" width="${Math.max(0,number(width))}" height="${Math.max(0,number(height))}" rx="${rx}" fill="${fill}" ${extra}/>`;
const dot=(x,y,r=4,fill=P.purple)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const legend=(x,y,color,text)=>box(x,y-10,10,10,color,2)+label(x+18,y,text,15);
// Preserve readable labels on a phone: 14 SVG units at a 560px minimum width
// render at 12.25 CSS pixels. Only the chart scrolls; its explanation reflows.
// Titles drawn in capitals are read aloud in sentence case.
const spoken=t=>{t=String(t??'');return t===t.toUpperCase()?t.charAt(0)+t.slice(1).toLowerCase():t;};
const figure=(title,body,height=360,notes=[])=>`<figure class="finite-chart" style="margin:0;min-width:0;container-type:inline-size"><p class="finite-chart-hint">Swipe or use the arrow keys to scroll <span aria-hidden="true">↔</span></p><div class="finite-chart-scroll" tabindex="0" role="region" aria-label="${escape(spoken(title))}. Scrolls sideways; use the arrow keys." style="width:100%;max-width:100%;overflow-x:auto;overflow-y:hidden"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 ${height}" role="img" aria-label="${escape(spoken(title))}" style="display:block;width:100%;min-width:560px;height:auto;overflow:visible;font-family:'Hanken Grotesk',sans-serif"><title>${escape(spoken(title))}</title>${body}</svg></div>${notes.length?`<figcaption style="color:${P.mute};font-size:13px;line-height:1.65;margin:12px 0 0">${notes.map(escape).join(' ')}</figcaption>`:''}</figure>`;
const niceMax=n=>{
  if(!(n>0))return 1;
  const p=10**Math.floor(Math.log10(n)), s=n/p;
  return (s<=1?1:s<=2?2:s<=5?5:10)*p;
};
const niceUnit=n=>{
  if(n<=1)return 1;
  const p=10**Math.floor(Math.log10(n));
  return Math.ceil(n/p)*p;
};
const axis=(max,{x=90,y=278,w=515,unit='',ticks=4}={})=>{
  let body=line(x,y,x+w,y)+label(x,y+56,unit,15,P.mute);
  for(let i=0;i<=ticks;i++){
    const xx=x+w*i/ticks;
    body+=line(xx,y,xx,y+6)+label(xx,y+29,short(max*i/ticks),15,P.soft,i===0?'start':i===ticks?'end':'middle');
  }
  return body;
};

function weeks(result){
  const total=Math.max(0,number(result.plot?.total)), lived=Math.max(0,number(result.plot?.lived));
  const slots=Math.ceil(total), shown=Math.min(slots,10000), cols=52, rows=Math.ceil(shown/cols), stepY=7.1;
  let body=label(24,25,'ONE MARK = ONE SEVEN-DAY WEEK',16,P.soft)+legend(24,57,P.purple,'Lived')+legend(168,57,P.line,'Rest of the span');
  for(let i=0;i<shown;i++){
    const x=88+(i%cols)*10, y=86+Math.floor(i/cols)*stepY, amount=Math.min(1,total-i), used=limit(lived-i,0,amount);
    body+=box(x,y,6*amount,4.6,P.line,1)+box(x,y,6*used,4.6,P.purple,1);
  }
  for(let row=0;row<rows;row+=10)body+=label(73,90+row*stepY,format(row*52,0),14,P.mute,'end');
  const bottom=100+rows*stepY;
  body+=label(24,bottom+17,`${plural(precise(total),'week','weeks')} in this horizon`,17,P.ink)+label(24,bottom+43,'52 weeks per row · row labels count weeks lived',15,P.mute);
  const notes=['One mark is seven days. A row is 364 days, not a calendar year.'];
  if(slots>10000)notes.push(`Showing the first 10,000 of ${format(slots,0)} weeks.`);
  return figure(`${plural(precise(lived),'week','weeks')} elapsed within a ${precise(total)}-week horizon`,body,bottom+62,notes);
}

function ringSegment(cx,cy,r,stroke,start,fraction,color){
  const f=limit(fraction);if(!f)return '';
  if(f>=1)return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`;
  const a=(start-.25)*Math.PI*2,b=a+f*Math.PI*2;
  const x1=cx+r*Math.cos(a),y1=cy+r*Math.sin(a),x2=cx+r*Math.cos(b),y2=cy+r*Math.sin(b);
  return `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${f>.5?1:0} 1 ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`;
}

function day(result){
  const colors=[P.purple,P.cyan,'#9A9B96','#3B3C39',P.line];
  let body=label(24,27,'A DAY, DIVIDED BY DURATION',16),start=0;
  const rows=Array.isArray(result.plot)?result.plot:[];
  for(let i=0;i<rows.length;i++){
    const item=rows[i],fraction=limit(item.value/24);
    body+=ringSegment(173,195,112,24,start,fraction,colors[i%colors.length]);start+=fraction;
    body+=legend(346,100+i*47,colors[i%colors.length],item.label)+label(611,100+i*47,format(item.value,2)+' h',18,P.ink,'end');
  }
  body+=label(173,190,'24',52,P.ink,'middle',`font-family="Hanken Grotesk,sans-serif"`)+label(173,220,'hours, every day',16,P.soft,'middle');
  return figure('A 24-hour day divided into the selected durations',body,343,['Arc length is hours, not time of day.']);
}

function calendar(result){
  const months=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const days=[31,28,31,30,31,30,31,31,30,31,30,31],earthDay=(1-4.54e9/13.8e9)*365;
  let body=label(24,25,'13.8 BILLION YEARS → 365 DAYS',16),ordinal=0;
  months.forEach((month,i)=>{
    const x=24+(i%4)*155,y=58+Math.floor(i/4)*101;
    body+=label(x,y,month,15,P.soft);
    for(let d=0;d<days[i];d++){
      const xx=x+(d%7)*16,yy=y+13+Math.floor(d/7)*11;
      body+=box(xx,yy,11,7,ordinal>=Math.floor(earthDay)?'#3B3C39':P.line,1);
      if(ordinal===Math.floor(earthDay))body+=box(xx,yy,11,7,P.purple,1);
      if(ordinal===364)body+=box(xx,yy,11,7,P.cyan,1);
      ordinal++;
    }
  });
  body+=legend(24,371,P.purple,'Earth forms ≈ September 2')+legend(341,371,P.cyan,'Today · December 31');
  body+=line(24,394,616,394)+label(24,425,'THE FINAL SECOND, ENLARGED',16,P.soft);
  const fraction=limit(result.value);
  body+=box(24,447,592,24,P.line,3)+box(24+592*(1-fraction),447,592*fraction,24,P.purple,1);
  body+=label(24,496,'23:59:59',15)+label(616,496,'Midnight',15,P.soft,'end');
  const life=plural(format(result.params?.life,1),'human year','human years'),seconds=plural(precise(result.value),'calendar second','calendar seconds');
  body+=label(24,532,life,19,P.ink)+label(24,560,`= ${seconds}`,19,P.ink);
  return figure(`The cosmic calendar: one ${format(result.params?.life)}-year life occupies ${plural(precise(result.value),'second','seconds')} at the end of the year`,body,581,[`${life} = ${seconds}.`,'One mark is one day. The pale bar is your lifetime.']);
}

function earthClock(result){
  const f=limit(result.plot?.fraction);
  let body=label(24,27,'EARTH’S HISTORY AS ONE DAY',16);
  body+=ringSegment(320,185,119,23,0,1,P.line)+ringSegment(320,185,119,23,1-f,f,P.purple);
  body+=label(320,174,'24 hours',33,P.ink,'middle')+label(320,204,'4.54 billion years',17,P.soft,'middle');
  body+=label(320,50,'00:00 / 24:00',15,P.soft,'middle')+label(469,190,'06:00',15)+label(320,333,'12:00',15,P.soft,'middle')+label(170,190,'18:00',15,P.soft,'end');
  body+=label(320,378,`${plural(precise(result.value),'second','seconds')} before midnight`,22,P.ink,'middle');
  return figure(`Selected history occupies ${precise(result.value)} of Earth’s 86,400 clock seconds`,body,399,['The pale arc is your span. Tiny spans may not show.']);
}

function marks(result,[one,many],countOverride){
  const count=Math.max(0,number(countOverride??result.plot?.count??result.value));
  const perMark=niceUnit(count/180),n=Math.ceil(count/perMark),cols=20,rows=Math.max(1,Math.ceil(n/cols));
  let body=label(24,28,plural(precise(count),one,many),23,P.ink)+label(24,58,`ONE FULL MARK = ${plural(format(perMark,0),one,many).toUpperCase()}`,15,P.soft);
  for(let i=0;i<n;i++){
    const x=24+(i%cols)*30,y=89+Math.floor(i/cols)*23,f=limit(count/perMark-i);
    body+=box(x,y,22,12,P.line,2)+box(x,y,22*f,12,i%5===0?P.cyan:P.purple,1);
  }
  if(n===0)body+=label(24,112,'No occurrences in this scenario yet.',18,P.mute);
  return figure(`${plural(precise(count),one,many)}, grouped into marks of ${format(perMark,0)}`,body,110+rows*23,['Each full mark is the amount above. A part-mark is the remainder.']);
}

function hundred(result,population=false){
  const f=limit(result.plot?.fraction),percentage=f*100;
  let body=label(24,27,population?'A WHOLE GROUP IN ONE HUNDRED MARKS':'PROBABILITY ON A ONE HUNDRED MARK SCALE',16);
  for(let i=0;i<100;i++){
    const x=24+(i%10)*29,y=65+Math.floor(i/10)*25,portion=limit(percentage-i);
    body+=box(x,y,19,15,P.line,2)+box(x,y,19*portion,15,P.purple,1);
  }
  const saturated=!population&&percentage===100&&number(result.params?.probability)<100;
  const rounded=precise(percentage),percentText=saturated?'≈100':percentage<100&&rounded==='100'?'>99.9':rounded;
  body+=label(353,106,`${percentText}%`,37,P.ink)+label(353,139,population?'of the supplied group':'at least one success',17);
  if(population){body+=label(353,205,'One full mark represents',16)+label(353,234,`${short(number(result.params?.group)/100)} people`,23,P.cyan)+label(353,276,`${short(result.value)} in the selected share`,16);}
  else{body+=label(353,200,plural(format(result.params?.trials,0),'independent try','independent tries'),17)+label(353,231,`${precise(result.params?.probability)}% per try`,17,P.cyan)+label(353,274,'A probability, not a tally.',16,P.mute);}
  return figure(`${percentText} percent ${population?'of the supplied group':'probability of at least one success'}`,body,334,[population?'One mark is 1% of the group. Counts may be fractional.':'One mark is one percentage point. Not simulated tries.',...(saturated?['Shown as 100%, but never certain.']:[])]);
}

function curve(result,repeated=false){
  const points=Array.isArray(result.plot)?result.plot:[],maxX=Math.max(0,...points.map(p=>number(p.x))),maxY=niceMax(Math.max(0,...points.flatMap(p=>[number(p.total),number(p.paid)])));
  const x0=94,x1=613,y0=60,y1=274;
  const x=n=>x0+number(n)/Math.max(1,maxX)*(x1-x0),y=n=>y1-number(n)/maxY*(y1-y0);
  let body=label(24,24,repeated?'CUMULATIVE COST':'CONTRIBUTIONS AND RESULT',16)+label(x0,47,'In your currency',14,P.mute);
  for(let i=0;i<=4;i++){
    const value=maxY*i/4,yy=y(value);body+=line(x0,yy,x1,yy)+label(x0-12,yy+5,short(value),14,P.soft,'end');
  }
  const coords=key=>points.map(p=>`${x(p.x)},${y(p[key])}`).join(' ');
  if(points.length){
    if(!repeated){body+=`<polygon points="${coords('total')} ${[...points].reverse().map(p=>`${x(p.x)},${y(p.paid)}`).join(' ')}" fill="${P.purple}" opacity="0.15"/>`;body+=`<polyline points="${coords('paid')}" fill="none" stroke="${P.cyan}" stroke-width="2" stroke-dasharray="6 5"/>`;}
    body+=`<polyline points="${coords('total')}" fill="none" stroke="${P.purple}" stroke-width="3"/>`;
    const last=points.at(-1);body+=dot(x(last.x),y(last.total),4,P.purple);
  }
  const ticks=maxX===0?[0]:[0,.25,.5,.75,1].map(f=>maxX*f);
  for(const tick of ticks)body+=label(x(tick),304,format(tick,2),14,P.soft,tick===0?'start':tick===maxX?'end':'middle');
  body+=label(x1,331,'Years from start',15,P.mute,'end')+legend(24,362,P.purple,repeated?'Cumulative expense':'Model balance');
  if(!repeated){body+=legend(235,362,P.cyan,'Contributed');const last=points.at(-1);if(last)body+=label(616,362,(last.total>=last.paid?'Growth: +':'Loss: ')+short(last.total-last.paid),16,P.ink,'end');}
  return figure(repeated?'Cumulative recurring expense versus years':'Hypothetical balance and total contributions versus years, both measured in your currency',body,383,[repeated?'Linear axes. The cost never changes.':'Dashed: paid in. Solid: balance. The gap is growth or loss.']);
}

function solar(result){
  const rows=Array.isArray(result.plot)?result.plot:[],maximum=niceMax(Math.max(1,...rows.map(r=>number(r.value))));
  const x0=145,x1=443,x=v=>x0+v/maximum*(x1-x0);
  let body=label(24,25,'DISTANCE FROM THE MODEL SUN',16)+label(24,51,'Linear distance · metres',15,P.mute);
  for(let i=0;i<=4;i++){
    const value=maximum*i/4,xx=x(value);body+=line(xx,75,xx,421)+label(xx,447,short(value),14,P.soft,'middle');
  }
  rows.forEach((item,i)=>{
    const yy=89+i*44;
    body+=label(24,yy+5,item.label,16,P.ink)+dot(x(item.value),yy,5,item.label==='Earth'?P.cyan:P.purple);
    body+=label(467,yy-1,`${precise(item.value)} m`,16,P.ink)+label(467,yy+17,`Ø ${precise(item.diameter*1000)} mm`,14,P.mute);
  });
  return figure(`A scale solar system with a ${format(result.params?.sun,2)} metre Sun, showing model distance and planet diameter`,body,469,['Distances share one ruler from the Sun. Dot sizes are not diameters.']);
}

function light(result){
  const p=result.params||{},fraction=limit(result.plot?.fraction),distance=Math.max(0,number(result.plot?.distance)),maxTime=number(result.value),destination={moon:'Moon',sun:'Sun',neptune:'Neptune',proxima:'Proxima Centauri',galaxy:'Milky Way edge',andromeda:'Andromeda'}[p.destination]||'Destination';
  let body=label(24,25,'ONE DISTANCE. TWO ARRIVAL TIMES.',16)+label(24,72,`Distance: ${short(distance/1000)} km`,21,P.ink);
  body+=line(34,108,606,108,P.line,2)+dot(34,108,5,P.cyan)+dot(606,108,5,P.purple);
  body+=label(24,137,p.destination==='neptune'?'Sun':'Departure',15)+label(616,137,destination,15,P.soft,'end');
  body+=label(24,183,'Elapsed time after departure · linear scale',15,P.mute);
  body+=label(24,226,'Light',16)+box(185,211,426*fraction,18,P.cyan,2)+label(616,200,time(distance/C),16,P.cyan,'end');
  body+=label(24,278,`${format(p.speed,2)}% of c`,16)+box(185,263,426,18,P.purple,2)+label(616,307,time(maxTime),18,P.ink,'end');
  body+=label(185,307,'0',15,P.mute);
  return figure(`One-way light travel is ${time(distance/C)}; travel at ${format(p.speed,2)} percent of light speed is ${time(maxTime)}`,body,329,['Same distance. Bar length is travel time, on one scale.']);
}

function money(result){
  let body=label(24,26,'A BILLION CONTAINS ONE THOUSAND MILLIONS',16)+box(24,66,8,5.7,P.cyan,1)+label(48,74,'1 mark = 1 million units',19,P.ink);
  for(let i=0;i<1000;i++)body+=box(24+(i%50)*11.85,109+Math.floor(i/50)*9.2,8,5.7,P.purple,1);
  body+=label(24,326,'1,000 marks = 1 billion units',23,P.ink)+label(24,361,'1 million',17,P.cyan)+label(616,361,time(1e6/number(result.params?.rate,1)),18,P.cyan,'end');
  body+=label(24,394,'1 billion',17,P.ink)+label(616,394,time(1e9/number(result.params?.rate,1)),18,P.ink,'end');
  return figure('One mark is one million units; exactly one thousand equally sized marks represent one billion',body,416,['Every mark is the same amount. Counting never pauses.']);
}

function overlap(result){
  const rows=Array.isArray(result.plot)?result.plot:[],a=number(rows[0]?.value),b=number(rows[1]?.value),maximum=niceMax(Math.max(a,b)),shared=Math.min(a,b),x0=160,w=445;
  let body=label(24,26,'TWO HORIZONS, MEASURED FROM NOW',16);
  body+=box(x0,67,w*shared/maximum,177,P.purple,3,'opacity=".1"');
  rows.forEach((row,i)=>{const yy=99+i*101;body+=label(24,yy+16,row.label,17)+box(x0,yy,w*number(row.value)/maximum,24,i?P.cyan:P.purple,2)+label(x0,yy+54,`${plural(format(row.value,2),'year','years')} to this milestone`,15);});
  body+=axis(maximum,{x:x0,y:273,w,unit:'Years from now'})+label(24,365,`${plural(format(shared,2),'year','years')} within both horizons`,24,P.ink);
  return figure(`The two selected horizons share ${plural(format(shared,2),'year','years')} from now`,body,388,['Both start now. Shaded: shared years. Milestones are chosen, not predicted.']);
}

function logReferences(result,mode='time'){
  let rows,lo,hi,units;
  const names={second:'One second',day:'One day',year:'One year',lifetime:'80-year life',civilisation:'5,000 years',species:'Homo sapiens',earth:'Earth',universe:'Universe'};
  if(mode==='ratio'){
    const ratio=Math.max(Number.MIN_VALUE,number(result.plot?.ratio,1));
    rows=[{label:'Human height',value:1,highlight:true},{label:'Selected length',value:ratio,highlight:false}];lo=Math.min(-1,Math.floor(Math.log10(ratio)));hi=Math.max(1,Math.ceil(Math.log10(ratio)));units='Length in human heights · logarithmic';
  } else if(mode==='scale'){
    rows=SCALE.filter(s=>['proton','hydrogen','dna','redcell','you','earth','sun','lightyear','milkyway','universe'].includes(s.id)).map(s=>({label:s.id==='universe'?'Observable universe':s.id==='redcell'?'Red blood cell':s.id==='hydrogen'?'Hydrogen atom':s.id==='dna'?'DNA width':s.name,value:s.value,highlight:s.id==='you'}));
    lo=-15;hi=27;units='Reference length · logarithmic metres';
  } else {
    rows=(Array.isArray(result.plot)?result.plot:[]).map(s=>({label:names[s.label]||s.label,value:s.value,highlight:s.label===result.params?.reference}));lo=0;hi=18;units='Duration · logarithmic seconds';
  }
  const x0=200,x1=608,y0=89,step=39,bottom=y0+Math.max(0,rows.length-1)*step,x=value=>x0+(Math.log10(Math.max(Number.MIN_VALUE,value))-lo)/(hi-lo)*(x1-x0);
  let body=label(24,26,units.toUpperCase(),16);
  const ticks=new Set([lo,hi,0]);const tickStep=niceUnit((hi-lo)/5);for(let e=Math.ceil(lo/tickStep)*tickStep;e<=hi;e+=tickStep)ticks.add(e);
  for(const exp of [...ticks].sort((a,b)=>a-b)){if(exp<lo||exp>hi)continue;const xx=x(10**exp);body+=line(xx,64,xx,bottom+21)+label(xx,bottom+52,`10${superscript(exp)}`,14,P.soft,exp===lo?'start':exp===hi?'end':'middle');}
  rows.forEach((row,i)=>{
    const yy=y0+i*step;body+=label(24,yy+5,row.label,15,row.highlight?P.cyan:P.soft)+dot(x(row.value),yy,row.highlight?6:4,row.highlight?P.cyan:P.purple);
  });
  return figure(units,body,bottom+78,['Equal steps on the ruler multiply. They do not add.']);
}
function superscript(value){return String(value).split('').map(c=>({'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'}[c]||c)).join('');}

function comparisonBars(title,rows,unit,notes=[]){
  const max=niceMax(Math.max(0,...rows.map(row=>number(row.value)))),x0=24,w=592,step=86;
  let body=label(24,26,title,16);
  rows.forEach((row,i)=>{const y=67+i*step;body+=label(24,y,row.label,17)+label(616,y,`${short(row.value)} ${unit}`,17,row.color||P.ink,'end')+box(x0,y+16,w,15,P.line,2)+box(x0,y+16,w*number(row.value)/max,15,row.color||P.purple,1);});
  const bottom=80+rows.length*step;body+=axis(max,{x:x0,y:bottom,w,unit:unit+' · linear scale'});
  return figure(title,body,bottom+76,notes);
}

function rhythm(result,breath=false){
  const rate=Math.max(.001,number(result.plot?.rate,1)),period=60/rate,span=10,count=span/period,n=Math.ceil(count),x0=24,w=592;
  let body=label(24,26,breath?'BREATHS AT THE SUPPLIED CONSTANT RATE':'BEATS AT THE SUPPLIED CONSTANT RATE',16)+label(24,77,`${plural(precise(period),'second','seconds')} per ${breath?'breath':'beat'}`,27,P.ink);
  body+=line(x0,168,x0+w,168,P.line,2);
  for(let i=0;i<n;i++){const x=x0+i*period/span*w;if(x<=x0+w)body+=line(x,149,x,188,i%2?P.purple:P.cyan,3);}
  body+=axis(span,{x:x0,y:222,w,unit:'Seconds · one mark at the start of each interval'});
  return figure(`${breath?'Breath':'Beat'} intervals of ${plural(precise(period),'second','seconds')} over a 10-second reference window`,body,309,['Arithmetic spacing, not a recording or a rhythm to follow.']);
}

function attention(result){
  const f=limit(result.plot?.fraction),awake=Math.max(0,number(result.params?.awake));
  let body=label(24,26,'ONE WAKING DAY',16)+label(24,73,`${precise(f*100)}% of waking time`,31,P.ink);
  body+=box(24,116,592,49,P.line,3)+box(24,116,592*f,49,P.purple,2);
  body+=label(24,194,'0 hours',15)+label(616,194,`${plural(format(awake),'hour','hours')} awake`,15,P.soft,'end');
  body+=legend(24,243,P.purple,`${plural(precise(number(result.params?.minutes)/60),'hour','hours')} of selected attention`)+legend(24,278,P.line,`${plural(precise(awake-number(result.params?.minutes)/60),'other waking hour','other waking hours')}`);
  return figure(`${precise(f*100)} percent of a waking day allocated to the selected attention`,body,307,['One waking day, to scale. No judgement about the time.']);
}

/** Render a model result as accessible, trusted SVG/HTML. No browser globals. */
export function renderVisual(result={}){
  switch(result.kind){
    case 'weeks':return weeks(result);
    case 'day':return day(result);
    case 'calendar':return calendar(result);
    case 'clock':return earthClock(result);
    case 'seasons':return marks(result,['occurrence','occurrences']);
    case 'habit':return marks(result,['practice session','practice sessions']);
    case 'reading':return marks(result,['book equivalent','book equivalents']);
    case 'room':return marks(result,['session equivalent','session equivalents']);
    case 'people':return marks(result,['visit','visits']);
    case 'generations':return marks(result,['generational interval','generational intervals']);
    case 'population':return hundred(result,true);
    case 'chance':return hundred(result);
    case 'compound':return curve(result);
    case 'repeat':return curve(result,true);
    case 'solar':return solar(result);
    case 'light':return light(result);
    case 'money':return money(result);
    case 'overlap':return overlap(result);
    case 'time':return logReferences(result);
    case 'scale':return logReferences(result,'scale');
    case 'ratio':return logReferences(result,'ratio');
    case 'attention':return attention(result);
    case 'heart':return rhythm(result);
    case 'breath':return rhythm(result,true);
    case 'distance':case 'steps':return comparisonBars('DISTANCE, COMPARED ON ONE SCALE',[{label:'Your cumulative distance',value:result.value},{label:'Once around Earth at the equator',value:40075,color:P.cyan}],'km',['Both bars share one scale. A tiny bar may not show.']);
    case 'cost':return comparisonBars('PAID WORKING TIME BEHIND THE PRICE',[{label:'Time equivalent of this purchase',value:result.plot?.hours},{label:'One working day in this scenario',value:result.plot?.day,color:P.cyan}],'hours',['Paid working hours, not calendar time. One scale.']);
    case 'stack':return comparisonBars('HEIGHT OF THE BANKNOTE STACK',[{label:'Stack of the selected notes',value:result.plot?.height},{label:'Eiffel Tower reference',value:330,color:P.cyan}],'m',['Height on one scale. The tower includes its antenna.']);
    case 'water':return comparisonBars('ACCUMULATED WATER, IN CUBIC METRES',[{label:'Your selected quantity',value:result.plot?.volume},{label:'Pool reference (50 × 25 × 2 m)',value:2500,color:P.cyan}],'m³',['Volume on one scale. The pool holds 2.5 million litres.']);
    case 'energy':return comparisonBars('ENERGY, MEASURED IN KILOWATT-HOURS',[{label:'Your device across this horizon',value:result.plot?.energy},{label:'One 60 Wh battery equivalent',value:.06,color:P.cyan}],'kWh',['Energy on one scale. The battery is a reference, not a claim.']);
    default:return figure('No chart for this perspective',label(24,60,'See the values above.',20),100);
  }
}
