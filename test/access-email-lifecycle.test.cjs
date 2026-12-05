const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../functions/access-email.js'),'utf8');
function fixture({phase='pending',status=null,verified=true,disabled=false,provider='google.com',actor='owner@example.com',providerStatus=200,old=false}={}){
 const docs=new Map([['accessRequests/u',{status:'pending',email:'user@example.test'}]]),calls=[];
 if(status)docs.set('appAccess/u',{status,email:'user@example.test',updatedBy:'owner'});
 if(old)docs.set('accessEmailEvents/'+phase+'-u',{status:'sending',firstAttemptAt:Date.now()-21*3600000,leaseAt:0});
 const snapshot=p=>({exists:docs.has(p),data:()=>docs.get(p)});
 const db={doc:p=>({path:p,get:async()=>snapshot(p)}),runTransaction:async fn=>fn({get:async r=>snapshot(r.path),set:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})};
 const user={email:'user@example.test',emailVerified:verified,disabled,providerData:[{providerId:provider}]};
 const firestore=()=>db;firestore.FieldValue={serverTimestamp:()=>123};
 const admin={firestore,auth:()=>({getUser:async uid=>uid==='owner'?{...user,email:actor}:user})};
 const context={exports:{},require:n=>n==='firebase-admin'?admin:n==='firebase-functions/v2/firestore'?{onDocumentCreated:(o,f)=>f,onDocumentWritten:(o,f)=>f}:n==='firebase-functions/params'?{defineSecret:()=>({value:()=> 'test-secret'})}:require(n),Date,AbortSignal,fetch:async(url,options)=>{calls.push(JSON.parse(options.body));return {ok:providerStatus===200,status:providerStatus,json:async()=>({id:'test-provider'})}}};
 vm.runInNewContext(source,context);return{...context.exports,docs,calls,run:()=>context.exports._test.deliver('u',phase)};
}
test('a real pending request sends only an acknowledgement and duplicates are suppressed',async()=>{const f=fixture();await f.run();await f.run();assert.equal(f.calls.length,1);assert.match(f.calls[0].subject,/approval pending/);assert.doesNotMatch(f.calls[0].text,/Welcome!/);assert.equal(f.docs.get('accessEmailEvents/pending-u').status,'accepted')});
test('owner approval sends a separate welcome even for an older user',async()=>{const f=fixture({phase:'approved',status:'approved'});await f.run();await f.run();assert.equal(f.calls.length,1);assert.match(f.calls[0].subject,/approved/)});
test('a premature welcome and stale pending event cannot send',async()=>{for(const options of [{phase:'approved'},{status:'approved'},{phase:'approved',status:'pending'},{phase:'approved',status:'rejected'},{phase:'approved',status:'revoked'}]){const f=fixture(options);await f.run();assert.equal(f.calls.length,0)}});
test('unverified, disabled, password and non-owner approvals cannot send',async()=>{for(const options of [{verified:false},{disabled:true},{provider:'password'},{phase:'approved',status:'approved',actor:'other@example.test'}]){const f=fixture(options);await f.run();assert.equal(f.calls.length,0)}});
test('temporary provider failure is retriable and never marked accepted',async()=>{const f=fixture({providerStatus:503});await assert.rejects(f.run(),/access_email_retry/);assert.equal(f.docs.get('accessEmailEvents/pending-u').status,'retry')});
test('ambiguous delivery older than provider dedup window requires review',async()=>{const f=fixture({old:true});await f.run();assert.equal(f.calls.length,0);assert.equal(f.docs.get('accessEmailEvents/pending-u').status,'needs_review')});
test('permanent rejection stops retrying and does not claim delivered',async()=>{const f=fixture({providerStatus:422});await f.run();await f.run();assert.equal(f.calls.length,1);assert.equal(f.docs.get('accessEmailEvents/pending-u').status,'failed_permanent')});
test('updates that keep approval unchanged do not queue a welcome',async()=>{const f=fixture({phase:'approved',status:'approved'});await f.onAccessApprovedEmail({params:{uid:'u'},data:{before:{exists:true,data:()=>({status:'approved'})},after:{exists:true,data:()=>({status:'approved'})}}});assert.equal(f.calls.length,0)});
