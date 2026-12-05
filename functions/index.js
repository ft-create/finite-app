/* ══════════════════════════════════════════════════════════════════════
   FINITE — Cloud Functions.

   One job: send a welcome email once, when an account is created. There
   is nothing else here, and the absence is deliberate. Finite computes
   its lifespan figures on the client from a published life table, keeps
   every document owner-only, and now erases accounts client-side too, so
   there is no server-side scoring, no admin surface and no shared state
   for a function to arbitrate.

   Account deletion in particular is NOT here. It looks like the obvious
   candidate for a trigger — IRONCADE uses one — but that is because
   IRONCADE has groups and seasons whose history belongs to other people.
   Finite has none. Every document belongs to exactly one person, so the
   owner can erase all of it directly and a backend would only add a
   component that can be down when someone is trying to leave.
   ══════════════════════════════════════════════════════════════════════ */
const admin = require('firebase-admin');
admin.initializeApp();

/* Cost ceiling. Every function here is a trigger that does a few
   milliseconds of work for one person; none needs more than a handful of
   instances, and without a ceiling a write storm (or a loop) scales them
   until the bill notices. setGlobalOptions must run BEFORE the modules
   below are required: a v2 function copies the global options into its
   deploy manifest at the moment it is defined. The one v1 function
   (welcome-email.js) cannot inherit v2 globals, so it sets the same
   ceiling itself through runWith. functions/test/max-instances.test.js
   fails if any export ends up without a ceiling. */
const { setGlobalOptions } = require('firebase-functions/v2');
const MAX_INSTANCES = 5;
setGlobalOptions({ maxInstances: MAX_INSTANCES });

exports.sendWelcomeEmail = require('./welcome-email');
exports.onEmailEvent = require('./email-events').onEmailEvent;


// Admission messages follow saved requests and owner decisions.
exports.onAccessRequestedEmail=require('./access-email').onAccessRequestedEmail;
exports.onAccessApprovedEmail=require('./access-email').onAccessApprovedEmail;

/* The IronCade bridge — the one thing here that is not mail. Opt-in,
   server-to-server, and only for Fitness and Meditation sessions; see
   ironcade-bridge.js. The bridge URL is IRONCADE_BRIDGE_URL; empty does nothing. Deploys as
   onFocusSessionWritten, onIronCadePreferencesWritten and pullIronCadeMinutesDaily. */
Object.assign(exports, require('./ironcade-bridge').functions);

Object.assign(exports, require('./den-bridge').functions);
