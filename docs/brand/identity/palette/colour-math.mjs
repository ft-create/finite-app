// Colour maths for Finite's palette checks. No dependencies.
//
// Sources (each implemented from the published constants, not from a package):
//  - WCAG 2.2 relative luminance and contrast ratio:
//      https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
//      https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
//  - APCA 0.0.98G-4g ("W3 compatible constants"), as published in
//      https://github.com/Myndex/apca-w3  src/apca-w3.js  (package version 0.1.9).
//      Fetched 17 Oct 2026; constants copied verbatim into SA98G below and the four
//      reference values in selfTest() were reproduced by running that reference file.
//  - CVD simulation: Machado, Oliveira & Fernandes (2009), "A Physiologically-based
//      Model for Simulation of Color Vision Deficiency", IEEE TVCG 15(6),
//      doi:10.1109/TVCG.2009.113. Severity-1.0 matrices from the authors' supplementary
//      page (ufrgs.br, not reachable from this session), copied from the verbatim table in
//      colorspacious (njsmith/colorspacious, colorspacious/cvd.py, MACHADO_ET_AL_MATRICES[..][100]).
//      Applied to linear-light sRGB, then clamped, as colorspacious does.
//  - Achromatopsia (rod monochromacy): every channel set to linear luminance Y
//      (Rec. 709 / sRGB coefficients). This is the conventional approximation.
//  - CIEDE2000: Sharma, Wu & Dalal (2005), "The CIEDE2000 Color-Difference Formula:
//      Implementation Notes, Supplementary Test Data, and Mathematical Observations",
//      Color Res. Appl. 30(1). Test pairs from their Table 1 are checked in selfTest().

export const hexToRgb = hex => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
export const rgbToHex = rgb =>
  '#' + rgb.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();

// sRGB piecewise transfer (IEC 61966-2-1). WCAG 2.2 text uses 0.04045; the older 0.03928
// threshold gives identical results for 8-bit values.
const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toGam = x => { x = Math.min(1, Math.max(0, x)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); };
export const linRgb = hex => hexToRgb(hex).map(toLin);
export const fromLin = lin => rgbToHex(lin.map(toGam));

// ---------- WCAG 2.2 ----------
export const relLum = hex => { const [r, g, b] = linRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const wcag = (a, b) => { const [x, y] = [relLum(a), relLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------- APCA 0.0.98G-4g ----------
const SA98G = {
  mainTRC: 2.4,
  sRco: 0.2126729, sGco: 0.7151522, sBco: 0.0721750,
  normBG: 0.56, normTXT: 0.57, revTXT: 0.62, revBG: 0.65,
  blkThrs: 0.022, blkClmp: 1.414,
  scaleBoW: 1.14, scaleWoB: 1.14,
  loBoWoffset: 0.027, loWoBoffset: 0.027,
  deltaYmin: 0.0005, loClip: 0.1,
};
export const apcaY = hex => {
  const [r, g, b] = hexToRgb(hex).map(c => (c / 255) ** SA98G.mainTRC);
  return SA98G.sRco * r + SA98G.sGco * g + SA98G.sBco * b;
};
// Returns Lc (signed: positive = dark text on light ground, negative = light on dark).
export function apca(textHex, bgHex) {
  let t = apcaY(textHex), b = apcaY(bgHex);
  t = t > SA98G.blkThrs ? t : t + (SA98G.blkThrs - t) ** SA98G.blkClmp;
  b = b > SA98G.blkThrs ? b : b + (SA98G.blkThrs - b) ** SA98G.blkClmp;
  if (Math.abs(b - t) < SA98G.deltaYmin) return 0;
  let out;
  if (b > t) {
    const s = (b ** SA98G.normBG - t ** SA98G.normTXT) * SA98G.scaleBoW;
    out = s < SA98G.loClip ? 0 : s - SA98G.loBoWoffset;
  } else {
    const s = (b ** SA98G.revBG - t ** SA98G.revTXT) * SA98G.scaleWoB;
    out = s > -SA98G.loClip ? 0 : s + SA98G.loWoBoffset;
  }
  return out * 100;
}

// ---------- CVD simulation ----------
export const MACHADO_2009_SEV_1 = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
export const CONDITIONS = ['normal', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'];
export function simulate(hex, condition) {
  const lin = linRgb(hex);
  if (condition === 'normal') return hex.toUpperCase();
  if (condition === 'achromatopsia') {
    const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return fromLin([y, y, y]);
  }
  const M = MACHADO_2009_SEV_1[condition];
  return fromLin(M.map(row => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]));
}

// ---------- CIELAB (D65) and CIEDE2000 ----------
export function lab(hex) {
  const [r, g, b] = linRgb(hex);
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const Y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / 1.0;
  const Z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [f(X), f(Y), f(Z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hp = (b, a) => { if (b === 0 && a === 0) return 0; const h = Math.atan2(b, a) * deg; return h < 0 ? h + 360 : h; };
  const h1p = hp(b1, a1p), h2p = hp(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else hbp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad)
    + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-(((hbp - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lbp - 50) ** 2) / Math.sqrt(20 + (Lbp - 50) ** 2);
  const SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;
  return Math.sqrt((dLp / SL) ** 2 + (dCp / SC) ** 2 + (dHp / SH) ** 2 + RT * (dCp / SC) * (dHp / SH));
}
export const dE = (h1, h2) => deltaE2000(lab(h1), lab(h2));

// ---------- self-test ----------
export function selfTest() {
  const fails = [];
  const near = (got, want, tol, what) => { if (Math.abs(got - want) > tol) fails.push(`${what}: got ${got}, want ${want}`); };
  // APCA reference values, reproduced by running apca-w3.js 0.1.9 (APCAcontrast(sRGBtoY(txt), sRGBtoY(bg))).
  near(apca('#888888', '#FFFFFF'), 63.056469930209424, 1e-9, 'APCA #888 on #fff');
  near(apca('#FFFFFF', '#888888'), -68.54146436644962, 1e-9, 'APCA #fff on #888');
  near(apca('#000000', '#AAAAAA'), 58.146262578561334, 1e-9, 'APCA #000 on #aaa');
  near(apca('#AAAAAA', '#000000'), -56.24113336839742, 1e-9, 'APCA #aaa on #000');
  // WCAG: black on white is 21:1.
  near(wcag('#000000', '#FFFFFF'), 21, 1e-9, 'WCAG black/white');
  // CIEDE2000, Sharma et al. 2005 Table 1, pairs 1, 7, 17, 25.
  near(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425, 1e-4, 'dE00 pair 1');
  near(deltaE2000([50, 0, 0], [50, -1, 2]), 2.3669, 1e-4, 'dE00 pair 7');
  near(deltaE2000([50, 2.5, 0], [73, 25, -18]), 27.1492, 1e-4, 'dE00 pair 17');
  near(deltaE2000([60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387]), 1.2644, 1e-4, 'dE00 pair 25');
  // Machado rows sum to ~1, so neutrals stay neutral.
  for (const [k, M] of Object.entries(MACHADO_2009_SEV_1))
    M.forEach((row, i) => near(row[0] + row[1] + row[2], 1, 2e-3, `Machado ${k} row ${i} sum`));
  return fails;
}
