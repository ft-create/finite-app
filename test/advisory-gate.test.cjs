/* The release's advisory threshold (start-up ready B6; owner, 2026-12-02).

   the owner: "release.sh should block a release only on critical or high
   advisories, and let moderate and low ones through with a printed
   warning." Until then `npm run test:audit` failed on anything at
   moderate or above, so a moderate stopped the release.

   Offline, in `npm run test:unit`, against the synthetic `npm audit --json`
   reports in test/fixtures/advisories/ (made-up packages and GHSA ids):
   · decide() in scripts/check-advisories.cjs — critical and high block;
     moderate, low and info are warnings; the npm 6 shape and the
     metadata counts are read too;
   · the gate script as a child process, through its test-only fixture
     override, which refuses any file outside test/fixtures/advisories/;
   · the advisory step of scripts/release.sh itself, cut out of the
     script between its >>> / <<< markers and run in bash with the
     script's own helpers and its own "A gate failed" stop line: a high
     stops the release, a moderate continues with the warning printed.

       node --test test/advisory-gate.test.cjs                        */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { decide } = require('../scripts/check-advisories.cjs');

const ROOT = path.join(__dirname, '..');
const FIX = path.join(ROOT, 'test', 'fixtures', 'advisories');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const fixture = name => JSON.parse(fs.readFileSync(path.join(FIX, name), 'utf8'));
const ids = list => list.map(a => a.package + ':' + a.severity + ':' + a.id);
const env = extra => { const e = { ...process.env, ...extra }; if (!extra.FINITE_AUDIT_TEST_FIXTURE) delete e.FINITE_AUDIT_TEST_FIXTURE; return e; };

/* ── the decision ─────────────────────────────────────────────────── */

test('a critical advisory blocks', () => {
  const d = decide(fixture('critical.json'));
  assert.equal(d.block, true);
  assert.deepEqual(ids(d.blocking), ['example-socket:critical:GHSA-0000-0000-0001']);
  assert.deepEqual(d.warnings, []);
});

test('a high advisory blocks', () => {
  const d = decide(fixture('high.json'));
  assert.equal(d.block, true);
  assert.deepEqual(ids(d.blocking), ['example-parser:high:GHSA-0000-0000-0002']);
  assert.deepEqual(d.warnings, []);
});

test('a moderate advisory does not block; it is a warning', () => {
  const d = decide(fixture('moderate.json'));
  assert.equal(d.block, false, 'moderate blocked the release (the policy before 2026-12-02)');
  assert.deepEqual(d.blocking, []);
  assert.deepEqual(ids(d.warnings), ['example-glob:moderate:GHSA-0000-0000-0003']);
  assert.equal(d.warnings[0].url, 'https://github.com/advisories/GHSA-0000-0000-0003');
});

test('a low advisory does not block; it is a warning', () => {
  const d = decide(fixture('low.json'));
  assert.equal(d.block, false);
  assert.deepEqual(ids(d.warnings), ['example-color:low:GHSA-0000-0000-0004']);
});

test('high + moderate + low: blocks, lists only the high as blocking, still warns about the rest', () => {
  const d = decide(fixture('mixed.json'));
  assert.equal(d.block, true);
  /* example-loader is vulnerable only through example-parser
     (via: ["example-parser"]): the same advisory, not a second one */
  assert.deepEqual(ids(d.blocking), ['example-parser:high:GHSA-0000-0000-0002']);
  assert.deepEqual(ids(d.warnings), ['example-glob:moderate:GHSA-0000-0000-0003', 'example-color:low:GHSA-0000-0000-0004']);
});

test('zero advisories passes with nothing to say', () => {
  assert.deepEqual(decide(fixture('none.json')), { block: false, blocking: [], warnings: [] });
});

test('metadata counts alone: a counted high still blocks, a counted moderate warns', () => {
  const d = decide(fixture('counts-only.json'));
  assert.equal(d.block, true);
  assert.deepEqual(d.blocking.map(a => a.severity), ['high']);
  assert.deepEqual(d.warnings.map(a => a.severity), ['moderate']);
});

test('the npm 6 `advisories` shape is read too', () => {
  const d = decide(fixture('npm6.json'));
  assert.equal(d.block, true);
  assert.deepEqual(ids(d.blocking), ['example-legacy-two:critical:GHSA-0000-0000-0006']);
  assert.deepEqual(ids(d.warnings), ['example-legacy:moderate:GHSA-0000-0000-0005']);
});

