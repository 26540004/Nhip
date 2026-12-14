/**
 * Bong bóng Nhịp — an always-on-top window (Document Picture-in-Picture, Chrome and Edge 116+
 * on computers) that floats above every app:
 *  - a glass orb; the gesture chosen in Cài đặt › Bong bóng nổi (default: chạm 2 lần) opens
 *    Ghi nhanh;
 *  - during a Pomodoro session it shows the timer with pause / skip (it replaced the old
 *    floating timer window);
 *  - Ghi nhanh takes the text you just copied (the browser asks once to read the clipboard),
 *    typed text, or a picture (Ctrl + V after Windows + Shift + S, or "Chụp màn hình" with an
 *    optional crop), then "AI xếp vào lịch" (parse-task → tasks → propose-plan → review in
 *    Nhịp) or "Chỉ lưu vào ghi chú".
 *
 * Plain DOM: react-native-web keeps its styles in the main document, so this window builds its
 * own. All code runs in the main window's JS; only calls that need the focused document
 * (clipboard, screen capture, resizing the window) go through the floating window. The user's
 * text is only ever set with textContent / value, never as HTML.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { guessSpace } from '../../../supabase/functions/_shared/vi-parse.ts';
import { formatDeadlineShort } from '../../components/FieldEditors';
import { errorMessage } from '../../components/QueryState';
import { vi } from '../../i18n/vi';
import { parseTask, proposePlan } from '../../lib/api/functions';
import { qk } from '../../lib/api/queries';
import { queryClient } from '../../lib/api/queryClient';
import type { ParsedTask, Task } from '../../lib/api/types';
import { type AiImage, encodeAiImage } from '../../lib/media/aiImage.web';
import { formatDurationLong } from '../../lib/time/format';
import { usePrefsStore } from '../../stores/prefs';
import { useUiStore } from '../../stores/ui';
import { fade, type Theme, themes } from '../../theme/tokens';
import { saveParsedTasks, saveQuickNote } from '../fast-note/save';
import { formatClock, progress, remainingMs, sessionActive } from '../pomodoro/logic';
import { usePomodoroStore } from '../pomodoro/store';
import { createGesture } from './gesture';
import { cropRect, type Rect } from './crop';

interface PipApi {
  requestWindow(opts: { width: number; height: number }): Promise<Window>;
  window: Window | null;
}

function api(): PipApi | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture ?? null;
}

export const bubbleSupported = api() != null;

const BUBBLE = { width: 320, height: 128 };
const PANEL = { width: 384, height: 580 };

let current: { win: Window; openNote: () => void } | null = null;

/** Opens the bubble (needs a click in Nhịp). With `note`, Ghi nhanh opens right away. */
export async function openBubble(opts: { note?: boolean } = {}): Promise<boolean> {
  const pipApi = api();
  if (!pipApi) return false;
  if (current && !current.win.closed) {
    current.win.focus();
    if (opts.note) current.openNote();
    return true;
  }
  const win = await pipApi.requestWindow(opts.note ? PANEL : BUBBLE);
  current = mount(win);
  if (opts.note) current.openNote();
  return true;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function css(theme: Theme): string {
  const c = theme.colors;
  const f = theme.fonts;
  const screen = theme.glass.screen as { backgroundImage?: string };
  return `
:root{--bg:${c.bg};--surface:${c.surface};--surface2:${c.surface2};--border:${c.border};--heading:${c.textHeading};
  --body:${c.textBody};--muted:${c.textMuted};--primary:${c.primary};--primary-text:${c.primaryText};--on-primary:${c.onPrimary};
  --primary-soft:${c.primarySoft};--glow:${fade(c.primary, 0.45)};--glint:${c.clock.glint};--warning:${c.warning};--success:${c.success};
  --gloss:${theme.glass.gloss};--sheen:${theme.glass.sheen};--glass-border:${theme.glass.border};--hl:${theme.glass.highlight};
  --font:${f.regular},system-ui,sans-serif;--font-medium:${f.medium},system-ui,sans-serif;--font-semibold:${f.semibold},system-ui,sans-serif;
  --font-bold:${f.bold},system-ui,sans-serif;--font-display:${f.display},system-ui,sans-serif;color-scheme:${c.scheme}}
@property --a{syntax:'<angle>';inherits:false;initial-value:0deg}
*{box-sizing:border-box;margin:0}
html,body{height:100%}
body{background-color:var(--bg);background-image:${screen.backgroundImage ?? 'none'};color:var(--body);font:14px/1.45 var(--font);
  overflow:hidden;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;cursor:pointer}
:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px}
[hidden]{display:none!important}
.ic{font-family:ionicons;font-style:normal;font-weight:normal;line-height:1;font-size:16px;speak:never}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}

.bubble{height:100vh;display:flex;align-items:center;gap:12px;padding:0 14px}
.hit{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:14px;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}
.orb{width:64px;height:64px;flex:none;border-radius:50%;border:none;padding:0;position:relative;color:var(--on-primary);
  background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.9) 0 5%,rgba(255,255,255,0) 24%),
    radial-gradient(circle at 50% 62%,var(--primary) 0%,${fade(c.primary, 0.82)} 58%,${fade(c.textHeading, 0.55)} 100%);
  box-shadow:0 8px 24px var(--glow),inset 0 -8px 16px rgba(0,0,0,.28),inset 0 2px 6px rgba(255,255,255,.55);
  transition:transform .12s cubic-bezier(.3,1.6,.5,1);animation:breathe 4.5s ease-in-out infinite}
.orb.press{transform:scale(.9)}
.orb.pop{animation:pop .42s cubic-bezier(.3,1.6,.5,1)}
.orb .mark{position:absolute;inset:0;display:grid;place-items:center;font:700 26px/1 var(--font-display);text-shadow:0 1px 4px rgba(0,0,0,.25)}
.orb .ring{position:absolute;inset:-5px;border-radius:50%;opacity:0;transition:opacity .2s;
  background:conic-gradient(var(--glint) calc(var(--p,0)*1turn),${fade(c.textMuted, 0.25)} 0);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px))}
.timer .orb .ring{opacity:1}
@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
@keyframes pop{0%{transform:scale(.88)}60%{transform:scale(1.08)}100%{transform:scale(1)}}
.info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.big{font:600 19px/1.15 var(--font-bold);color:var(--heading)}
.timer .big{font:400 34px/1 var(--font-display);letter-spacing:-.5px;font-variant-numeric:tabular-nums}
.sub{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ctrls{display:none;flex-direction:column;gap:6px}
.timer .ctrls{display:flex}
.round{width:40px;height:40px;border-radius:20px;border:1px solid var(--glass-border);background:var(--surface);background-image:var(--sheen);
  display:grid;place-items:center;padding:0}
.round.main{background-color:var(--primary);background-image:var(--gloss);border-color:transparent;color:var(--on-primary)}

.panel{height:100vh;display:flex;flex-direction:column;position:relative}
.head{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 14px;border-bottom:1px solid var(--border)}
.head .orb{width:28px;height:28px;animation:none;box-shadow:0 3px 10px var(--glow),inset 0 -3px 6px rgba(0,0,0,.25)}
.head .orb .mark{font-size:13px}
.head h1{flex:1;font:16px var(--font-bold);color:var(--heading)}
.icon{width:34px;height:34px;border-radius:17px;border:none;background:transparent;color:var(--muted);display:grid;place-items:center;padding:0}
.icon .ic{font-size:20px}
.icon:hover{background:var(--surface2)}
.body{flex:1;min-height:0;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
textarea{width:100%;min-height:118px;resize:vertical;border-radius:14px;border:1px solid var(--border);background:var(--surface);
  color:var(--heading);padding:10px 12px;font:15px/1.45 var(--font)}
textarea:focus{border-color:var(--primary-text);outline:none}
.with-shot textarea{min-height:76px}
textarea::placeholder{color:var(--muted)}
.row{display:flex;gap:8px;flex-wrap:wrap}
.chip{min-height:36px;padding:0 12px;border-radius:18px;border:1px solid var(--glass-border);background:var(--surface);background-image:var(--sheen);
  color:var(--body);font:13px var(--font-medium);display:inline-flex;align-items:center;gap:6px}
.chip:hover{border-color:var(--primary-text)}
.hint{font-size:12px;color:var(--muted)}
.status{font-size:13px;color:var(--muted)}
.status:empty{display:none}
.status.error{color:var(--warning)}
.status.ok{color:var(--success)}
.shot{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:var(--surface2);user-select:none;
  -webkit-user-select:none;touch-action:none;cursor:crosshair}
.shot img{display:block;width:100%;max-height:210px;object-fit:contain;pointer-events:none}
.sel{position:absolute;border:2px solid var(--primary-text);box-shadow:0 0 0 9999px rgba(0,0,0,.45);pointer-events:none;display:none}
.shot .x{position:absolute;top:6px;right:6px;width:30px;height:30px;border-radius:15px;border:none;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;
  display:grid;place-items:center;padding:0}
.foot{padding:12px 14px 14px;display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--border)}
.btn{min-height:44px;padding:0 16px;border-radius:22px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--glass-border);background:var(--surface);background-image:var(--sheen);
  color:var(--heading);font:15px var(--font-semibold);box-shadow:inset 0 1px 0 var(--hl)}
.btn.primary{border-color:transparent;background-color:var(--primary);background-image:var(--gloss);color:var(--on-primary);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 6px 18px var(--glow)}
.btn:disabled{opacity:.5;cursor:default}
.btn:active:not(:disabled){transform:scale(.98)}
.task{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:14px;border:1px solid var(--border);background:var(--surface);cursor:pointer}
.task input{width:18px;height:18px;margin-top:2px;accent-color:var(--primary);flex:none}
.task .t{color:var(--heading);font:15px/1.35 var(--font-semibold)}
.task .m{font-size:12px;color:var(--muted)}
.lead{font:15px var(--font-semibold);color:var(--heading)}
.busy{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:var(--muted)}
.busy .orb{animation:think 1.1s ease-in-out infinite}
@keyframes think{0%,100%{transform:scale(.92);box-shadow:0 4px 14px var(--glow)}50%{transform:scale(1.06);box-shadow:0 10px 34px var(--glow)}}
.glow{position:absolute;inset:0;pointer-events:none;padding:2px;border-radius:0;
  background:conic-gradient(from var(--a),transparent 0 55%,var(--primary) 72%,var(--glint) 78%,var(--primary) 84%,transparent 96%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;
  animation:sweep 1.1s cubic-bezier(.4,0,.2,1) forwards}
.glow::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 46px var(--glow);animation:fade 1.1s ease-out forwards}
@keyframes sweep{from{--a:0deg;opacity:1}75%{opacity:1}to{--a:360deg;opacity:0}}
@keyframes fade{from{opacity:1}to{opacity:0}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.glow{display:none}}
`;
}

/** expo-font put the app's @font-face rules (text fonts and Ionicons) into the main page; reuse them. */
function copyFonts(doc: Document): void {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue; // another origin's sheet
    }
    for (const rule of Array.from(list)) if (rule.cssText.startsWith('@font-face')) rules.push(rule.cssText);
  }
  const style = doc.createElement('style');
  style.textContent = rules.join('\n');
  doc.head.append(style);
}

