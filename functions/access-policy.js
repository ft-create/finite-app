const OWNER=(process.env.FINITE_OWNER_EMAIL||'owner@example.com').trim().toLowerCase();
async function approvedEmailRecipient(user,db){
  if(!user?.emailVerified||!user.providerData?.some(p=>p.providerId==='google.com'))return false;
  if(String(user.email||'').trim().toLowerCase()===OWNER)return true;
  const snapshot=await db.doc('appAccess/'+user.uid).get();
  const access=snapshot.exists?snapshot.data():null;
  return access?.status==='approved'&&access.email===user.email;
}
module.exports={approvedEmailRecipient};
