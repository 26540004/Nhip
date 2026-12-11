/**
 * Web only. index.html registers /sw.js (offline app shell + push); once it is active, ask it
 * to keep the files this page already loaded — on the first visit they were downloaded before
 * the worker existed, so without this the app would not open offline until the second visit.
 */
import { Platform } from 'react-native';
import { isDemo } from '../api/supabase';

export function warmServiceWorker(): void {
  if (Platform.OS !== 'web' || __DEV__ || isDemo) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready
    .then((reg) => {
      const paths = performance
        .getEntriesByType('resource')
        .map((e) => {
          try {
            const u = new URL(e.name);
            return u.origin === location.origin ? u.pathname : null;
          } catch {
            return null;
          }
        })
        .filter((p): p is string => !!p && (p.startsWith('/_expo/static/') || p.startsWith('/assets/')));
      reg.active?.postMessage({ type: 'warm', paths: [...new Set(paths)] });
    })
    .catch(() => undefined);
}
