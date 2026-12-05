// Finite palette: the single source the check and the render read.
// Hints are DEFINED in OKLCH (L 0-1, C, h degrees); hex is derived with the portfolio
// converter so the two can never drift. Concrete base is unchanged from DESIGN-TOKENS v48.
import { toHex, oklch } from '../../portfolio/oklch.mjs';

export const CONCRETE = {
  grounds: {
    void: '#B4B5B0', page: '#BDBEB9', surface: '#C7C8C3', card: '#D1D2CD', plaster: '#E4E4E0',
  },
  text: {
    ink: '#111111', 'ink-secondary': '#1D1E1C', 'ink-tertiary': '#2A2B28', muted: '#3B3C39', label: '#44453F',
    // positive and risk are DARKENED from v48 (#1F5E4F, #8C2343), which fail AA on void
    // (3.67, 4.18) and, for positive, on page (4.05). Same hue and chroma, lower L only.
    positive: toHex(0.38, 0.069, 174.3), caution: '#5A3D24', risk: toHex(0.41, 0.141, 7.2),
  },
  graphics: {
    faint: '#8A8B86', lived: '#8E8F8A', uncertain: '#9A9B96',
    'line-soft': '#A8A9A4', line: '#9C9D98', 'line-strong': '#74756F', remaining: '#111111',
    // PROPOSED: a control border for inputs. line-strong is 2.49:1 on page, under the 3:1
    // WCAG 1.4.11 asks of a text field's only boundary (public/focus/focus.css:20 uses it).
    'line-control (proposed)': '#5F605A',
  },
};

export const V48_STATES = { positive: '#1F5E4F', risk: '#8C2343' };

// name, OKLCH, the non-colour signal, and the portfolio reasoning in one line.
const def = (bucket, name, L, C, h, initial, pattern) => ({
  bucket, name, L, C, h, hex: C === 0 ? '#FFFFFF' : toHex(L, C, h), initial, pattern,
});
export const HINTS = [
  def('Work', 'cobalt', 0.38, 0.19, 270, 'W', 'horizontal ruled lines'),
  def('Home', 'walnut', 0.482, 0.067, 60.2, 'H', 'square grid'),
  def('Quality time', 'rose garnet', 0.60, 0.155, 2, 'Q', 'dots'),
  def('Fitness', 'acid', 0.82, 0.17, 113, 'F', 'diagonal lines, 45°'),
  def('Meditation', 'white', 1, 0, 0, 'M', 'none (plain white: an absence)'),
  def('Spirituality', 'moss', 0.66, 0.125, 136, 'S', 'vertical lines'),
];

// Rejected or previous sets, measured for comparison only.
export const COMPARE = {
  'v48 live (cobalt, garnet, acid 120, teal Study dropped, moss proposed)': ['#2233C9', '#7A5536', '#B0305C', '#B5D334', '#FFFFFF', '#609743'],
  'Portfolio doc strict option (Work plum 332)': [toHex(0.46, 0.17, 331.9), '#7A5536', '#B0305C', toHex(0.839, 0.18, 113.9), '#FFFFFF', toHex(0.619, 0.13, 136)],
};

export function gamutCheck() {
  return HINTS.filter(x => x.C > 0).map(x => {
    const back = oklch(x.hex);
    return { bucket: x.bucket, dL: back.L - x.L, dC: back.C - x.C, dh: back.H - x.h };
  });
}
