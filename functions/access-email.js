// Transactional admission mail. No private app records or marketing content.
const {onDocumentCreated,onDocumentWritten}=require('firebase-functions/v2/firestore');
const {defineSecret}=require('firebase-functions/params');
const admin=require('firebase-admin');
const crypto=require('node:crypto');
const key=defineSecret('RESEND_API_KEY');
const OWNER=(process.env.FINITE_OWNER_EMAIL||'owner@example.com').trim().toLowerCase();
const APP="Finite";
const URL=process.env.PUBLIC_APP_URL||'https://finite.example.com/';
const FROM=process.env.MAIL_FROM||'Finite <finite@example.com>';
const validUser=u=>!!u&&!u.disabled&&u.emailVerified&&u.providerData?.some(p=>p.providerId==='google.com');
function eligible(phase,user,request,access){
 if(!validUser(user))return false;
 if(phase==='pending')return request?.status==='pending'&&request.email===user.email&&(!access||access.status==='pending');
 return phase==='approved'&&access?.status==='approved'&&access.email===user.email;
}
function message(phase){
 const approved=phase==='approved';
 const subject=approved?`Your ${APP} access is approved`:`${APP}: approval pending`;
 const body=approved?`The owner approved your access. Sign in with the same Google account to open ${APP}.`:`Your request to use ${APP} is with the owner. You do not have access yet. One more email will follow if it is approved.`;
 const action=approved?'Open '+APP:'Check request status';
 const text=subject+'\n\n'+body+'\n\n'+action+': '+URL+'\n\nAn access notice, not a newsletter. Questions: '+OWNER;
 const html=`<!doctype html><html><body style="margin:0;background:#BDBEB9;font-family:Arial,sans-serif;color:#111111"><main style="max-width:560px;margin:32px auto;padding:32px;background:white;border-radius:20px"><p>${APP}</p><h1 style="font-size:26px">${subject}</h1><p style="line-height:1.6">${body}</p><p><a style="display:inline-block;background:#111111;color:#fff;padding:14px 20px;border-radius:10px;text-decoration:none" href="${URL}">${action}</a></p><p style="font-size:13px;line-height:1.6">An access notice, not a newsletter. Questions: ${OWNER}</p></main></body></html>`;
 return {subject,text,html};
}
async function deliver(uid,phase){
 const db=admin.firestore(),ref=db.doc('accessEmailEvents/'+phase+'-'+uid),now=Date.now(),claim=crypto.randomUUID();
 const acquired=await db.runTransaction(async tx=>{
  const snap=await tx.get(ref),d=snap.exists?snap.data():{};
  if(['accepted','skipped','failed_permanent','needs_review'].includes(d.status))return false;
  // Resend keys expire after 24 hours. Never automatically replay an ambiguous old delivery.
  if(d.firstAttemptAt&&now-d.firstAttemptAt>20*60*60*1000){tx.set(ref,{status:'needs_review'},{merge:true});return false;}
  if(d.status==='sending'&&now-d.leaseAt<180000)throw new Error('email_lease_busy');
  tx.set(ref,{uid,phase,status:'sending',claim,leaseAt:now,firstAttemptAt:d.firstAttemptAt||now,attempts:(d.attempts||0)+1},{merge:true});return true;
 });
 if(!acquired)return;
 const finish=values=>db.runTransaction(async tx=>{const s=await tx.get(ref);if(s.data()?.claim===claim)tx.set(ref,values,{merge:true});});
 try{
  const user=await admin.auth().getUser(uid);
  const [r,a]=await Promise.all([db.doc('accessRequests/'+uid).get(),db.doc('appAccess/'+uid).get()]);
  if(!eligible(phase,user,r.exists?r.data():null,a.exists?a.data():null)){await finish({status:'skipped'});return;}
  if(phase==='approved'){
   const actor=await admin.auth().getUser(a.data().updatedBy||'invalid');
   if(!validUser(actor)||actor.email!==OWNER){await finish({status:'skipped'});return;}
  }
  const res=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+key.value(),'Content-Type':'application/json','Idempotency-Key':APP.toLowerCase()+'-access-'+phase+'-'+uid},body:JSON.stringify({from:FROM,to:[user.email],reply_to:OWNER,...message(phase)})});
  if(res.ok){const result=await res.json();await finish({status:'accepted',providerMessageId:result.id||null,acceptedAt:admin.firestore.FieldValue.serverTimestamp()});return;}
  if(res.status>=400&&res.status<500&&![408,409,429].includes(res.status)){await finish({status:'failed_permanent',errorCode:'provider_'+res.status});return;}
  throw new Error('provider_retry');
 }catch(error){
  if(error.code==='auth/user-not-found'){await finish({status:'skipped'});return;}
  await finish({status:'retry',errorCode:'delivery_retry'});throw new Error('access_email_retry');
 }
}
exports.onAccessRequestedEmail=onDocumentCreated({document:'accessRequests/{uid}',secrets:[key],retry:true,timeoutSeconds:60},e=>e.data?deliver(e.params.uid,'pending'):null);
exports.onAccessApprovedEmail=onDocumentWritten({document:'appAccess/{uid}',secrets:[key],retry:true,timeoutSeconds:60},e=>{
 const before=e.data?.before.exists?e.data.before.data():null,after=e.data?.after.exists?e.data.after.data():null;
 if(after?.status==='approved'&&before?.status!=='approved')return deliver(e.params.uid,'approved');
 return null;
});
exports._test={eligible,message,deliver};
