/* A rebrand reaches every surface: no page, script or manifest points at a
   retired mark, every legacy icon filename carries the current artwork,
   and the browser's default /favicon.ico exists. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PUB = path.join(__dirname, '..', 'public');
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(PUB, f))).digest('hex');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return e.name === '_ds' || e.name === 'vendor' ? [] : walk(p);
  return /\.(html|js|mjs|webmanifest|json|css)$/.test(e.name) && e.name !== 'fonts.css' ? [p] : []; // fonts.css is embedded font data
});

test('no shipped file points at a retired mark', () => {
  const retired = /icons\/(finite-mark|finite-ring|finite-wordmark|icon-192|icon-512|icon-maskable-512|apple-touch-icon(-1024)?|consent-logo-120)\.(svg|png)/;
  const hits = walk(PUB).filter(f => retired.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(PUB, f));
  assert.deepEqual(hits, []);
});

test('every legacy icon filename carries the current artwork', () => {
  const same = {
    'icons/icon-192.png': 'icons/finite-allotment-192.png',
    'icons/icon-512.png': 'icons/finite-allotment-512.png',
    'icons/icon-maskable-512.png': 'icons/finite-allotment-maskable-512.png',
    'icons/apple-touch-icon.png': 'icons/finite-allotment-apple-touch-180.png',
    'icons/apple-touch-icon-1024.png': 'icons/finite-allotment-1024.png',
    'icons/consent-logo-120.png': 'icons/finite-allotment-consent-120.png',
    'icons/finite-mark.svg': 'icons/finite-allotment-tile.svg',
    'icons/finite-ring.svg': 'icons/finite-allotment-mark.svg',
    'icons/finite-wordmark.svg': 'icons/finite-allotment-wordmark.svg'
  };
  for (const [legacy, now] of Object.entries(same)) assert.equal(hash(legacy), hash(now), legacy);
});

test('favicon.ico exists and every page names the PNG and ico favicons', () => {
  assert.ok(fs.statSync(path.join(PUB, 'favicon.ico')).size > 0);
  for (const page of ['index.html', 'Finite.dc.html', 'privacy.html', 'terms.html']) {
    const s = fs.readFileSync(path.join(PUB, page), 'utf8');
    assert.match(s, /rel="icon" type="image\/svg\+xml" href="\.\/icons\/finite-allotment\.svg/, page);
    assert.match(s, /finite-allotment-32\.png/, page);
    assert.match(s, /favicon\.ico/, page);
  }
});

test('the sign-in gate shows the current mark', () => {
  assert.match(fs.readFileSync(path.join(PUB, 'cloud', 'access.js'), 'utf8'), /finite-allotment-tile\.svg/);
});

/* Brand audit, 18 Oct 2026: the deep-focus framing (a focus tracker as the
   product's purpose) is retired with the Open Ring. These lines shipped on
   Privacy, Terms, the Log screen's labels, the erase steps, the served
   READMEs and the old share card; none may return to a served file.
   sw.js is skipped: its comments are the release history. */
test('no served file carries the retired deep-focus framing', () => {
  const retired = [
    /deep[- ]focus/i,
    /Uninterrupted focus in a distracted world/i,
    /focus went to/i,
    /Where (this )?focus (is going|went)/i,
    /Removing your focus sessions/i,
    /<h2>Focus sessions<\/h2>/,
    /confirmed focus sessions/i,
    /hourglass identity/i,
    /cyan\/purple palette/i,
    /Sora\/Hanken/i
  ];
  const served = walk(PUB).concat(['README.md', 'STATUS.md', 'ARCHITECTURE.md', 'DESIGN-TOKENS.md', 'focus/README.md', 'three/README.md'].map(f => path.join(PUB, f)))
    .filter(f => path.basename(f) !== 'sw.js');
  const hits = [];
  for (const f of served) {
    const s = fs.readFileSync(f, 'utf8');
    for (const re of retired) if (re.test(s)) hits.push(path.relative(PUB, f) + ' ' + re);
  }
  assert.deepEqual(hits, []);
});

test('the legacy share card carries the current artwork', () => {
  assert.equal(hash('share/finite-share-1200x630.png'), hash('share/finite-allotment-share-1200x630.png'));
});

test('Privacy and Terms name the six current buckets, not Study', () => {
  const privacy = fs.readFileSync(path.join(PUB, 'privacy.html'), 'utf8');
  assert.match(privacy, /Work, Home, Quality time, Fitness, Meditation or Spirituality/);
  assert.doesNotMatch(privacy, /Meditation or Study|A Study session/);
  assert.match(fs.readFileSync(path.join(PUB, 'terms.html'), 'utf8'), /Finite budgets the hours you get to choose/);
});

test('the Models illustrations carry no retired violet or cyan', () => {
  const retiredHex = /#(70BBC8|487985|8D7CE8|665AA8)\b/i;
  const art = path.join(PUB, 'art');
  const svgs = (function list(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(path.join(d, e.name)) : e.name.endsWith('.svg') ? [path.join(d, e.name)] : []); })(art);
  assert.deepEqual(svgs.filter(f => retiredHex.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(PUB, f)), []);
});
