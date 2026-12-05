// Kept as a no-op during migration; Google account creation is not approval.
const functionsV1=require('firebase-functions/v1');
// maxInstances: the same cost ceiling as functions/index.js setGlobalOptions (v1 cannot inherit it).
module.exports=functionsV1.runWith({maxInstances:5}).auth.user().onCreate(async()=>null);
