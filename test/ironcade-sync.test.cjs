const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('public/cloud/sync.js','utf8');
function fixture(){
  const listeners=new Map(),writes=[];
  const context={console,setTimeout,clearTimeout,navigator:{onLine:true},crypto:{randomUUID:()=> 'request-id'}};
  vm.createContext(context);vm.runInContext(source,context);
  const sync=context.FiniteSync;
  sync._fb={db:{},fs:{doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),onSnapshot:(p,next)=>{listeners.set(p,next);return()=>listeners.delete(p)},setDoc:async(p,data,options)=>writes.push({p,data,options})}};
  sync.user={uid:'u1'};sync.approved=true;
  return {sync,context,listeners,writes};
}
test('refresh writes only a marker in the current approved account',async()=>{
  const h=fixture();await h.sync.requestIroncadeRefresh();
  assert.equal(h.writes[0].p,'finiteUsers/u1/finite/preferences');
  assert.equal(JSON.stringify(h.writes[0].data),'{"ironcadeRefreshId":"request-id"}');
  h.sync.approved=false;await assert.rejects(()=>h.sync.requestIroncadeRefresh());
  h.sync.approved=true;h.context.navigator.onLine=false;await assert.rejects(()=>h.sync.requestIroncadeRefresh());
  assert.equal(h.writes.length,1);
});
test('the private minute mirror is subscribed, removals clear it, and old-account callbacks cannot leak',async()=>{
  const h=fixture(),seen=[];h.sync.onRemoteIroncade=d=>seen.push(d);await h.sync._subscribe();
  const listener=h.listeners.get('finiteUsers/u1/external/ironcade');assert.equal(typeof listener,'function');
  const value={days:{'2026-10-13':{fitnessMin:30}}};listener({exists:()=>true,data:()=>value});
  assert.equal(seen.at(-1),value);listener({exists:()=>false});assert.equal(seen.at(-1),null);
  await h.sync._setUser(null);assert.equal(seen.at(-1),null);const count=seen.length;
  listener({exists:()=>true,data:()=>value});assert.equal(seen.length,count);
});
