// Renders hints-cvd.html and hints-cvd.png: the six bucket hints, each as a finished point
// and as a patterned bar, on concrete, under normal vision and four simulated conditions.
// Usage (from the repo root):
//   node docs/brand/identity/palette/render-cvd.mjs
// Needs Playwright; defaults to the copy in the Finite app checkout and the shared browsers.
//   PLAYWRIGHT_PATH=/home/user/finite/node_modules/playwright  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import * as M from './colour-math.mjs';
import { HINTS, CONCRETE } from './palette.mjs';

const here = dirname(fileURLToPath(import.meta.url));
process.env.PLAYWRIGHT_BROWSERS_PATH ||= '/opt/pw-browsers';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/home/user/finite/node_modules/playwright');

const INK = '#111111', PLASTER = '#E4E4E0';
const LABEL = { normal: 'Normal vision', protanopia: 'Protanopia (Machado 2009, 1.0)', deuteranopia: 'Deuteranopia (Machado 2009, 1.0)', tritanopia: 'Tritanopia (Machado 2009, 1.0)', achromatopsia: 'Achromatopsia (luminance only)' };

// Pattern tiles, 8px, drawn in whichever of ink or plaster contrasts more with the fill.
function pattern(id, bucket, fg) {
  const s = `stroke="${fg}" stroke-width="1.4" stroke-opacity=".55"`;
  const body = {
    Work: `<line x1="0" y1="4" x2="8" y2="4" ${s}/>`,
    Home: `<path d="M0 .5H8M.5 0V8" ${s} fill="none"/>`,
    'Quality time': `<circle cx="4" cy="4" r="1.3" fill="${fg}" fill-opacity=".6"/>`,
    Fitness: `<path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" ${s}/>`,
    Meditation: '',
    Spirituality: `<line x1="4" y1="0" x2="4" y2="8" ${s}/>`,
  }[bucket];
  return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse">${body}</pattern>`;
}

function row(cond) {
  const ground = M.simulate(CONCRETE.grounds.page, cond), ink = M.simulate(INK, cond), plaster = M.simulate(PLASTER, cond);
  const cells = HINTS.map((x, i) => {
    const fill = M.simulate(x.hex, cond);
    const fg = M.wcag(ink, fill) >= M.wcag(plaster, fill) ? ink : plaster;
    const pid = `p-${cond}-${i}`;
    return `<figure>
      <svg width="132" height="88" viewBox="0 0 132 88" role="img" aria-label="${x.bucket} under ${cond}">
        <defs>${pattern(pid, x.bucket, fg)}</defs>
        <circle cx="20" cy="22" r="11" fill="${fill}" stroke="${ink}" stroke-width="2.5"/>
        <text x="40" y="27" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13" fill="${ink}">${x.initial}</text>
        <rect x="8" y="44" width="116" height="34" rx="6" fill="${fill}" stroke="${ink}" stroke-width="2"/>
        <rect x="8" y="44" width="116" height="34" rx="6" fill="url(#${pid})"/>
      </svg>
      <figcaption>${x.bucket}<br><code>${fill}</code></figcaption>
    </figure>`;
  }).join('');
  return `<section style="background:${ground};color:${ink}"><h2>${LABEL[cond]}</h2><div class="sw">${cells}</div></section>`;
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Finite hints under CVD</title>
<style>
  body{margin:0;background:#B4B5B0;font:400 13px/1.35 'Hanken Grotesk',system-ui,sans-serif;color:#111}
  header{padding:20px 24px 8px} header h1{font-size:18px;margin:0 0 4px;font-weight:600} header p{margin:0;color:#3B3C39}
  section{margin:12px 24px;padding:14px 16px;border:1px solid #9C9D98;border-radius:16px}
  h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin:0 0 8px;font-weight:600}
  .sw{display:grid;grid-template-columns:repeat(6,132px);gap:14px} figure{margin:0}
  figcaption{font-size:12px} code{font:11px 'IBM Plex Mono',ui-monospace,monospace}
</style></head><body>
<header><h1>Finite bucket hints: point (finished) and bar (chart), on concrete</h1>
<p>Ink outline always on. Pattern and initial are the non-colour signal. Ground, ink and fills are all passed through the same simulation.</p></header>
${M.CONDITIONS.map(row).join('\n')}
</body></html>`;

const htmlPath = join(here, 'hints-cvd.html');
writeFileSync(htmlPath, html);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 980, height: 400 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(htmlPath).href);
await page.screenshot({ path: join(here, 'hints-cvd.png'), fullPage: true });
await browser.close();
console.log('wrote hints-cvd.html and hints-cvd.png');
