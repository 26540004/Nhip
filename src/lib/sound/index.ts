/**
 * Little UI sounds, iPhone/Android. Turning the time dial ticks through the Taptic Engine
 * (no audio session is touched, so music keeps playing); the meow plays mixed with other
 * audio and never while a recording is running. The web build uses `index.web.ts`.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useRecorderStore } from '../../features/record/store';

export type TickKind = 'one' | 'five' | 'hour';

let lastTick = 0;

export function playTick(kind: TickKind): void {
  const now = Date.now();
  if (kind === 'one' && now - lastTick < 35) return;
  lastTick = now;
  if (kind === 'hour') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  else if (kind === 'five') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  else void Haptics.selectionAsync().catch(() => undefined);
}

let meow: AudioPlayer | null = null;

export function playMeow(): void {
  if (useRecorderStore.getState().session) return;
  void (async () => {
    try {
      await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
      meow ??= createAudioPlayer(require('../../../assets/sounds/meow.wav'));
      meow.volume = 0.7;
      await meow.seekTo(0);
      meow.play();
    } catch {
      /* a missing sound is never worth an error */
    }
  })();
}

/** Web needs a user gesture before audio; nothing to do here. */
export function primeAudio(): void {}