test('info severity is a warning, and a package without a via object still counts', () => {
  const d = decide({ vulnerabilities: {
    'example-info': { name: 'example-info', severity: 'info', via: [{ name: 'example-info', severity: 'info', url: 'https://github.com/advisories/GHSA-0000-0000-0007', title: 'Synthetic info' }] },
    'example-bare': { name: 'example-bare', severity: 'high', via: [] },
  }, metadata: { vulnerabilities: { info: 1, low: 0, moderate: 0, high: 1, critical: 0, total: 2 } } });
  assert.equal(d.block, true);
  assert.deepEqual(d.blocking.map(a => a.package), ['example-bare']);
  assert.deepEqual(d.warnings.map(a => a.severity), ['info']);
});

/* ── the gate script ──────────────────────────────────────────────── */

const gate = name => spawnSync(process.execPath, ['scripts/check-advisories.cjs'], { cwd: ROOT, encoding: 'utf8', env: env({ FINITE_AUDIT_TEST_FIXTURE: path.join(FIX, name) }) });
const lines = (out, kind) => out.split('\n').filter(l => l.startsWith(kind + ':'));

test('the gate exits 1 on a critical or a high and names it as blocking', () => {
  for (const [f, id] of [['critical.json', 'GHSA-0000-0000-0001'], ['high.json', 'GHSA-0000-0000-0002']]) {
    const r = gate(f);
    assert.equal(r.status, 1, f + ':\n' + r.stdout + r.stderr);
    assert.equal(lines(r.stdout, 'blocking').length, 1);
    assert.ok(lines(r.stdout, 'blocking')[0].includes(id), r.stdout);
    assert.match(r.stdout, /^summary: 1 critical\/high advisory blocks the release/m);
  }
});

test('the gate exits 0 on a moderate or a low and prints each as a warning with package, severity, GHSA and url', () => {
  for (const [f, pkg, sev, id] of [['moderate.json', 'example-glob', 'moderate', 'GHSA-0000-0000-0003'], ['low.json', 'example-color', 'low', 'GHSA-0000-0000-0004']]) {
    const r = gate(f);
    assert.equal(r.status, 0, f + ':\n' + r.stdout + r.stderr);
    const w = lines(r.stdout, 'warning');
    assert.equal(w.length, 1, r.stdout);
    for (const part of [pkg, '(' + sev + ')', id, 'https://github.com/advisories/' + id]) assert.ok(w[0].includes(part), w[0] + ' lacks ' + part);
    assert.deepEqual(lines(r.stdout, 'blocking'), []);
    assert.match(r.stdout, /^summary: 1 moderate\/low advisory let through with a warning; nothing critical or high/m);
  }
});

test('the gate on a mix: exit 1, the high is the only blocking line, the moderate and low still warn', () => {
  const r = gate('mixed.json');
  assert.equal(r.status, 1, r.stdout);
  assert.equal(lines(r.stdout, 'blocking').length, 1);
  assert.ok(lines(r.stdout, 'blocking')[0].startsWith('blocking: example-parser (high)'));
  assert.deepEqual(lines(r.stdout, 'warning').map(l => l.split(' ')[1]), ['example-glob', 'example-color']);
  assert.match(r.stdout, /^summary: 1 critical\/high advisory blocks the release \(2 moderate\/low as warnings\)/m);
});

test('the gate on zero advisories: exit 0, no warning or blocking line', () => {
  const r = gate('none.json');
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(lines(r.stdout, 'warning'), []);
  assert.deepEqual(lines(r.stdout, 'blocking'), []);
  assert.match(r.stdout, /^summary: no advisories/m);
});

test('npm audit that could not run still fails the gate, and says so', () => {
  for (const f of ['offline.txt', 'unreachable.json']) {
    const r = gate(f);
    assert.equal(r.status, 1, f + ':\n' + r.stdout);
    assert.match(r.stdout, /^error: npm audit could not run/m);
    assert.match(r.stdout, /^summary: npm audit did not run, so the release is blocked/m);
  }
});

test('the fixture override is test-only: refused outside test/fixtures/advisories/, announced when used', () => {
  for (const p of [path.join(ROOT, 'package.json'), path.join(FIX, '..', 'x.json'), path.join(FIX, 'missing.json'), FIX]) {
    const r = spawnSync(process.execPath, ['scripts/check-advisories.cjs'], { cwd: ROOT, encoding: 'utf8', env: env({ FINITE_AUDIT_TEST_FIXTURE: p }) });
    assert.equal(r.status, 2, p + ' was accepted as a fixture:\n' + r.stdout);
    assert.match(r.stderr, /refusing FINITE_AUDIT_TEST_FIXTURE/);
  }
  assert.match(gate('none.json').stdout, /^FIXTURE: test-only run/m);
  /* nothing a real run executes sets it, and release.sh clears it */
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['test:audit'], 'node scripts/check-advisories.cjs');
  for (const f of ['package.json', '.github/workflows/deploy.yml', 'scripts/deploy.sh', 'scripts/cloudshell-setup.sh'])
    assert.ok(!read(f).includes('FINITE_AUDIT_TEST_FIXTURE'), f + ' mentions the test-only override');
  const rel = read('scripts/release.sh');
  const unset = rel.indexOf('unset FINITE_AUDIT_TEST_FIXTURE');
  assert.ok(unset > 0 && unset < rel.indexOf('# >>> advisory gate'), 'release.sh unsets the override before its gate');
  assert.equal(rel.split('FINITE_AUDIT_TEST_FIXTURE').length, 2, 'release.sh names the override only to unset it');
});

