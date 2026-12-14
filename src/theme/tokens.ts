/**
 * Design tokens — single source of truth for the two looks the user can switch between in
 * Cài đặt › Giao diện:
 *  - Neow: deep navy, violet and pink with a little neon (the original Nhịp look, refined).
 *  - Meiow: warm strawberry-milk, light, rounder.
 * Components read everything through `useTheme()`; nothing outside this folder hardcodes a
 * colour or a font name.
 */
import { Platform, type ViewStyle } from 'react-native';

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
  /** Pomodoro countdown ring. */
  dial: {
    track: string;
    progress: string;
    inner: string;
  };
  /** Clock time picker: tick lines, the current value, the glint and glow while it turns. */
  clock: {
    face: string;
    faceBorder: string;
    /** Centre disc behind the digits. */
    inner: string;
    tick: string;
    tickMajor: string;
    /** The tick of the current value. */
    head: string;
    /** Soft light around the head and the rim while turning. */
    glow: string;
    /** Comet tail that trails the head in the direction of the turn. */
    glint: string;
    /** Capsule behind the digits the ring is changing. */
    activeBg: string;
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
    track: '#241E5A',
    progress: '#FF5FCB',
    inner: '#0D0F25',
  },
  clock: {
    face: '#0E1130',
    faceBorder: 'rgba(185,166,255,0.18)',
    inner: 'rgba(8,10,26,0.72)',
    tick: '#2E3468',
    tickMajor: '#7368D1',
    head: '#F3F1FF',
    glow: 'rgba(185,166,255,0.55)',
    glint: '#C9B8FF',
    activeBg: 'rgba(111,77,255,0.22)',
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
    track: '#FFE1E8',
    progress: '#F48CA8',
    inner: '#FFFFFF',
  },
  clock: {
    face: '#FFFFFF',
    faceBorder: '#F3D9DD',
    inner: 'rgba(255,244,241,0.85)',
    tick: '#EFD6DC',
    tickMajor: '#D78EA3',
    head: '#B8335A',
    glow: 'rgba(232,93,130,0.38)',
    glint: '#E85D82',
    activeBg: 'rgba(232,93,130,0.13)',
  },
};

/** Web: the soft colour blobs stay put relative to the window, so the sidebar and the page meet seamlessly. */
const fixedOnWeb = (Platform.OS === 'web' ? { backgroundAttachment: 'fixed' } : {}) as ViewStyle;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { card: 20, hero: 24, sheet: 28, input: 14, button: 16, block: 8, chip: 999 } as const;

/** Minimum touch target (iOS HIG). */
export const touchTarget = 44;

export const motion = {
  sheetMs: 280,
  proposalStaggerMs: 40,
  /** Springs (Reanimated), tuned snappy: sheets settle in ≈ 0.25 s with a small bounce; presses squash and bounce back. */
  sheetSpring: { damping: 26, stiffness: 420, mass: 0.8 },
  sheetExitMs: 160,
  pressIn: { damping: 28, stiffness: 1000, mass: 0.5 },
  pressOut: { damping: 15, stiffness: 600, mass: 0.55 },
  /** The selection droplet: a quick head and a lazier tail, so it stretches while it moves. */
  dropletHead: { damping: 24, stiffness: 620, mass: 0.6 },
  dropletTail: { damping: 26, stiffness: 260, mass: 0.7 },
} as const;

export const breakpoints = { twoPane: 768, desktop: 1024 } as const;

export type Space = 'study' | 'work';

