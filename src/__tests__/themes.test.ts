/** Neow and Meiow: same token set, readable text (WCAG AA), sane mascot sprites. */
import { cornerInset } from '../lib/web/cornerBadge';
import { isLongAway, RETURN_AFTER_MS } from '../features/mascot/away';
import { EYES, SIT, SIT_LAYERS, TAIL, toRuns, WALK_A, WALK_B } from '../features/mascot/sprites';
import { alpha, type ColorTokens, meiowColors, neowColors, themes } from '../theme/tokens';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe.each([
  ['neow', neowColors],
  ['meiow', meiowColors],
] as [string, ColorTokens][])('%s colours', (_name, c) => {
  const text = ['textHeading', 'textBody', 'textMuted', 'primaryText', 'studyText', 'workText', 'success', 'warning', 'danger'] as const;
  it.each(text)('%s is readable on the background and on cards', (k) => {
    expect(contrast(c[k], c.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c[k], c.surface)).toBeGreaterThanOrEqual(4.5);
  });
  it('labels on filled buttons and badges are readable', () => {
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onPrimarySoft, c.primarySoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onDanger, c.danger)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.onSuccess, c.success)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([1, 2, 3] as const)('priority %d reads on its tint and on cards', (p) => {
    expect(contrast(c.priority[p].fg, c.priority[p].bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.priority[p].fg, c.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

it('both themes define the same tokens', () => {
  expect(Object.keys(meiowColors).sort()).toEqual(Object.keys(neowColors).sort());
  expect(themes.neow.fonts.display).not.toBe(themes.meiow.fonts.display);
  expect(themes.neow.fonts.regular).toBe(themes.meiow.fonts.regular);
});

it('alpha() turns a hex colour into rgba', () => {
  expect(alpha('#4CC9FF', 0.28)).toBe('rgba(76,201,255,0.28)');
  expect(alpha('#fff', 1)).toBe('rgba(255,255,255,1)');
});

describe('mascot sprites', () => {
  it('grids are 16 wide', () => {
    for (const row of [...SIT, ...WALK_A, ...WALK_B]) expect(row).toHaveLength(16);
  });
  it('runs cover every pixel exactly once, and layers split the sitting cat', () => {
    const count = (grid: readonly string[]) => grid.join('').replace(/\./g, '').length;
    const width = (runs: { w: number }[]) => runs.reduce((s, r) => s + r.w, 0);
    expect(width(toRuns(SIT))).toBe(count(SIT));
    const layers = width(SIT_LAYERS.body) + width(SIT_LAYERS.tail) + width(SIT_LAYERS.eyesOpen);
    expect(layers).toBe(count(SIT));
    expect(width(SIT_LAYERS.eyesOpen)).toBe(EYES.size);
    expect(width(SIT_LAYERS.tail)).toBe(TAIL.size);
    expect(toRuns(SIT).length).toBeLessThan(count(SIT) * 0.6); // merged runs, not one view per pixel
  });
  it('closed eyes keep the lower lid', () => {
    expect(SIT_LAYERS.eyesClosed.filter((r) => r.k === 'e').every((r) => r.y === 6)).toBe(true);
  });
});

it('greets after three days away', () => {
  const now = Date.UTC(2026, 11, 11);
  expect(isLongAway(null, now)).toBe(false);
  expect(isLongAway(now - RETURN_AFTER_MS + 1, now)).toBe(false);
  expect(isLongAway(now - RETURN_AFTER_MS, now)).toBe(true);
});

describe('corner badge inset', () => {
  const vp = { width: 390, height: 844 };
  it('reserves room for a small box in the bottom-right corner', () => {
    expect(cornerInset([{ top: 800, left: 240, right: 374, bottom: 832 }], vp)).toBe(844 - 800 + 6);
  });
  it('ignores full-screen layers and boxes elsewhere', () => {
    expect(cornerInset([{ top: 0, left: 0, right: 390, bottom: 844 }], vp)).toBe(0);
    expect(cornerInset([{ top: 10, left: 300, right: 380, bottom: 40 }], vp)).toBe(0);
    expect(cornerInset([{ top: 800, left: 10, right: 120, bottom: 832 }], vp)).toBe(0);
    expect(cornerInset([], vp)).toBe(0);
  });
});
