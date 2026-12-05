/* Copy to firebase-config.js, or generate that file with
   node scripts/apply-env.mjs
   Replace every YOUR_ value. owner@example.com is the placeholder admin. */
(function (root) {
  'use strict';

  root.FINITE_FIREBASE_CONFIG = {
    apiKey: 'YOUR_WEB_API_KEY',
    authDomain: 'YOUR_AUTH_DOMAIN',
    projectId: 'YOUR_FIREBASE_PROJECT_ID',
    storageBucket: 'YOUR_FIREBASE_PROJECT_ID.firebasestorage.app',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID'
  };

  root.FINITE_APPCHECK_SITE_KEY = '';
  root.FINITE_OWNER_EMAIL = 'owner@example.com';
  root.FINITE_PUBLIC_ORIGIN = 'https://finite.example.com';
})(typeof self !== 'undefined' ? self : this);