/** `#RRGGBB` + opacity → `rgba(...)` (for tints derived from a theme colour). */
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Same colour with another opacity: works on `#RRGGBB` and `rgba(r,g,b,a)` tokens. */
export function fade(color: string, a: number): string {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(color);
  return m ? `rgba(${m[1]},${m[2]},${m[3]},${a})` : alpha(color, a);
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

/**
 * Liquid Glass (Apple-like): translucent surfaces that blur what is behind them (web:
 * backdrop-filter; iPhone: expo-blur), with a bright rim, a soft sheen and springy motion.
 */
export interface GlassTokens {
  /** Floating bars, glass buttons, toasts (blurred). */
  fill: string;
  /** Sheets and dialogs: more opaque so their content stays easy to read. */
  fillStrong: string;
  /** Cards. No live blur: over the soft screen background it reads the same and lists stay fast. */
  card: string;
  border: string;
  /** Inner top rim: the specular edge of the glass. */
  highlight: string;
  /** Under floating glass. */
  shadow: string;
  /** Diagonal sheen across a surface. */
  sheen: string;
  /** Gloss on filled buttons. */
  gloss: string;
  /** Web backdrop-filter: blur radius (px) and colour boost (%). */
  blur: number;
  saturate: number;
  /** iPhone (expo-blur). */
  nativeIntensity: number;
  nativeTint: 'dark' | 'light';
  /** Selected tab / segment "droplet". */
  tint: string;
  tintBorder: string;
  /** Screen background: base colour plus soft colour blobs, so the glass has something to show. */
  screen: ViewStyle;
  /** Blur of the page behind a sheet (web). */
  backdropBlur: number;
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
  glass: GlassTokens;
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
  glass: {
    fill: 'rgba(24, 27, 60, 0.55)',
    fillStrong: 'rgba(18, 21, 46, 0.86)',
    card: 'rgba(23, 26, 56, 0.66)',
    border: 'rgba(185, 166, 255, 0.18)',
    highlight: 'rgba(255, 255, 255, 0.14)',
    shadow: '0 12px 36px rgba(0, 0, 0, 0.45)',
    sheen: 'linear-gradient(160deg, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.02) 40%, rgba(255, 255, 255, 0) 65%)',
    gloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.05) 55%, rgba(255, 255, 255, 0) 100%)',
    blur: 24,
    saturate: 170,
    nativeIntensity: 40,
    nativeTint: 'dark',
    tint: 'rgba(124, 92, 255, 0.26)',
    tintBorder: 'rgba(185, 166, 255, 0.42)',
    screen: {
      ...fixedOnWeb,
      backgroundColor: neowColors.bg,
      backgroundImage:
        'radial-gradient(circle at 8% 0%, rgba(111, 77, 255, 0.24) 0%, rgba(111, 77, 255, 0) 45%), ' +
        'radial-gradient(circle at 100% 40%, rgba(255, 95, 203, 0.12) 0%, rgba(255, 95, 203, 0) 38%), ' +
        'radial-gradient(circle at 10% 100%, rgba(76, 201, 255, 0.10) 0%, rgba(76, 201, 255, 0) 40%)',
    },
    backdropBlur: 6,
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
  glass: {
    fill: 'rgba(255, 255, 255, 0.60)',
    fillStrong: 'rgba(255, 251, 250, 0.90)',
    card: 'rgba(255, 255, 255, 0.72)',
    border: 'rgba(214, 160, 172, 0.45)',
    highlight: 'rgba(255, 255, 255, 0.95)',
    shadow: '0 10px 28px rgba(184, 51, 90, 0.12)',
    sheen: 'linear-gradient(160deg, rgba(255, 255, 255, 0.70) 0%, rgba(255, 255, 255, 0.18) 42%, rgba(255, 255, 255, 0) 70%)',
    gloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.06) 55%, rgba(255, 255, 255, 0) 100%)',
    blur: 20,
    saturate: 150,
    nativeIntensity: 50,
    nativeTint: 'light',
    tint: 'rgba(232, 93, 130, 0.14)',
    tintBorder: 'rgba(232, 93, 130, 0.32)',
    screen: {
      ...fixedOnWeb,
      backgroundColor: meiowColors.bg,
      backgroundImage:
        'radial-gradient(circle at 92% 0%, rgba(244, 140, 168, 0.30) 0%, rgba(244, 140, 168, 0) 42%), ' +
        'radial-gradient(circle at 0% 55%, rgba(255, 190, 140, 0.22) 0%, rgba(255, 190, 140, 0) 40%), ' +
        'radial-gradient(circle at 85% 100%, rgba(200, 170, 255, 0.20) 0%, rgba(200, 170, 255, 0) 40%)',
    },
    backdropBlur: 4,
  },
  mascot: { o: '#4A3326', f: '#F2A65A', s: '#D9822B', c: '#FFE6C9', p: '#F4A6B5', e: '#2B1D14', w: '#FFFFFF', glow: null },
};

export const themes: Record<ThemeName, Theme> = { neow: neowTheme, meiow: meiowTheme };

export const DEFAULT_THEME: ThemeName = 'neow';
