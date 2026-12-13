/**
 * Design tokens — single source of truth for the two looks the user can switch between in
 * Cài đặt › Giao diện:
 *  - Neow: deep navy, violet and pink with a little neon (the original Nhịp look, refined).
 *  - Meiow: warm strawberry-milk, light, rounder.
 * Components read everything through `useTheme()`; nothing outside this folder hardcodes a
 * colour or a font name.
 */
import type { ViewStyle } from 'react-native';

export type ThemeName = 'neow' | 'meiow';

export interface PriorityColor {
  /** Icon/text colour (AA on the bg). */
  fg: string;
  /** Tinted background behind it. */
  bg: string;
}

export interface ColorTokens {
  /** Drives the status bar and the navigation theme. */
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  /** Hairline between rows of a list. */
  divider: string;
  textHeading: string;
  textBody: string;
  textMuted: string;
  /** Filled primary buttons, switches, selected cells, progress fills. */
  primary: string;
  /** Text/icons drawn on `primary`. */
  onPrimary: string;
  /** Primary-coloured text, icons and focus lines on bg/surface (readable, AA). */
  primaryText: string;
  primarySoft: string;
  /** Text on `primarySoft` (badges, selected chips). */
  onPrimarySoft: string;
  /** Space colours: `study`/`work` for dots, bars and fills; `…Text` for words. */
  study: string;
  studyText: string;
  studySoft: string;
  work: string;
  workText: string;
  workSoft: string;
  /** Faint office-hours band on timelines. */
  workBand: string;
  /** Faint tint behind today's column in the calendar: enough to find it, never loud. */
  todayColumn: string;
  success: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  /** Ink on bright fills (space colours, warning). */
  onAccent: string;
  onSuccess: string;
  onDanger: string;
  /** Neutral for read-only Google Calendar events. */
  external: string;
  externalSoft: string;
  inputBg: string;
  inputBorder: string;
  /** Backdrop behind sheets and dialogs. */
  overlay: string;
  /** Border of the "Bây giờ" card, the one focal point of Today. */
  heroBorder: string;
  /** Ring of an unchecked checkbox. */
  checkRing: string;
  grabber: string;
  priority: { 1: PriorityColor; 2: PriorityColor; 3: PriorityColor };
  dial: {
    disc: string;
    tickMinor: string;
    tickMajor: string;
    track: string;
    progress: string;
    inner: string;
    knob: string;
    knobStroke: string;
  };
}

export const neowColors: ColorTokens = {
  scheme: 'dark',
  bg: '#0A0C1D',
  surface: '#13162E',
  surface2: '#1A1E3D',
  border: '#272C55',
  divider: '#232750',
  textHeading: '#F3F1FF',
  textBody: '#C8C6E8',
  textMuted: '#9A98C2',
  primary: '#6F4DFF',
  onPrimary: '#FFFFFF',
  primaryText: '#B9A6FF',
  primarySoft: '#241E5A',
  onPrimarySoft: '#D7CCFF',
  study: '#4CC9FF',
  studyText: '#4CC9FF',
  studySoft: 'rgba(76,201,255,0.14)',
  work: '#FF5FCB',
  workText: '#FF7DD5',
  workSoft: 'rgba(255,95,203,0.14)',
  workBand: 'rgba(255,95,203,0.05)',
  todayColumn: 'rgba(185,166,255,0.08)',
  success: '#5EF2C8',
  warning: '#FFD166',
  warningSoft: 'rgba(255,209,102,0.14)',
  danger: '#FF6B9A',
  dangerSoft: 'rgba(255,107,154,0.14)',
  onAccent: '#0A0C1D',
  onSuccess: '#0A0C1D',
  onDanger: '#0A0C1D',
  external: '#9A98C2',
  externalSoft: 'rgba(154,152,194,0.14)',
  inputBg: '#181B38',
  inputBorder: '#343A72',
  overlay: 'rgba(4,5,15,0.62)',
  heroBorder: '#4B3FA0',
  checkRing: '#5B54A8',
  grabber: '#343A72',
  priority: {
    1: { fg: '#FF6B9A', bg: '#3B1426' },
    2: { fg: '#FFD166', bg: '#3A2E10' },
    3: { fg: '#5EF2C8', bg: '#0F3330' },
  },
  dial: {
    disc: '#11132B',
    tickMinor: '#343A72',
    tickMajor: '#B9A6FF',
    track: '#241E5A',
    progress: '#FF5FCB',
    inner: '#0D0F25',
    knob: '#0D0F25',
    knobStroke: '#FF5FCB',
  },
};

