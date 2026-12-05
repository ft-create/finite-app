#!/usr/bin/env node
/* The release's dependency-advisory gate (start-up ready B6, L6).

   Owner, 2026-12-02 (the owner): "release.sh should block a release only on
   critical or high advisories, and let moderate and low ones through with
   a printed warning."

       node scripts/check-advisories.cjs        # = npm run test:audit

   Runs `npm audit --json --package-lock-only` in the root (test) tree and
   in functions/, and decides with decide() below:
     · any critical or high advisory      → prints each as "blocking:",
                                            exits 1, the release stops
     · moderate, low or info only         → prints each as "warning:",
                                            exits 0, the release goes on
     · nothing                            → one summary line, exits 0
     · npm audit could not run (offline,
       registry down, no JSON)            → exits 1: an audit that did not
                                            happen is not a pass
   scripts/release.sh and the manual workflow run it before any deploy.

   Test-only override: FINITE_AUDIT_TEST_FIXTURE=<file> reads one saved
   `npm audit --json` report instead of running npm audit. It is honoured
   only for a file inside test/fixtures/advisories/ (anything else is
   refused, exit 2), the output says FIXTURE on every run that uses it,
   and scripts/release.sh unsets the variable before its gate. It exists
   so test/advisory-gate.test.cjs can prove the release step's behaviour
   offline; a real run never sets it.                                  */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TREES = ['.', 'functions'];
const FIXTURE_DIR = path.join(ROOT, 'test', 'fixtures', 'advisories');
const BLOCKING = new Set(['critical', 'high']);
const RANK = { critical: 4, high: 3, moderate: 2, low: 1, info: 0 };

const ghsa = s => (/GHSA(?:-[0-9a-z]{4}){3}/i.exec(String(s || '')) || [null])[0];

/* decide(report) — report is the parsed output of `npm audit --json`.
   Reads the npm 7+ `vulnerabilities` map (one entry per vulnerable
   package; its `via` holds the advisory objects), the npm 6 `advisories`
   map, and the `metadata.vulnerabilities` counts. Returns
     { block, blocking: [advisory], warnings: [advisory] }
   where an advisory is { package, severity, id, url, title }.
   block is true iff any advisory, or the counts, are critical or high. */
function decide(report) {
  if (!report || typeof report !== 'object') throw new TypeError('decide() needs a parsed npm audit report');
  const seen = new Map();
  const add = a => {
    const severity = String(a.severity || '').toLowerCase();
    if (!(severity in RANK)) return;
    const item = { package: a.package || '(unknown)', severity, id: a.id || ghsa(a.url) || null, url: a.url || null, title: a.title || null };
    const key = item.package + '|' + (item.id || item.url || item.severity);
    const prev = seen.get(key);
    if (!prev || RANK[item.severity] > RANK[prev.severity]) seen.set(key, item);
  };

  for (const [name, v] of Object.entries(report.vulnerabilities || {})) {
    const objs = (Array.isArray(v.via) ? v.via : []).filter(x => x && typeof x === 'object');
    for (const x of objs) add({ package: x.name || x.dependency || name, severity: x.severity || v.severity, url: x.url, title: x.title, id: ghsa(x.url) });
    /* a package listed only through another package (via: ["other"]) is
       that other package's advisory; it is already counted there */
    if (!objs.length && !(Array.isArray(v.via) && v.via.length)) add({ package: v.name || name, severity: v.severity });
  }
  for (const a of Object.values(report.advisories || {}))   // npm 6
    add({ package: a.module_name, severity: a.severity, url: a.url, title: a.title, id: a.github_advisory_id || ghsa(a.url) });

  const list = [...seen.values()].sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.package.localeCompare(b.package));
  const blocking = list.filter(a => BLOCKING.has(a.severity));
  const warnings = list.filter(a => !BLOCKING.has(a.severity));

  /* The counts are the backstop: if npm says there is a critical or high
     that the map did not explain, block on the count. */
  const counts = (report.metadata && report.metadata.vulnerabilities) || {};
  for (const sev of Object.keys(RANK)) {
    const n = Number(counts[sev]) || 0;
    const have = list.filter(a => a.severity === sev).length;
    if (n > 0 && have === 0) {
      const item = { package: '(npm audit counts ' + n + ' ' + sev + ', no details in the report)', severity: sev, id: null, url: null, title: null };
      (BLOCKING.has(sev) ? blocking : warnings).push(item);
    }
  }
  return { block: blocking.length > 0, blocking, warnings };
}

