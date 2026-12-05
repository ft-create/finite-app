/* Vulnerability disclosure (start-up ready B17).

   A stranger who finds a hole needs somewhere to send it. That is
   /.well-known/security.txt (RFC 9116) on the live site and SECURITY.md
   in the repo. Two ways it silently stops working, both caught here:

     · the file expires (RFC 9116 makes an expired file void) or names a
       contact other than the one the privacy page already publishes;
     · firebase.json hosting `ignore` drops it. The old pattern "**" + "/.*"
       ignored dotfiles by basename only, which happened to let
       .well-known through but ALSO served files inside any dot-directory
       (a stray public/.git/config would have gone live). The patterns now
       drop every dotfile and dot-directory except .well-known.

       node --test test/disclosure.test.cjs                         */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const field = (txt, k) => (txt.match(new RegExp('^' + k + ':\\s*(.+)$', 'mi')) || [])[1];

test('security.txt has a Contact that matches the public privacy page, and the RFC 9116 fields', () => {
  const txt = read('public/.well-known/security.txt');
  const privacy = read('public/privacy.html');
  const published = (privacy.match(/href="mailto:([^"]+)"/) || [])[1];
  assert.ok(published, 'privacy.html publishes no mailto contact');
  assert.equal(field(txt, 'Contact'), 'mailto:' + published);
  assert.equal(field(txt, 'Preferred-Languages'), 'en');
  assert.equal(field(txt, 'Canonical'), 'https://finite.example.com/.well-known/security.txt');
});

test('security.txt has not expired and expires within about a year', () => {
  const txt = read('public/.well-known/security.txt');
  const exp = Date.parse(field(txt, 'Expires'));
  assert.ok(Number.isFinite(exp), 'Expires is not an ISO date');
  assert.ok(exp > Date.now(), 'security.txt expired on ' + field(txt, 'Expires') + ' — renew it (OWNER-STEPS: yearly)');
  assert.ok(exp - Date.now() <= 370 * 864e5, 'Expires is more than a year out; RFC 9116 asks for less');
});

test('Firebase Hosting serves /.well-known/ and still drops every other dotfile', () => {
  const ignore = JSON.parse(read('firebase.json')).hosting.ignore;
  assert.equal(typeof path.matchesGlob, 'function', 'needs Node 22 (path.matchesGlob)');
  /* firebase-tools lists files with glob("**" + "/*", { dot: true, ignore }) */
  const ignored = f => ignore.some(g => path.matchesGlob(f, g));
  assert.equal(ignored('.well-known/security.txt'), false, '.well-known/security.txt would not be deployed');
  for (const f of ['.DS_Store', 'focus/.DS_Store', '.env', '.git/config', 'sub/.cache/x.js', 'node_modules/a/b.js', 'firebase.json'])
    assert.equal(ignored(f), true, f + ' would be deployed');
  for (const f of ['index.html', 'privacy.html', 'vendor/react/react.js'])
    assert.equal(ignored(f), false, f + ' would be dropped');
});

test('SECURITY.md exists, names the same contact and a response time', () => {
  const md = read('SECURITY.md');
  assert.match(md, /owner@example\.com/);
  assert.match(md, /Acknowledgement/i);
  assert.match(md, /security\.txt/);
});