/* ── the release.sh step ──────────────────────────────────────────── */

const RELEASE = read('scripts/release.sh');
const block = (() => {
  const m = /^# >>> advisory gate[^\n]*\n([\s\S]*?)^# <<< advisory gate$/m.exec(RELEASE);
  return m && m[1];
})();

test('release.sh runs the advisory gate (statically)', () => {
  assert.ok(block, 'release.sh has the # >>> advisory gate … # <<< advisory gate block');
  assert.match(block, /npm run -s test:audit/, 'the step runs npm run test:audit');
  assert.match(block, /FAILED=1/, 'a failing gate marks the release failed');
  assert.match(block, /warning:\*\) warn/, 'warning lines are shown on a passing gate');
  const gateAt = RELEASE.indexOf('# >>> advisory gate');
  assert.ok(gateAt > RELEASE.indexOf('hdr "Gate"') && gateAt < RELEASE.indexOf('hdr "Deploy"'), 'the gate runs before the deploy');
  assert.match(RELEASE, /^\[ "\$FAILED" -eq 0 \] \|\| stop /m, 'a failed gate stops the release before the deploy');
});

/* The step, with release.sh's own helpers and its own stop line. */
function releaseStep(fixtureName) {
  const helpers = RELEASE.split('\n').filter(l => /^(BOLD=|say\(\)|ok\(\)|warn\(\)|bad\(\)|hdr\(\)|stop\(\))/.test(l)).join('\n');
  const stopLine = /^\[ "\$FAILED" -eq 0 \] \|\| stop .*$/m.exec(RELEASE)[0];
  const log = path.join(require('os').tmpdir(), 'finite-advisory-gate-' + process.pid + '.log');
  const script = ['set -uo pipefail', helpers, 'LOG=' + JSON.stringify(log), 'FAILED=0', block, stopLine, 'echo "RELEASE CONTINUES TO DEPLOY"'].join('\n');
  const r = spawnSync('bash', ['-c', script], { cwd: ROOT, encoding: 'utf8', env: env({ FINITE_AUDIT_TEST_FIXTURE: path.join(FIX, fixtureName) }) });
  fs.rmSync(log, { force: true });
  return { status: r.status, out: (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, '') };
}

test('the release.sh step stops the release on a high advisory', () => {
  const r = releaseStep('high.json');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /xx {2}dependency advisories \(npm audit, both trees\) failed/);
  assert.match(r.out, /blocking: example-parser \(high\) GHSA-0000-0000-0002/);
  assert.match(r.out, /Not releasing/);
  assert.ok(!r.out.includes('RELEASE CONTINUES TO DEPLOY'), r.out);
});

test('the release.sh step stops the release on a mix that includes a high', () => {
  const r = releaseStep('mixed.json');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /Not releasing/);
});

test('the release.sh step continues on a moderate, printing the warning', () => {
  const r = releaseStep('moderate.json');
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ok {2}dependency advisories \(npm audit, both trees\): nothing critical or high/);
  assert.match(r.out, /!! {2}warning: example-glob \(moderate\) GHSA-0000-0000-0003 https:\/\/github\.com\/advisories\/GHSA-0000-0000-0003/);
  assert.match(r.out, /summary: 1 moderate\/low advisory let through with a warning/);
  assert.ok(r.out.includes('RELEASE CONTINUES TO DEPLOY'), r.out);
});

test('the release.sh step continues on zero advisories with no warning', () => {
  const r = releaseStep('none.json');
  assert.equal(r.status, 0, r.out);
  assert.ok(!/!! {2}warning:/.test(r.out), r.out);
  assert.ok(r.out.includes('RELEASE CONTINUES TO DEPLOY'), r.out);
});

test('the release.sh step stops when npm audit could not run', () => {
  const r = releaseStep('offline.txt');
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /npm audit could not run/);
  assert.match(r.out, /Not releasing/);
});
