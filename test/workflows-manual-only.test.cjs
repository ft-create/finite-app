/* Local-only testing and deploys: GitHub Actions are a manual backup, never an automatic
   cost. Every workflow under .github/workflows may be started only by
   hand (workflow_dispatch). A push, pull_request, schedule, workflow_run
   or workflow_call trigger added back by anyone, Dependabot included,
   fails here.

   The release itself is scripts/release.sh, which runs the gate the
   workflow used to run and then the existing deploy path. The docs that
   tell a person how to release must keep naming it.

       node --test test/workflows-manual-only.test.cjs            */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const WORKFLOWS = fs.readdirSync(path.join(ROOT, '.github/workflows')).filter(f => /\.ya?ml$/.test(f));
const AUTOMATIC = ['push', 'pull_request', 'pull_request_target', 'schedule', 'workflow_run', 'workflow_call', 'repository_dispatch'];

/* The top-level `on:` block of a workflow: the lines after `on:` up to the
   next top-level key. Returns its trigger keys (the two-space-indented
   ones), or the inline form (`on: push`, `on: [push, pull_request]`). */
function triggers(yaml) {
  const lines = yaml.split('\n');
  const at = lines.findIndex(l => /^on:/.test(l));
  assert.ok(at >= 0, 'no top-level on: block');
  const inline = /^on:\s*(.+)$/.exec(lines[at]);
  if (inline && inline[1].replace(/#.*$/, '').trim()) return inline[1].replace(/#.*$/, '').replace(/[[\]]/g, '').split(',').map(s => s.trim());
  const keys = [];
  for (let i = at + 1; i < lines.length && !/^\S/.test(lines[i]); i++) {
    const m = /^  ([\w-]+):/.exec(lines[i]);
    if (m) keys.push(m[1]);
  }
  return keys;
}

test('the parser: block and inline forms', () => {
  assert.deepEqual(triggers('name: x\non:\n  push:\n    branches: [main]\n  workflow_dispatch:\njobs:\n'), ['push', 'workflow_dispatch']);
  assert.deepEqual(triggers('on: [push, pull_request]\njobs:\n'), ['push', 'pull_request']);
  assert.deepEqual(triggers('on: push\n'), ['push']);
});

test('every workflow runs only when a person starts it', () => {
  assert.ok(WORKFLOWS.length >= 1, 'no workflows found');
  for (const f of WORKFLOWS) {
    const t = triggers(read(path.join('.github/workflows', f)));
    assert.deepEqual(t, ['workflow_dispatch'], f + ' triggers: ' + t.join(', ') + ' — only workflow_dispatch is allowed');
    for (const a of AUTOMATIC) assert.ok(!t.includes(a), f + ' must not run on ' + a);
  }
});

test('Dependabot still proposes updates, and no workflow runs on its PRs', () => {
  const y = read('.github/dependabot.yml');
  assert.match(y, /package-ecosystem:\s*npm/);
  assert.match(y, /package-ecosystem:\s*github-actions/);
  /* a pull_request trigger anywhere would run on Dependabot's PRs */
  for (const f of WORKFLOWS) assert.ok(!/^\s+pull_request(_target)?:/m.test(read(path.join('.github/workflows', f))), f + ' has a pull_request trigger');
});

test('scripts/release.sh runs the whole gate, then the existing deploy path', () => {
  const s = read('scripts/release.sh');
  assert.match(s, /^#!\/usr\/bin\/env bash/, 'bash shebang');
  for (const gate of ['test/sw-version-moves.mjs', 'npm --prefix functions ci', 'test:functions', 'npm ci --no-audit --no-fund', 'test:audit', 'playwright install chromium', 'test/access-*.test.cjs', 'npm test', 'emulators:exec --only firestore', 'test/rules.test.js', 'security/access-approval.test.mjs'])
    assert.ok(s.includes(gate), 'release.sh runs ' + gate);
  assert.match(s, /bash scripts\/deploy\.sh/, 'deploys through scripts/deploy.sh');
  assert.ok(!/firebase deploy/.test(s.split('\n').filter(l => !/^\s*#/.test(l)).join('\n')), 'release.sh never calls firebase deploy itself');
  const d = read('scripts/deploy.sh');
  assert.match(d, /FINITE_TESTS_DONE/, 'deploy.sh honours the release gate');
  assert.match(d, /FINITE_RELEASE_HEAD/, 'deploy.sh refuses if HEAD moved after the gate');
});

test('the docs tell a person to release locally with scripts/release.sh', () => {
  for (const doc of ['README.md', 'CLAUDE.md', 'DEPLOY.md', 'public/README.md'])
    assert.match(read(doc), /scripts\/release\.sh/, doc + ' names scripts/release.sh');
  assert.match(read('CLAUDE.md'), /workflow_dispatch/, 'CLAUDE.md states the manual-only rule');
});