export const meiowColors: ColorTokens = {
  scheme: 'light',
  bg: '#FFF4F1',
  surface: '#FFFFFF',
  surface2: '#FFF0EE',
  border: '#F3D9DD',
  divider: '#F5E3E7',
  textHeading: '#3E2A2F',
  textBody: '#5E474D',
  textMuted: '#7D6268',
  primary: '#B8335A',
  onPrimary: '#FFFFFF',
  primaryText: '#B8335A',
  primarySoft: '#FFE1E8',
  onPrimarySoft: '#8E2445',
  study: '#6FB3E8',
  studyText: '#1F5A8A',
  studySoft: '#E3F1FC',
  work: '#F2A65A',
  workText: '#8A4512',
  workSoft: '#FFEBD6',
  workBand: 'rgba(242,166,90,0.08)',
  todayColumn: 'rgba(232,93,130,0.06)',
  success: '#3A7535',
  warning: '#8F5E00',
  warningSoft: '#FFF0C7',
  danger: '#B23A26',
  dangerSoft: '#FFE0D9',
  onAccent: '#3E2A2F',
  onSuccess: '#FFFFFF',
  onDanger: '#FFFFFF',
  external: '#8F7F83',
  externalSoft: 'rgba(125,98,104,0.12)',
  inputBg: '#FFF8F7',
  inputBorder: '#E8C9D0',
  overlay: 'rgba(62,42,47,0.35)',
  heroBorder: '#EFC3CF',
  checkRing: '#E0B6BF',
  grabber: '#EDD3D9',
  priority: {
    1: { fg: '#B23A26', bg: '#FFE0D9' },
    2: { fg: '#8A5A00', bg: '#FFF0C7' },
    3: { fg: '#3F6B32', bg: '#E4F1DD' },
  },
  dial: {
    disc: '#FFF8F7',
    tickMinor: '#E8C9D0',
    tickMajor: '#B8335A',
    track: '#FFE1E8',
    progress: '#F48CA8',
    inner: '#FFFFFF',
    knob: '#FFFFFF',
    knobStroke: '#B8335A',
  },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { card: 20, hero: 24, sheet: 28, input: 14, button: 16, block: 8, chip: 999 } as const;

/** Minimum touch target (iOS HIG). */
export const touchTarget = 44;

export const motion = {
  sheetMs: 280,
  proposalStaggerMs: 40,
} as const;

export const breakpoints = { twoPane: 768, desktop: 1024 } as const;

export type Space = 'study' | 'work';

/** `#RRGGBB` + opacity → `rgba(...)` (for tints derived from a theme colour). */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function spaceColor(c: ColorTokens, space: Space): { solid: string; soft: string; text: string } {
  return space === 'study'
    ? { solid: c.study, soft: c.studySoft, text: c.studyText }
    : { solid: c.work, soft: c.workSoft, text: c.workText };
}

/** Font family names as registered with expo-font (see `src/theme/fonts.ts`). */
export interface ThemeFonts {
  regular: string;
  medium: string;
  semibold: string;
  bold: string;
  /** Screen titles and big numbers: Chakra Petch (Neow) / Baloo 2 (Meiow). */
  display: string;
}

/** The few places with depth: one per theme, never stacked. */
export interface ThemeEffects {
  /** Under filled primary buttons: neon glow (Neow) or a chunky pressed edge (Meiow). */
  primaryButton: ViewStyle;
  /** Under the "Bây giờ" card. */
  hero: ViewStyle;
  /** Around a selected option card. */
  selected: ViewStyle;
}

/** Pixel mascot palette: keys match the letters of the sprite grids in `features/mascot/sprites.ts`. */
export interface MascotPalette {
  /** Outline */
  o: string;
  /** Fur */
  f: string;
  /** Stripes / shading */
  s: string;
  /** Belly */
  c: string;
  /** Ears inside, nose, hearts */
  p: string;
  /** Eyes */
  e: string;
  /** Eye shine */
  w: string;
  /** Glow around the sprite (Neow only). */
  glow: string | null;
}

export interface Theme {
  name: ThemeName;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  fonts: ThemeFonts;
  effects: ThemeEffects;
  mascot: MascotPalette;
}

const BODY = {
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semibold: 'BeVietnamPro_600SemiBold',
  bold: 'BeVietnamPro_700Bold',
} as const;

export const DISPLAY_FONT: Record<ThemeName, string> = {
  neow: 'ChakraPetch_700Bold',
  meiow: 'Baloo2_800ExtraBold',
};

export const neowTheme: Theme = {
  name: 'neow',
  colors: neowColors,
  spacing,
  radius,
  fonts: { ...BODY, display: DISPLAY_FONT.neow },
  effects: {
    primaryButton: { boxShadow: '0 0 14px rgba(124, 92, 255, 0.5)' },
    hero: { boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)' },
    selected: { boxShadow: '0 0 18px rgba(124, 92, 255, 0.35)' },
  },
  mascot: { o: '#B26BFF', f: '#15121F', s: '#221B33', c: '#2A2340', p: '#FF5FCB', e: '#4CC9FF', w: '#FFFFFF', glow: '#B26BFF' },
};

export const meiowTheme: Theme = {
  name: 'meiow',
  colors: meiowColors,
  spacing,
  radius,
  fonts: { ...BODY, display: DISPLAY_FONT.meiow },
  effects: {
    primaryButton: { boxShadow: '0 4px 0 #8E2445' },
    hero: { boxShadow: '0 3px 0 #F6E2E5' },
    selected: {},
  },
  mascot: { o: '#4A3326', f: '#F2A65A', s: '#D9822B', c: '#FFE6C9', p: '#F4A6B5', e: '#2B1D14', w: '#FFFFFF', glow: null },
};

export const themes: Record<ThemeName, Theme> = { neow: neowTheme, meiow: meiowTheme };

export const DEFAULT_THEME: ThemeName = 'neow';
