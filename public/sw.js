/* FINITE — offline shell.
 *
 * Cache names are prefixed and only Finite's own caches are ever removed.
 * The previous activate handler deleted every cache on the origin that was
 * not its own (`keys.filter(k => k !== CACHE)`). Cache Storage is scoped to
 * the origin, not the app, so on any shared host that wipes the neighbours.
 * Deleting by prefix is the fix, and it holds
 * whether or not Finite ends up alone on its own subdomain.
 */
/* v20: the Azimuth type identity — Sora for the voice, Hanken Grotesk
   for the interface; no serif remains. fonts.css is now Finite's own file
   (the _ds copy loaded the retired pair), and index/privacy/designbrief
   all changed, so the shell moves or installed copies keep the old face.

   v19: the Atlas gets its artwork — 49 original animated figures for
   Scale, Money and the module cards, plus the one-viewport stage layout
   and the Story-mode light-time fix. index.html and every art file are
   precached; an un-bumped shell would render pages that ask for figures
   the cache has never heard of.

   v18: FINITE — MEASURING LIFE. The Atlas arrives: SCALE and MONEY
   modules, module manifests, the formatting engine, and the rebrand.
   Four new model files join the shell — a cached v17 shell would render
   an Atlas whose datasets do not exist, which degrades to blank pages.

   v17: the Scenarios page became "By age". It was comparing two rows
   that differ by 0.2 years; it now shows the same figure across the
   whole table, where survivorship is actually visible.

   v16: erasing this device now signs out on this device, because
   otherwise the Firestore listeners sync the data straight back and the
   erase silently undoes itself. index.html is precached, so an un-bumped
   shell keeps serving the version that does not hold.

   v15: two greys that failed WCAG AA were lifted. index.html and
   privacy.html are both precached, so an un-bumped shell keeps serving
   the unreadable ones.

   v14: account deletion exists. index.html and cloud/sync.js are both
   precached, so an un-bumped shell keeps serving a Settings screen with
   no way to delete an account the privacy policy says can be deleted.

   v13: Visualize merged into Life, the sign-in dialog gained its mark,
   and the feature grid became a rail. All in index.html, which is
   precached — an un-bumped shell keeps serving a Visualize tab that no
   longer has a page behind it.

   v12: the published life tables join the shell, and the DEMONSTRATION
   MODE banner is retired because the numbers under it are no longer
   invented. An un-bumped shell would keep serving the fabricated ranges
   under a banner saying they are fabricated, which is at least honest,
   but it is not what anyone should be looking at.

   v11: measure.js joins the shell. Height and weight now do their unit
   arithmetic there rather than inline in the component, so a cached shell
   without it renders both fields blank and refuses every keystroke.

   v10: authDomain re-branded now that the OAuth redirect URI is
   registered and verified. firebase-config.js is precached, so an
   un-bumped shell would keep serving the old value.

   v9: the static privacy page joins the shell, and the navigation
   fallback stops substituting the app for whatever page was asked for.

   v8: authDomain reverted to unbreak Google sign-in. firebase-config.js
   is a precached shell asset, so without this bump every installed copy
   keeps serving the broken value from cache and sign-in stays broken for
   exactly the people who use the app most.

   v7: accessibility fixes to the influences screen, in index.html.

   v6: sleep and alcohol became answerable, which changed finite-state.js
   and index.html — both precached, so the version has to move or an
   installed copy keeps serving a shell with no such questions.

   v5: the evidence layer joins the precached shell. It has to be here
   rather than fetched at runtime — a cached shell that boots without
   sources/evidence/claims would render the influences screen with the
   registry missing, and the honest empty state is not what anyone wants
   to see on a plane. Bumping the version is what evicts the v4 shell
   that has no idea these files exist. */
/* v29: clearly labeled duration timelines replace symbolic hourglass zoom in Time comparisons.
   v25: roomier solar-system and deep-time labels at phone widths, with clear axis captions.
   v24: dimensional models throughout FINITE; the 3D renderer and procedural
   geometry are local, cached assets. A quiet background replaces the portfolio grid; calibrated 3D views preserve every measurement, with readable labels at phone widths. v23: 30 perspectives, a guided scale flight, readable mobile charts,
   and baseline/Atlas state fixes, within the original FINITE brand. */
/* Fetch new release assets from the network even when the HTTP cache still
   considers a prior release fresh. Otherwise a new shell can preserve old UI. */
// v29: exact counted money blocks, named units and readable amount controls and a compact native phone selector.
// v29: expanded workbenches, stable rulers, true volumes, and bounded money growth and compact journey headers.
// v30: By age uses an aligned two-dimensional dot chart with exact values.
// v31: flat statistical charts and timelines; depth reserved for spatial and volume views.
// v34: name-only installed app and window titles.
/* v37: Settings > Privacy and data gains the Monthly backup row (EXP-20), and the
   design brief's hero actions were unified. index.html and Finite.dc.html are
   precached, so the shell moves or installed copies keep the old screens. */
