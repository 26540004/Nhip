/**
 * Pomodoro sounds in the browser, synthesised with Web Audio (no files to download):
 * white noise, rain (filtered noise), rustling leaves (slowly breathing brown noise), soft
 * random piano notes, and a two-note chime when a phase ends.
 */
import type { AmbientSound } from './store';

export const ambientSupported =
  typeof window !== 'undefined' && !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);

let ac: AudioContext | null = null;
let out: GainNode | null = null;
let src: AudioBufferSourceNode | null = null;
let lfo: OscillatorNode | null = null;
let pianoTimer: ReturnType<typeof setInterval> | null = null;
let current: AmbientSound = 'off';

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
}

export function playAmbient(name: AmbientSound, volume: number): void {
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

/** Two soft notes: the phase is over. */
export function chime(): void {
  const a = ctx();
  if (!a) return;
  [659.3, 880].forEach((f, i) => {
    const t = a.currentTime + i * 0.28;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g);
    g.connect(a.destination);
    o.start(t);
    o.stop(t + 1.3);
  });
}
