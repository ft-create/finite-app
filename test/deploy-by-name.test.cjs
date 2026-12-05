/* Deploy by name (owner rule): Cloud Functions are never deployed
   wholesale. A bare `firebase deploy --only functions`, or a bare
   `firebase deploy`, ships every function at once, including any half-
   finished one that happens to be exported. Every deploy command in the
   repo must name its functions (`--only functions:<name>`).

   Scope: every tracked text file except lockfiles and vendored code.
   Prose that states the rule ("never a wholesale ...") is allowed: a line
   containing "never" is skipped. The matching list of names is checked
   against the real exports in functions/test/deploy-by-name.test.js.

       node --test test/deploy-by-name.test.cjs                     */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
  .filter(f => f && /\.(md|sh|json|ya?ml|js|cjs|mjs|html)$/.test(f))
  .filter(f => !/(^|\/)package-lock\.json$/.test(f) && !f.startsWith('public/vendor/') && f !== 'test/deploy-by-name.test.cjs');

function violations(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    if (/never/i.test(line)) return;
    for (const m of line.matchAll(/--only[ =]+["'`]?([^\s"'`]+)/g))
      if (m[1].split(',').some(t => t === 'functions')) out.push((i + 1) + ': ' + line.trim());
  });
  return out;
}

test('the detector itself: bare targets are caught, named ones are not', () => {
  assert.equal(violations('firebase deploy --only functions --project x').length, 1);
  assert.equal(violations('firebase deploy --only hosting,functions').length, 1);
  assert.equal(violations('firebase deploy --only "functions"').length, 1);
  assert.equal(violations('firebase deploy --only functions:onEmailEvent,functions:pullIronCadeMinutesDaily').length, 0);
  assert.equal(violations('Deploy by explicit name; never a wholesale `firebase deploy --only functions`.').length, 0);
});

test('no tracked file deploys functions wholesale', () => {
  const bad = [];
  for (const f of files) {
    let t; try { t = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { continue; }
    for (const v of violations(t)) bad.push(f + ':' + v);
  }
  assert.deepEqual(bad, []);
});

test('package.json scripts and scripts/*.sh never run a bare `firebase deploy`', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const cmds = Object.entries(pkg.scripts).map(([k, v]) => ['package.json ' + k, v]);
  for (const f of fs.readdirSync(path.join(ROOT, 'scripts')).filter(f => f.endsWith('.sh')))
    fs.readFileSync(path.join(ROOT, 'scripts', f), 'utf8').split('\n')
      .filter(l => !/^\s*#/.test(l) && !/^\s*(echo|say|warn|bad|ok)\b/.test(l))
      .forEach(l => cmds.push(['scripts/' + f, l]));
  const bare = cmds.filter(([, c]) => /\bfirebase deploy\b/.test(c) && !/--only\b/.test(c));
  assert.deepEqual(bare, []);
});

/* Only main deploys. The workflow can also be started by hand
   (workflow_dispatch) on any branch; the Google sign-in step and the
   deploy step must both refuse anything but main, so an unreviewed
   branch can never reach production by being run from the Actions tab. */
test('CI signs in to Google and deploys only from main', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
  const steps = wf.split(/\n\s*- (?=(?:id|name|uses|run):)/).slice(1);
  const gated = steps.filter(s => /google-github-actions\/auth@|firebase-tools@\S+ deploy\b/.test(s));
  assert.equal(gated.length, 2, 'expected the auth step and the deploy step');
  for (const s of gated) {
    const cond = (/\n\s*if:\s*(.+)/.exec(s) || [])[1] || '';
    assert.match(cond, /github\.ref == 'refs\/heads\/main'/, s.split('\n')[0]);
  }
});
