/* Deploy by name: the owner rule is that functions are never deployed
   wholesale. scripts/deploy.sh and package.json deploy:functions list
   every function explicitly; this fails if that list and the exports of
   index.js ever differ (a new function nobody can deploy, or a stale name
   the CLI would refuse).

       node --test functions/test/deploy-by-name.test.js           */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-finite-test';
const ROOT = path.join(__dirname, '..', '..');
const exported = () => Object.keys(require('../index.js')).sort();

test('scripts/deploy.sh FUNCTIONS lists exactly the exports of functions/index.js', () => {
  const sh = fs.readFileSync(path.join(ROOT, 'scripts', 'deploy.sh'), 'utf8');
  const m = sh.match(/^FUNCTIONS=\(([\s\S]*?)\)/m);
  assert.ok(m, 'deploy.sh has no FUNCTIONS=( ... ) list');
  const listed = m[1].split(/\s+/).filter(Boolean).sort();
  assert.deepEqual(listed, exported());
});

test('package.json deploy:functions names exactly the exports of functions/index.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const cmd = pkg.scripts['deploy:functions'];
  const only = cmd.match(/--only\s+(\S+)/)[1].split(',');
  for (const t of only) assert.match(t, /^functions:[A-Za-z0-9_-]+$/, 'not a named function target: ' + t);
  assert.deepEqual(only.map(t => t.slice('functions:'.length)).sort(), exported());
});
