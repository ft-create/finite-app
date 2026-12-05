/* Known dependency advisories stay fixed (start-up ready B6, L6).

   2026-12-02: `npm audit` on main reported 1 critical in the root (test)
   tree and 2 critical, 1 high and 7 moderate in functions/:
   websocket-driver (firebase-admin's Realtime Database client and the
   firebase test SDK), cross-spawn, body-parser, fast-xml-parser, and the
   glob / minimatch chain under the old google-gax 5 that
   @google-cloud/firestore 9.3 pulled in. All were cleared inside the
   declared semver ranges, lockfile only, no --force.

   Two checks:
   · Offline, here, in `npm run test:unit`: neither lockfile pins a
     version inside the vulnerable range of any advisory below.
     Deterministic, needs no network, and fails on the pre-fix lockfiles.
     A regression guard for these 12 ids only, whatever their severity.
   · Online, `npm run test:audit` (scripts/check-advisories.cjs; run by
     scripts/release.sh and the manual workflow): `npm audit --json` in
     both trees. It catches advisories published after today. Owner,
     2026-12-02: critical and high block the release; moderate, low and
     info are printed as warnings and let through. Its threshold is
     tested offline in test/advisory-gate.test.cjs.

       node --test test/dependency-advisories.test.cjs                */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TREES = ['.', 'functions'];

/* GHSA id → package and the vulnerable range npm audit reported. */
const ADVISORIES = [
  ['GHSA-v36f-rjg3-3v46', 'websocket-driver', '<0.8.0'],
  ['GHSA-c4gv-fww2-jp3r', 'websocket-driver', '<0.8.0'],
  ['GHSA-9g4r-f5gq-qjrr', 'websocket-driver', '<0.8.0'],
  ['GHSA-7487-9gcw-9w8w', 'websocket-driver', '<0.8.1'],
  ['GHSA-v674-7268-hvqh', 'websocket-driver', '<0.8.1'],
  ['GHSA-ghv9-86vm-4v8m', 'cross-spawn', '>=7.0.0 <7.1.0'],
  ['GHSA-27r3-jxmh-p828', 'body-parser', '>=2.0.0 <2.4.0'],
  ['GHSA-474x-hrwr-fgx4', 'fast-xml-parser', '<=5.11.2'],
  ['GHSA-7cfw-w2rf-f3jc', 'fast-xml-parser', '<=5.12.0'],
  ['GHSA-3g3m-2fjr-6pw4', 'glob', '>=9.0.0 <13.0.7'],
  ['GHSA-g3hv-75wg-m249', 'minimatch', '>=7.0.0 <11.0.1'],
  ['GHSA-c859-jr93-m5j4', 'minimatch', '>=7.4.0 <=11.0.7'],
];

/* Plain x.y.z comparison; a prerelease sorts before its release. */
function cmp(a, b) {
  const p = v => { const [core, pre] = v.split('-'); return [...core.split('.').map(Number), pre ? 0 : 1]; };
  const x = p(a), y = p(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
const OPS = { '<': c => c < 0, '<=': c => c <= 0, '>': c => c > 0, '>=': c => c >= 0 };
const inRange = (version, range) => range.split(/\s+/).every(term => {
  const m = /^(<=|>=|<|>)(\d+\.\d+\.\d+)$/.exec(term);
  if (!m) throw new Error('unsupported range term ' + term);
  return OPS[m[1]](cmp(version, m[2]));
});

/* Every installed copy of every package in a v2/v3 lockfile. */
function installed(tree) {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, tree, 'package-lock.json'), 'utf8'));
  assert.ok(lock.lockfileVersion >= 2, tree + ' lockfile has a packages map');
  return Object.entries(lock.packages).filter(([k, v]) => k && v.version && !v.link)
    .map(([k, v]) => ({ at: k, name: v.name || k.slice(k.lastIndexOf('node_modules/') + 13), version: v.version }));
}

test('the range matcher', () => {
  assert.ok(inRange('0.7.5', '<0.8.0'));
  assert.ok(!inRange('0.8.3', '<0.8.1'));
  assert.ok(inRange('7.0.6', '>=7.0.0 <7.1.0'));
  assert.ok(!inRange('7.1.2', '>=7.0.0 <7.1.0'));
  assert.ok(inRange('5.12.0', '<=5.12.0'));
  assert.ok(inRange('10.5.0', '>=9.0.0 <13.0.7'));
  assert.ok(!inRange('6.0.0', '>=7.0.0 <11.0.1'));
  assert.ok(inRange('2.0.0-beta.1', '<2.0.0'));
});

for (const tree of TREES) {
  test(tree + '/package-lock.json pins no version an advisory above covers', () => {
    const pkgs = installed(tree);
    assert.ok(pkgs.length > 50, tree + ' lockfile lists only ' + pkgs.length + ' packages');
    const hits = [];
    for (const [id, name, range] of ADVISORIES)
      for (const p of pkgs) if (p.name === name && inRange(p.version, range)) hits.push(id + ' ' + p.at + '@' + p.version);
    assert.deepEqual(hits, [], 'run `npm audit fix --package-lock-only` in ' + tree);
  });
}