/* v38: the perspectives 3D viewer and its guide drawing share one box (F-012):
   journey.css is precached. */
/* v39: Delete everything asks Google first, as its own step (F-003). */
/* v42: Perspectives footnote reads "Measuring Life". */
/* v41: slogan capitalised as "Measuring Life". */
/* v40: number formatters are reused instead of rebuilt on every one-second
   render. index.html is precached, so the shell moves. */
/* v43: fonts are self-hosted and precached; consumer copy and share/install
   metadata for market readiness. */
/* v44: Finite rebuilt around deep focus — the Focus timer and Time views
   (focus/), Models section, new copy; every entry file changed. */
/* v48: sign-in is Google only — the unreachable email-and-password form and
   its Delete-everything password branch are gone; the Atlas and Scale
   fallback drawings no longer request a literal "{{ … }}" URL before the
   template compiles. index.html, Finite.dc.html and cloud/sync.js moved. */
/* v49: the Concrete rebrand — night palette, hourglass mark and Sora
   retired; Concrete ground, the Open Ring mark, drawn lowercase wordmark,
   IBM Plex Mono figures, one hint of colour on a completed session, and
   Friendship + Family merged into Quality time. Every entry file and the
   icons changed, so the shell moves. */
/* v53: the free-time data layer — six buckets (Spirituality joins, Study
   becomes Work with subjects), focus/week.mjs (committed time, ISO weeks,
   the allotment) precached, weeks and commitments in cloud/sync.js and the
   export. store.mjs, focus.mjs, sync.js and index.html moved. */
/* v55: the free-time screens (This week, Log, the weekly dialogue,
   Recaps, the first run) in freetime/, and the Allotment identity: the
   living <finite-allotment> mark and its icons replace the Open Ring. */
/* v57: the rebrand sweep. The sign-in gate, Privacy and Terms still showed
   the Open Ring. Every legacy icon filename now carries the Allotment, and
   favicon.ico plus a 32px PNG join the head. pwa.js now checks for a
   release whenever the window returns and reloads once when one takes over,
   so an installed window never keeps an old brand on screen. */
/* v58: brand audit — Privacy, Terms, Log labels and the erase step drop the retired deep-focus framing. */
/* v59: the Models illustrations leave the retired violet and cyan for
   ash and ink, matching the 3D scenes. */
/* v60: startup UI gaps — lang="en", Back closes dialogs, Undo after Remove, the check-in draft kept, three.js loaded on first 3D view, one locale helper. */
/* v61: reflections are deleted by tombstone (cloud/sync.js), Delete everything takes IronCade copies back first, and free text clips whole characters, matches NFC names and reads dir="auto" (focus/, freetime/, index.html). */
/* v66: public local-first config. firebase-config.js ships empty, and the
   shell, state and sync layer that read it are precached. */
const VERSION = 'v66';
const PREFIX = 'finite-';
const SHELL_CACHE = PREFIX + 'shell-' + VERSION;
const RUNTIME_CACHE = PREFIX + 'runtime-' + VERSION;
const OWNED = [SHELL_CACHE, RUNTIME_CACHE];

