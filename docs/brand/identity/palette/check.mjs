// Finite palette check: WCAG 2.2, APCA 0.0.98G-4g, CVD simulation + CIEDE2000.
// Usage (from the repo root):
//   node docs/brand/identity/palette/check.mjs            -> prints markdown, writes results.md + results.json
// Exit code 1 if a self-test fails or any text pairing drops below WCAG AA (4.5:1).
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from './colour-math.mjs';
import { CONCRETE, HINTS, COMPARE, gamutCheck, V48_STATES } from './palette.mjs';
import { oklch } from '../../portfolio/oklch.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
const p = s => out.push(s);
const f2 = x => x.toFixed(2), f1 = x => x.toFixed(1);
const FLAG = 12;
let hardFail = false;

const tests = M.selfTest();
p(`## Self-test\n\n${tests.length ? tests.map(t => `- FAIL ${t}`).join('\n') : 'All reference values reproduced: APCA (4 values from apca-w3 0.1.9), WCAG 21:1, CIEDE2000 (Sharma 2005 pairs 1, 7, 17, 25), Machado rows sum to 1.'}\n`);
if (tests.length) hardFail = true;

p('## Hint definitions (OKLCH is the source; hex derived, sRGB gamut checked)\n');
p('| Bucket | Name | OKLCH | Hex | Round-trip ΔL / ΔC / Δh | Initial | Pattern |\n|---|---|---|---|---|---|---|');
const gc = Object.fromEntries(gamutCheck().map(g => [g.bucket, g]));
for (const x of HINTS) {
  const g = gc[x.bucket];
  p(`| ${x.bucket} | ${x.name} | \`oklch(${(x.L * 100).toFixed(1)}% ${x.C.toFixed(3)} ${x.C ? x.h : 'none'})\` | \`${x.hex}\` | ${g ? `${g.dL.toFixed(3)} / ${g.dC.toFixed(3)} / ${g.dh.toFixed(1)}` : 'neutral'} | ${x.initial} | ${x.pattern} |`);
}

// 1. Text on concrete grounds
p('\n## 1. Text tokens on every concrete ground\n');
p('WCAG 2.2 ratio (AA body 4.5, AA large 3.0) / APCA Lc (Bronze guide: 75 body, 60 fluent text, 45 large/bold headlines, 30 spot text, 15 non-text minimum).\n');
const G = CONCRETE.grounds;
p(`| Text \\ Ground | ${Object.entries(G).map(([k, v]) => `${k} \`${v}\``).join(' | ')} |\n|---|${Object.keys(G).map(() => '---').join('|')}|`);
for (const [tn, th] of Object.entries(CONCRETE.text)) {
  const cells = Object.values(G).map(gh => {
    const w = M.wcag(th, gh), a = M.apca(th, gh);
    if (w < 4.5) hardFail = true;
    return `${f2(w)} · Lc ${f1(a)}${w < 4.5 ? ' **<AA**' : ''}`;
  });
  p(`| ${tn} \`${th}\` | ${cells.join(' | ')} |`);
}

p('\nv48 values replaced above (for the record):\n');
p(`| v48 token | ${Object.keys(G).join(' | ')} |\n|---|${Object.keys(G).map(() => '---').join('|')}|`);
for (const [n, h] of Object.entries(V48_STATES))
  p(`| ${n} \`${h}\` (v48) | ${Object.values(G).map(gh => { const w = M.wcag(h, gh); return `${f2(w)} · Lc ${f1(M.apca(h, gh))}${w < 4.5 ? ' **<AA**' : ''}`; }).join(' | ')} |`);

p('\n## 2. Graphic tokens on concrete (WCAG 1.4.11 asks 3:1 for meaningful non-text)\n');
p(`| Graphic \\ Ground | ${Object.keys(G).join(' | ')} |\n|---|${Object.keys(G).map(() => '---').join('|')}|`);
for (const [n, h] of Object.entries(CONCRETE.graphics))
  p(`| ${n} \`${h}\` | ${Object.values(G).map(gh => `${f2(M.wcag(h, gh))} · Lc ${f1(M.apca(h, gh))}`).join(' | ')} |`);

// 3. Hints against concrete and ink
p('\n## 3. Hints against concrete, and against the ink outline\n');
p('Hint fills are non-text. The ink outline (`#111111`) is what carries the 3:1 boundary against concrete; the fill-to-outline ratio says whether the fill separates from its own outline.\n');
p('| Hint | vs page | vs surface | vs card | vs ink outline | Ink text on hint | Plaster text on hint |\n|---|---|---|---|---|---|---|');
for (const x of HINTS) {
  const c = gh => `${f2(M.wcag(x.hex, gh))} · Lc ${f1(M.apca(x.hex, gh))}`;
  const inkOn = M.wcag('#111111', x.hex), plOn = M.wcag('#E4E4E0', x.hex);
  p(`| ${x.bucket} \`${x.hex}\` | ${c(G.page)} | ${c(G.surface)} | ${c(G.card)} | ${f2(M.wcag(x.hex, '#111111'))} | ${f2(inkOn)} · Lc ${f1(M.apca('#111111', x.hex))}${inkOn >= 4.5 ? ' ✓' : ''} | ${f2(plOn)} · Lc ${f1(M.apca('#E4E4E0', x.hex))}${plOn >= 4.5 ? ' ✓' : ''} |`);
}
p('\nState colours vs the nearest hints (ΔE00, normal vision) — a state must never be mistaken for a bucket:\n');
for (const [sn, sh] of Object.entries({ positive: CONCRETE.text.positive, risk: CONCRETE.text.risk, caution: CONCRETE.text.caution }))
  p(`- ${sn} \`${sh}\`: ${HINTS.map(x => `${x.bucket} ${f1(M.dE(sh, x.hex))}`).join(', ')}`);
