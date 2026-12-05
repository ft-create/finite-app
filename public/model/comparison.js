/* Pure, unit-aware arithmetic shared by the drag explorers and their tests. */
(function (root) {
  'use strict';
  function positive(n) { return typeof n === 'number' && Number.isFinite(n) && n > 0; }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function compare(a, b) {
    if (!a || !b || !positive(a.value) || !positive(b.value)) throw new RangeError('Choose two positive, finite quantities.');
    if (!a.unit || a.unit !== b.unit) throw new TypeError('Comparisons must use the same unit.');
    return { ratio: b.value / a.value, orders: Math.log10(b.value) - Math.log10(a.value) };
  }
  function project(value, exponent, pixels) {
    if (!positive(value) || !Number.isFinite(exponent) || !positive(pixels)) throw new RangeError('Invalid camera or quantity.');
    const logPixels = Math.log10(value) - exponent + Math.log10(pixels);
    const status = logPixels < 0 ? 'subpixel' : logPixels > Math.log10(pixels) ? 'outside' : 'visible';
    // Never enlarge a subpixel object or squeeze a large one to make it fit.
    return { pixels: Math.pow(10, clamp(logPixels, -300, 300)), status };
  }
  function fit(a, b) { compare(a, b); return Math.log10(Math.max(a.value, b.value)) + Math.log10(1.25); }
  function camera(start, deltaX, lo, hi) { return clamp(start + deltaX / 64, lo, hi); }
  const api = { positive, clamp, compare, project, fit, camera };
  root.FiniteComparison = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
