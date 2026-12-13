/**
 * Pomodoro sounds in the browser, synthesised with Web Audio (no files to download):
 * white noise, rain (filtered noise), rustling leaves (slowly breathing brown noise), soft
 * random piano notes, and a choice of bells when a phase ends.
 */
import type { AmbientSound, BellSound } from './store';

export const ambientSupported =
  typeof window !== 'undefined' && !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);

let ac: AudioContext | null = null;
let out: GainNode | null = null;
let src: AudioBufferSourceNode | null = null;
let lfo: OscillatorNode | null = null;
let pianoTimer: ReturnType<typeof setInterval> | null = null;
let current: AmbientSound = 'off';
/** A focus session is playing its sound (previews then leave it alone). */
let live = false;
let previewTimer: ReturnType<typeof setTimeout> | null = null;

function ctx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ac ??= new AC();
  if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
  return ac;
}

function noise(a: AudioContext, brown: boolean): AudioBuffer {
  const n = a.sampleRate * 2;
  const b = a.createBuffer(1, n, a.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w * 0.4;
  }
  return b;
}

export function stopAmbient(): void {
  try {
    src?.stop();
  } catch {
    /* already stopped */
  }
  try {
    lfo?.stop();
  } catch {
    /* already stopped */
  }
  if (pianoTimer) clearInterval(pianoTimer);
  try {
    out?.disconnect();
  } catch {
    /* ignore */
  }
  src = lfo = out = null;
  pianoTimer = null;
  current = 'off';
  live = false;
}

/** The session's background sound (PomodoroHost). Cancels a preview that was about to stop. */
export function playAmbient(name: AmbientSound, volume: number): void {
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = null;
  start(name, volume);
  live = name !== 'off';
}

/**
 * Let the user hear a background sound for a few seconds (sound menu). While a session is
 * playing its own sound nothing happens: picking a sound then changes it straight away.
 * Returns whether the preview plays.
 */
export function previewAmbient(name: AmbientSound, volume: number, ms = 4000): boolean {
  if (live || name === 'off') return false;
  if (previewTimer) clearTimeout(previewTimer);
  start(name, volume);
  previewTimer = setTimeout(() => {
    previewTimer = null;
    if (!live) stopAmbient();
  }, ms);
  return true;
}

function start(name: AmbientSound, volume: number): void {
  if (name === current && out) {
    setAmbientVolume(volume);
    return;
  }
  stopAmbient();
  if (name === 'off') return;
  const a = ctx();
  if (!a) return;
  const gain = a.createGain();
  gain.gain.value = volume;
  gain.connect(a.destination);
  out = gain;
  current = name;
  if (name === 'piano') {
    const notes = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    const play = () => {
      const t = a.currentTime;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'triangle';
      o.frequency.value = notes[Math.floor(Math.random() * notes.length)]!;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g);
      g.connect(gain);
      o.start(t);
      o.stop(t + 2.5);
    };
    play();
    pianoTimer = setInterval(play, 1200);
    return;
  }
  const s = a.createBufferSource();
  s.buffer = noise(a, name === 'leaves');
  s.loop = true;
  let node: AudioNode = s;
  if (name === 'rain') {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    s.connect(f);
    node = f;
  }
  if (name === 'leaves') {
    const l = a.createOscillator();
    const depth = a.createGain();
    l.frequency.value = 0.18;
    depth.gain.value = volume * 0.6;
    l.connect(depth);
    depth.connect(gain.gain);
    l.start();
    lfo = l;
  }
  node.connect(gain);
  s.start();
  src = s;
}

export function setAmbientVolume(volume: number): void {
  if (out) out.gain.value = volume;
}

/** One enveloped tone: frequency (or a sweep from→to), start offset, peak level, length. */
function tone(a: AudioContext, type: OscillatorType, from: number, to: number, at: number, peak: number, len: number): void {
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.02, len / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g);
  g.connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.05);
}

/** The phase is over: soft bell (two notes), wind chime, wooden taps or a bird call. */
export function chime(bell: BellSound = 'soft'): void {
  if (bell === 'off') return;
  const a = ctx();
  if (!a) return;
  if (bell === 'soft') [659.3, 880].forEach((f, i) => tone(a, 'sine', f, f, i * 0.28, 0.25, 1.2));
  if (bell === 'wind') [1046.5, 880, 784, 659.3, 784].forEach((f, i) => tone(a, 'triangle', f, f, i * 0.13, 0.16, 2.4));
  if (bell === 'wood') [0, 0.2, 0.4].forEach((at) => tone(a, 'sine', 640, 420, at, 0.45, 0.09));
  if (bell === 'bird') [0, 0.16, 0.5, 0.66].forEach((at, i) => tone(a, 'sine', i % 2 ? 2600 : 2300, i % 2 ? 3400 : 3900, at, 0.12, 0.11));
}
