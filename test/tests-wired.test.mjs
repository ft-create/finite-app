/* Every test runs somewhere (start-up ready E1/E2/L8).

   functions/test/ironcade-bridge.test.js — 21 tests guarding the payload
   that leaves Finite and the no-loop rule — passed on the author's machine
   and was named by nothing CI runs, so nothing guarded it. This fails if
   any *.test.* file under test/, functions/test/ or security/ is not
   referenced, by path or by a glob, from package.json scripts or
   .github/workflows/deploy.yml.

       node --test test/tests-wired.test.mjs                        */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['test', 'functions/test', 'security'];
const IS_TEST = /\.test\.(c|m)?js$/;

function walk(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap(e =>
    e.name === 'node_modules' ? [] :
    e.isDirectory() ? walk(path.join(dir, e.name)) :
    IS_TEST.test(e.name) ? [path.posix.join(...path.join(dir, e.name).split(path.sep))] : []);
}

/* The text CI and npm actually execute. */
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const corpus = Object.values(pkg.scripts).join('\n') + '\n' +
  fs.readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8');

/* Test-file tokens in the corpus, e.g. test/access-*.test.cjs,
   functions/test/*.test.js. Only tokens naming a .test. file count: the
   workflow's `paths:` filters ('test/**') say when CI runs, not what. */
const tokens = [...corpus.matchAll(/[\w./*-]*\.test\.[\w*]+/g)].map(m => m[0]);
const toRegex = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
const referenced = f => tokens.some(t => t === f || (t.includes('*') && toRegex(t).test(f)));

test('the matcher: exact paths and single-segment globs', () => {
  assert.ok(toRegex('test/three-*.test.mjs').test('test/three-viewer.test.mjs'));
  assert.ok(!toRegex('test/*.test.js').test('test/sub/x.test.js'));
  assert.ok(!tokens.includes('test/**'), 'a workflow path filter is not a test reference');
});

test('every test file is run by package.json scripts or the deploy workflow', () => {
  const all = DIRS.flatMap(walk);
  assert.ok(all.includes('functions/test/ironcade-bridge.test.js'), 'walk found ' + all.length + ' files');
  assert.ok(all.length >= 40, 'walk found only ' + all.length + ' test files');
  const unwired = all.filter(f => !referenced(f));
  assert.deepEqual(unwired, [], 'not run by CI or npm scripts: add each to package.json test:unit (or a script CI runs)');
});