type IconName = keyof typeof Ionicons.glyphMap;

// ---------------------------------------------------------------------------
// Clipboard and screen capture (through the floating window: it has the focus)
// ---------------------------------------------------------------------------

interface Clip {
  text: string | null;
  image: Blob | null;
  denied: boolean;
}

async function readClipboard(win: Window): Promise<Clip> {
  const cb = win.navigator.clipboard;
  const out: Clip = { text: null, image: null, denied: false };
  if (!cb) return { ...out, denied: true };
  try {
    if (typeof cb.read === 'function') {
      for (const item of await cb.read()) {
        if (item.types.includes('text/plain')) out.text = (await (await item.getType('text/plain')).text()) || out.text;
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type && !out.image) out.image = await item.getType(type);
      }
    } else out.text = await cb.readText();
  } catch (e) {
    out.denied = (e as Error)?.name === 'NotAllowedError';
  }
  // Copied text (from Word, a web page…) can carry a picture of itself too: text wins.
  if (out.text?.trim()) out.image = null;
  return out;
}

/** One frame of a screen / window / tab the user picks, full size (cropped later). */
async function captureScreen(win: Window): Promise<HTMLCanvasElement> {
  const own = win.navigator.mediaDevices as MediaDevices | undefined;
  const md = typeof own?.getDisplayMedia === 'function' ? own : navigator.mediaDevices;
  const options = {
    video: { displaySurface: 'monitor', frameRate: 5 },
    audio: false,
    selfBrowserSurface: 'exclude',
    surfaceSwitching: 'exclude',
    monitorTypeSurfaces: 'include',
  } as unknown as DisplayMediaStreamOptions;
  const stream = await md.getDisplayMedia(options);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    // The first frames can still be blank while the capture starts.
    await new Promise((r) => setTimeout(r, 300));
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    if (!canvas.width || !canvas.height) throw new Error('empty frame');
    return canvas;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d')?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image load failed'));
    };
    img.src = url;
  });
}

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

