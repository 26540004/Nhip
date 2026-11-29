// Nhịp service worker.
//  - Makes the web app installable ("Cài đặt Nhịp" / Add to Home Screen).
//  - Shows reminders sent by the server (Web Push) and opens the right screen on tap.
// It caches nothing: the app's own offline queue handles offline use, and a cache here
// could keep an old version alive after an update.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

/** nhip://task/<id> → /task/<id> (same allow-list as the app's routeFromUrl). */
function pathFrom(url) {
  if (typeof url !== 'string' || !url.startsWith('nhip://')) return '/';
  const p = '/' + url.slice('nhip://'.length).replace(/^\/+/, '');
  return /^\/(task\/[\w-]+|note\/[\w-]+|brief|review|record|plan(\?.*)?|calendar|tasks|notes)$/.test(p) ? p : '/';
}

self.addEventListener('push', (event) => {
  let msg = { title: 'Nhịp', body: '', url: 'nhip://' };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch (_) {
    /* empty or non-JSON push: show a generic reminder (iOS requires showing something) */
  }
  event.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      tag: msg.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { path: pathFrom(msg.url) },
    }),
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
