'use strict';
/* F-001 never-again: the icon set keeps a 1024px source, so no browser ever
   upscales a small raster into a blurry favicon or home-screen icon. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PUB = path.join(__dirname, '..', 'public');

function pngSize(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 1, 4), 'PNG', file + ' is not a PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

test('the manifest lists a 1024x1024 icon that really is 1024x1024', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
  const big = (m.icons || []).filter((i) => String(i.sizes).split(/\s+/).includes('1024x1024'));
  assert.ok(big.length >= 1, 'no 1024x1024 icon in the manifest');
  for (const i of big) {
    const f = path.join(PUB, i.src);
    assert.ok(fs.existsSync(f), i.src + ' is missing');
    assert.deepEqual(pngSize(f), { w: 1024, h: 1024 });
  }
});

test('every manifest icon is at least as large as it claims', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
  for (const i of m.icons || []) {
    if (!/\.png$/i.test(i.src)) continue;
    const [w, h] = String(i.sizes).split('x').map(Number);
    const s = pngSize(path.join(PUB, i.src));
    assert.ok(s.w >= w && s.h >= h, i.src + ' claims ' + i.sizes + ' but is ' + s.w + 'x' + s.h);
  }
});

test('the page links the 1024px source and a vector favicon', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.match(html, /<link rel="apple-touch-icon" sizes="1024x1024" href="\.\/icons\/finite-allotment-1024\.png">/);
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\.\/icons\/finite-allotment\.svg\?v=allotment">/);
});

/* Install sheet and share previews: every screenshot and the share card are
   exactly the size they declare, shortcuts land on real routes, and the
   share tags point at the card that ships. */
test('manifest screenshots are real, correctly sized and cover wide and narrow', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
  const shots = m.screenshots || [];
  assert.ok(shots.some((s) => s.form_factor === 'wide'), 'no wide screenshot');
  assert.ok(shots.some((s) => s.form_factor !== 'wide'), 'no narrow screenshot');
  for (const s of shots) {
    const [w, h] = s.sizes.split('x').map(Number);
    assert.deepEqual(pngSize(path.join(PUB, s.src)), { w, h }, s.src);
    assert.ok(s.label, s.src + ' has no label');
  }
});

test('manifest shortcuts open routes the app recognises', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
  const page = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const routes = JSON.parse(page.match(/const ROUTES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const s of m.shortcuts || []) {
    const route = s.url.replace(/^\.\/#/, '').split('/')[0];
    assert.ok(routes.includes(route), s.url + ' is not a route');
  }
});

test('share tags point at the 1200x630 card that ships', () => {
  const page = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const img = page.match(/property="og:image" content="https:\/\/finite\.example\.com\/([^"]+)"/);
  assert.ok(img, 'no og:image');
  assert.deepEqual(pngSize(path.join(PUB, img[1])), { w: 1200, h: 630 });
  assert.match(page, /name="twitter:card" content="summary_large_image"/);
});
