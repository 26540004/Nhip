/**
 * Web Push in the installed web app (iPhone: Safari → Add to Home Screen, iOS 16.4+;
 * desktop Chrome/Edge). The server (push-dispatch) sends the reminders; this file only
 * subscribes this browser and saves the subscription (RLS: own rows only).
 */
import { requireSupabase } from '../api/supabase';
import { b64u, fromB64u } from '../../../supabase/functions/_shared/web-push.ts';

/** Public by design (VAPID public key). Set EXPO_PUBLIC_VAPID_PUBLIC_KEY in the web build. */
const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

export type WebPushState = 'unsupported' | 'needs-install' | 'undetermined' | 'granted' | 'denied';

type Nav = Navigator & { standalone?: boolean };

function hasApis(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  // iPadOS reports a Mac user agent; touch support tells them apart.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Nav).standalone === true;
}

export async function webPushState(): Promise<WebPushState> {
  if (!VAPID_PUBLIC_KEY) return 'unsupported';
  // iPhone: push only exists for the Home Screen app, not in a Safari tab.
  if (isIOS() && !isInstalled()) return 'needs-install';
  if (!hasApis()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'undetermined';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'granted' : 'undetermined';
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

/** Must be called straight from a tap (iOS only shows the prompt for a user gesture). */
export async function enableWebPush(): Promise<WebPushState> {
  const state = await webPushState();
  if (state === 'unsupported' || state === 'needs-install' || state === 'denied') return state;
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'undetermined';
  const reg = await registration();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromB64u(VAPID_PUBLIC_KEY) as Uint8Array<ArrayBuffer>,
    }));
  await saveSubscription(sub);
  return 'granted';
}

/** Keep the server's copy fresh (subscriptions can rotate). Safe to call on every start. */
export async function refreshWebPush(): Promise<void> {
  if ((await webPushState()) !== 'granted') return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (sub) await saveSubscription(sub);
}

export async function disableWebPush(): Promise<void> {
  if (!hasApis()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await requireSupabase().from('web_push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

async function saveSubscription(sub: PushSubscription): Promise<void> {
  const key = sub.getKey('p256dh');
  const auth = sub.getKey('auth');
  if (!key || !auth) return;
  const db = requireSupabase();
  const { data } = await db.auth.getSession();
  if (!data.session) return;
  await db.from('web_push_subscriptions').upsert(
    {
      user_id: data.session.user.id,
      endpoint: sub.endpoint,
      p256dh: b64u(new Uint8Array(key)),
      auth: b64u(new Uint8Array(auth)),
      user_agent: (isIOS()
        ? 'iOS'
        : navigator.userAgent.includes('Edg/')
          ? 'Edge'
          : navigator.userAgent.includes('Chrome/')
            ? 'Chrome'
            : 'Web'
      ).slice(0, 200),
    },
    { onConflict: 'endpoint' },
  );
}
