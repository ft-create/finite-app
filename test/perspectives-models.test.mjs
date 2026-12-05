import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {MODELS, SCALE, YEAR_DAYS, C, LIGHT_YEAR, AU, SUN_DIAMETER} from '../public/perspectives/data.mjs';
import {calculate, defaults, validate, SPECS, compoundSeries, elapsedWeeks, parseDOB, fmt, duration} from '../public/perspectives/models.mjs';

const run=(id,values={},context={})=>calculate(id,{...defaults(id),...values},context);
const near=(actual,expected,tolerance=1e-10)=>assert.ok(Math.abs(actual-expected)<=tolerance*Math.max(1,Math.abs(expected)),`${actual} should equal ${expected}`);
function finiteTree(value,path='result'){
  if(typeof value==='number')assert.ok(Number.isFinite(value),`${path} must be finite`);
  else if(value&&typeof value==='object')for(const [key,item] of Object.entries(value))finiteTree(item,`${path}.${key}`);
}

test('all 30 library entries calculate with their defaults and every selectable reference',async t=>{
  assert.equal(MODELS.length,30);
  assert.equal(new Set(MODELS.map(m=>m.id)).size,30);
  assert.deepEqual(new Set(MODELS.map(m=>m.id)),new Set(Object.keys(SPECS)));
  for(const {id} of MODELS)await t.test(id,()=>{
    const input=defaults(id),before=structuredClone(input),result=calculate(id,input);
    assert.deepEqual(input,before,'calculation must not mutate saved inputs');
    assert.equal(result.id,id);
    assert.ok(result.value>=0);
    assert.ok(result.unit&&result.formula&&result.assumption&&result.prompt);
    finiteTree(result);
    for(const [,url] of result.sources)assert.equal(new URL(url).protocol,'https:');
    for(const field of SPECS[id].fields.filter(f=>f.type==='select')){
      for(const [option] of field.options)finiteTree(run(id,{[field.id]:option}));
    }
  });
});

test('every numerical field rejects blanks, coercible objects, non-finite and out-of-range input',()=>{
  for(const {id} of MODELS){
    for(const f of SPECS[id].fields){
      for(const bad of ['', '  ',null,undefined,true,[],{},NaN,Infinity,-Infinity]){
        assert.throws(()=>validate(id,{...defaults(id),[f.id]:bad}),RangeError,`${id}.${f.id}: ${String(bad)}`);
      }
      if(f.type==='number'){
        for(const bad of [f.min-Math.max(1,f.step),f.max+Math.max(1,f.step)])assert.throws(()=>run(id,{[f.id]:bad}),RangeError);
        assert.equal(validate(id,{[f.id]:String(f.value)})[f.id],f.value);
        for(const boundary of [f.min,f.max])assert.equal(validate(id,{[f.id]:boundary})[f.id],boundary);
      }else assert.throws(()=>run(id,{[f.id]:'not-an-option'}),RangeError);
    }
  }
  for(const id of ['missing','__proto__','toString'])assert.throws(()=>calculate(id,{}),RangeError);
  for(const invalid of [null,[],true,1])assert.throws(()=>validate('day',invalid),RangeError);
});

test('profile defaults accept only usable values and remain independent',()=>{
  assert.equal(defaults('life-weeks',{age:0,horizon:95}).age,0);
  assert.equal(defaults('life-weeks',{age:-1,horizon:Infinity}).age,35);
  assert.equal(defaults('human-scale',{height:0}).height,1.7);
  assert.equal(defaults('real-cost',{pay:NaN}).pay,25);
  const first=defaults('day');first.sleep=1;
  assert.equal(defaults('day').sleep,8);
  assert.equal(calculate('day').value,5);
});

test('zero horizons stay finite and do not invent repetitions or contributions',()=>{
  for(const {id} of MODELS.filter(m=>SPECS[m.id].fields.some(f=>f.id==='years'))){
    const result=run(id,{years:0});
    assert.equal(result.value,id==='compound'?1000:0,id);
    finiteTree(result);
  }
  for(const [id,values] of [['energy',{days:0}],['breathing',{days:0}],['water',{litres:0}],['steps',{steps:0}],['reading',{minutes:0}],['habit',{days:0}],['together',{visits:0}],['population',{part:0}],['real-cost',{price:0}]])assert.equal(run(id,values).value,0,id);
});