interface Action {
  label: string;
  primary?: boolean;
  run: () => void;
}

function mount(win: Window): { win: Window; openNote: () => void } {
  const doc = win.document;
  copyFonts(doc);
  const style = doc.createElement('style');
  doc.head.append(style);
  const applyTheme = () => {
    style.textContent = css(themes[usePrefsStore.getState().theme]);
  };
  applyTheme();
  doc.title = vi.bubble.title;
  doc.documentElement.lang = 'vi';

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  /** An Ionicons glyph (the app's icon font, copied in with the other fonts). */
  const icon = (name: IconName) => {
    const i = el('span', 'ic', String.fromCodePoint(Ionicons.glyphMap[name] as number));
    i.setAttribute('aria-hidden', 'true');
    return i;
  };
  const button = (label: string, cls: string, run: () => void, aria?: string, ic?: IconName) => {
    const b = el('button', cls);
    if (ic) b.append(icon(ic));
    if (label) b.append(label);
    b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria);
    b.addEventListener('click', run);
    return b;
  };
  const orb = (cls = '') => {
    const o = el('div', `orb ${cls}`.trim());
    o.append(el('span', 'ring'), el('span', 'mark', 'N'));
    return o;
  };
  const live = el('div', 'sr');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  const announce = (text: string) => {
    live.textContent = '';
    win.setTimeout(() => (live.textContent = text), 30);
  };
  const resize = (size: { width: number; height: number }) => {
    try {
      // Needs the click / key press that led here (the browser asks for a user gesture).
      win.resizeTo(size.width, size.height);
    } catch {
      // Too late for a gesture: the content scrolls and the user can resize the window.
    }
  };

  // ---------------------------------------------------------------- state
  let mode: 'bubble' | 'panel' = 'bubble';
  let text = '';
  let image: AiImage | null = null;
  let source: HTMLCanvasElement | null = null;
  let lastClip = '';
  let cleanupView: (() => void) | null = null;

  const show = (node: HTMLElement, cleanup?: () => void) => {
    cleanupView?.();
    cleanupView = cleanup ?? null;
    doc.body.replaceChildren(node, live);
  };

  // ---------------------------------------------------------------- bubble
  const gesture = () => usePrefsStore.getState().bubble.gesture;

  const showBubble = () => {
    mode = 'bubble';
    const root = el('div', 'bubble');
    const hit = el('div', 'hit');
    const o = orb();
    o.setAttribute('role', 'button');
    o.tabIndex = 0;
    const info = el('div', 'info');
    const big = el('div', 'big');
    const sub = el('div', 'sub');
    const sub2 = el('div', 'sub');
    info.append(big, sub, sub2);
    hit.append(o, info);
    const toggle = button('', 'round main', () => usePomodoroStore.getState().toggle());
    const skip = button('', 'round', () => usePomodoroStore.getState().skip(), vi.pomodoro.skip, 'play-skip-forward');
    let shownRunning: boolean | null = null;
    const ctrls = el('div', 'ctrls');
    ctrls.append(toggle, skip);
    root.append(hit, ctrls);

    const g = createGesture(gesture, () => openNote());
    const at = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    hit.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      o.classList.add('press');
      g.down(at(e));
    });
    hit.addEventListener('pointermove', (e) => g.move(at(e)));
    hit.addEventListener('pointerup', (e) => {
      o.classList.remove('press');
      g.up(at(e));
    });
    hit.addEventListener('pointercancel', () => {
      o.classList.remove('press');
      g.cancel();
    });
    hit.addEventListener('pointerleave', () => o.classList.remove('press'));
    // Keyboard and screen readers: Enter / Space always opens.
    o.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openNote();
      }
    });

    const taskTitle = () => {
      const id = usePomodoroStore.getState().taskId;
      return (id && queryClient.getQueryData<Task[]>(qk.tasks)?.find((t) => t.id === id)?.title) || null;
    };
    const render = () => {
      const { timer } = usePomodoroStore.getState();
      const s = usePrefsStore.getState().pomodoro;
      const now = Date.now();
      const hint = vi.bubble.hint[gesture()];
      o.setAttribute('aria-label', vi.bubble.orbLabel(hint));
      const active = sessionActive(timer, s, now);
      root.classList.toggle('timer', active);
      if (active) {
        big.textContent = formatClock(remainingMs(timer, now));
        big.setAttribute('role', 'timer');
        // Task titles are the user's text: textContent only.
        sub.textContent = [vi.pomodoro.round(timer.round, s.rounds), vi.pomodoro.phase[timer.phase], taskTitle()]
          .filter(Boolean)
          .join(' · ');
        sub2.textContent = hint;
        if (shownRunning !== timer.running) {
          shownRunning = timer.running;
          toggle.replaceChildren(icon(timer.running ? 'pause' : 'play'));
          toggle.setAttribute('aria-label', timer.running ? vi.pomodoro.pause : vi.pomodoro.resume);
        }
        o.style.setProperty('--p', String(progress(timer, s, now)));
      } else {
        big.textContent = vi.fastNote.title;
        big.removeAttribute('role');
        sub.textContent = hint;
        sub2.textContent = vi.bubble.idleSub;
      }
    };
    render();
    const iv = win.setInterval(render, 500);
    const unsubTimer = usePomodoroStore.subscribe(render);
    const unsubPrefs = usePrefsStore.subscribe(render);
    show(root, () => {
      win.clearInterval(iv);
      unsubTimer();
      unsubPrefs();
      g.cancel();
    });
  };

  // ---------------------------------------------------------------- panel frame
  const panel = (opening: boolean) => {
    const root = el('div', 'panel');
    const head = el('div', 'head');
    const h1 = el('h1', undefined, vi.fastNote.title);
    const collapse = button('', 'icon', () => toBubble(), vi.fastNote.collapse, 'remove');
    head.append(orb(), h1, collapse);
    const body = el('div', 'body');
    const foot = el('div', 'foot');
    root.append(head, body, foot);
    if (opening) root.append(el('div', 'glow'));
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        toBubble();
      }
    });
    return { root, body, foot };
  };

  const toBubble = () => {
    resize(BUBBLE);
    showBubble();
  };

  const statusEl = () => el('div', 'status');
  const setStatus = (node: HTMLElement, msg: string, tone?: 'error' | 'ok') => {
    node.textContent = msg;
    node.className = `status${tone ? ` ${tone}` : ''}`;
    if (msg) announce(msg);
  };

  // ---------------------------------------------------------------- compose
  const showCompose = (opts: { opening?: boolean; status?: { msg: string; tone?: 'error' | 'ok' } } = {}) => {
    mode = 'panel';
    const { root, body, foot } = panel(Boolean(opts.opening));
    const area = el('textarea');
    area.value = text;
    area.placeholder = vi.fastNote.placeholder;
    area.setAttribute('aria-label', vi.fastNote.textLabel);
    area.maxLength = 1000;
    area.addEventListener('input', () => (text = area.value));
    area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void runAi();
      }
    });
    const tools = el('div', 'row');
    const status = statusEl();
    const pasteBtn = button(vi.fastNote.pasteClipboard, 'chip', () => void pasteFromClipboard(true), undefined, 'clipboard-outline');
    const captureBtn = button(vi.fastNote.capture, 'chip', () => void capture(), undefined, 'scan-outline');
    tools.append(pasteBtn, captureBtn);
    const hint = el('div', 'hint', vi.fastNote.captureHint);
    const shotWrap = el('div');
    body.append(area, tools, hint, shotWrap, status);

    const aiBtn = button(vi.fastNote.aiPlan, 'btn primary', () => void runAi(), undefined, 'sparkles');
    const noteBtn = button(vi.fastNote.saveNote, 'btn', () => void saveNote());
    foot.append(aiBtn, noteBtn);

    const renderShot = () => {
      shotWrap.replaceChildren();
      root.classList.toggle('with-shot', Boolean(image));
      if (!image) return;
      const shot = el('div', 'shot');
      shot.setAttribute('aria-label', vi.fastNote.imageLabel);
      const img = el('img');
      img.src = image.uri;
      img.alt = vi.fastNote.imageLabel;
      const sel = el('div', 'sel');
      const x = button(
        '',
        'x',
        () => {
          image = null;
          source = null;
          renderShot();
        },
        vi.fastNote.removeImage,
        'close',
      );
      shot.append(img, sel, x);
      const cropHint = el('div', 'hint', vi.fastNote.cropHint);
      const cropBtn = button(
        vi.fastNote.crop,
        'chip',
        () => {
          if (!rect || !source) return;
          const r = cropRect(rect, { width: img.clientWidth, height: img.clientHeight }, { width: source.width, height: source.height });
          if (!r) return;
          const canvas = document.createElement('canvas');
          canvas.width = r.width;
          canvas.height = r.height;
          canvas.getContext('2d')?.drawImage(source, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height);
          source = canvas;
          image = encodeAiImage(canvas, canvas.width, canvas.height);
          renderShot();
        },
        undefined,
        'crop',
      );
      cropBtn.hidden = true;
      shotWrap.append(shot, cropHint, cropBtn);

      // Drag a rectangle over the picture to keep only that part.
      let start: { x: number; y: number } | null = null;
      let rect: Rect | null = null;
      const local = (e: PointerEvent) => {
        const b = img.getBoundingClientRect();
        return { x: Math.min(Math.max(e.clientX - b.left, 0), b.width), y: Math.min(Math.max(e.clientY - b.top, 0), b.height) };
      };
      const draw = () => {
        sel.style.display = rect ? 'block' : 'none';
        if (!rect) return;
        sel.style.left = `${rect.x}px`;
        sel.style.top = `${rect.y}px`;
        sel.style.width = `${rect.width}px`;
        sel.style.height = `${rect.height}px`;
      };
      shot.addEventListener('pointerdown', (e) => {
        if (e.target === x || !source) return;
        shot.setPointerCapture(e.pointerId);
        start = local(e);
        rect = null;
        draw();
      });
      shot.addEventListener('pointermove', (e) => {
        if (!start) return;
        const p = local(e);
        rect = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), width: Math.abs(p.x - start.x), height: Math.abs(p.y - start.y) };
        draw();
      });
      const end = () => {
        start = null;
        if (rect && (rect.width < 12 || rect.height < 12)) rect = null;
        draw();
        cropBtn.hidden = !rect;
      };
      shot.addEventListener('pointerup', end);
      shot.addEventListener('pointercancel', end);
    };

    const setImageFromBlob = async (blob: Blob) => {
      try {
        source = await blobToCanvas(blob);
        image = encodeAiImage(source, source.width, source.height);
        renderShot();
      } catch {
        setStatus(status, vi.fastNote.imageFailed, 'error');
      }
    };

    /** On open: drop in what was just copied (only if it changed since last time). */
    const pasteFromClipboard = async (asked: boolean) => {
      const clip = await readClipboard(win);
      if (clip.denied) {
        if (asked) setStatus(status, vi.fastNote.clipboardDenied, 'error');
        return;
      }
      const clipText = clip.text?.trim() ?? '';
      if (clipText && (asked || clipText !== lastClip)) {
        lastClip = clipText;
        const insert = clipText.slice(0, 1000 - area.value.length);
        area.value = area.value ? `${area.value}\n${insert}` : insert;
        text = area.value;
        area.select();
        setStatus(status, vi.fastNote.pastedClip, 'ok');
      } else if (clip.image) {
        const key = `${clip.image.type}:${clip.image.size}`;
        if (asked || key !== lastClip) {
          lastClip = key;
          await setImageFromBlob(clip.image);
          setStatus(status, vi.fastNote.pastedImage, 'ok');
        }
      } else if (asked) setStatus(status, vi.fastNote.clipboardEmpty);
    };

    const capture = async () => {
      try {
        source = await captureScreen(win);
        image = encodeAiImage(source, source.width, source.height);
        renderShot();
        win.focus();
      } catch (e) {
        // Closing the picker is not an error worth a message.
        if ((e as Error)?.name !== 'NotAllowedError') setStatus(status, vi.fastNote.captureFailed, 'error');
      }
    };

    // Ctrl + V: pictures are taken here; text pastes into the box as usual.
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      if (items.some((i) => i.type === 'text/plain')) return;
      const file = items.find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
      if (!file) return;
      e.preventDefault();
      void setImageFromBlob(file);
    };
    doc.addEventListener('paste', onPaste);

    show(root, () => doc.removeEventListener('paste', onPaste));
    renderShot();
    if (opts.status) setStatus(status, opts.status.msg, opts.status.tone);
    area.focus();
    if (opts.opening) void pasteFromClipboard(false);
  };

  // ---------------------------------------------------------------- busy / review / done
  const showBusy = (msg: string) => {
    const { root, body, foot } = panel(false);
    foot.remove();
    const box = el('div', 'busy');
    box.append(orb(), el('div', undefined, msg));
    body.append(box);
    show(root);
    announce(msg);
  };

  const showDone = (lines: string[], actions: Action[]) => {
    const { root, body, foot } = panel(false);
    lines.forEach((l, i) => body.append(el('div', i === 0 ? 'lead' : 'status', l)));
    for (const a of actions) foot.append(button(a.label, a.primary ? 'btn primary' : 'btn', a.run));
    show(root);
    announce(lines.join(' '));
    (foot.querySelector('button') as HTMLButtonElement | null)?.focus();
  };

  const showReview = (tasks: ParsedTask[]) => {
    const picked = tasks.map(() => true);
    const { root, body, foot } = panel(false);
    body.append(el('div', 'lead', vi.fastNote.found(tasks.length)));
    tasks.forEach((t, i) => {
      const row = el('label', 'task');
      const box = el('input');
      box.type = 'checkbox';
      box.checked = true;
      box.setAttribute('aria-label', vi.fastNote.pick(t.title));
      box.addEventListener('change', () => {
        picked[i] = box.checked;
        const none = !picked.some(Boolean);
        addPlan.disabled = none;
        addOnly.disabled = none;
      });
      const txt = el('div');
      const meta = [formatDeadlineShort(t.deadline_at), t.estimate_minutes ? formatDurationLong(t.estimate_minutes) : null]
        .filter(Boolean)
        .join(' · ');
      txt.append(el('div', 't', t.title), el('div', 'm', meta));
      row.append(box, txt);
      body.append(row);
    });
    const chosen = () => tasks.filter((_, i) => picked[i]);
    const addPlan = button(vi.fastNote.addAndPlan, 'btn primary', () => void addTasks(chosen(), true));
    const addOnly = button(vi.fastNote.addOnly, 'btn', () => void addTasks(chosen(), false));
    const back = button(vi.fastNote.back, 'btn', () => showCompose());
    foot.append(addPlan, addOnly, back);
    show(root);
    announce(vi.fastNote.found(tasks.length));
    addPlan.focus();
  };

  // ---------------------------------------------------------------- actions
  const reset = () => {
    text = '';
    image = null;
    source = null;
  };
  const again = () => {
    reset();
    showCompose();
  };
  /** Back to the Nhịp tab (allowed right after a click in this window), then go to `path`. */
  const openInApp = (go: () => void) => {
    window.focus();
    go();
  };

  const runAi = async () => {
    const note = text.trim();
    if (!note && !image) return showCompose({ status: { msg: vi.fastNote.empty, tone: 'error' } });
    if (!navigator.onLine) return showCompose({ status: { msg: vi.errors.offline!, tone: 'error' } });
    showBusy(vi.fastNote.reading);
    try {
      const res = await parseTask(note, image);
      if (!res.tasks.length) return showCompose({ status: { msg: vi.fastNote.nothingFound } });
      showReview(res.tasks);
    } catch (e) {
      showCompose({ status: { msg: errorMessage(e), tone: 'error' } });
    }
  };

  const addTasks = async (tasks: ParsedTask[], plan: boolean) => {
    if (!tasks.length) return;
    showBusy(vi.fastNote.saving);
    let ids: string[];
    try {
      ids = await saveParsedTasks(queryClient, tasks);
    } catch (e) {
      return showCompose({ status: { msg: errorMessage(e), tone: 'error' } });
    }
    reset();
    const added = vi.fastNote.added(ids.length);
    const tail: Action[] = [
      { label: vi.fastNote.more, run: again },
      { label: vi.fastNote.collapse, run: toBubble },
    ];
    if (!plan) return showDone([added], [{ label: vi.fastNote.openApp, run: () => openInApp(() => router.push('/tasks')) }, ...tail]);
    showBusy(vi.fastNote.planning);
    try {
      const res = await proposePlan({ task_ids: ids });
      const review = () => openInApp(() => router.push({ pathname: '/plan', params: { id: res.proposal_id } }));
      showDone([added, vi.fastNote.planReady, res.summary].filter(Boolean), [
        { label: vi.fastNote.review, primary: true, run: review },
        ...tail,
      ]);
    } catch (e) {
      showDone(
        [added, vi.fastNote.planFailed(errorMessage(e))],
        [{ label: vi.fastNote.openApp, run: () => openInApp(() => router.push('/tasks')) }, ...tail],
      );
    }
  };

  const saveNote = async () => {
    const note = text;
    if (!note.trim() && !image) return showCompose({ status: { msg: vi.fastNote.empty, tone: 'error' } });
    const filter = useUiStore.getState().spaceFilter.today;
    const space = guessSpace(note) ?? (filter === 'study' ? 'study' : 'work');
    showBusy(vi.fastNote.saving);
    try {
      const id = await saveQuickNote(queryClient, { text: note, image, space });
      reset();
      showDone(
        [vi.fastNote.savedNote],
        [
          {
            label: vi.fastNote.openNote,
            primary: true,
            run: () => openInApp(() => router.push({ pathname: '/note/[id]', params: { id } })),
          },
          { label: vi.fastNote.more, run: again },
          { label: vi.fastNote.collapse, run: toBubble },
        ],
      );
    } catch (e) {
      showCompose({ status: { msg: errorMessage(e), tone: 'error' } });
    }
  };

  const openNote = () => {
    if (mode === 'panel') return;
    resize(PANEL);
    showCompose({ opening: true });
  };

  // ---------------------------------------------------------------- lifecycle
  const unsubTheme = usePrefsStore.subscribe((s, prev) => {
    if (s.theme !== prev.theme) applyTheme();
  });
  win.addEventListener('pagehide', () => {
    cleanupView?.();
    unsubTheme();
    if (current?.win === win) current = null;
  });
  showBubble();
  return { win, openNote };
}
