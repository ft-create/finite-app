
import {test,after,before} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDocFromServer,writeBatch,serverTimestamp,deleteDoc} from 'firebase/firestore';
const emulator=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(emulator||'',/^(127\.0\.0\.1|localhost):\d+$/,'Run only against a local Firestore emulator');
let env;
const google={email:'alice@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
const actor=(uid,email,extra={})=>env.authenticatedContext(uid,{...google,email,...extra}).firestore();
const protectedPath='finiteUsers/alice/finite/preferences';
before(async()=>{
 const [host,port]=emulator.split(':');
 env=await initializeTestEnvironment({projectId:'demo-finite-approval',firestore:{host,port:Number(port),rules:await readFile(new URL('../firestore.rules',import.meta.url),'utf8')}});
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),protectedPath),{fixture:true});});
});
after(async()=>{await env?.cleanup();});
test('pending, approval, rejection, restoration and revocation are enforced by the database',async()=>{
 const alice=actor('alice',google.email), owner=actor('owner','owner@example.com');
 const request={email:google.email,name:'Alice',status:'pending',requestedAt:serverTimestamp()};
 await assertFails(getDocFromServer(doc(env.unauthenticatedContext().firestore(),protectedPath)));
 await assertFails(getDocFromServer(doc(alice,protectedPath)));
 await assertSucceeds(setDoc(doc(alice,'accessRequests/alice'),request));
 await assertFails(setDoc(doc(alice,'accessRequests/bob'),request));
 await assertFails(setDoc(doc(alice,'accessRequests/alice'),{...request,status:'approved'}));
 let n=0;
 function decide(db,status,audit=true){
   const id='event'+(++n),batch=writeBatch(db);
   batch.set(doc(db,'appAccess/alice'),{email:google.email,status,updatedBy:'owner',updatedAt:serverTimestamp(),eventId:id});
   if(audit)batch.set(doc(db,'accessAudit',id),{actor:'owner',target:'alice',status,at:serverTimestamp()});
   return batch.commit();
 }
 await assertFails(decide(alice,'approved'));
 await assertFails(decide(actor('impostor','owner@example.com',{email_verified:false}),'approved'));
 await assertFails(decide(actor('password','owner@example.com',{firebase:{sign_in_provider:'password'}}),'approved'));
 await assertFails(decide(owner,'approved',false));
 await assertSucceeds(decide(owner,'approved'));
 await assertSucceeds(getDocFromServer(doc(alice,protectedPath)));
 await assertFails(getDocFromServer(doc(actor('bob','bob@example.test'),protectedPath)));
 await assertFails(getDocFromServer(doc(alice,'accessAudit','event1')));
 await assertSucceeds(decide(owner,'revoked'));
 // Same Firebase context/token: revocation must not wait for another sign-in.
 await assertFails(getDocFromServer(doc(alice,protectedPath)));
 await assertFails(deleteDoc(doc(alice,'appAccess/alice')));
 await assertFails(setDoc(doc(alice,'accessRequests/alice'),request));
 await assertSucceeds(decide(owner,'rejected'));
 await assertFails(getDocFromServer(doc(alice,protectedPath)));
 await assertSucceeds(decide(owner,'approved'));
 await assertSucceeds(getDocFromServer(doc(alice,protectedPath)));
 await assertFails(deleteDoc(doc(owner,'accessAudit','event'+n)));
 await assertFails(setDoc(doc(owner,'appAccess/owner'),{status:'revoked'}));
});


test('Den imports are owner-readable and erasable, never browser-authored or cross-account readable', async () => {
 const owner=actor('owner','owner@example.com');
 const path='finiteUsers/owner/denWork/den_t_fixture';
 await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),path),{id:'den_t_fixture',seconds:1500});});
 await assertSucceeds(getDocFromServer(doc(owner,path)));
 await assertFails(setDoc(doc(owner,path),{seconds:99999}));
 await assertFails(setDoc(doc(owner,'finiteUsers/owner/denWork/den_t_fake'),{seconds:10}));
 await assertFails(getDocFromServer(doc(actor('other','other@example.test'),path)));
 await assertSucceeds(deleteDoc(doc(owner,path)));
});
