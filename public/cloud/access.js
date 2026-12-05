(function(){
const OWNER=String((typeof self!=='undefined'&&self.FINITE_OWNER_EMAIL)||'owner@example.com').trim().toLowerCase();
const isOwner=u=>String(u?.email||'').trim().toLowerCase()===OWNER;
const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
function requireApprovedAccess(sync){
  return new Promise(resolve=>{
    const gate=document.getElementById('finite-access-gate');let openedUid='',busy=false,message='',requested=false,checkedFor='',healedFor='';
    const draw=()=>{
      const user=sync.user,ready=!!sync.localOnly||(sync.approved&&navigator.onLine);
      const different=false; // Finite restores only the approved UID namespace.
      if(ready&&openedUid&&openedUid!==user.uid){location.reload();return;}
      document.documentElement.classList.toggle('approval-lock',!ready||!!different);gate.hidden=ready&&!different;
      if(ready&&!different){mountAccessAdmin(sync);if(user){if(openedUid&&openedUid!==user.uid){location.reload();return;}openedUid=user.uid;}resolve();return;}
      /* A request survives a reload: read the person's own request record once,
         so the gate never offers "Request access" again for a request already sent. */
      if(user&&sync.accessStatus==='pending'&&checkedFor!==user.uid&&typeof sync.hasRequestedAccess==='function'){checkedFor=user.uid;sync.hasRequestedAccess().then(r=>{if(r){requested=true;draw()}})}
      /* The owner's own account is approved by design and never asked to wait. If the
         gate still holds it (a stale "offline" state after the app was resumed, or an
         approval check that never settled), run the approval check again, once per
         sitting, instead of showing a request the owner cannot act on. */
      const owner=isOwner(user),stuck=user&&navigator.onLine&&!sync.accessError&&!['checking','approved','google-required'].includes(sync.accessStatus);
      if(stuck&&(owner||sync.accessStatus==='offline')&&healedFor!==user.uid&&typeof sync._setUser==='function'){healedFor=user.uid;Promise.resolve().then(()=>sync._setUser(user));}
      const mark=node('img');mark.src='/icons/finite-allotment-tile.svg?v=allotment';mark.width=64;mark.height=64;mark.alt='';gate.replaceChildren(mark,node('h1','Finite'),node('p','Measuring Life. Your private space.'));
      const status=different?'This device has another account’s notes. Use that account to back up and clear its local notes before switching.':sync.accessError||message||(!navigator.onLine?'Reconnect to verify your approval.':!sync.ready&&!sync._fb?'Connecting to Google…':!user?'Sign in with Google. The owner approves who can use Finite.':owner||sync.accessStatus==='checking'||sync.accessStatus==='offline'?'Checking your approval…':sync.accessStatus==='approved'?'Opening Finite…':sync.accessStatus==='revoked'?'Your access has been revoked. Your saved records are kept.':sync.accessStatus==='rejected'?'Your request was not approved.':sync.accessStatus==='google-required'?'Finite needs a verified Google account. Use a different account to continue.':requested?'Your request is with the owner. You’ll get an email when it’s approved.':'Your account needs the owner’s approval.');
      gate.append(node('p',status));
      /* Say which account this is, so "approval" is never a mystery about an address. */
      if(user?.email){const who=node('p','Signed in as '+user.email);who.className='access-account';gate.append(who);}
      const button=(label,fn)=>{const b=node('button',label);b.className=label==='Sign in with Google'?'google-button':'outline-btn';if(label==='Sign in with Google'){const icon=node('span');icon.setAttribute('aria-hidden','true');icon.className='google-letter';icon.innerHTML='<svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">\n        <path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-2.8-.4-4H24v7.6h12c-.2 2-1.5 5-4.8 7l7.3 5.7c4.3-4 6.6-9.8 6.6-16.3z"/>\n        <path fill="#34A853" d="M24 46c5.9 0 10.8-1.9 14.5-5.2l-7.3-5.7c-2 1.4-4.6 2.3-7.2 2.3-5.7 0-10.5-3.7-12.2-8.9l-7.5 5.8C8 41.5 15.4 46 24 46z"/>\n        <path fill="#FBBC05" d="M11.8 28.5A13.5 13.5 0 0 1 11.1 24c0-1.6.3-3.1.7-4.5l-7.5-5.8A22 22 0 0 0 2 24c0 3.6.9 6.9 2.3 10.3z"/>\n        <path fill="#EA4335" d="M24 10.3c4 0 6.8 1.7 8.4 3.2l6.4-6.2C34.8 3.7 29.9 2 24 2 15.4 2 8 6.5 4.3 13.7l7.5 5.8C13.5 14.2 18.3 10.3 24 10.3z"/>\n      </svg>';b.prepend(icon)}b.disabled=busy||!navigator.onLine;b.onclick=async()=>{busy=true;message='';draw();try{await fn()}catch(e){message=e.message||'That did not finish. Please try again.'}finally{busy=false;draw()}};gate.append(b)};
      if(!user&&sync._fb)button('Sign in with Google',()=>sync.signInWithGoogle());
      if(user&&!owner&&sync.accessStatus==='pending'&&!requested)button('Request access',async()=>{await sync.requestAccess();requested=true;message=''});
      if(user)button('Use a different account',()=>sync.signOut());
      /* Only where reloading can help: offline, a connection error, or Google not reachable. */
      if(!navigator.onLine||sync.accessError||(!sync.ready&&!sync._fb)||!sync._fb)button('Try again',()=>location.reload());
      const privacy=node('a','Privacy');privacy.href='/privacy.html';gate.append(privacy);const terms=node('a','Terms');terms.href='/terms.html';gate.append(terms);
    };
    sync.onAccess=draw;
    window.addEventListener('offline',()=>{if(navigator.onLine)return;healedFor='';sync.approved=false;sync._unsub.forEach(f=>f());sync._unsub=[];sync.accessStatus='offline';draw()});
    window.addEventListener('online',()=>sync._setUser(sync._fb?.auth.currentUser));
    sync.init().then(draw);draw();
  });
}
function mountAccessAdmin(sync){
 if(!isOwner(sync.user)||!sync.approved||document.getElementById('finite-admin-button'))return;
 const launch=node('button','Admin');launch.type='button';launch.className='auth-btn';launch.id='finite-admin-button';
 document.body.append(launch);
 launch.onclick=()=>{
  const dialog=node('dialog');dialog.className='finite-admin-dialog';dialog.setAttribute('aria-label','Finite access administration');document.body.append(dialog);let stop=()=>{},busy=false,current;
  const close=()=>{stop();dialog.close();dialog.remove()};dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
  const draw=state=>{
   current=state;dialog.replaceChildren(node('h2','Who can use Finite'),node('p','Only you decide who gets in. Private records are never shown here.'));
   const done=node('button','Close');done.disabled=busy;done.onclick=close;dialog.append(done);
   if(state.error)dialog.append(node('p',state.error));
   const decisions=new Map(state.decisions.map(d=>[d.id,d]));
   const people=state.requests.filter(r=>r.id!==sync.user.uid);
   if(!people.length)dialog.append(node('p','No access requests yet.'));
   people.forEach(p=>{
    const status=decisions.get(p.id)?.status||'pending',card=node('article');card.append(node('strong',p.name||p.email),node('small',p.email),node('p',(v=>String(v||'').charAt(0).toUpperCase()+String(v||'').slice(1))(status)));
    const actions=status==='pending'?[['Approve','approved'],['Reject','rejected']]:status==='approved'?[['Revoke access','revoked']]:[['Restore access','approved']];
    for(const [label,value]of actions){const b=node('button',label);b.disabled=busy||!!state.error;b.onclick=async()=>{if(value!=='approved'&&!confirm(`${label} for ${p.name||p.email}? Their records will remain.`))return;busy=true;draw(current);try{await sync.decideAccess(p,value)}catch(e){current={...current,error:e.message}}finally{busy=false;draw(current)}};card.append(b)}dialog.append(card);
   });
   const history=node('details'),summary=node('summary','Access history');history.append(summary);
   [...state.audit].sort((a,b)=>(b.at?.seconds||0)-(a.at?.seconds||0)).slice(0,50).forEach(a=>{const line=node('p',`${(v=>String(v||'').charAt(0).toUpperCase()+String(v||'').slice(1))(a.status)} · ${state.requests.find(r=>r.id===a.target)?.email||a.target}`);line.append(node('small',`${a.at?.toDate?.().toLocaleString()||'Saving…'} · ${a.actor===sync.user.uid?'by you':'by an administrator'}`));history.append(line)});dialog.append(history);
  };
  stop=sync.watchAccessAdmin(draw);dialog.showModal();
 };
}

window.FiniteAccess={ready:new Promise(resolve=>{document.addEventListener('DOMContentLoaded',()=>requireApprovedAccess(window.FiniteSync).then(resolve),{once:true})})};
})();