test('day and attention budgets cannot exceed the time available',()=>{
  assert.equal(run('day',{sleep:8,work:8,care:4,travel:4}).value,0);
  assert.throws(()=>run('day',{sleep:8,work:8,care:5,travel:4}),/25 hours/);
  assert.equal(run('day',{sleep:0,work:0,care:0,travel:0}).value,24);
  assert.throws(()=>run('attention',{minutes:961,awake:16}),/exceeds/);
  const entire=run('attention',{minutes:960,awake:16,years:1});
  near(entire.plot.fraction,1);
  near(entire.value,2/3);
  near(run('attention',{minutes:120,years:30}).value,2.5);
});

test('civil birth dates reject rollover, handle early years, and preserve leap days',()=>{
  for(const bad of ['2023-02-29','1900-02-29','2000-13-01','2026-00-01','2026-04-31','0000-01-01','2026-9-1','today',null])assert.equal(parseDOB(bad),null,String(bad));
  assert.equal(parseDOB('2000-02-29').toISOString(),'2000-02-29T00:00:00.000Z');
  assert.equal(parseDOB('0099-01-01').getUTCFullYear(),99);
  assert.equal(elapsedWeeks('2026-09-13',new Date(2026,8,12,12)),null);
  assert.equal(elapsedWeeks('2026-09-12',new Date(2026,8,12,12)),0);
  assert.equal(elapsedWeeks('2000-01-01',new Date(NaN)),null);
});

test('elapsed weeks count civil dates across DST and positive UTC offsets',()=>{
  const url=new URL('../public/perspectives/models.mjs',import.meta.url).href;
  const script=`import {elapsedWeeks} from ${JSON.stringify(url)}; console.log(JSON.stringify([elapsedWeeks('2024-03-01',new Date(2024,2,15,12)),elapsedWeeks('2024-03-15',new Date(2024,2,15,0))]));`;
  for(const TZ of ['America/New_York','Pacific/Auckland','UTC']){
    const output=execFileSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,TZ},encoding:'utf8'});
    assert.deepEqual(JSON.parse(output),[2,0],TZ);
  }
});

test('life-week counts respect actual dates, partial weeks, and reached milestones',()=>{
  near(run('life-weeks',{age:0,horizon:80}).plot.total,4174.2);
  assert.equal(run('life-weeks',{age:90,horizon:80}).value,0);
  const reached=run('life-weeks',{age:0,horizon:1},{dob:'2000-02-29',now:new Date(2001,1,28,12)});
  near(reached.plot.total,365/7);
  assert.equal(reached.value,0);
  assert.match(reached.text,/has been reached/);
  const earlier=run('life-weeks',{age:120,horizon:80},{dob:'2000-01-01',now:new Date(2020,0,1,12)});
  assert.ok(earlier.value>3000);
  assert.doesNotMatch(earlier.text,/has been reached/);
  const fractional=run('life-weeks',{age:0,horizon:1.5},{dob:'2020-01-01',now:new Date(2020,0,1,12)});
  near(fractional.plot.total,548.5/7);
  assert.throws(()=>run('life-weeks',{}, {dob:'2023-02-29'}),RangeError);
  assert.throws(()=>run('life-weeks',{}, {dob:'2027-01-01',now:new Date(2026,0,1)}),RangeError);
});

test('physical references consistently distinguish civil years, Julian years and exact units',()=>{
  assert.equal(YEAR_DAYS,365.2425);
  assert.equal(C,299792458);
  assert.equal(LIGHT_YEAR,9460730472580800);
  assert.equal(AU,149597870700);
  assert.equal(SUN_DIAMETER,1391400000);
  assert.ok(SCALE.every((s,i)=>s.value>0&&(!i||s.value>SCALE[i-1].value)));
  assert.ok(run('scale').value>41&&run('scale').value<42);
  near(run('light',{destination:'moon'}).value,1.2822203819416964);
  near(run('light',{destination:'sun'}).value,499.00478383615643);
  near(run('light',{destination:'proxima',speed:1}).value/(365.25*86400),425);
  const street=run('solar',{sun:1});
  near(street.value,107.51607783527382);
  near(street.plot.find(p=>p.label==='Earth').diameter,0.009157682909299986);
  near(run('solar',{sun:2}).value,street.value*2);
  near(run('human-scale',{object:'earth',height:2}).value,6371000);
});

test('deep-time clocks use declared scales rather than rounded display values',()=>{
  near(run('cosmic-calendar',{life:80}).value,0.18281739130434782);
  near(run('earth-clock',{history:300000}).value,5.709251101321586);
  assert.equal(run('earth-clock',{history:4540000000}).value,86400);
  assert.equal(run('deep-time',{reference:'second'}).plot[0].value,1);
  assert.equal(run('deep-time',{reference:'universe'}).value,13.8e9);
  near(run('million-billion',{amount:1e6,rate:1}).value,11.574074074074074);
  near(run('million-billion',{amount:1e9,rate:1}).value/365.2425,31.688738506811433);
});