p(`\nInk outline vs page: ${f2(M.wcag('#111111', G.page))}:1 (passes 3:1 for every hint, whatever the fill).`);

// 4. CVD
p('\n## 4. Colour-vision-deficiency simulation (Machado et al. 2009, severity 1.0; achromatopsia = luminance)\n');
p('### 4a. Simulated hex per condition\n');
p(`| Hint | ${M.CONDITIONS.join(' | ')} |\n|---|${M.CONDITIONS.map(() => '---').join('|')}|`);
const sims = {};
for (const x of HINTS) {
  sims[x.bucket] = Object.fromEntries(M.CONDITIONS.map(c => [c, M.simulate(x.hex, c)]));
  p(`| ${x.bucket} | ${M.CONDITIONS.map(c => `\`${sims[x.bucket][c]}\``).join(' | ')} |`);
}
p(`| *concrete page* | ${M.CONDITIONS.map(c => `\`${M.simulate(G.page, c)}\``).join(' | ')} |`);

p(`\n### 4b. Pairwise CIEDE2000 between the six hints (flag: ΔE00 < ${FLAG})\n`);
p(`| Pair | ${M.CONDITIONS.join(' | ')} |\n|---|${M.CONDITIONS.map(() => '---').join('|')}|`);
const flags = [];
const mins = Object.fromEntries(M.CONDITIONS.map(c => [c, Infinity]));
for (let i = 0; i < HINTS.length; i++) for (let j = i + 1; j < HINTS.length; j++) {
  const a = HINTS[i], b = HINTS[j];
  const cells = M.CONDITIONS.map(c => {
    const d = M.dE(sims[a.bucket][c], sims[b.bucket][c]);
    mins[c] = Math.min(mins[c], d);
    if (d < FLAG) flags.push(`${a.bucket} / ${b.bucket} under ${c}: ΔE00 ${f1(d)}`);
    return d < FLAG ? `**${f1(d)} ⚑**` : f1(d);
  });
  p(`| ${a.bucket} / ${b.bucket} | ${cells.join(' | ')} |`);
}
p(`| **minimum** | ${M.CONDITIONS.map(c => f1(mins[c])).join(' | ')} |`);
p(`\nFlags: ${flags.length ? '\n' + flags.map(x => `- ${x}`).join('\n') : 'none'}`);

p('\n### 4c. Each hint against concrete page under each condition (ΔE00)\n');
p(`| Hint | ${M.CONDITIONS.join(' | ')} |\n|---|${M.CONDITIONS.map(() => '---').join('|')}|`);
for (const x of HINTS)
  p(`| ${x.bucket} | ${M.CONDITIONS.map(c => { const d = M.dE(sims[x.bucket][c], M.simulate(G.page, c)); return d < FLAG ? `**${f1(d)} ⚑**` : f1(d); }).join(' | ')} |`);

p('\n### 4d. Comparison sets (minimum pairwise ΔE00 per condition)\n');
p(`| Set | ${M.CONDITIONS.join(' | ')} | pairs < ${FLAG} (excl. achromatopsia) |\n|---|${M.CONDITIONS.map(() => '---').join('|')}|---|`);
const sets = { 'Chosen (this document)': HINTS.map(x => x.hex), ...COMPARE };
const names = HINTS.map(x => x.bucket);
for (const [n, hexes] of Object.entries(sets)) {
  const low = [];
  const m = M.CONDITIONS.map(c => {
    let mn = Infinity;
    for (let i = 0; i < hexes.length; i++) for (let j = i + 1; j < hexes.length; j++) {
      const d = M.dE(M.simulate(hexes[i], c), M.simulate(hexes[j], c));
      mn = Math.min(mn, d);
      if (d < FLAG && c !== 'achromatopsia') low.push(`${names[i]}/${names[j]} ${c.slice(0, 4)}. ${f1(d)}`);
    }
    return f1(mn);
  });
  p(`| ${n} | ${m.join(' | ')} | ${low.join('; ') || 'none'} |`);
}

const md = out.join('\n') + '\n';
console.log(md);
writeFileSync(join(here, 'results.md'), `# Palette check output\n\nGenerated by \`check.mjs\` on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand.\n\n${md}`);
writeFileSync(join(here, 'results.json'), JSON.stringify({
  hints: HINTS.map(x => ({ ...x, oklchBack: oklch(x.hex), sim: sims[x.bucket] })),
  page: G.page, pageSim: Object.fromEntries(M.CONDITIONS.map(c => [c, M.simulate(G.page, c)])),
  conditions: M.CONDITIONS, minPairwise: mins, flags,
}, null, 1));
if (hardFail) { console.error('FAILED: self-test or a text pairing below AA'); process.exit(1); }
