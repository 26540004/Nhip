/** public/sw.js: push → notification, tap → right screen (run in a fake worker scope). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadWorker() {
  const handlers: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; opts: { body: string; tag?: string; data: { path: string } } }[] = [];
  const opened: string[] = [];
  const navigated: string[] = [];
  let windows: unknown[] = [];
  const self = {
    addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
    registration: { showNotification: async (title: string, opts: never) => void shown.push({ title, opts }) },
    clients: {
      matchAll: async () => windows,
      openWindow: async (u: string) => void opened.push(u),
      claim: async () => undefined,
    },
    location: { origin: 'https://nhip.app' },
    skipWaiting: () => undefined,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../public/sw.js'), 'utf8'), { self, URL });
  const fire = async (type: string, event: object) => {
    let p: Promise<unknown> = Promise.resolve();
    handlers[type]!({ ...event, waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  return {
    fire,
    shown,
    opened,
    navigated,
    setWindows: (n: number) =>
      (windows = Array.from({ length: n }, () => ({
        focus: async () => undefined,
        navigate: async (u: string) => void navigated.push(u),
      }))),
  };
}

describe('service worker', () => {
  it('shows the pushed reminder with the screen to open', async () => {
    const w = loadWorker();
    await w.fire('push', {
      data: { json: () => ({ title: 'Sắp bắt đầu: Ôn Mạng', body: '20:00–21:30', url: 'nhip://task/abc-1', tag: 'block:1' }) },
    });
    expect(w.shown).toEqual([
      {
        title: 'Sắp bắt đầu: Ôn Mạng',
        opts: expect.objectContaining({ body: '20:00–21:30', tag: 'block:1', data: { path: '/task/abc-1' } }),
      },
    ]);
  });
  it('still shows something for an empty push (iOS revokes permission otherwise)', async () => {
    const w = loadWorker();
    await w.fire('push', { data: null });
    expect(w.shown[0]!.title).toBe('Nhịp');
  });
  it('only opens known screens; unknown links go home', async () => {
    const w = loadWorker();
    await w.fire('push', { data: { json: () => ({ title: 'x', body: '', url: 'nhip://../../evil' }) } });
    await w.fire('push', { data: { json: () => ({ title: 'x', body: '', url: 'https://evil.example' }) } });
    expect(w.shown.map((s) => s.opts.data.path)).toEqual(['/', '/']);
  });
  it('tap: focuses an open window and navigates, or opens a new one', async () => {
    const w = loadWorker();
    const note = { close: jest.fn(), data: { path: '/brief' } };
    await w.fire('notificationclick', { notification: note });
    expect(note.close).toHaveBeenCalled();
    expect(w.opened).toEqual(['https://nhip.app/brief']);
    w.setWindows(1);
    await w.fire('notificationclick', { notification: { close: jest.fn(), data: { path: '/task/x' } } });
    expect(w.navigated).toEqual(['https://nhip.app/task/x']);
  });
});

/** Offline app shell: a fake Cache Storage + network around the same worker file. */
function loadCachingWorker(pages: Record<string, string>) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const stores = new Map<string, Map<string, FakeResponse>>();
  let online = true;
  const fetched: string[] = [];
  const shown: { title: string; opts: { silent?: boolean; data: { path: string } } }[] = [];
  class FakeResponse {
    ok = true;
    type = 'basic';
    redirected = false;
    constructor(
      public body: string,
      public status = 200,
    ) {
      this.ok = status >= 200 && status < 300;
    }
    clone() {
      return new FakeResponse(this.body, this.status);
    }
    async text() {
      return this.body;
    }
    static error() {
      return new FakeResponse('', 0);
    }
  }
  const keyOf = (r: string | { url: string }) => {
    const u = typeof r === 'string' ? r : r.url;
    return new URL(u, 'https://nhip.app').pathname;
  };
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name)!;
    return {
      put: async (r: string | { url: string }, res: FakeResponse) => void m.set(keyOf(r), res),
      match: async (r: string | { url: string }) => m.get(keyOf(r)),
      keys: async () => [...m.keys()].map((k) => ({ url: `https://nhip.app${k}` })),
      delete: async (r: { url: string } | string) => m.delete(keyOf(r)),
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
    match: async (r: string | { url: string }) => {
      for (const m of stores.values()) {
        const hit = m.get(keyOf(r));
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const fetchFn = async (r: string | { url: string }) => {
    const path = keyOf(r);
    fetched.push(path);
    if (!online) throw new TypeError('offline');
    // Netlify serves the app shell for every route (SPA rewrite).
    const body = pages[path] ?? (path.startsWith('/_expo/') || path.startsWith('/assets/') ? undefined : pages['/index.html']);
    return body == null ? new FakeResponse('not found', 404) : new FakeResponse(body);
  };
  const self = {
    addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
    registration: { showNotification: async (title: string, opts: never) => void shown.push({ title, opts }) },
    clients: { matchAll: async () => [], openWindow: async () => undefined, claim: async () => undefined },
    location: { origin: 'https://nhip.app' },
    skipWaiting: async () => undefined,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../public/sw.js'), 'utf8'), {
    self,
    URL,
    caches,
    fetch: fetchFn,
    Response: FakeResponse,
    setTimeout,
    clearTimeout,
  });
  const run = async (type: string, event: object) => {
    const waits: Promise<unknown>[] = [];
    let responded: Promise<FakeResponse> | null = null;
    handlers[type]!({
      ...event,
      waitUntil: (x: Promise<unknown>) => void waits.push(x),
      respondWith: (x: Promise<FakeResponse>) => (responded = x),
    });
    const res = responded ? await (responded as Promise<FakeResponse>) : null;
    await Promise.all(waits);
    return res;
  };
  const nav = (p: string) => run('fetch', { request: { method: 'GET', mode: 'navigate', url: `https://nhip.app${p}` } });
  const get = (url: string) => run('fetch', { request: { method: 'GET', mode: 'cors', url } });
  return {
    run,
    nav,
    get,
    stores,
    fetched,
    shown,
    setOnline: (v: boolean) => (online = v),
    cached: (name: string) => [...(stores.get(name)?.keys() ?? [])].sort(),
  };
}

describe('service worker: offline app shell', () => {
  const pages = {
    '/index.html':
      '<html><head><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/_expo/static/css/app-1.css"></head><body><script src="/_expo/static/js/web/entry-abc.js" defer></script></body></html>',
    '/favicon.ico': 'ico',
    '/_expo/static/css/app-1.css': 'css',
    '/_expo/static/js/web/entry-abc.js': 'js',
    '/assets/fonts/BeVietnamPro.ttf': 'font',
  };

  it('install keeps the shell and the files it references', async () => {
    const w = loadCachingWorker(pages);
    await w.run('install', {});
    expect(w.cached('nhip-shell-v1')).toEqual(['/index.html']);
    expect(w.cached('nhip-assets-v1')).toEqual(['/_expo/static/css/app-1.css', '/_expo/static/js/web/entry-abc.js', '/favicon.ico']);
  });

  it('pages: network first, the saved shell when offline', async () => {
    const w = loadCachingWorker(pages);
    await w.run('install', {});
    const online = await w.nav('/task/abc');
    expect(online?.body).toContain('entry-abc.js');
    w.setOnline(false);
    const offline = await w.nav('/calendar');
    expect(offline?.body).toContain('entry-abc.js');
  });

  it('a static page (privacy policy) opens online but never replaces the saved app shell', async () => {
    const w = loadCachingWorker({ ...pages, '/privacy.html': '<html><body><h1>Chính sách quyền riêng tư</h1></body></html>' });
    await w.run('install', {});
    const policy = await w.nav('/privacy.html');
    expect(policy?.body).toContain('Chính sách');
    w.setOnline(false);
    const offline = await w.nav('/');
    expect(offline?.body).toContain('entry-abc.js');
  });

  it('an update is picked up as soon as the network answers', async () => {
    const w = loadCachingWorker(pages);
    await w.run('install', {});
    const next = {
      ...pages,
      '/index.html': pages['/index.html'].replace('entry-abc', 'entry-def'),
      '/_expo/static/js/web/entry-def.js': 'js2',
    };
    const w2 = loadCachingWorker(next);
    // same caches, new network
    (w2 as unknown as { stores: typeof w.stores }).stores = w.stores;
    const res = await w2.nav('/');
    expect(res?.body).toContain('entry-def.js');
  });

  it('hashed files come from the cache once seen; other origins are untouched', async () => {
    const w = loadCachingWorker(pages);
    await w.get('https://nhip.app/assets/fonts/BeVietnamPro.ttf');
    w.setOnline(false);
    const again = await w.get('https://nhip.app/assets/fonts/BeVietnamPro.ttf');
    expect(again?.body).toBe('font');
    const api = await w.get('https://abc.supabase.co/rest/v1/tasks');
    expect(api).toBeNull();
    expect(w.fetched.filter((p) => p.includes('supabase'))).toEqual([]);
  });

  it('activate removes caches of older versions only', async () => {
    const w = loadCachingWorker(pages);
    w.stores.set('nhip-shell-v0', new Map());
    w.stores.set('other-app', new Map());
    await w.run('install', {});
    await w.run('activate', {});
    expect([...w.stores.keys()].sort()).toEqual(['nhip-assets-v1', 'nhip-shell-v1', 'other-app']);
  });

  it('warm: caches the hashed files the page loaded before the worker existed', async () => {
    const w = loadCachingWorker(pages);
    await w.run('message', { data: { type: 'warm', paths: ['/assets/fonts/BeVietnamPro.ttf', '/secret', 'https://evil.example/x.js'] } });
    expect(w.cached('nhip-assets-v1')).toEqual(['/assets/fonts/BeVietnamPro.ttf']);
  });
});

describe('service worker: Pomodoro quiet mode', () => {
  const push = (w: ReturnType<typeof loadCachingWorker>) =>
    w.run('push', { data: { json: () => ({ title: 'Sắp bắt đầu', body: '', url: 'nhip://focus' }) } });

  it('reminders still arrive, but silently, while a focus session blocks them', async () => {
    const w = loadCachingWorker({});
    await push(w);
    await w.run('message', { data: { type: 'quiet', until: Date.now() + 60_000 } });
    await push(w);
    await w.run('message', { data: { type: 'quiet', until: 0 } });
    await push(w);
    expect(w.shown.map((n) => n.opts.silent)).toEqual([false, true, false]);
    expect(w.shown[1]!.opts.data.path).toBe('/focus');
  });

  it('a junk quiet message does not silence anything', async () => {
    const w = loadCachingWorker({});
    await w.run('message', { data: { type: 'quiet', until: 'soon' } });
    await push(w);
    expect(w.shown[0]!.opts.silent).toBe(false);
  });
});
