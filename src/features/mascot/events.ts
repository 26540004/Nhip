/**
 * Mascot moments, shared between screens: a task was checked off (hop + hearts + meow), or
 * the user came back after a while (sleepy cat wakes up on Today).
 */
import { create } from 'zustand';
import { playMeow } from '../../lib/sound';
import { usePrefsStore } from '../../stores/prefs';
import { isLongAway } from './away';

interface MascotEvents {
  /** Bumped on every completion; the host animates when it changes. */
  doneTick: number;
  /** A return greeting is waiting to be shown on Today. */
  greeting: boolean;
}

export const useMascotEvents = create<MascotEvents>(() => ({ doneTick: 0, greeting: false }));

/** Call after a task was marked done (not when it was un-checked). */
export function celebrateDone(): void {
  const { mascot, sound } = usePrefsStore.getState();
  if (sound.meow) playMeow();
  if (mascot.enabled && mascot.onDone) useMascotEvents.setState((s) => ({ doneTick: s.doneTick + 1 }));
}

/** Convenience for checkbox handlers. */
export function onTaskToggled(done: boolean): void {
  if (done) celebrateDone();
}

/** Records this visit; queues the greeting when the previous one was long ago. */
export function markActive(now: number = Date.now()): void {
  const prefs = usePrefsStore.getState();
  if (isLongAway(prefs.lastActiveAt, now) && prefs.mascot.enabled && prefs.mascot.onReturn) {
    useMascotEvents.setState({ greeting: true });
  }
  prefs.setLastActiveAt(now);
}

export function consumeGreeting(): void {
  useMascotEvents.setState({ greeting: false });
}