test('compounding agrees with an independent annuity formula and contribution timing',()=>{
  const years=30,monthlyRate=.05/12,months=360,growth=(1+monthlyRate)**months;
  const expected=1000*growth+100*(growth-1)/monthlyRate;
  near(run('compound',{years}).value,expected);
  const zero=run('compound',{initial:1000,monthly:100,rate:0,years:2});
  assert.equal(zero.value,3400);
  assert.equal(zero.plot.at(-1).paid,3400);
  const month=compoundSeries({initial:100,monthly:10,rate:12,years:1/12});
  near(month.at(-1).total,111);
  near(month.at(-1).x,1/12);
  const loss=run('compound',{initial:1000,monthly:0,rate:-12,years:1});
  near(loss.value,1000*.99**12);
  const half=run('compound',{initial:1000,monthly:0,rate:0,years:.5,inflation:10});
  assert.equal(half.metrics.find(([k])=>k==='In today’s purchasing power')[1],fmt(1000/Math.sqrt(1.1),0));
  assert.throws(()=>run('compound',{years:.04}),/whole number of months/);
  assert.throws(()=>compoundSeries({years:Infinity}),RangeError);
});

test('recurring expenses preserve frequency and partial-year chart endpoints',()=>{
  assert.equal(run('recurring',{cost:10,frequency:'monthly',years:1}).value,120);
  near(run('recurring',{cost:7,frequency:'weekly',years:1}).value,365.2425);
  const quarter=run('recurring',{cost:10,frequency:'monthly',years:.25});
  assert.equal(quarter.value,30);
  assert.deepEqual(quarter.plot.at(-1),{x:.25,total:30,paid:30});
  assert.equal(run('real-cost',{price:250,pay:25,hours:5}).metrics[0][1],'2');
  near(run('money-stack',{amount:100,note:100}).value,.00010922);
  near(run('money-stack',{amount:100,note:1}).value,.010922);
});

test('repetition, relationships, volume and energy keep units consistent',()=>{
  near(run('habit',{minutes:60,days:7,years:1}).value,365.2425);
  near(run('reading',{minutes:1,speed:1,pages:365.2425,years:1}).value,1);
  near(run('reclaimed',{minutes:60,session:60,years:1}).value,365.2425);
  assert.equal(run('together',{visits:12,hours:3,years:20}).value,720);
  assert.equal(run('shared-years',{ageA:90,milestoneA:80}).value,0);
  assert.equal(run('shared-years',{ageA:35,ageB:65,milestoneA:85,milestoneB:85}).value,20);
  assert.equal(run('generations',{ago:1000,generation:25}).value,40);
  assert.equal(run('seasons',{age:85,horizon:80}).value,0);
  assert.equal(run('heartbeat',{rate:1*60,years:1}).value,31556952);
  assert.equal(run('breathing',{rate:14,days:1}).value,20160);
  const water=run('water',{litres:1000,years:1});
  near(water.plot.volume,365.2425);
  near(4/3*Math.PI*(water.plot.diameter/2)**3,365.2425);
  near(run('energy',{watts:40,hours:5,days:1}).value,.2);
  near(run('steps',{steps:1000,stride:1,years:1}).value,365.2425);
  near(run('journey-distance',{distance:1,years:1}).value,365.2425);
});

test('independent probability stays stable for empty, impossible, certain and rare events',()=>{
  assert.equal(run('chance',{probability:100,trials:0}).value,0);
  assert.equal(run('chance',{probability:0,trials:100000}).value,0);
  assert.equal(run('chance',{probability:100,trials:100000}).value,100);
  near(run('chance',{probability:50,trials:2}).value,75);
  near(run('chance',{probability:1,trials:100}).value,63.39676587267705);
  near(run('chance',{probability:1e-12,trials:100000}).value,9.999999995e-8,1e-15);
  assert.throws(()=>run('chance',{trials:1.5}),/whole number/);
  assert.throws(()=>run('population',{group:1.5}),/whole number/);
  assert.equal(run('population',{group:1,part:100}).value,1);
  assert.equal(run('population',{group:10,part:5}).value,.5);
});

test('very small positive measurements remain visible and invalid durations stay unavailable',()=>{
  assert.notEqual(fmt(2e-15),'0');
  assert.notEqual(fmt(1e-8,6),'0');
  assert.equal(fmt(0),'0');
  assert.equal(fmt(NaN),'—');
  assert.equal(duration(Infinity),'—');
  assert.equal(duration(-1),'—');
});
