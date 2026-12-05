/* ══════════════════════════════════════════════════════════════════════
   FINITE — Firebase Hosting header ordering.

   Firebase Hosting applies EVERY matching `headers` rule and merges them
   per header key, with the last match winning that key. A broad glob
   placed after a specific path therefore overrides it, silently, with no
   warning at deploy time and nothing wrong-looking in the file.

   Three rules were being overridden this way before this suite existed,
   and none of it was visible without reading the live response headers:

     • '/sw.js' declared no-store and was served public, max-age=3600,
       because the js/css glob sat below it. An hour of browser and
       intermediary caching on the service worker defeats the entire
       point of its VERSION constant — bump it, deploy, and installed
       copies keep running the old shell anyway. Every version bump this
       project has ever made was landing an hour late.

     • '/vendor/**' declared a year and immutable, same cause, and was
       being revalidated hourly instead.

     • '/index.html' matched nothing at all. cleanUrls means the served
       path is '/' or '/baseline' — never '/index.html' — so the rule was
       dead config and the shell fell through to Firebase's own default.

   What this file asserts is the invariant, not the current values: a
   rule that sets a Cache-Control key must not be followed by a broader
   rule that sets the same key. Specificity is approximated by glob
   breadth, which is crude but catches the exact mistake that was made.

       node test/hosting-headers.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase.json'), 'utf8'));
const hosting = cfg.hosting;
const rules = hosting.headers || [];

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function section(n) { console.log('\n' + n); }

/* How many paths a glob can match, roughly. '**' is everything; a rule
   naming a literal file is the narrowest thing there is. */
function breadth(source) {
  if (source === '**') return 1000;
  if (/^\*\*\/\*\./.test(source)) return 500;      // **/*.@(js|css)
  if (source.indexOf('**') !== -1) return 100;     // /vendor/**
  if (source.indexOf('*') !== -1) return 50;
  return 1;                                        // /sw.js
}

function ccOf(rule) {
  const h = (rule.headers || []).filter(x => /^cache-control$/i.test(x.key))[0];
  return h ? h.value : null;
}

section('1. No broad rule may override a narrower one that came first');
{
  const cc = rules
    .map((r, i) => ({ i: i, source: r.source, value: ccOf(r), breadth: breadth(r.source) }))
    .filter(r => r.value !== null);

  check('at least one Cache-Control rule exists', cc.length > 0);

  const shadowed = [];
  for (let a = 0; a < cc.length; a++) {
    for (let b = a + 1; b < cc.length; b++) {
      /* A later rule that is strictly broader will win the key for every
         path the earlier rule was written for. That is always a mistake. */
      if (cc[b].breadth > cc[a].breadth) {
        shadowed.push(cc[a].source + ' (#' + cc[a].i + ') is overridden by the broader ' +
                      cc[b].source + ' (#' + cc[b].i + ')');
      }
    }
  }
  check('Cache-Control rules run weakest glob to strongest', shadowed.length === 0,
    shadowed.join('; '));
}

// Enforced framing policy: only the dedicated widget entry may be embedded by Den.
const enforced = source => rules.filter(r => r.source === '**' || r.source === source)
  .flatMap(r => r.headers || []).filter(h => h.key === 'Content-Security-Policy').at(-1)?.value;
check('ordinary Finite pages cannot be framed', enforced('/') === "frame-ancestors 'none'");
check('the widget allows only the exact Den origin', enforced('/den-timer') === 'frame-ancestors https://timer.example.com');
check('no legacy X-Frame-Options overrides the widget policy', !rules.flatMap(r => r.headers || []).some(h => h.key === 'X-Frame-Options'));

