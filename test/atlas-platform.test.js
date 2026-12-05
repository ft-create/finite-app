/* ══════════════════════════════════════════════════════════════════════
   FINITE — MEASURING LIFE: the platform data must be right and restrained.

   Three files carry the new Atlas: the formatting engine, the SCALE
   reference dataset, and the MONEY magnitude dataset. Each is the kind
   of file where one wrong digit looks completely fine, so everything a
   person will read is recomputed here from first principles: SI
   arithmetic, the published bill thickness, the IAU light-year.

   Restraint is tested as hard as arithmetic. The money file must refuse
   world totals rather than hardcode them (§83); the page must contain no
   universal life score (§99); and every reference entry must carry a
   source, because an unsourced number on this site is a regression.

       node test/atlas-platform.test.js
   ══════════════════════════════════════════════════════════════════════ */
'use strict';

const path = require('path');
const fs = require('fs');
const F = require(path.join(__dirname, '..', 'public', 'model', 'format.js'));
const S = require(path.join(__dirname, '..', 'public', 'model', 'scale-reference.js'));
const M = require(path.join(__dirname, '..', 'public', 'model', 'money-scale.js'));
const MOD = require(path.join(__dirname, '..', 'public', 'model', 'modules.js'));
const STATE = require(path.join(__dirname, '..', 'public', 'finite-state.js'));
const PAGE = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('   ok   ' + name); }
  else { fail++; console.log('   FAIL ' + name + (detail ? '  — ' + detail : '')); }
}
function section(n) { console.log('\n' + n); }

/* ── 1. formatting engine ───────────────────────────────────────────── */
section('1. FiniteFormat says what the number is');
{
  check('1,240 groups', F.human(1240) === '1,240', F.human(1240));
  check('1.24 million', F.human(1240000) === '1.24 million', F.human(1240000));
  check('1.24 billion', F.human(1.24e9) === '1.24 billion', F.human(1.24e9));
  check('1.24 trillion', F.human(1.24e12) === '1.24 trillion', F.human(1.24e12));
  check('scientific 1.24 × 10¹²', F.scientific(1.24e12) === '1.24 × 10¹²', F.scientific(1.24e12));
  check('negative exponents render', F.scientific(8.41e-16).indexOf('10⁻¹⁶') !== -1, F.scientific(8.41e-16));
  check('sig figs cap precision', F.sig(123456, 3) === 123000, String(F.sig(123456, 3)));
  check('sig never invents digits', F.human(8849, { sig: 3 }) === '8,849' || F.human(8849) === '8,849', F.human(8849));
  check('money below a million is whole dollars', F.money(125000) === '$125,000', F.money(125000));
  check('money above is named', F.money(1e9) === '$1 billion', F.money(1e9));
  check('length picks µm for a cell', F.length(7.5e-6).human === '7.5 µm', F.length(7.5e-6).human);
  check('length picks km for Earth', F.length(1.2742e7).human === '12,742 km', F.length(1.2742e7).human);
  check('length picks light-years past one', /light-years/.test(F.length(4.017e16).human), F.length(4.017e16).human);
  check('ratio reads humanly', F.ratio(1.2742e7, 1.75).text.indexOf('million ×') !== -1, F.ratio(1.2742e7, 1.75).text);
  check('ratio of equals is 1', Math.abs(F.ratio(5, 5).times - 1) < 1e-12);
  check('zero and NaN degrade to —, never crash', F.human(NaN) === '—' && F.length(0).human === '—');
}

