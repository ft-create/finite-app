/* FINITE — optional Firebase client configuration.
 *
 * Leave every value empty to run fully on this device. Nothing is uploaded,
 * and no account is required. To turn sync on, copy firebase-config.example.js
 * over this file, or run `node scripts/apply-env.mjs` after filling `.env`
 * from `.env.example`.
 *
 * The values below are not privileged secrets: Firestore rules, App Check
 * and Cloud Functions are what keep a configured project private. Still,
 * do not commit a filled-in copy of a project you do not intend to publish.
 */
(function (root) {
  'use strict';

  root.FINITE_FIREBASE_CONFIG = {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  };

  /* reCAPTCHA v3 site key. App Check starts only when this is set. */
  root.FINITE_APPCHECK_SITE_KEY = '';

  /* The one Google account that can approve others, once sync is on.
     Must match FINITE_OWNER_EMAIL in functions and the address in
     firestore.rules (accessAdmin). */
  root.FINITE_OWNER_EMAIL = 'owner@example.com';

  /* Public origin used in share tags when you host the app. The committed
     pages use https://finite.example.com as a placeholder. */
  root.FINITE_PUBLIC_ORIGIN = 'https://finite.example.com';
})(typeof self !== 'undefined' ? self : this);
