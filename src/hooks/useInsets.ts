import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Box, cornerInset } from '../lib/web/cornerBadge';

let current = 0;
const listeners = new Set<(v: number) => void>();
let started = false;

/** Collects fixed-position elements that are not part of the app (`#root`), two levels deep. */
function scan(): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  const boxes: Box[] = [];
  const visit = (el: Element, depth: number) => {
    if (el.id === 'root' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
    const style = window.getComputedStyle(el);
    if (style.position === 'fixed' && style.display !== 'none' && style.visibility !== 'hidden') {
      const r = el.getBoundingClientRect();
      boxes.push({ top: r.top, left: r.left, right: r.right, bottom: r.bottom });
      return;
    }
    if (depth < 2) for (const child of Array.from(el.children)) visit(child, depth + 1);
  };
  for (const el of Array.from(document.body.children)) visit(el, 0);
  return cornerInset(boxes, { width: window.innerWidth, height: window.innerHeight });
}

function update() {
  const next = scan();
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l(next));
}

let pending: ReturnType<typeof setTimeout> | null = null;
function schedule() {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    update();
  }, 120);
}

function start() {
  if (started || typeof window === 'undefined' || typeof document === 'undefined') return;
  started = true;
  // The badge is injected after load and can be dismissed at any time. Only top-level changes
  // are observed (the app re-renders constantly); a slow poll catches the badge closing.
  new MutationObserver(schedule).observe(document.body, { childList: true });
  window.addEventListener('resize', schedule);
  setInterval(update, 4000);
  [300, 1500].forEach((ms) => setTimeout(update, ms));
  update();
}

function subscribe(onChange: () => void): () => void {
  if (Platform.OS !== 'web') return () => undefined;
  start();
  const l = () => onChange();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** Height of the Powered-by-Netlify badge (or anything else fixed in the bottom-right corner). */
export function useCornerBadgeInset(): number {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => 0,
  );
}

/** Safe-area insets, with the bottom raised above a corner badge on the web. */
export function useInsets(): EdgeInsets {
  const insets = useSafeAreaInsets();
  const badge = useCornerBadgeInset();
  return badge > insets.bottom ? { ...insets, bottom: badge } : insets;
}
