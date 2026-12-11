import type { TextStyle } from 'react-native';
import type { ThemeFonts } from './tokens';

export type TextVariant = 'meta' | 'secondary' | 'body' | 'listTitle' | 'section' | 'screenTitle' | 'display' | 'clock';

type Weight = keyof ThemeFonts;

/**
 * Type scale. Body text is Be Vietnam Pro (made for Vietnamese diacritics); screen titles and
 * big numbers use the theme's display face. Line heights leave room for stacked marks (Ổ, Ỗ).
 */
const SCALE: Record<TextVariant, { size: number; lh: number; weight: Weight; tracking?: number }> = {
  meta: { size: 12, lh: 1.45, weight: 'medium' },
  secondary: { size: 14, lh: 1.45, weight: 'medium' },
  body: { size: 16, lh: 1.5, weight: 'regular' },
  listTitle: { size: 17, lh: 1.4, weight: 'medium' },
  section: { size: 18, lh: 1.35, weight: 'semibold' },
  screenTitle: { size: 28, lh: 1.25, weight: 'display' },
  display: { size: 36, lh: 1.2, weight: 'display' },
  clock: { size: 48, lh: 1.15, weight: 'display', tracking: -1 },
};

export function textStyle(variant: TextVariant, fonts: ThemeFonts): TextStyle {
  const s = SCALE[variant];
  return {
    fontSize: s.size,
    lineHeight: Math.round(s.size * s.lh),
    fontFamily: fonts[s.weight],
    ...(s.tracking ? { letterSpacing: s.tracking } : null),
  };
}

export const HEADING_VARIANTS: readonly TextVariant[] = ['screenTitle', 'section', 'display', 'listTitle', 'clock'];

/** Apply to every time, duration and counter so digits don't jitter. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