const SHELL = [
  './',
  './index.html', './den-embed.js',
  './measure.js',
  './model/comparison.js',
  './comparison.js',
  './comparison.css',
  './three/viewer.mjs',
  './three/objects.mjs',
  './three/chart-scenes.mjs',
  './three/legacy-scenes.mjs',
  './vendor/three/three.module.js',
  './vendor/three/three.core.js',
  './focus/store.mjs',
  './focus/den.mjs',
  './focus/week.mjs',
  './focus/focus.mjs',
  './focus/focus.css',
  './allotment/allotment.mjs',
  './freetime/periods.mjs',
  './freetime/mark.mjs',
  './freetime/freetime.mjs',
  './freetime/freetime.css',
  './perspectives/data.mjs',
  './perspectives/models.mjs',
  './perspectives/visuals.mjs',
  './perspectives/explorer.mjs',
  './perspectives/explorer.css',
  './perspectives/journey.mjs',
  './expand-view.mjs',
  './perspectives/journey.css',
  './finite-state.js',
  './cloud/firebase-config.js',
  './cloud/sync.js',
  './cloud/access.js',
  './cloud/access.css',
  './support.js',
  './pwa.js',
  './manifest.webmanifest',
  './privacy.html',
  './terms.html',
  './model/adapter.js',
  './model/sample-model.js',
  './model/life-tables.js',
  './model/modules.js',
  './model/format.js',
  './model/scale-reference.js',
  './model/money-scale.js',
  /* The Atlas artwork — every figure, so offline zooming works. */
  './art/scale/andromeda.svg',
  './art/scale/au.svg',
  './art/scale/dna.svg',
  './art/scale/earth.svg',
  './art/scale/earthmoon.svg',
  './art/scale/eiffel.svg',
  './art/scale/everest.svg',
  './art/scale/hair.svg',
  './art/scale/hydrogen.svg',
  './art/scale/lightyear.svg',
  './art/scale/milkyway.svg',
  './art/scale/proton.svg',
  './art/scale/proxima.svg',
  './art/scale/redcell.svg',
  './art/scale/solarsystem.svg',
  './art/scale/sun.svg',
  './art/scale/universe.svg',
  './art/scale/water.svg',
  './art/scale/you.svg',
  './art/money/flow.svg',
  './art/money/rung-1e0.svg',
  './art/money/rung-1e1.svg',
  './art/money/rung-1e10.svg',
  './art/money/rung-1e11.svg',
  './art/money/rung-1e12.svg',
  './art/money/rung-1e2.svg',
  './art/money/rung-1e3.svg',
  './art/money/rung-1e4.svg',
  './art/money/rung-1e5.svg',
  './art/money/rung-1e6.svg',
  './art/money/rung-1e7.svg',
  './art/money/rung-1e8.svg',
  './art/money/rung-1e9.svg',
  './art/money/stock.svg',
  './art/money/tile-million.svg',
  './art/atlas/module-health.svg',
  './art/atlas/module-money.svg',
  './art/atlas/module-scale.svg',
  './art/atlas/module-time.svg',
  './art/atlas/roadmap-attention.svg',
  './art/atlas/roadmap-body.svg',
  './art/atlas/roadmap-history.svg',
  './art/atlas/roadmap-movement.svg',
  './art/atlas/roadmap-people.svg',
  './art/atlas/roadmap-sleep.svg',
  './art/chrome/band-dot.svg',
  './art/chrome/loading-grain.svg',
  './art/chrome/you-marker.svg',
  './art/chrome/zoom-chevrons.svg',
  './health/sources.js',
  './health/evidence.js',
  './health/claims.js',
  /* Vendored so a cold start works with no network at all. */
  './vendor/react-18.3.1.production.min.js',
  './vendor/react-dom-18.3.1.production.min.js',
  './vendor/babel-standalone-7.29.0.min.js',
  './icons/finite-allotment.svg',
  './icons/finite-allotment-32.png',
  './favicon.ico',
  './icons/finite-allotment-mark.svg',
  './icons/finite-allotment-lockup.svg',
  './icons/finite-allotment-192.png',
  './icons/finite-allotment-512.png',
  './icons/finite-allotment-maskable-512.png',
  './icons/finite-allotment-apple-touch-180.png',
  './icons/finite-allotment-1024.png',
  './fonts.css',
  './fonts/hanken-grotesk-latin-300-normal.woff2',
  './fonts/hanken-grotesk-latin-400-normal.woff2',
  './fonts/hanken-grotesk-latin-500-normal.woff2',
  './fonts/hanken-grotesk-latin-600-normal.woff2',
  './fonts/ibm-plex-mono-latin-400-normal.woff2',
  './fonts/ibm-plex-mono-latin-500-normal.woff2',
  './_ds/gul-design-system-4d35402a-8d06-4d69-83f7-ed39788e31f2/_ds_bundle.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      /* One missing asset must not fail the whole install and leave the app
         with no offline shell at all. Precache what resolves, report what
         does not, and let the runtime cache pick up the rest. */
      .then(cache => Promise.all(SHELL.map(url =>
        cache.add(new Request(url, { cache: 'reload' })).catch(err => console.warn('Finite SW: precache skipped', url, err))
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          /* Finite's own, older versions only. An unrecognised cache belongs
             to someone else and is left strictly alone. */
          .filter(key => key.indexOf(PREFIX) === 0 && OWNED.indexOf(key) === -1)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  /* Never serve a cached answer for identity or data calls — a stale auth
     or Firestore response is worse than an offline error. */
  if (url.hostname.indexOf('googleapis.com') !== -1 && url.hostname.indexOf('gstatic') === -1) return;
  if (url.hostname.indexOf('firebaseio.com') !== -1) return;
  if (url.hostname.indexOf('firebasedatabase.app') !== -1) return;
  if (url.origin !== self.location.origin) return;

  // The Den-only frame response must never fall back to the unframeable main shell.
  if (url.pathname === '/den-timer') return;

  if (event.request.mode === 'navigate') {
    /* Network first, then the cached copy of THIS page, and only then the
       app shell. The fallback used to go straight to index.html, which
       meant an installed user opening /privacy.html offline silently got
       the app instead of the page they asked for — the wrong document
       served with no indication anything had been substituted. */
    event.respondWith(
      fetch(event.request)
        .catch(() => caches.match(event.request)
          .then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
      if (response && response.ok) {
        const clone = response.clone();
        caches.open(RUNTIME_CACHE).then(cache => cache.put(event.request, clone));
      }
      return response;
    }).catch(() => cached))
  );
});

/* §60: the page can ask for a clean Finite-only reset when it detects a stale
   shell. User data lives in localStorage and IndexedDB and is not touched. */
self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'FINITE_RESET_CACHES') return;
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.indexOf(PREFIX) === 0).map(key => caches.delete(key))
      ))
      .then(() => { if (event.source && event.source.postMessage) event.source.postMessage({ type: 'FINITE_CACHES_CLEARED' }); })
  );
});

