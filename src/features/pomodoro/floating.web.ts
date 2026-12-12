/**
 * "Mở cửa sổ nổi": a small always-on-top window with the timer (Document Picture-in-Picture,
 * Chrome and Edge 116+). It stays above other apps while you work; it closes with the tab.
 * Plain DOM, no React: it only shows the clock and two buttons.
 */
import { usePrefsStore } from '../../stores/prefs';
import { themes } from '../../theme/tokens';
import { formatClock, progress, remainingMs } from './logic';
import { usePomodoroStore } from './store';

interface PipApi {
  requestWindow(opts: { width: number; height: number }): Promise<Window>;
  window: Window | null;
}

function api(): PipApi | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture ?? null;
}

export const floatingSupported = api() != null;

export interface FloatingLabels {
  title: string;
  phase: (phase: 'focus' | 'short' | 'long') => string;
  round: (n: number, total: number) => string;
  pause: string;
  resume: string;
  skip: string;
}

let win: Window | null = null;

export async function openFloating(labels: FloatingLabels, taskTitle: () => string | null): Promise<boolean> {
  const pipApi = api();
  if (!pipApi) return false;
  if (win && !win.closed) {
    win.focus();
    return true;
  }
  const w = await pipApi.requestWindow({ width: 320, height: 156 });
  win = w;
  const doc = w.document;
  const theme = themes[usePrefsStore.getState().theme];
  const c = theme.colors;
  // Reuse the app's fonts (expo-font injected @font-face rules into the main page).
  for (const style of Array.from(document.querySelectorAll('style'))) {
    if (style.textContent?.includes('@font-face')) doc.head.appendChild(style.cloneNode(true));
  }
  const css = doc.createElement('style');
  css.textContent = `
    *{box-sizing:border-box;margin:0}
    body{background:${c.surface};color:${c.textHeading};font-family:${theme.fonts.medium},system-ui,sans-serif;
      display:flex;flex-direction:column;height:100vh;overflow:hidden}
    .bar{height:30px;display:flex;align-items:center;padding:0 12px;background:${c.surface2};border-bottom:1px solid ${c.border};
      font-size:12px;font-family:${theme.fonts.bold},system-ui;color:${c.onPrimarySoft}}
    .main{flex:1;display:flex;align-items:center;gap:12px;padding:10px 14px}
    .info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
    .clock{font-family:${theme.fonts.display},system-ui;font-size:40px;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-1px}
    .meta{font-size:12px;color:${c.textMuted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .btns{display:flex;flex-direction:column;gap:6px}
    button{width:44px;height:44px;border-radius:22px;border:1px solid ${c.border};background:${c.surface};color:${c.textBody};
      font-size:16px;cursor:pointer}
    button.main-btn{background:${c.primary};border-color:${c.primary};color:${c.onPrimary}}
    .track{height:6px;background:${c.dial.track}}
    .fill{height:6px;background:${c.dial.progress};width:0}
  `;
  doc.head.appendChild(css);
  doc.title = labels.title;
  const el = (tag: string, cls?: string) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    return e;
  };
  const bar = el('div', 'bar');
  bar.textContent = labels.title;
  const main = el('div', 'main');
  const info = el('div', 'info');
  const clock = el('div', 'clock');
  clock.setAttribute('role', 'timer');
  const meta = el('div', 'meta');
  info.append(clock, meta);
  const btns = el('div', 'btns');
  const toggle = el('button', 'main-btn') as HTMLButtonElement;
  const skip = el('button') as HTMLButtonElement;
  skip.textContent = '⏭';
  skip.setAttribute('aria-label', labels.skip);
  btns.append(toggle, skip);
  main.append(info, btns);
  const track = el('div', 'track');
  const fill = el('div', 'fill');
  track.append(fill);
  doc.body.append(bar, main, track);

  toggle.addEventListener('click', () => usePomodoroStore.getState().toggle());
  skip.addEventListener('click', () => usePomodoroStore.getState().skip());

  const render = () => {
    const { timer } = usePomodoroStore.getState();
    const s = usePrefsStore.getState().pomodoro;
    const now = Date.now();
    clock.textContent = formatClock(remainingMs(timer, now));
    // Task titles are the user's text: textContent only, never HTML.
    const task = taskTitle();
    meta.textContent = [labels.round(timer.round, s.rounds), labels.phase(timer.phase), task].filter(Boolean).join(' · ');
    toggle.textContent = timer.running ? '❚❚' : '▶';
    toggle.setAttribute('aria-label', timer.running ? labels.pause : labels.resume);
    fill.style.width = `${Math.round(progress(timer, s, now) * 100)}%`;
  };
  render();
  const iv = setInterval(render, 500);
  const unsub = usePomodoroStore.subscribe(render);
  w.addEventListener('pagehide', () => {
    clearInterval(iv);
    unsub();
    win = null;
  });
  return true;
}
