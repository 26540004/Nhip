/**
 * Web only: keep the screen on while recording, because a web app's microphone stops when
 * the screen locks or the user switches apps (iPhone Home Screen app: iOS 18.4+).
 * The native app records in the background and doesn't need this. Best effort: never throws.
 */
import { Platform } from 'react-native';

type Sentinel = { release: () => Promise<void>; released?: boolean };
type WakeNavigator = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } };

let sentinel: Sentinel | null = null;
let wanted = false;
let listening = false;

function supported(): boolean {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && Boolean((navigator as WakeNavigator).wakeLock);
}

async function request(): Promise<void> {
  try {
    sentinel = (await (navigator as WakeNavigator).wakeLock!.request('screen')) ?? null;
  } catch {
    sentinel = null; // e.g. low battery mode or page not visible
  }
}

/** The lock is dropped whenever the page is hidden; take it again when it comes back. */
function onVisible() {
  if (wanted && document.visibilityState === 'visible' && (!sentinel || sentinel.released)) void request();
}

export async function keepScreenOn(): Promise<boolean> {
  if (!supported()) return false;
  wanted = true;
  if (!listening) {
    document.addEventListener('visibilitychange', onVisible);
    listening = true;
  }
  await request();
  return sentinel != null;
}

export async function allowScreenOff(): Promise<void> {
  wanted = false;
  const s = sentinel;
  sentinel = null;
  await s?.release().catch(() => undefined);
}

export const screenWakeSupported = supported;
