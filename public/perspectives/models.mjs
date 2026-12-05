import {YEAR_DAYS as Y,YEAR_SECONDS as YS,C,LIGHT_YEAR,AU,SUN_DIAMETER,SCALE} from './data.mjs';
import '../model/format.js'; // one locale for dates, times and numbers (sets globalThis.FiniteFormat)
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
// Display numbers in words people read aloud: never JS exponents ('2.4e+19')
// or Intl's scientific 'E'. Beyond quadrillions, and below a thousandth,
// use 'a × 10ⁿ' with superscript digits.
const intl=(n,options)=>{const s=globalThis.FiniteFormat.number(n,options);return s==='-0'?'0':s;};
const SUPERSCRIPT={'-':'⁻','0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹'};
export const superscript=value=>String(value).split('').map(c=>SUPERSCRIPT[c]||c).join('');
export function scientific(n,digits=3){
 if(!Number.isFinite(n))return '—';if(n===0)return '0';
 let e=Math.floor(Math.log10(Math.abs(n))),m=Number((n/10**e).toPrecision(digits));
 if(Math.abs(m)>=10){m/=10;e++;}
 return intl(m,{maximumSignificantDigits:digits})+' × 10'+superscript(e);
}
const TIERS=[[1e6,'million'],[1e9,'billion'],[1e12,'trillion'],[1e15,'quadrillion']];
// Named magnitudes from a million to quadrillions; null when beyond words.
function inWords(n,part){
 const a=Math.abs(n);
 for(let i=TIERS.length-1;i>=0;i--){
  const [t,word]=TIERS[i];if(a<t)continue;
  const text=part(n/t);
  if(Math.abs(Number(text.replace(/,/g,'')))<1000)return text+' '+word;
  return i===TIERS.length-1?null:part(n/TIERS[i+1][0])+' '+TIERS[i+1][1];
 }
 return null;
}
export function compact(n){
 if(!Number.isFinite(n))return '—';
 const a=Math.abs(n);
 if(a>=1e6)return inWords(n,v=>intl(v,{maximumFractionDigits:2}))??scientific(n);
 if(a>=1e4)return intl(n,{maximumFractionDigits:0});
 if(a>=1||a===0)return intl(n,{maximumFractionDigits:2});
 return a<.001?scientific(n):intl(n,{maximumSignificantDigits:3});
}
export const fmt=(n,d=1)=>{
 if(!Number.isFinite(n))return '—';
 const a=Math.abs(n);
 if(a>=1e12)return compact(n);
 if(n!==0&&a<.001)return scientific(n);
 const s=intl(n,{maximumFractionDigits:d});
 // A positive amount never displays as zero; keep three significant figures.
 return n!==0&&s==='0'?intl(n,{maximumSignificantDigits:3}):s;
};
/** At most `digits` significant figures; whole counts of a thousand or more stay whole. */
export function significant(n,digits=3){
 if(!Number.isFinite(n))return '—';
 const a=Math.abs(n);
 if(a===0)return '0';
 if(a<.001)return scientific(n,digits);
 if(a>=1e6)return inWords(n,v=>intl(v,{maximumSignificantDigits:digits}))??scientific(n,digits);
 if(a>=10**digits)return intl(n,{maximumFractionDigits:0});
 return intl(n,{maximumSignificantDigits:digits});
}
/** Choose the singular when the displayed count reads exactly '1'. */
export const plural=(text,one,many)=>text+' '+(text==='1'?one:many);
export function duration(s){if(!Number.isFinite(s)||s<0)return '—';if(s===0)return '0 seconds';if(s<1)return plural(fmt(s*1000,2),'millisecond','milliseconds');if(s<60)return plural(fmt(s,2),'second','seconds');if(s<3600)return plural(fmt(s/60,2),'minute','minutes');if(s<86400)return plural(fmt(s/3600,2),'hour','hours');if(s<YS)return plural(fmt(s/86400,2),'day','days');return plural(compact(s/YS),'year','years');}
const field=(id,label,value,min,max,step=1,unit='')=>({id,label,value,min,max,step,unit,type:'number'});
const select=(id,label,value,options)=>({id,label,value,options,type:'select'});
const years=(value=20)=>field('years','Time horizon',value,0,100,1,'years');
const daily=(value=30,label='Daily time')=>field('minutes',label,value,0,1440,5,'min / day');
const age=field('age','Age in this scenario',35,0,120,1,'years');
const horizon=field('horizon','Age milestone',80,1,130,1,'years');
export const SPECS={
  'life-weeks':{fields:[age,horizon],kind:'weeks',prompt:'What would make this week feel well spent?',assumption:'A chosen age milestone, not a forecast. Each dot spans seven days; the last may be partial. Birth-date calculations use local calendar days, with 29 February anniversaries on 28 February in non-leap years; fractional milestones interpolate between anniversaries.'},
  day:{fields:[field('sleep','Sleep',8,0,24,.5,'h'),field('work','Work or study',8,0,24,.5,'h'),field('care','Care & essentials',2,0,24,.5,'h'),field('travel','Travel',1,0,24,.25,'h')],kind:'day',prompt:'What deserves a little more room in your day?',assumption:'A sample day. Categories are mutually exclusive. Unallocated hours are the remainder; this is not an ideal schedule.'},
  'cosmic-calendar':{fields:[field('life','One human life',80,1,130,1,'years')],kind:'calendar',prompt:'What changes when your lifetime is a fraction of a second?',assumption:'An illustrative 365-day calendar compresses approximately 13.8 billion years. Dates are approximate.'},
  'earth-clock':{fields:[field('history','Years to place on the clock',300000,1,4540000000,1,'years')],kind:'clock',prompt:'What feels different on a planetary clock?',assumption:'Earth’s estimated 4.54-billion-year history is compressed into exactly 24 hours.'},
  seasons:{fields:[age,horizon,field('events','Occurrences each year',1,1,366,1,'times')],kind:'seasons',prompt:'Which recurring moment do you want to notice more?',assumption:'Counts repeated opportunities across a chosen horizon. These are possibilities, not a prediction of how long you will live.'},
  'deep-time':{fields:[select('reference','Choose a duration','lifetime',[['second','One second'],['day','One day'],['year','One year'],['lifetime','80-year reference life'],['civilisation','5,000 years'],['species','300,000 years'],['earth','4.54 billion years'],['universe','13.8 billion years']])],kind:'time',prompt:'Which time scale helps you see today differently?',assumption:'Civilisation is an illustrative 5,000-year span, not a claim about a single start of human culture.'},
  scale:{fields:[],kind:'scale',prompt:'What feels different when you return to the human scale?',assumption:'The camera is logarithmic: every unit of exponent multiplies length by ten. Object artwork identifies the reference; the ruler carries the measurement.'},
  light:{fields:[select('destination','Destination','sun',[['moon','The Moon'],['sun','The Sun'],['neptune','Neptune, from the Sun'],['proxima','Proxima Centauri'],['galaxy','Across the Milky Way'],['andromeda','Andromeda Galaxy']]),field('speed','Signal / travel speed',100,.01,100,.01,'% of light speed')],kind:'light',prompt:'What does “now” mean across a distance?',assumption:'Fixed reference distance and constant speed in the departure frame; ignores acceleration, orbital motion, cosmic expansion during travel and relativistic clock differences. Round trips double this idealised one-way time. Light speed in vacuum is exactly 299,792,458 m/s.'},
  solar:{fields:[field('sun','Model Sun diameter',1,.01,10,.01,'m')],kind:'solar',prompt:'What surprises you about these distances?',assumption:'Distances from the Sun and body diameters use one linear scale. Chart dots are symbols, not sizes.'},
  'human-scale':{fields:[field('height','Human reference height',1.7,.3,2.5,.01,'m'),select('object','Compare with','earth',SCALE.filter(s=>s.id!=='you').map(s=>[s.id,s.name]))],kind:'ratio',prompt:'What else could you understand by changing its unit?',assumption:'A ratio between a supplied height and the reference’s declared length. References may be diameters, distances, or elevations; they are labelled individually.'},
  'journey-distance':{fields:[field('distance','Daily distance',10,0,2000,.5,'km / day'),years(30)],kind:'distance',prompt:'What do your everyday journeys connect you to?',assumption:'Assumes the same distance on every day, using 365.2425 days per year. Earth’s equatorial circumference is about 40,075 km.'},
  'million-billion':{fields:[field('amount','Amount to count',1000000000,1,1e12,1,'units'),field('rate','Counting rate',1,.01,10000,.1,'units / second')],kind:'money',prompt:'Which large number have you been underestimating?',assumption:'Continuous counting with no breaks. This gives a number a time equivalent; it is not a measure of anyone’s worth.'},
  'real-cost':{fields:[field('price','Purchase price',250,0,1e7,1,'in your currency'),field('pay','Take-home hourly pay',25,.01,10000,.5,'per hour'),field('hours','Working day',8,1,24,.5,'hours')],kind:'cost',prompt:'What does this price look like in hours?',assumption:'Uses your supplied take-home pay. Working hours are not calendar hours, and the result does not determine affordability.'},
  compound:{fields:[field('initial','Starting amount',1000,0,1e8,100,'in your currency'),field('monthly','Monthly contribution',100,0,1e6,10,'in your currency'),field('rate','Assumed annual rate',5,-30,30,.1,'%'),years(30),field('inflation','Assumed inflation',2,-5,20,.1,'% / year')],kind:'compound',prompt:'What changes when time becomes part of the equation?',assumption:'Hypothetical constant nominal rate, compounded monthly; contributions at each month’s end. The horizon must contain a whole number of months. Fees, taxes and changing returns are excluded. Inflation-adjusted value is shown separately.'},
  recurring:{fields:[field('cost','Cost per occurrence',6,0,1e5,.5,'in your currency'),select('frequency','Frequency','daily',[['daily','Every day'],['weekly','Every week'],['monthly','Every month'],['yearly','Every year']]),years(10)],kind:'repeat',prompt:'Which repeated expense still earns its place?',assumption:'A constant expense; no price changes or investment opportunity cost. Daily and weekly totals use the average Gregorian year.'},
  'money-stack':{fields:[field('amount','Amount in US dollars',1000000000,1,1e12,1,'USD'),select('note','Banknote denomination',100,[[1,'$1'],[5,'$5'],[10,'$10'],[20,'$20'],[50,'$50'],[100,'$100']])],kind:'stack',prompt:'What changes when a number becomes an object?',assumption:'Assumes a banknote thickness of 0.0043 inches (about 0.109 mm) for this illustration. Uses a continuous note-equivalent, so non-divisible amounts can include a fractional note; stacks ignore compression.'},
  attention:{fields:[daily(120,'Daily screen time'),years(30),field('awake','Waking hours per day',16,1,24,.5,'hours')],kind:'attention',prompt:'What do you want your attention to belong to?',assumption:'Constant daily use over the selected horizon. Full-day and waking-day equivalents describe duration, not wasted time.'},
  habit:{fields:[daily(15,'Practice time'),field('days','Days per week',5,0,7,1,'days'),years(5)],kind:'habit',prompt:'What is small enough to begin and meaningful enough to repeat?',assumption:'Time spent is measurable; expertise, wellbeing and outcomes are not predicted by these hours.'},
  reading:{fields:[daily(20,'Reading time'),field('speed','Reading speed',1,0.1,10,.1,'pages / minute'),field('pages','Typical book length',300,20,3000,10,'pages'),years(10)],kind:'reading',prompt:'What would you like to have read ten years from now?',assumption:'A constant illustrative reading pace and average book length. Comprehension, genre and rereading change the experience.'},
  reclaimed:{fields:[daily(20,'Time redirected'),field('session','Time for one intention',60,1,1440,5,'minutes'),years(1)],kind:'room',prompt:'Name one thing you would like to make room for.',assumption:'A time budget, not a productivity target. Fractional sessions are shown as time equivalents.'},
  together:{fields:[field('visits','Visits per year',12,0,366,1,'visits'),field('hours','Hours per visit',3,0,168,.5,'hours'),years(20)],kind:'people',prompt:'Who would you like to put on the calendar?',assumption:'A chosen shared-time scenario. Availability, relationships and life circumstances change; the model predicts none of them.'},
  'shared-years':{fields:[field('ageA','First person’s age',35,0,120,1,'years'),field('ageB','Second person’s age',65,0,120,1,'years'),field('milestoneA','First age milestone',85,1,130,1,'years'),field('milestoneB','Second age milestone',85,1,130,1,'years')],kind:'overlap',prompt:'What would you like to share with this person?',assumption:'Overlap between two chosen age milestones, not a prediction of either person’s life or health.'},
  generations:{fields:[field('ago','Years into the past',1000,0,100000,25,'years'),field('generation','Years per generation',25,10,50,1,'years')],kind:'generations',prompt:'What will someone a few generations from now inherit from us?',assumption:'An illustrative generational interval. This is not a unique ancestor count; real family trees overlap extensively.'},
  heartbeat:{fields:[field('rate','Illustrative heart rate',70,20,220,1,'beats / minute'),years(1)],kind:'heart',prompt:'What ordinary rhythm would you like to notice today?',assumption:'A fixed arithmetic rate, not a physiological forecast or a health assessment. Heart rate varies throughout life and activity.'},
  breathing:{fields:[field('rate','Illustrative breath rate',14,1,60,1,'breaths / minute'),field('days','Time horizon',1,0,36525,1,'days')],kind:'breath',prompt:'What happens when you pay attention to one ordinary breath?',assumption:'A constant illustrative rate; not breathing guidance, a target, or a measure of health.'},
  water:{fields:[field('litres','An everyday amount',2,0,2000,.25,'litres / day'),years(80)],kind:'water',prompt:'Which everyday resource do you notice least?',assumption:'An illustrative quantity, not a recommended drinking amount. One cubic metre equals 1,000 litres; the comparison pool is an assumed 50 × 25 × 2 metres, or 2.5 million litres.'},
  energy:{fields:[field('watts','Device power',60,0,100000,1,'watts'),field('hours','Hours per day',5,0,24,.5,'hours'),field('days','Number of days',365,0,36525,1,'days')],kind:'energy',prompt:'What does an invisible flow look like over time?',assumption:'Constant power at the supplied rating; actual devices cycle and vary. A 10 W light and a 60 Wh battery are declared comparison assumptions.'},
  steps:{fields:[field('steps','Daily steps',7000,0,100000,100,'steps'),field('stride','Length of one step',.7,.1,2,.01,'m'),years(10)],kind:'steps',prompt:'Where could a habit of moving take you?',assumption:'Distance = steps × step length. Step length changes with pace and terrain. This is not an activity prescription.'},
  chance:{fields:[field('probability','Chance on each try',1,0,100,.1,'%'),field('trials','Independent tries',100,0,100000,1,'tries')],kind:'chance',prompt:'What separates a possibility from a promise?',assumption:'Trials must be independent and have the same chance each time. Earlier outcomes do not change the next trial’s chance.'},
  population:{fields:[field('group','Total group size',1000000,1,1e12,1,'people'),field('part','A share of the group',1,0,100,.1,'%')],kind:'population',prompt:'What gets hidden when many people become a single number?',assumption:'A user-defined group and proportion, not a current population estimate. Fractional people are proportion equivalents, not a headcount. Each displayed dot represents 1% of the supplied group.'}
};
const sources={nasa:['NASA · Universe','https://science.nasa.gov/exoplanets/what-is-the-universe/'],earth:['USGS · Age of Earth','https://pubs.usgs.gov/gip/geotime/age.html'],human:['Smithsonian · Homo sapiens','https://humanorigins.si.edu/evidence/human-fossils/species/homo-sapiens'],light:['NIST · Speed of light','https://physics.nist.gov/cuu/Constants/Value/c.html'],solar:['NASA · Solar system data','https://nssdc.gsfc.nasa.gov/planetary/factsheet/'],money:['Bureau of Engraving and Printing · Currency facts','https://www.bep.gov/currency/faqs'],compound:['Investor.gov · Compound interest','https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator'],energy:['EIA · Measuring electricity','https://www.eia.gov/energyexplained/electricity/measuring-electricity.php'],chance:['NIST · Binomial distribution','https://www.itl.nist.gov/div898/handbook/eda/section3/eda366i.htm']};
const specification=id=>{
 if(!Object.hasOwn(SPECS,id))throw new RangeError('Unknown perspective.');
 return SPECS[id];
};
export function defaults(id,profile={}){
 const spec=specification(id),vals=Object.fromEntries(spec.fields.map(f=>[f.id,f.value]));
 for(const key of ['age','horizon','height','pay']){
  const f=spec.fields.find(f=>f.id===key),v=profile?.[key];
  if(f&&Number.isFinite(v)&&v>=f.min&&v<=f.max)vals[key]=v;
 }
 return vals;
}
export function validate(id,input={}){
 const spec=specification(id),values={};
 if(!input||typeof input!=='object'||Array.isArray(input))throw new RangeError('Enter the values for this perspective.');
 for(const f of spec.fields){
  const raw=Object.hasOwn(input,f.id)?input[f.id]:f.value;
  if(raw===null||raw===undefined||(typeof raw!=='number'&&typeof raw!=='string')||(typeof raw==='string'&&raw.trim()===''))throw new RangeError('Enter '+f.label.toLowerCase()+'.');
  if(f.type==='select'){
   const match=f.options.find(([v])=>String(v)===String(raw));
   if(!match)throw new RangeError('Choose a valid '+f.label.toLowerCase()+'.');
   values[f.id]=match[0];
  }else{
   const n=Number(raw);
   if(!Number.isFinite(n)||n<f.min||n>f.max)throw new RangeError(f.label+' must be between '+fmt(f.min,6)+' and '+fmt(f.max,6)+'.');
   if(((id==='chance'&&f.id==='trials')||(id==='population'&&f.id==='group'))&&!Number.isInteger(n))throw new RangeError(f.label+' must be a whole number.');
   values[f.id]=n;
  }
 }
 if(id==='compound'&&Math.abs(values.years*12-Math.round(values.years*12))>1e-8)throw new RangeError('Choose a time horizon containing a whole number of months, such as 0.5 or 1 year.');
 return values;
}
export function compoundSeries(input){
 const p=validate('compound',input),out=[];
 let balance=p.initial;
 const months=Math.round(p.years*12),r=p.rate/1200;
 out.push({x:0,total:balance,paid:p.initial});
 for(let m=1;m<=months;m++){
  balance=balance*(1+r)+p.monthly;
  if(m%12===0||m===months)out.push({x:m/12,total:balance,paid:p.initial+p.monthly*m});
 }
 return out;
}
// Use UTC dates as civil-day counters, never elapsed clock hours across DST.
function civilDate(year,month,day){const date=new Date(0);date.setUTCFullYear(year,month,day);date.setUTCHours(0,0,0,0);return date;}
function localToday(now){return now instanceof Date&&Number.isFinite(now.getTime())?civilDate(now.getFullYear(),now.getMonth(),now.getDate()):null;}
export function elapsedWeeks(dob,now=new Date()){
 const d=parseDOB(dob),today=localToday(now);
 return !d||!today||today<d?null:(today-d)/604800000;
}
export function parseDOB(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const [y,m,d]=value.split('-').map(Number);
 if(y<1)return null;
 const date=civilDate(y,m-1,d);
 return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date:null;
}
function anniversary(dob,years){
 const year=dob.getUTCFullYear()+years,month=dob.getUTCMonth();
 const last=civilDate(year,month+1,0).getUTCDate();
 return civilDate(year,month,Math.min(dob.getUTCDate(),last));
}
function weeksToAge(dob,age){
 const whole=Math.floor(age),a=anniversary(dob,whole),b=anniversary(dob,whole+1);
 return (a-dob+(b-a)*(age-whole))/604800000;
}
export function calculate(id,input,context={}){
 const p=validate(id,input),spec=SPECS[id];const result={id,params:p,title:'',value:0,unit:'',text:'',metrics:[],plot:[],formula:'',sources:[],kind:spec.kind,assumption:spec.assumption,prompt:spec.prompt};
 const set=(value,unit,text,metrics=[],plot=[],formula='',src=[])=>Object.assign(result,{value,unit:Array.isArray(unit)?(compact(value)==='1'?unit[0]:unit[1]):unit,text,metrics,plot,formula,sources:src.map(s=>sources[s]||s)});
 switch(id){
 case 'life-weeks':{
  let lived=p.age*Y/7,total=p.horizon*Y/7;
  if(context.dob){
   const parsed=parseDOB(context.dob),actual=elapsedWeeks(context.dob,context.now);
   if(!parsed||actual===null)throw new RangeError('Use a valid birth date on or before today.');
   lived=actual;total=weeksToAge(parsed,p.horizon);
  }
  const remaining=Math.max(0,total-lived);
  set(Math.floor(remaining),['whole week to this milestone','whole weeks to this milestone'],lived>=total?'This milestone has been reached. Choose a later age.':'Each week is small. Together, they make a life.',[['Weeks elapsed',fmt(Math.floor(lived),0)],['Weeks in the horizon',fmt(total,2)],['Horizon elapsed',fmt(Math.min(100,lived/total*100),1)+'%']],{lived,total},'Elapsed weeks = elapsed calendar days ÷ 7. Without a birth date, years × 365.2425 ÷ 7. Birth-date milestones use calendar anniversaries; only the main remaining-week count is rounded down.');
  break;
 }
 case 'day':{const taken=p.sleep+p.work+p.care+p.travel;if(taken>24)throw new RangeError('This day has '+fmt(taken)+' hours. Reduce the categories by '+fmt(taken-24)+' hours to fit one day.');set(24-taken,['unallocated hour','unallocated hours'],'A day is finite. More room for one thing means less for another.',[['Sleep',fmt(p.sleep)+' h'],['Work or study',fmt(p.work)+' h'],['Care & travel',fmt(p.care+p.travel)+' h']],[{label:'Sleep',value:p.sleep},{label:'Work / study',value:p.work},{label:'Care / essentials',value:p.care},{label:'Travel',value:p.travel},{label:'Unallocated',value:24-taken}],'24 − sleep − work − care − travel.');break;}
 case 'cosmic-calendar':{const scale=365*86400/13.8e9;set(p.life*scale,'seconds on the cosmic calendar','On this calendar, a whole life passes in under a second.',[['One calendar day',compact(13.8e9/365)+' years'],['Homo sapiens',plural(significant(300000*scale/60),'minute','minutes')+' before midnight'],['A human lifetime',plural(fmt(p.life,0),'year','years')]],[{label:'Universe begins',age:13.8e9},{label:'Earth forms',age:4.54e9},{label:'Homo sapiens',age:300000},{label:'Today',age:0}],'Human years ÷ 13.8 billion × 365 × 86,400.',['nasa','earth','human']);break;}
 case 'earth-clock':{const seconds=p.history/4.54e9*86400;set(seconds,['second on Earth’s clock','seconds on Earth’s clock'],'Immense in human years. Almost invisible in planetary time.',[['History selected',plural(compact(p.history),'year','years')],['Fraction of Earth’s age',fmt(p.history/4.54e9*100,6)+'%'],['Homo sapiens reference','≈ '+significant(300000/4.54e9*86400)+' seconds']],{fraction:p.history/4.54e9},'Selected years ÷ 4.54 billion × 86,400.',['earth','human']);break;}
 case 'seasons':{const span=Math.max(0,p.horizon-p.age);set(span*p.events,['occurrence in this horizon','occurrences in this horizon'],'A birthday. A summer. A Sunday together. Pick one that matters.',[['Years in this scenario',fmt(span)],['Every year',plural(fmt(p.events),'occurrence','occurrences')],['Age milestone',fmt(p.horizon)]],{count:span*p.events},'max(0, age milestone − current age) × occurrences per year.');break;}
 case 'deep-time':{const refs={second:1,day:86400,year:YS,lifetime:80*YS,civilisation:5000*YS,species:300000*YS,earth:4.54e9*YS,universe:13.8e9*YS};const seconds=refs[p.reference];set(seconds/YS,['year in this duration','years in this duration'],'A logarithmic ruler fits a second and an aeon in one view.',[['In seconds',compact(seconds)],['In days',compact(seconds/86400)],['80-year lives',compact(seconds/(80*YS))]],Object.entries(refs).map(([label,value])=>({label,value})), 'Years × 365.2425 × 86,400. Reference labels are approximate where historical.',['nasa','earth','human']);break;}
 case 'scale':set(Math.log10(SCALE.at(-1).value/SCALE[0].value),'orders of magnitude','Between a proton and the universe, the human scale is one address.',[],[], 'log₁₀(larger length ÷ smaller length).',[[SCALE[0].name+' · Source',SCALE[0].source],[SCALE.at(-1).name+' · Source',SCALE.at(-1).source]]);break;
 case 'light':{const d={moon:384400000,sun:AU,neptune:4.498e12,proxima:4.25*LIGHT_YEAR,galaxy:1e5*LIGHT_YEAR,andromeda:2.5e6*LIGHT_YEAR}[p.destination];const seconds=d/(C*p.speed/100);set(seconds,['second of one-way travel','seconds of one-way travel'],'Looking far away means receiving a message from an earlier moment.',[['One-way journey',duration(seconds)],['Light alone',duration(d/C)],['Round trip',duration(seconds*2)]],{fraction:p.speed/100,distance:d},'Distance ÷ (299,792,458 × selected speed / 100).',['light',[spec.fields.find(f=>f.id==='destination').options.find(([v])=>v===p.destination)[1]+' · Distance reference',p.destination==='neptune'?'https://science.nasa.gov/neptune/facts/':SCALE.find(s=>s.id===({moon:'earthmoon',sun:'au',proxima:'proxima',galaxy:'milkyway',andromeda:'andromeda'}[p.destination])).source]]);break;}
 case 'solar':{const ratio=p.sun/SUN_DIAMETER;const au=AU;const planets=[['Mercury',.387,4879e3],['Venus',.723,12104e3],['Earth',1,12742e3],['Mars',1.524,6779e3],['Jupiter',5.203,139820e3],['Saturn',9.537,116460e3],['Uranus',19.19,50724e3],['Neptune',30.07,49244e3]];set(au*ratio,['metre from the model Sun to Earth','metres from the model Sun to Earth'],'Keep the Sun this size, and the planets sit far apart.',[['Earth diameter',fmt(12742e3*ratio*1000,2)+' mm'],['Neptune distance',fmt(30.07*au*ratio,1)+' m'],['Sun diameter',fmt(p.sun,2)+' m']],planets.map(([label,dist,diam])=>({label,value:dist*au*ratio,diameter:diam*ratio})),'Model length = actual length × model Sun diameter ÷ actual Sun diameter.',['solar']);break;}
 case 'human-scale':{const obj=SCALE.find(s=>s.id===p.object);const ratio=obj.value/p.height;set(ratio,['time the reference height','times the reference height'],ratio<1?'The reference height contains '+compact(1/ratio)+' of this smaller length.':'Imagine the reference height laid end to end '+compact(ratio)+' times.',[['Reference',obj.name],['Measurement',obj.unit],['Human height',fmt(p.height,2)+' m']],{ratio},'Reference length ÷ supplied human height.',obj.source?[[obj.name+' · Source',obj.source]]:[]);break;}
 case 'journey-distance':case 'steps':{const km=id==='steps'?p.steps*p.stride/1000:p.distance;const distance=km*Y*p.years;set(distance,['kilometre across the horizon','kilometres across the horizon'],'Familiar routes add up to a distance you would never plan.',[['Earth’s circumference',plural(fmt(distance/40075,2),'time','times')],['Daily distance',fmt(km,2)+' km'],['Distance to the Moon',plural(fmt(distance/384400,3),'time','times')]],{fraction:distance/40075},id==='steps'?'Daily steps × metres per step ÷ 1,000 × 365.2425 × years.':'Daily kilometres × 365.2425 × years.',['solar']);break;}
 case 'million-billion':{const sec=p.amount/p.rate;set(sec/86400,['day of continuous counting','days of continuous counting'],'At this rate, a million takes '+duration(1e6/p.rate)+'. A billion takes '+duration(1e9/p.rate)+'.',[['Your amount',compact(p.amount)],['One million at this rate',duration(1e6/p.rate)],['One billion at this rate',duration(1e9/p.rate)]],[{label:'One million',value:1e6},{label:'One billion',value:1e9}], 'Amount ÷ counting rate = seconds; seconds ÷ 86,400 = days.');break;}
 case 'real-cost':{const h=p.price/p.pay;set(h,['working hour','working hours'],'One way to see a price: the working time behind it.',[['Working days',fmt(h/p.hours,2)],['Purchase price',fmt(p.price,2)],['Hourly take-home pay',fmt(p.pay,2)]],{hours:h,day:p.hours},'Purchase price ÷ take-home hourly pay.');break;}
 case 'compound':{const series=compoundSeries(p);const last=series.at(-1);const real=last.total/Math.pow(1+p.inflation/100,last.x);set(last.total,'in your currency, in this scenario','Contributions and time shape the curve. Change one and watch.',[['Total contributed',fmt(last.paid,0)],['Growth / loss',fmt(last.total-last.paid,0)],['In today’s purchasing power',fmt(real,0)]],series,'Each month: balance × (1 + annual percent rate ÷ 1,200) + contribution. Real value = final balance ÷ (1 + inflation percent ÷ 100)^years.',['compound']);break;}
 case 'recurring':{const freq={daily:Y,weekly:Y/7,monthly:12,yearly:1}[p.frequency];const annual=p.cost*freq;set(annual*p.years,'in your currency, across the horizon','Repetition makes a small price large. Its value is yours to judge.',[['Per year',fmt(annual,2)],['Per month, average',fmt(annual/12,2)],['Occurrences',fmt(freq*p.years,0)]],[...Array.from({length:Math.floor(p.years)+1},(_,i)=>({x:i,total:annual*i,paid:annual*i})),...(Number.isInteger(p.years)?[]:[{x:p.years,total:annual*p.years,paid:annual*p.years}])], 'Cost × occurrences per year × years.');break;}
 case 'money-stack':{const notes=p.amount/p.note;const height=notes*.0043*.0254;set(height,['metre of banknotes','metres of banknotes'],'The denomination changes the stack. The amount stays the same.',[['Banknote equivalents',compact(notes)],['Eiffel Tower heights',fmt(height/330,2)],['Assumed thickness per note','≈ 0.109 mm']],{height},'Amount ÷ denomination × 0.0043 inches × 0.0254 metres per inch.',['money']);break;}
 case 'attention':{if(p.minutes>p.awake*60)throw new RangeError('Daily screen time exceeds the waking hours in this scenario. Adjust one of these inputs.');const hours=p.minutes/60*Y*p.years;set(hours/(24*Y),['full year (24 hours a day)','full years (24 hours a day)'],'The same time, in a different unit. What fills it is yours.',[['Total hours',compact(hours)],['Waking-day equivalents',fmt(hours/p.awake,0)],['Share of waking time',fmt(p.minutes/(p.awake*60)*100,1)+'%']],{fraction:p.minutes/(p.awake*60)},'Daily minutes ÷ 60 × 365.2425 × years. Full years = hours ÷ (24 × 365.2425).');break;}
 case 'habit':{const hours=p.minutes/60*p.days*(Y/7)*p.years;set(hours,['hour of practice','hours of practice'],'A repeated choice becomes part of a life. It need not be perfect.',[['Sessions',fmt(p.days*Y/7*p.years,0)],['Hours per year',fmt(p.minutes/60*p.days*Y/7,1)],['Full-day equivalents',fmt(hours/24,1)]],{count:p.days*Y/7*p.years},'Minutes ÷ 60 × days per week × (365.2425 ÷ 7) × years.');break;}
 case 'reading':{const pages=p.minutes*p.speed*Y*p.years;set(pages/p.pages,['book equivalent','book equivalents'],'A shelf becomes a library, one ordinary reading session at a time.',[['Pages read',compact(pages)],['Books per year',fmt(p.minutes*p.speed*Y/p.pages,1)],['Daily pages',fmt(p.minutes*p.speed,1)]],{count:pages/p.pages},'Daily minutes × pages per minute × 365.2425 × years ÷ pages per book.');break;}
 case 'reclaimed':{const sessions=p.minutes*Y*p.years/p.session;set(sessions,['session equivalent','session equivalents'],'It could be a walk, a talk, or nothing measurable.',[['Hours redirected',fmt(p.minutes/60*Y*p.years,1)],['Sessions per week',fmt(p.minutes*7/p.session,1)],['Minutes per session',fmt(p.session)]],{count:sessions},'Daily minutes × 365.2425 × years ÷ minutes per session.');break;}
 case 'together':{const visits=p.visits*p.years;set(visits*p.hours,['hour together in this scenario','hours together in this scenario'],'A relationship lives in moments. Make room for some.',[['Visits',fmt(visits,0)],['Full-day equivalents',fmt(visits*p.hours/24,1)],['Hours each year',fmt(p.visits*p.hours,1)]],{count:visits},'Visits per year × hours per visit × years.');break;}
 case 'shared-years':{const a=Math.max(0,p.milestoneA-p.ageA),b=Math.max(0,p.milestoneB-p.ageB);set(Math.min(a,b),['year of overlapping horizons','years of overlapping horizons'],'Two timelines, measured from the same now.',[['First horizon',plural(fmt(a),'year','years')],['Second horizon',plural(fmt(b),'year','years')],['Age difference',plural(fmt(Math.abs(p.ageA-p.ageB)),'year','years')]],[{label:'First person',value:a},{label:'Second person',value:b}], 'min(max(0, first milestone − first age), max(0, second milestone − second age)).');break;}
 case 'generations':{set(p.ago/p.generation,['generational interval','generational intervals'],'A historical distance becomes a chain of ordinary human lifetimes.',[['Years into the past',compact(p.ago)],['Lifetimes of 80 years',compact(p.ago/80)],['Years per generation',fmt(p.generation)]],{count:p.ago/p.generation},'Years into the past ÷ years per generation.');break;}
 case 'heartbeat':{const beats=p.rate*60*24*Y*p.years;set(beats,['beat at this constant rate','beats at this constant rate'],'A small repetition becomes a huge number, given time.',[['Per day',fmt(p.rate*1440,0)],['Per hour',fmt(p.rate*60,0)],['Time per beat',plural(fmt(60/p.rate,2),'second','seconds')]],{rate:p.rate},'Beats per minute × 60 × 24 × 365.2425 × years.');break;}
 case 'breathing':{const breaths=p.rate*1440*p.days;set(breaths,['breath at this constant rate','breaths at this constant rate'],'Sometimes perspective means getting closer to what is already happening.',[['Per day',fmt(p.rate*1440,0)],['Per hour',fmt(p.rate*60,0)],['Time per breath',plural(fmt(60/p.rate,2),'second','seconds')]],{rate:p.rate},'Breaths per minute × 60 × 24 × days.');break;}
 case 'water':{const litres=p.litres*Y*p.years;const m3=litres/1000;const diam=m3>0?2*Math.cbrt(3*m3/(4*Math.PI)):0;set(litres,['litre across the horizon','litres across the horizon'],'One daily amount can become a volume large enough to walk around.',[['Cubic metres',fmt(m3,2)],['Equivalent sphere diameter',fmt(diam,2)+' m'],['Pools (50 × 25 × 2 m)',fmt(litres/2.5e6,2)]],{volume:m3,diameter:diam},'Daily litres × 365.2425 × years. Sphere diameter = 2 × cube root(3 × m³ ÷ 4π).');break;}
 case 'energy':{const kwh=p.watts*p.hours*p.days/1000;set(kwh,['kilowatt-hour','kilowatt-hours'],'Power is a rate. Given time, it becomes energy.',[['Per day',fmt(p.watts*p.hours/1000,2)+' kWh'],['10 W light equivalent',plural(fmt(kwh/.01/24,1),'day','days')],['60 Wh battery equivalents',fmt(kwh/.06,1)]],{energy:kwh},'Watts × hours per day × days ÷ 1,000.',['energy']);break;}
 case 'chance':{const chance=p.probability/100;const prob=p.trials===0?0:chance===1?1:-Math.expm1(p.trials*Math.log1p(-chance));set(prob*100,'% chance of at least one success','A combined chance is not a promise. Each try stands alone.',[['Expected successes',fmt(p.trials*chance,2)],['Chance of none',fmt((1-prob)*100,2)+'%'],['Next-try chance',fmt(p.probability,2)+'%']],{fraction:prob},'1 − (1 − p)^n; zero tries gives zero chance of at least one success.',['chance']);break;}
 case 'population':{set(p.group*p.part/100,['person equivalent in this share','people equivalents in this share'],'A percentage can hide a crowd. Each person has a life.',[['Whole group',compact(p.group)],['People per dot',compact(p.group/100)],['Share selected',fmt(p.part,2)+'%']],{fraction:p.part/100},'Group size × selected percentage ÷ 100.');break;}
 default:throw Error('Perspective is unavailable');
 }
 return result;
}
