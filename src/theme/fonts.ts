// Import only the weights we use (each package index pulls in every weight).
import { Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2/800ExtraBold';
import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular';
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium';
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold';
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold';
import { ChakraPetch_700Bold } from '@expo-google-fonts/chakra-petch/700Bold';
import * as Font from 'expo-font';
import { useEffect, useSyncExternalStore } from 'react';
import { DISPLAY_FONT, type ThemeName } from './tokens';

/** Body face, loaded before the first screen is shown. */
export const BODY_FONTS = { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold };

/** Display face per theme. Only the active theme's face is downloaded (Baloo 2 is ~400 KB). */
const DISPLAY_SOURCES: Record<ThemeName, Record<string, number>> = {
  neow: { ChakraPetch_700Bold },
  meiow: { Baloo2_800ExtraBold },
};

/**
 * Loads the display face of `theme`. `done` turns true once it is loaded or failed to load
 * (then titles fall back to the bold body face), so a slow network never blocks the app.
 */
type LoadState = 'loading' | 'ok' | 'failed';
const loadStates = new Map<string, LoadState>();
const listeners = new Set<() => void>();

function load(theme: ThemeName) {
  const family = DISPLAY_FONT[theme];
  if (loadStates.has(family)) return;
  if (Font.isLoaded(family)) {
    loadStates.set(family, 'ok');
    return;
  }
  loadStates.set(family, 'loading');
  const settle = (s: LoadState) => {
    loadStates.set(family, s);
    listeners.forEach((l) => l());
  };
  Font.loadAsync(DISPLAY_SOURCES[theme]).then(
    () => settle('ok'),
    () => settle('failed'),
  );
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function useDisplayFont(theme: ThemeName | null): { done: boolean; ok: boolean } {
  const family = theme ? DISPLAY_FONT[theme] : null;
  useEffect(() => {
    if (theme) load(theme);
  }, [theme]);
  const state = useSyncExternalStore(
    subscribe,
    (): LoadState => (!family ? 'loading' : Font.isLoaded(family) ? 'ok' : (loadStates.get(family) ?? 'loading')),
    (): LoadState => 'loading',
  );
  return { done: state !== 'loading', ok: state === 'ok' };
}
