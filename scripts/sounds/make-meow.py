"""Synthesises assets/sounds/meow.wav: a short, soft "mi-a-o" for checking off a task.

Additive synthesis: a voiced source whose pitch rises then falls, shaped by three formants
that glide from "i" to "a" to "o", with a nasal "m" onset. No samples, so no licensing.
Run: python3 scripts/sounds/make-meow.py
"""
import wave

import numpy as np

SR = 22050
DUR = 0.62
t = np.arange(int(SR * DUR)) / SR
x = t / DUR  # 0..1 progress


def glide(points):
    """Piecewise-linear curve through (progress, value) points, smoothed."""
    xs, ys = zip(*points)
    return np.interp(x, xs, ys)


# Pitch: starts mid, rises (the "mi"), holds, then falls (the "ao").
f0 = glide([(0, 560), (0.18, 700), (0.42, 820), (0.62, 760), (0.85, 560), (1, 470)])
f0 = f0 * (1 + 0.012 * np.sin(2 * np.pi * 5.5 * t))  # gentle vibrato
phase = 2 * np.pi * np.cumsum(f0) / SR

# Formants (Hz) and bandwidths: i -> a -> o.
F1 = glide([(0, 380), (0.2, 420), (0.45, 900), (0.7, 820), (1, 520)])
F2 = glide([(0, 2300), (0.2, 2200), (0.45, 1550), (0.7, 1200), (1, 900)])
F3 = glide([(0, 3100), (0.45, 2700), (1, 2500)])
BW = (110, 150, 220)


def resonance(f, fc, bw):
    return 1.0 / np.sqrt(1 + ((f - fc) / (bw / 2)) ** 2)


y = np.zeros_like(t)
for k in range(1, 28):
    fk = k * f0
    alive = fk < SR / 2 - 500
    source = 1.0 / k**0.9  # bright glottal-ish source
    gain = resonance(fk, F1, BW[0]) + 0.75 * resonance(fk, F2, BW[1]) + 0.35 * resonance(fk, F3, BW[2])
    y += np.where(alive, source * gain * np.sin(k * phase), 0)

# Nasal "m": the first 70 ms is darker and quieter.
nasal = np.clip(t / 0.07, 0, 1)
y = y * (0.35 + 0.65 * nasal)

# A breath of noise for realism.
rng = np.random.default_rng(7)
noise = rng.normal(0, 1, len(t))
noise = np.convolve(noise, np.ones(6) / 6, mode='same')
y += 0.015 * noise * glide([(0, 0.2), (0.3, 1), (1, 0.4)])

# Envelope: soft attack, slow release.
env = np.minimum(1, t / 0.03) * np.clip((DUR - t) / 0.22, 0, 1) ** 1.6
y *= env

y /= np.max(np.abs(y))
y *= 10 ** (-6 / 20)  # peak -6 dBFS: it is meant to be soft

pcm = (y * 32767).astype('<i2')
with wave.open('assets/sounds/meow.wav', 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print('wrote assets/sounds/meow.wav', len(pcm), 'samples')
