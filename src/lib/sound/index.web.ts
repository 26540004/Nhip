/**
 * Little UI sounds in the browser: dial ticks are synthesised with Web Audio (instant, no
 * files), the meow is a small WAV made by scripts/sounds/make-meow.py.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

export type TickKind = 'one' | 'five' | 'hour';

type Ctx = AudioContext;
let ctx: Ctx | null = null;

function audio(): Ctx | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

/** Call from a press handler so the first tick is not swallowed by autoplay rules. */
export function primeAudio(): void {
  audio();
}

export function playTick(kind: TickKind): void {
  const ac = audio();
  if (!ac) return;
  try {
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = kind === 'hour' ? 'sine' : 'triangle';
    o.frequency.value = kind === 'hour' ? 880 : kind === 'five' ? 1500 : 2300;
    const peak = kind === 'hour' ? 0.2 : kind === 'five' ? 0.14 : 0.07;
    const len = kind === 'hour' ? 0.35 : 0.045;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + len + 0.02);
  } catch {
    /* ignore */
  }
}

let meow: AudioPlayer | null = null;

export function playMeow(): void {
  try {
    meow ??= createAudioPlayer(require('../../../assets/sounds/meow.wav'));
    meow.volume = 0.6;
    void meow
      .seekTo(0)
      .then(() => meow?.play())
      .catch(() => undefined);
  } catch {
    /* ignore */
  }
}
