'use strict';
/* WCAG 3.1.1 never-again (startup audit gap 2, I8): every HTML page Firebase
   Hosting serves from public/ declares its language, so a screen reader
   does not have to guess pronunciation. The app shell had none while
   Privacy and Terms did. The two shells stay byte-identical. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PUB = path.join(__dirname, '..', 'public');

function served(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue; // firebase.json "ignore"
    const p = path.join(dir, e.name);
    if (e.isDirectory()) served(p, out);
    else if (/\.html?$/i.test(e.name)) out.push(p);
  }
  return out;
}

test('every served HTML page has <html lang="en">', () => {
  const pages = served(PUB);
  assert.ok(pages.length >= 6, 'found ' + pages.length + ' pages');
  const missing = pages.filter(p => !/<html\b[^>]*\blang="en"[^>]*>/i.test(fs.readFileSync(p, 'utf8').slice(0, 2000)));
  assert.deepEqual(missing.map(p => path.relative(PUB, p)), []);
});

test('the app shell has lang="en" and its two copies stay identical', () => {
  const index = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.match(index.split('\n')[1], /^<html lang="en" class="approval-lock">$/);
  assert.equal(fs.readFileSync(path.join(PUB, 'Finite.dc.html'), 'utf8'), index);
});