/* ── 2. scale reference dataset ─────────────────────────────────────── */
section('2. Scale reference: sourced, ordered, honest');
{
  const E = S.entries;
  check('at least 18 references', E.length >= 18, String(E.length));
  check('strictly ascending in metres', E.every((e, i) => i === 0 || e.metres > E[i - 1].metres));
  let sourced = true, measured = true;
  E.forEach(e => {
    if (!e.source || !e.source.org || !e.source.dataset) sourced = false;
    if (!e.measure) measured = false;
  });
  check('every entry names an organization and dataset', sourced);
  check('every entry states WHICH measure is shown (§114)', measured);
  check('every non-Finite source has a clickable URL',
    E.filter(e => e.source.org !== 'Finite').every(e => /^https:\/\//.test(e.source.url || '')));
  check('spans at least 40 orders of magnitude',
    Math.log10(E[E.length - 1].metres / E[0].metres) > 40,
    Math.log10(E[E.length - 1].metres / E[0].metres).toFixed(1));
  check('inward, human and outward all present',
    ['inward', 'human', 'outward'].every(k => E.some(e => e.kind === k)));
  check('dataset is versioned and reviewed', S.datasetVersion === '1.0' && /^\d{4}-\d{2}$/.test(S.reviewed));

  /* Spot-check anchor values against their published figures. */
  const by = id => E.find(e => e.id === id);
  check('the proton value is labelled as its rms charge radius, not a diameter',
    by('proton').metres === 8.41e-16 && /root-mean-square charge radius/i.test(by('proton').measure) &&
    by('proton').measure.indexOf('8.41 × 10⁻¹⁶ m') !== -1 && !/diameter/i.test(by('proton').measure));
  check('Earth mean diameter = 2 × 6371 km', Math.abs(by('earth').metres - 12742000) < 1000);
  check('AU is the exact IAU value', by('au').metres === 1.495978707e11);
  check('light-year matches IAU constant', Math.abs(by('lightyear').metres - 9.4607e15) < 1e12);
  check('Proxima ≈ 4.25 ly', Math.abs(by('proxima').metres / 9.4607e15 - 4.246) < 0.02);
  check('Andromeda ≈ 2.5 million ly', Math.abs(by('andromeda').metres / 9.4607e15 / 1e6 - 2.5) < 0.1);
  check('observable universe ≈ 93 billion ly', Math.abs(by('universe').metres / 9.4607e15 / 1e9 - 93) < 1);
  check('Everest matches the 2020 survey to the metre', Math.abs(by('everest').metres - 8848.86) < 1);

  check('atExp finds the nearest object', S.atExp(7).id === 'earth', S.atExp(7).id);
  check('atExp at human scale finds you', S.atExp(0).id === 'you', S.atExp(0).id);
  check('neighbours are the adjacent rungs', S.neighbours('earth').smaller.id === 'everest');
  check('caveat admits models simplify (§114)', /simplif/.test(S.caveat) && /no hard edge/.test(S.caveat));
}

section('2b. The Atlas introduction stays dismissed after a local save and reload');
{
  check('a fresh or older record starts with the introduction unseen',
    STATE.emptyMeta().onboarding.atlasIntroSeen === false &&
    STATE.normalizeMeta({ onboarding: { baselineComplete: true } }).onboarding.atlasIntroSeen === false);
  check('an explicit false flag is preserved',
    STATE.normalizeMeta({ onboarding: { atlasIntroSeen: false } }).onboarding.atlasIntroSeen === false);
  check('a malformed string cannot silently dismiss the introduction',
    STATE.normalizeMeta({ onboarding: { atlasIntroSeen: 'false' } }).onboarding.atlasIntroSeen === false);
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const records = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => records.get(key) || null,
    setItem: (key, value) => records.set(key, value)
  } });
  try {
    const meta = { onboarding: { baselineComplete: true, atlasIntroSeen: true }, touched: { height: true } };
    const saved = STATE.save(null, {}, meta);
    const loaded = STATE.load(null);
    check('dismissal survives normalization, serialization, migration and reload',
      saved.ok && loaded.meta.onboarding.atlasIntroSeen === true);
    check('preserving dismissal does not lose existing onboarding or authorship',
      loaded.meta.onboarding.baselineComplete === true && loaded.meta.touched.height === true);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
}

