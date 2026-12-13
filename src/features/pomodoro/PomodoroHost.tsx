/**
 * Runs the Pomodoro in the background of the whole app (no UI): ends phases on time, rings,
 * notifies when the app is not in front, plays the background sound during focus, and keeps
 * "Chặn thông báo của Nhịp" in sync (native foreground handler + web service worker).
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { vi } from '../../i18n/vi';
import { schedulePomodoroEnd, setQuietCheck } from '../../lib/notifications/localAdapter';
import { useTasks } from '../../lib/api/queries';
import { usePrefsStore } from '../../stores/prefs';
import { isDue, nextPhase, remainingMs } from './logic';
import { chime, playAmbient, stopAmbient } from './sound';
import { usePomodoroStore } from './store';

/** True while a focus session runs with "Chặn thông báo của Nhịp" on. */
export function isQuietNow(): boolean {
  const { timer, quiet } = usePomodoroStore.getState();
  return quiet && timer.running && timer.phase === 'focus' && remainingMs(timer, Date.now()) > 0;
}

function notifyWeb(title: string, body: string) {
  if (typeof document === 'undefined' || !document.hidden) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const show = (reg?: ServiceWorkerRegistration | null): void => {
    if (reg) void reg.showNotification(title, { body, tag: 'pomodoro', icon: '/icon-192.png', data: { path: '/focus' } });
    else new Notification(title, { body, tag: 'pomodoro' });
  };
  if ('serviceWorker' in navigator)
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => show(reg))
      .catch(() => undefined);
  else show(null);
}

export function PomodoroHost() {
  const timer = usePomodoroStore((s) => s.timer);
  const sound = usePomodoroStore((s) => s.sound);
  const volume = usePomodoroStore((s) => s.volume);
  const quiet = usePomodoroStore((s) => s.quiet);
  const finishPhase = usePomodoroStore((s) => s.finishPhase);
  const taskId = usePomodoroStore((s) => s.taskId);
  const settings = usePrefsStore((s) => s.pomodoro);
  const tasks = useTasks().data;
  const taskTitle = taskId ? (tasks?.find((t) => t.id === taskId)?.title ?? null) : null;

  useEffect(() => setQuietCheck(isQuietNow), []);

  // End the phase on time (timestamps, so a sleeping tab catches up when it wakes).
  useEffect(() => {
    if (!timer.running || timer.endsAt == null) return;
    const check = () => {
      const st = usePomodoroStore.getState();
      if (!isDue(st.timer, Date.now())) return;
      const ending = st.timer.phase;
      const next = nextPhase(st.timer, usePrefsStore.getState().pomodoro);
      finishPhase();
      chime(usePomodoroStore.getState().bell);
      const body = ending === 'focus' ? vi.pomodoro.doneFocus(vi.pomodoro.phase[next.phase]) : vi.pomodoro.doneBreak;
      if (Platform.OS === 'web') notifyWeb(vi.pomodoro.title, body);
    };
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, [timer.running, timer.endsAt, finishPhase]);

  // iPhone/Android: ring at the end even when the app is in the background.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const body =
      timer.phase === 'focus' ? vi.pomodoro.doneFocus(vi.pomodoro.phase[nextPhase(timer, settings).phase]) : vi.pomodoro.doneBreak;
    void schedulePomodoroEnd(timer.running ? timer.endsAt : null, taskTitle ?? vi.pomodoro.title, body).catch(() => undefined);
  }, [timer, settings, taskTitle]);

  // Background sound only while focusing.
  const focusing = timer.running && timer.phase === 'focus';
  useEffect(() => {
    if (focusing && sound !== 'off') playAmbient(sound, volume);
    else stopAmbient();
  }, [focusing, sound, volume]);
  useEffect(() => () => stopAmbient(), []);

  // Web: tell the service worker until when reminders must be silent.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const until = quiet && focusing && timer.endsAt ? timer.endsAt : 0;
    void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'quiet', until })).catch(() => undefined);
  }, [quiet, focusing, timer.endsAt]);

  return null;
}