const describe = a => [a.package, '(' + a.severity + ')', a.id, a.url, a.title && '— ' + a.title].filter(Boolean).join(' ');

/* One tree's report, or { error } when npm audit did not produce one. */
function auditTree(tree) {
  let out;
  try {
    out = execFileSync('npm', ['audit', '--json', '--package-lock-only'], { cwd: path.join(ROOT, tree), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  } catch (e) { out = e.stdout; }   // npm audit exits 1 whenever it finds anything
  return parseReport(out);
}

function parseReport(text) {
  let report;
  try { report = JSON.parse(text); } catch { return { error: 'no JSON (offline, or the registry is unreachable): ' + String(text || '').trim().replace(/\s+/g, ' ').slice(0, 200) }; }
  if (!report || !report.metadata || !report.metadata.vulnerabilities) return { error: JSON.stringify((report && report.error) || report).slice(0, 300) };
  return { report };
}

function fixtureReports(file) {
  const abs = path.resolve(file);
  const rel = path.relative(FIXTURE_DIR, abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(abs))
    return null;
  return [{ tree: 'FIXTURE ' + path.basename(abs), ...parseReport(fs.readFileSync(abs, 'utf8')) }];
}

function main() {
  const fixture = process.env.FINITE_AUDIT_TEST_FIXTURE;
  let runs;
  if (fixture) {
    runs = fixtureReports(fixture);
    if (!runs) { console.error('refusing FINITE_AUDIT_TEST_FIXTURE=' + fixture + ': test fixtures must live in test/fixtures/advisories/. Unset it for a real audit.'); return 2; }
    console.log('FIXTURE: test-only run against ' + path.relative(ROOT, path.resolve(fixture)) + ', not a real npm audit');
  } else {
    runs = TREES.map(tree => ({ tree: tree === '.' ? 'root' : tree, ...auditTree(tree) }));
  }

  let block = false, failed = false, nBlock = 0, nWarn = 0;
  for (const r of runs) {
    if (r.error) {
      failed = true;
      console.log('error: npm audit could not run in ' + r.tree + ' — ' + r.error);
      continue;
    }
    const d = decide(r.report);
    block = block || d.block;
    nBlock += d.blocking.length; nWarn += d.warnings.length;
    for (const a of d.blocking) console.log('blocking: ' + describe(a) + ' [' + r.tree + ']');
    for (const a of d.warnings) console.log('warning: ' + describe(a) + ' [' + r.tree + ']');
  }

  const where = runs.map(r => r.tree).join(', ');
  if (failed) {
    console.log('summary: npm audit did not run, so the release is blocked (an audit that did not happen is not a pass). Check the network and the registry, then run `npm run test:audit` again.');
    return 1;
  }
  if (block) {
    console.log('summary: ' + nBlock + ' critical/high advisor' + (nBlock === 1 ? 'y blocks' : 'ies block') + ' the release' + (nWarn ? ' (' + nWarn + ' moderate/low as warnings)' : '') + ' in ' + where + '. Run `npm audit fix --package-lock-only` (no --force) in that tree and re-test.');
    return 1;
  }
  if (nWarn) {
    console.log('summary: ' + nWarn + ' moderate/low advisor' + (nWarn === 1 ? 'y' : 'ies') + ' let through with a warning; nothing critical or high in ' + where + '.');
    return 0;
  }
  console.log('summary: no advisories in ' + where + '.');
  return 0;
}

module.exports = { decide, BLOCKING };
if (require.main === module) process.exitCode = main();