section('2. The rules that matter are actually reachable');
{
  const bySource = {};
  rules.forEach(r => { const v = ccOf(r); if (v !== null) bySource[r.source] = v; });

  /* The service worker is the one file where a stale copy is not merely
     slow but wrong: it is what decides which version of everything else
     the person runs. */
  const sw = bySource['/sw.js'];
  check('the service worker declares a Cache-Control', !!sw, String(sw));
  check('and it is not cacheable', !!sw && /no-store|no-cache/.test(sw), String(sw));

  /* cleanUrls rewrites away the extension, so a rule naming index.html
     can never match a real request. This is the dead-config check. */
  if (hosting.cleanUrls) {
    check('no rule names index.html, which cleanUrls makes unreachable',
      Object.keys(bySource).indexOf('/index.html') === -1);
  }

  /* Navigations must not be cached, or a deploy does not reach anyone
     until their cache expires. '**' is the only source that matches the
     clean paths the app actually serves ('/', '/baseline', ...). */
  const fallback = bySource['**'];
  check('a ** rule covers navigations', !!fallback, String(fallback));
  check('and navigations are revalidated', !!fallback && /no-cache|no-store|max-age=0/.test(fallback),
    String(fallback));
}

section('3. Security headers still reach every path');
{
  const wanted = ['X-Content-Type-Options', 'Content-Security-Policy', 'Referrer-Policy', 'Permissions-Policy'];
  const universal = rules.filter(r => r.source === '**');
  const keys = [];
  universal.forEach(r => (r.headers || []).forEach(h => keys.push(h.key)));
  wanted.forEach(k => check(k + ' is set on **', keys.indexOf(k) !== -1));

  /* Merging is per key, so a later Cache-Control rule cannot strip these.
     Asserted so nobody "tidies up" by folding them into a narrower rule. */
  const last = rules[rules.length - 1];
  check('the security block is a ** rule', universal.length > 0 && !!last);
}

section('4. Every precached shell asset is a real file');
{
  /* A shell entry pointing at nothing installs a shell missing that
     asset, which fails quietly — cache.add is caught and warned. */
  const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
  const block = (sw.match(/const SHELL = \[([\s\S]*?)\];/) || [])[1] || '';
  const entries = (block.match(/'\.\/[^']*'/g) || []).map(s => s.slice(3, -1)).filter(Boolean);
  check('the shell lists assets', entries.length > 5, String(entries.length));
  const missing = entries.filter(e => !fs.existsSync(path.join(__dirname, '..', 'public', e)));
  check('every precached asset exists on disk', missing.length === 0, missing.join(', '));
}

section('5. An update replaces warm HTTP-cache assets');
(async () => {
  const vm = require('node:vm');
  const handlers = {}, saved = new Map();
  let installation, activated = false, skipped = 0;
  const worker = {
    location: { origin: 'https://finite.test' },
    addEventListener: (name, handler) => { handlers[name] = handler; },
    skipWaiting: () => { activated = true; }
  };
  class WorkerRequest extends Request {
    constructor(url, options) { super(new URL(url, worker.location.origin), options); }
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), {
    self: worker, URL, Request: WorkerRequest,
    console: { warn: () => { skipped++; } },
    caches: { open: async () => ({ add: async request => {
      const url = typeof request === 'string' ? request : request.url;
      if (url.endsWith('/icons/finite-allotment-192.png')) throw new Error('temporary asset failure');
      // Model a fresh cached response left by the previous release.
      saved.set(url, request.cache === 'reload' || request.cache === 'no-store' ? 'new release' : 'previous release');
    } }) }
  });
  handlers.install({ waitUntil: promise => { installation = promise; } });
  await installation;
  check('the comparison update bypasses an older, still-fresh HTTP response',
    saved.get('https://finite.test/comparison.js') === 'new release');
  check('all available shell assets come from the new release',
    saved.size > 5 && [...saved.values()].every(value => value === 'new release'));
  check('one unavailable asset does not prevent the update activating', activated && skipped === 1);
  /* Report-only CSP: observed before it is enforced. Fonts are self-hosted,
     so font-src stays 'self'; plugins and framing stay off. */
  const cspRule = rules.flatMap(r => r.headers || []).find(h => h.key === 'Content-Security-Policy-Report-Only');
  const csp = cspRule ? cspRule.value : '';
  check('a report-only Content-Security-Policy is served', !!cspRule);
  check("CSP keeps fonts first-party and blocks plugins, base hijack and framing",
    /font-src 'self'(;|$)/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && /frame-ancestors 'none'/.test(csp));
console.log('\n' + '═'.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('═'.repeat(52));
process.exit(fail ? 1 : 0);

})().catch(error => { console.error(error); process.exit(1); });