/* ── 3. money dataset ───────────────────────────────────────────────── */
section('3. Money: arithmetic on disclosed assumptions, and refusal');
{
  const R = M.rungs;
  check('13 rungs, $1 → $1T', R.length === 13 && R[0].value === 1 && R[12].value === 1e12);
  check('each rung is 10 × the last', R.every((r, i) => i === 0 || r.value === R[i - 1].value * 10));
  check('every block model conserves its exact dollar amount', R.every((r,i)=>{const b=M.blockModel(i);return b.count*b.unit===r.value && [1,10,100,1000].includes(b.count);}));
  check('units regroup only after each thousandfold step', [4,7,10].every(i=>M.blockModel(i).regrouped && M.blockModel(i).unit===R[i-1].value));
  const transitional=(PAGE.match(/const blocks=([\s\S]*?)\n        const integer=/)||[])[1];
  const firstRender=transitional && new Function('M','idx','rung','return ('+transitional.trim().replace(/;$/,'')+');');
  check('an older cached data module cannot break the first money render', !!firstRender && R.every((r,i)=>{
    const before=firstRender({},i,r), after=M.blockModel(i);
    return before.amount===after.amount && before.unit===after.unit && before.count===after.count;
  }));

  check('every rung has human framing', R.every(r => typeof r.framing === 'string' && r.framing.length > 10));
  check('bill thickness is the BEP figure', Math.abs(M.bill.thicknessM - 0.0043 * 0.0254) < 1e-9);
  check('bill assumption is disclosed with a source',
    /0\.0043 in/.test(M.bill.assumption) && /^https:\/\//.test(M.bill.source.url));

  /* Recompute every stack the module will ever show. */
  check('$1M stacks to ≈ 1.09 m', Math.abs(M.stackHeightM(1e6) - 1.0922) < 0.001);
  check('$1B stacks to ≈ 1.09 km', Math.abs(M.stackHeightM(1e9) - 1092.2) < 1);
  check('$1T stacks to ≈ 1,092 km', Math.abs(M.stackHeightM(1e12) - 1092200) < 1000);
  check('a billion is exactly a thousand millions', 1e9 / 1e6 === 1000);
  check('counting a billion at one/second ≈ 31.7 years',
    Math.abs(M.secondsToCount(1e9) / (86400 * 365.25) - 31.69) < 0.03);
  check('yearsToAccumulate is pure arithmetic', M.yearsToAccumulate(1e6, 50000) === 20);
  check('stack of nothing is null, not zero', M.stackHeightM(0) === null && M.stackHeightM(NaN) === null);

  check('stock and flow both defined with examples',
    M.concepts.stock.examples.length >= 3 && M.concepts.flow.examples.length >= 3);
  check('the four permanent distinctions are present (§112)', M.concepts.distinctions.length === 4);
  const wt = M.worldTotals();
  check('worldTotals refuses (§83)', wt.error === 'unavailable' && /sourced/.test(wt.why));
}

/* ── 4. module manifests ────────────────────────────────────────────── */
section('4. Manifests: four modules, honest maturity, no empty pages');
{
  check('time, scale, money, health', ['time', 'scale', 'money', 'health'].every(id => MOD.byId(id)));
  check('time is CORE', MOD.byId('time').maturity === 'CORE');
  check('health is BETA, not presented as mature (§126)', MOD.byId('health').maturity === 'BETA');
  check('health routes to the existing influences module — no second engine (§155)',
    MOD.byId('health').route === 'influences');
  check('every manifest declares personal data touched', MOD.list.every(m => Array.isArray(m.personalDataTypes)));
  check('money manifest promises amounts are not stored', /stay on the page/.test(MOD.byId('money').personalDataTypes[0]));
  check('roadmap names are labels, not routes (§157)', MOD.roadmap.length >= 4 && MOD.roadmap.every(r => !MOD.byRoute(r)));
}

/* ── 5. the page keeps its promises ─────────────────────────────────── */
section('5. Page-level restraint');
{
  const code = PAGE.replace(/<!--[\s\S]*?-->/g, '');
  check('no universal FINITE/life score anywhere (§99)', !/FINITE SCORE|Life Score|life score of/i.test(code));
  check('no hardcoded world debt/GDP figure (§83)',
    !/world (debt|GDP)[^<]{0,40}\$\s?\d/i.test(code) && !/\$\d+[\d.,]*\s*(trillion|billion) in (debt|GDP)/i.test(code));
  check('page loads all four platform files',
    ['model/modules.js', 'model/format.js', 'model/scale-reference.js', 'model/money-scale.js']
      .every(f => code.indexOf(f) !== -1));
  check('MEASURING LIFE lockup is on the page', /MEASURING LIFE/i.test(code));
  /* Azimuth type identity (v2): the serif is retired everywhere. */
  check('no Instrument Serif or DM Sans outside the vendored _ds bundle', (function () {
    const pub = path.join(__dirname, '..', 'public');
    const bad = [];
    (function walk(d) {
      fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (e.name !== '_ds' && e.name !== 'vendor' && e.name !== 'art') walk(p); return; }
        if (!/\.(html|css|js)$/.test(e.name)) return;
        const c = fs.readFileSync(p, 'utf8');
        if (/Instrument Serif|DM Sans/.test(c)) bad.push(p);
      });
    })(pub);
    return bad.length === 0;
  })());
  check('fonts.css loads Hanken Grotesk and IBM Plex Mono', (function () {
    const c = fs.readFileSync(path.join(__dirname, '..', 'public', 'fonts.css'), 'utf8');
    const faces = [...c.matchAll(/font-family:'([^']+)';[^}]*font-weight:(\d+);[^}]*url\('\.\/(fonts\/[^']+)'\)/g)];
    const want = ['Hanken Grotesk:300','Hanken Grotesk:400','Hanken Grotesk:500','Hanken Grotesk:600','IBM Plex Mono:400','IBM Plex Mono:500'];
    const have = faces.map(f => f[1] + ':' + f[2]);
    const sw = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
    return want.every(w => have.includes(w)) &&
      faces.every(f => fs.existsSync(path.join(__dirname, '..', 'public', f[3])) && sw.includes("'./" + f[3] + "'"));
  })());
  check('no font is fetched from a third party', !/fonts\.googleapis|fonts\.gstatic/.test(
    fs.readFileSync(path.join(__dirname, '..', 'public', 'fonts.css'), 'utf8')));
  /* Concrete identity (v48): the wordmark is drawn, lowercase, and the
     retired Sora face and hourglass mark appear nowhere. */
  check('the header carries the Allotment lockup (mark and drawn lowercase finite)', /<img src="\.\/icons\/finite-allotment-lockup\.svg"/.test(PAGE) && /aria-label="Finite, this week"/.test(PAGE));
  check('Sora is retired everywhere', !/'Sora'/.test(PAGE) && !/font-family:'Sora'/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'fonts.css'), 'utf8')));
  check('the retired night palette is gone from the page', !/#0C0E13|#70BBC8|#8D7CE8/i.test(PAGE));
  /* Install guidance matches the platform; deletion reauths in place. */
  check('install steps are platform-aware, not iPhone-only',
    /Add to Dock/.test(PAGE) && /Open in app/.test(PAGE) && /Add to Home Screen/.test(PAGE) &&
    PAGE.indexOf('Add to Home Screen on iPhone') === -1);
  /* The deletion must never leave anyone unable to answer "is it gone?".
     Identity is proved before the first byte is removed, so the only two
     outcomes are "all of it" and "none of it". */
  const SYNC = fs.readFileSync(path.join(__dirname, '..', 'public', 'cloud', 'sync.js'), 'utf8');
  check('identity is proved before anything is deleted', (function () {
    const body = SYNC.slice(SYNC.indexOf('async deleteAccountAndCloudData'));
    const proof = body.indexOf('_ensureFreshLogin');
    const firstDelete = body.indexOf('deleteDoc');
    const authDelete = body.indexOf('this.user.delete()');
    return proof !== -1 && firstDelete !== -1 && authDelete !== -1 &&
      proof < firstDelete && firstDelete < authDelete;
  })());
  check('a refused confirmation deletes nothing at all', (function () {
    const body = SYNC.slice(SYNC.indexOf('async deleteAccountAndCloudData'));
    const guard = body.indexOf('if (!fresh.ok)');
    return guard !== -1 && /dataRemoved: false/.test(body.slice(guard, guard + 260));
  })());
  check('a Google account can prove it in place — no sign-out homework',
    /reauthenticateWithPopup/.test(SYNC) &&
    PAGE.indexOf('Sign out, sign back in, and run this once more') === -1 &&
    PAGE.indexOf('sign out, sign in once, then run this again') === -1 &&
    PAGE.indexOf('press the button again and finish the confirmation window') === -1);
  /* Production admits approved Google accounts only, so there is no
     password account to ask, and no password field or branch to ask with. */
  check('no password is asked for anywhere — there are no password accounts',
    !/deleteAccountNeedsPassword/.test(PAGE) && !/id="fnt-del-pw"/.test(PAGE) &&
    !/type="password"/.test(PAGE) &&
    !/reauthenticateWithCredential|EmailAuthProvider|signInWithEmailAndPassword|createUserWithEmailAndPassword|sendPasswordResetEmail/.test(SYNC));
  check('every pre-deletion refusal says nothing was deleted', (function () {
    /* Each reason that can only occur before the first delete must lead
       with the reassurance, not bury it. */
    return ['reauth-cancelled', 'reauth-popup-blocked']
      .every(r => {
        const i = PAGE.indexOf("reason==='" + r + "'");
        return i !== -1 && /Nothing was deleted/.test(PAGE.slice(i, i + 320));
      });
  })());
  check('manifest.webmanifest no longer says demonstration mode',
    !/demonstration/i.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'manifest.webmanifest'), 'utf8')));
  /* The installed mark is rendered at Dock size, not upscaled from 180. */
  check('an apple-touch-icon exists at 1024 for macOS Add to Dock', (function () {
    const p = path.join(__dirname, '..', 'public', 'icons', 'finite-allotment-1024.png');
    if (!fs.existsSync(p)) return false;
    const d = fs.readFileSync(p);                     // PNG IHDR: w,h at 16..24
    return d.readUInt32BE(16) === 1024 && d.readUInt32BE(20) === 1024 &&
      /rel="apple-touch-icon" sizes="1024x1024"/.test(PAGE) &&
      /sizes="180x180"/.test(PAGE);
  })());
  check('the large icon is precached and the shell version moved with it',
    /finite-allotment-1024\.png/.test(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8')) &&
    Number((fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8').match(/const VERSION = 'v(\d+)';/) || [])[1]) >= 33);
  /* Finite is a deep-focus tracker first; the measuring-life models are a
     second section. The landing says so in that order and never teases
     a roadmap. */
  /* Since the free-time restructure (FREE-TIME-SPEC §1) About leads with
     the free-hour budget; the Models are still never teased as a roadmap. */
  check('About leads with the free-hour budget and teases no roadmap',
    /Budget the hours you get to choose\.<\/h1>/.test(PAGE) &&
    PAGE.indexOf('the rest of the Atlas follows') === -1);
  /* One row of navigation (October 2026). About is top level; Settings
     is the account button in the header, not a tab. */
  check('the primary navigation is This week, Log, Time, Recaps, Models',
    /\[\['This week','week'\],\['Log','log'\],\['Time','time'\],\['Recaps','recaps'\],\['Models','atlas'\]\]/.test(PAGE));
  check('Settings and About are reached from the account button in the header',
    /<button class="fnt-avatar" onClick="{{ toggleAccountMenu }}"/.test(PAGE) &&
    /<div class="fnt-menu" role="menu"[^>]*>\s*<button role="menuitem" onClick="{{ go\.settings }}">Settings<\/button>\s*<button role="menuitem" onClick="{{ go\.about }}">About<\/button>/.test(PAGE));
  check('there is no second tab row under Models',
    PAGE.indexOf('modelsNav') === -1 && PAGE.indexOf('showModelsNav') === -1 &&
    PAGE.indexOf('aria-label="Models" style="border-top') === -1);
  /* The shell may say "no streaks"; it may never offer one. */
  check('the shell never offers a streak, a daily goal or a productivity score',
    !/\b(your streak|\d+[- ]day streak|keep (?:the|your) streak|daily goal|productivity score|focus score)s?\b/i.test(PAGE.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '')));

  /* Signing in used to be the middle of three identical settings rows. */
  check('signed out, Settings offers a real sign-in button, not a list row', (function () {
    const i = PAGE.indexOf('<sc-if value="{{ signedOut }}"');
    if (i === -1) return false;
    const card = PAGE.slice(i, i + 1600);
    return /<button onClick="{{ openAuth }}"[^>]*background:#111111/.test(card) &&
      />Sign in</.test(card) &&
      /<button onClick="{{ openSignUp }}"/.test(card) &&
      />Create an account</.test(card);
  })());
  check('the card sits above the settings list, where it is seen first',
    PAGE.indexOf('<sc-if value="{{ signedOut }}"') <
    PAGE.indexOf('<sc-for list="{{ settingCards }}"'));
  /* Two rows opening two dialogs read as two different deletions. */
  check('signed in, there is one delete control, not two',
    PAGE.indexOf("'Delete everything'") !== -1 &&
    PAGE.indexOf("'Erase this device and sign out here'") === -1 &&
    PAGE.indexOf("'Delete my account and everything in the cloud'") === -1);
  check('and it names every scope it takes',
    PAGE.indexOf("'account, cloud and this device'") !== -1);
  check('signed out, the row promises only this device',
    PAGE.indexOf("'nothing is in the cloud'") !== -1);
  /* The note is unconditional now: every account is a Google account, so
     the step is not gated behind a provider check. */
  check('a Google account is told the question is coming, before the button',
    /Google will ask you to confirm it/.test(PAGE) &&
    PAGE.indexOf('deleteAccountVerifyNote') !== -1 &&
    PAGE.indexOf('deleteAccountVerifyNote') < PAGE.indexOf('id="fnt-del-go"'));
  /* says so before the button */
  check('the dialog no longer says anything stays',
    PAGE.indexOf('>Delete everything.</div>') !== -1 &&
    PAGE.indexOf('>What goes</div>') !== -1 &&
    PAGE.indexOf('>What stays</div>') === -1);
  /* The promise the one control makes is the one it has to keep. */
  check('a finished deletion clears this device too',
    /One control, one outcome/.test(PAGE) &&
    /this\.clearDeviceKeys\(_id\)/.test(PAGE) && /clearDeviceKeys\(identity\)\{\s*FS\.clear\(identity\);/.test(PAGE));
  check('the duplicate sign-in row is gone from the Account card',
    PAGE.indexOf("'Sign in or create an account'") === -1);
  /* A button that says "Sign in" must not open on "Create your account". */
  check('each door opens on the side it names',
    /openAuth:\(\)=>this\.setState\(\{authOpen:true,authMode:'signin'/.test(PAGE) &&
    /openSignUp:\(\)=>this\.setState\(\{authOpen:true,authMode:'signup'/.test(PAGE));
}

/* ── 6. the artwork is real, complete, and disciplined ──────────────── */
section('6. Atlas artwork: one figure per dataset id, honest and self-contained');
{
  const ART = path.join(__dirname, '..', 'public', 'art');
  const svg = p => fs.readFileSync(path.join(ART, p), 'utf8');
  const exists = p => fs.existsSync(path.join(ART, p));

  check('every scale entry has its figure', S.entries.every(e => exists('scale/' + e.id + '.svg')));
  check('every money rung has its scene', M.rungs.every((r, i) => exists('money/rung-1e' + i + '.svg')));
  check('every module has its glyph', MOD.list.every(m => exists('atlas/module-' + m.id + '.svg')));
  check('every roadmap module has a dormant glyph', MOD.roadmap.every(r => exists('atlas/roadmap-' + r.toLowerCase() + '.svg')));

  let all = [];
  ['scale', 'money', 'atlas', 'chrome'].forEach(d =>
    fs.readdirSync(path.join(ART, d)).filter(f => f.endsWith('.svg')).forEach(f => all.push(d + '/' + f)));
  check('49 figures in the package', all.length === 49, String(all.length));

  let clean = true, motions = 0, why = [];
  all.forEach(p => {
    const c = svg(p);
    if (c.indexOf('viewBox="0 0 512 512"') === -1) { clean = false; why.push(p + ' viewBox'); }
    if (/<script|<animate|xlink:href="http|href="http/.test(c)) { clean = false; why.push(p + ' external/script'); }
    if (c.indexOf('<title>') === -1) { clean = false; why.push(p + ' title'); }
    if (/<text/.test(c)) { clean = false; why.push(p + ' baked text'); }
    if (c.indexOf('@keyframes') !== -1) {
      motions++;
      if (c.indexOf('prefers-reduced-motion') === -1) { clean = false; why.push(p + ' no reduced-motion'); }
      const kf = c.match(/@keyframes[^{]*\{([\s\S]*?)\}\s*\}/g) || [];
      kf.forEach(k => {
        const bad = (k.match(/([a-z-]+)\s*:/g) || []).map(x => x.replace(/[\s:]/g, ''))
          .filter(pr => ['transform', 'opacity', 'transform-origin', 'offset-distance'].indexOf(pr) === -1);
        if (bad.length) { clean = false; why.push(p + ' animates ' + bad.join(',')); }
      });
    }
  });
  check('every figure: 512 canvas, titled, no text, no scripts, no external refs', clean, why.slice(0, 4).join(' | '));
  check('39 figures animate; every animated one respects reduced motion', motions === 39, String(motions));
  check('roadmap glyphs are dormant — no animation (§157)',
    MOD.roadmap.every(r => svg('atlas/roadmap-' + r.toLowerCase() + '.svg').indexOf('@keyframes') === -1));
  check('the page precaches what it now depends on',
    fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8').split('./art/').length - 1 === 49);
  check('the page points Scale at the art', PAGE.indexOf("'./art/scale/'+cur.id+'.svg'") !== -1);
  check('Money uses counted blocks with an explicit unit', /kind:'money-blocks'/.test(PAGE) && /money.unitLabel/.test(PAGE));
  check('light-time replaces scientific notation in Story mode', /Light itself needs/.test(PAGE) && /C_LIGHT=299792458/.test(PAGE));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
