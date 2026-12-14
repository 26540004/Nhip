// Nhịp service worker.
//  - Opens the app without a connection: the last app shell (index.html) and the files it
//    uses are kept in a cache. Your notes and tasks come from the app's own offline store and
//    its queue of changes waiting to be sent.
//  - Makes the web app installable ("Cài đặt Nhịp" / Add to Home Screen).
//  - Shows reminders sent by the server (Web Push) and opens the right screen on tap.
//
// Update safety: pages are always fetched from the network first (an update is picked up as
// soon as you are online); the cache is only used when the network fails. Hashed files
// (/_expo/static, /assets) never change content, so they are served from the cache.
const SHELL_CACHE = 'nhip-shell-v1';
const ASSET_CACHE = 'nhip-assets-v1';
const STATE_CACHE = 'nhip-state-v1';
const KEEP = [SHELL_CACHE, ASSET_CACHE, STATE_CACHE];
const QUIET_KEY = '/__nhip-quiet-until';
const SHELL_URL = '/index.html';
const NETWORK_TIMEOUT_MS = 4000;
const MAX_ASSETS = 160;

function isHashedAsset(url) {
  return url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/');
}

/** Same-origin files referenced by the app shell: the JS bundle(s), CSS, favicon, manifest. */
function shellFiles(html) {
  const out = new Set();
  const re = /(?:src|href)="(\/[^"#?]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const p = m[1];
    if (p.startsWith('/_expo/static/') || p.startsWith('/assets/') || /\.(?:ico|png|webmanifest|json|css)$/.test(p)) out.add(p);
  }
  return [...out];
}

async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE);
  const keys = await cache.keys();
  // Oldest first (insertion order): drop what older versions of the app left behind.
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]);
}

/** Saves a fresh app shell and pre-fetches the files it needs, so the next start works offline. */
/** The app shell loads the Expo web bundle; static pages (/privacy.html) do not. */
function isAppShell(html) {
  return /src="\/_expo\/static\/js\//.test(html);
}

async function saveShell(response) {
  const html = await response.clone().text();
  // Opening a static page must not replace the shell, or the app would open that page offline.
  if (!isAppShell(html)) return;
  const shell = await caches.open(SHELL_CACHE);
  await shell.put(SHELL_URL, response.clone());
  const assets = await caches.open(ASSET_CACHE);
  await Promise.all(
    shellFiles(html).map(async (p) => {
      if (await assets.match(p)) return;
      try {
        const r = await fetch(p, { credentials: 'same-origin' });
        if (r.ok) await assets.put(p, r);
      } catch (_) {
        /* offline: try again next time */
      }
    }),
  );
  await trimAssets();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const r = await fetch(SHELL_URL, { cache: 'reload', credentials: 'same-origin' });
        if (r.ok) await saveShell(r);
      } catch (_) {
        /* installed while offline: the shell is saved on the next online visit */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('nhip-') && !KEEP.includes(n)).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  ),
);

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function handleNavigation(event) {
  const network = fetch(event.request);
  // Keep the cached shell fresh even when the cache answered first.
  event.waitUntil(
    network.then((r) => (r && r.ok && r.type === 'basic' && !r.redirected ? saveShell(r.clone()) : undefined)).catch(() => undefined),
  );
  try {
    const r = await withTimeout(network, NETWORK_TIMEOUT_MS);
    if (r.ok || !(await caches.match(SHELL_URL))) return r;
  } catch (_) {
    /* offline or too slow: fall back to the saved shell */
  }
  const cached = await caches.match(SHELL_URL);
  return cached || network;
}

async function handleAsset(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  const r = await fetch(event.request);
  if (r.ok && r.type === 'basic') {
    const copy = r.clone();
    event.waitUntil(caches.open(ASSET_CACHE).then((c) => c.put(event.request, copy)));
  }
  return r;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Supabase, Google and everything else on other origins goes straight to the network.
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
    return;
  }
  if (isHashedAsset(url)) {
    event.respondWith(handleAsset(event));
    return;
  }
  // Icons, manifest…: network first, the copy saved with the shell when offline.
  event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || Response.error()));
});

/** Pomodoro "Chặn thông báo của Nhịp": until this time (ms) reminders arrive silently. */
async function quietUntil() {
  try {
    if (typeof caches === 'undefined') return 0;
    const r = await (await caches.open(STATE_CACHE)).match(QUIET_KEY);
    return r ? Number(await r.text()) || 0 : 0;
  } catch (_) {
    return 0;
  }
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'quiet') {
    const until = Number(data.until) || 0;
    event.waitUntil(caches.open(STATE_CACHE).then((c) => c.put(QUIET_KEY, new Response(String(until)))));
    return;
  }
  // The page lists the files it loaded before this worker took control (first visit).
  if (data.type !== 'warm' || !Array.isArray(data.paths)) return;
  event.waitUntil(
    (async () => {
      const assets = await caches.open(ASSET_CACHE);
      for (const p of data.paths.slice(0, 80)) {
        if (typeof p !== 'string' || !p.startsWith('/') || !isHashedAsset(new URL(p, self.location.origin))) continue;
        if (await assets.match(p)) continue;
        try {
          const r = await fetch(p, { credentials: 'same-origin' });
          if (r.ok) await assets.put(p, r);
        } catch (_) {
          /* ignore */
        }
      }
    })(),
  );
});

/** nhip://task/<id> → /task/<id> (same allow-list as the app's routeFromUrl). */
function pathFrom(url) {
  if (typeof url !== 'string' || !url.startsWith('nhip://')) return '/';
  const p = '/' + url.slice('nhip://'.length).replace(/^\/+/, '');
  return /^\/(task\/[\w-]+|note\/[\w-]+|brief|review|record|plan(\?.*)?|calendar|tasks|notes|focus)$/.test(p) ? p : '/';
}

self.addEventListener('push', (event) => {
  let msg = { title: 'Nhịp', body: '', url: 'nhip://' };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch (_) {
    /* empty or non-JSON push: show a generic reminder (iOS requires showing something) */
  }
  // A notification must always be shown (iOS/Chrome require it); during a focus session it is silent.
  event.waitUntil(
    quietUntil().then((until) =>
      self.registration.showNotification(msg.title, {
        body: msg.body,
        tag: msg.tag,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        silent: Date.now() < until,
        data: { path: pathFrom(msg.url) },
      }),
    ),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.path) || '/';
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const target = new URL(path, self.location.origin).href;
      for (const w of wins) {
        if ('focus' in w) {
          await w.focus();
          if ('navigate' in w) await w.navigate(target).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
