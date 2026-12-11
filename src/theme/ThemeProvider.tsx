import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { usePrefsStore } from '../stores/prefs';
import { useDisplayFont } from './fonts';
import { type Theme, type ThemeName, themes } from './tokens';

const ThemeContext = createContext<Theme>(themes.neow);

/**
 * Provides the theme chosen in Cài đặt › Giao diện (or `name` when given, e.g. previews).
 * Until the theme's display face has loaded, titles use the bold body face.
 */
export function ThemeProvider({ children, name }: { children: ReactNode; name?: ThemeName }) {
  const saved = usePrefsStore((s) => s.theme);
  const active = name ?? saved;
  const display = useDisplayFont(active);
  const theme = useMemo(() => {
    const base = themes[active];
    return display.ok ? base : { ...base, fonts: { ...base.fonts, display: base.fonts.bold } };
  }, [active, display.ok]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
