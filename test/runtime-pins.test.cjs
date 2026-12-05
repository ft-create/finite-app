/* Runtime and dependency hygiene (start-up ready J4, J5, B6).

   Cloud Functions decommissions Node.js 20 on 2026-10-31 (firebase-tools
   13.35 runtime table: deprecated 2026-04-30, decommissioned 2026-10-31).
   The runtime is pinned in three places that must move together:
   firebase.json `functions.runtime`, functions/package.json `engines` (and
   its lockfile copy), and the Node that CI tests on. And Dependabot must
   keep proposing monthly updates for both npm trees and the Actions.

       node --test test/runtime-pins.test.cjs                       */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
/* Majors Cloud Functions has decommissioned or will within the year. */
const END_OF_LIFE = [8, 10, 12, 14, 16, 18, 20];

test('functions runtime, engines and CI Node agree and are not end of life', () => {
  const runtime = JSON.parse(read('firebase.json')).functions.runtime;
  const m = /^nodejs(\d+)$/.exec(runtime);
  assert.ok(m, 'firebase.json functions.runtime is ' + runtime);
  const major = Number(m[1]);
  assert.ok(!END_OF_LIFE.includes(major), 'Node ' + major + ' is end of life for Cloud Functions');
  assert.equal(JSON.parse(read('functions/package.json')).engines.node, String(major));
  assert.equal(JSON.parse(read('functions/package-lock.json')).packages[''].engines.node, String(major));
  const ci = /node-version:\s*'?(\d+)'?/.exec(read('.github/workflows/deploy.yml'));
  assert.ok(ci, 'deploy.yml sets no node-version');
  assert.equal(Number(ci[1]), major, 'CI tests on a different Node than the functions run on');
  const workflow = read('.github/workflows/deploy.yml');
  const sdkRuntime = workflow.indexOf("node-version: '24.19.0'");
  assert.ok(sdkRuntime > workflow.indexOf('run: npm run -s test:functions'), 'functions run on Node 22 before the SDK runtime switch');
  assert.ok(sdkRuntime < workflow.indexOf('run: npm ci --no-audit --no-fund'), 'Firebase 13 test dependencies install under Node 24');
});

test('dependabot proposes monthly updates for /, /functions and github-actions', () => {
  const y = read('.github/dependabot.yml');
  const blocks = y.split(/\n\s*-\s+package-ecosystem:\s*/).slice(1).map(b => ({
    eco: b.split(/\s/)[0],
    dir: (/directory:\s*"?([^"\n]+)"?/.exec(b) || [])[1],
    interval: (/interval:\s*(\w+)/.exec(b) || [])[1]
  }));
  const has = (eco, dir) => blocks.some(b => b.eco === eco && b.dir === dir && b.interval === 'monthly');
  assert.ok(has('npm', '/'), 'npm / monthly');
  assert.ok(has('npm', '/functions'), 'npm /functions monthly');
  assert.ok(has('github-actions', '/'), 'github-actions monthly');
});
