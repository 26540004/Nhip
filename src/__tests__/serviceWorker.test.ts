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
