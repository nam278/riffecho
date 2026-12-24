"""Synthesize the bed of the full tour: 76 s at 100 BPM, plus the whoosh.

The sections follow `CUES` in src/full.rs: light opening, groove from Luyện,
half-time under the night scene, full groove again, one long last chord.
"""

import subprocess
import wave

import numpy as np

SR = 44100
DUR = 76.0
N = int(SR * DUR)
BEAT = 0.6
BAR = BEAT * 4
END = 67.2
NIGHT = (52.8, 55.2)
CUTS = [9.6, 16.8, 24.0, 31.2, 36.0, 40.8, 45.6, 49.2, 52.8, 55.2, 58.8, 62.4, 67.2]
rng = np.random.default_rng(11)


def band(x, lo=0.0, hi=1e9):
    """Smooth band filter in the frequency domain."""
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = 1 / np.sqrt(1 + (f / hi) ** 6)
    if lo:
        gain = gain * (1 - 1 / np.sqrt(1 + (f / lo) ** 6))
    return np.fft.irfft(spec * gain, len(x))


def seconds(d):
    return np.arange(int(d * SR)) / SR


buf = np.zeros((2, N))


def add(sig, at, gain, pan=0.0):
    i = int(at * SR)
    if i >= N or i < 0:
        return
    sig = sig[: N - i] * gain
    buf[0, i : i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    buf[1, i : i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


# Fmaj9 | G6 | Em7 | Am9, one bar each
CHORDS = [
    (41, [57, 60, 64, 67]),
    (43, [59, 62, 64, 67]),
    (40, [55, 59, 62, 67]),
    (45, [57, 60, 64, 71]),
]


def pad(freq, d):
    t = seconds(d)
    env = np.minimum(1, t / 0.25) * np.minimum(1, (d - t) / 0.45)
    return env * sum(np.sin(2 * np.pi * freq * k * t * (1 + 0.0012 * s)) / k**1.8 for k in (1, 2, 3) for s in (-1, 1))


def pluck(freq):
    t = seconds(0.5)
    return (np.sin(2 * np.pi * freq * t) + 0.45 * np.sin(4 * np.pi * freq * t) * np.exp(-9 * t)) * np.exp(-8 * t) * np.minimum(1, t / 0.003)


def bass(freq, d):
    t = seconds(d)
    body = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t) + 0.12 * np.sin(6 * np.pi * freq * t)
    return body * np.minimum(1, t / 0.006) * np.exp(-2.6 * t) * np.minimum(1, (d - t) / 0.03)


t = seconds(0.3)
KICK = np.sin(2 * np.pi * (46 * t + 14 * (1 - np.exp(-t * 32)) / 2.4)) * np.exp(-11 * t)
KICK[: int(0.004 * SR)] += band(rng.normal(0, 0.25, int(0.004 * SR)), 1500)
t = seconds(0.2)
CLAP = band(rng.normal(0, 1, len(t)), 900, 7000) * (np.exp(-24 * t) + 0.5 * np.exp(-90 * np.abs(t - 0.012)))
t = seconds(0.06)
HAT = band(rng.normal(0, 1, len(t)), 7000) * np.exp(-75 * t)

for b in range(int(np.ceil(DUR / BAR))):
    at = b * BAR
    root, notes = CHORDS[b % 4]
    last = at >= END - 0.01
    if at > END + BAR * 2:
        break
    if last:
        root, notes = [(41, [57, 60, 64, 67]), (43, [59, 62, 67, 71]), (36, [55, 60, 64, 71])][min(2, round((at - END) / BAR))]
    long = at > END + BAR * 1.5
    for i, n in enumerate(notes):
        add(pad(midi(n), (DUR - at - 0.1) if long else BAR + 0.4), at, 0.030, -0.5 + i / 3)
    for s in range(8):
        beat = at + s * BEAT / 2
        if beat >= END + BAR * 2 or beat < 0.01:
            continue
        night = NIGHT[0] <= beat < NIGHT[1]
        n = notes[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12
        soft = 0.75 if night else 1.0
        add(pluck(midi(n)), beat, 0.060 * soft, 0.45 * (-1) ** s)
        add(pluck(midi(n)), beat + 0.45, 0.018 * soft, -0.45 * (-1) ** s)
        if beat >= 2.3 and not night:
            if s in (0, 3, 6):
                add(bass(midi(root), 0.5), beat, 0.20)
            if beat >= 9.5 or s % 4 == 0:
                if s % 2 == 0:
                    add(KICK, beat, 0.46)
            if beat >= 9.5:
                if s % 4 == 2:
                    add(CLAP, beat, 0.15, 0.06)
                add(HAT, beat + (BEAT / 2 if s % 2 == 0 else 0), 0.055 if s % 2 else 0.03, -0.2)
        elif night and s in (0, 4):
            add(bass(midi(root), 1.1), beat, 0.17)
    if long:
        add(bass(midi(root), 2.6), at, 0.24)
        add(KICK, at, 0.4)
        break

for cut in CUTS:
    d = 0.6
    t = seconds(d)
    add(band(rng.normal(0, 1, len(t)), 2500, 9000) * (t / d) ** 3, cut - d, 0.05)
    add(band(rng.normal(0, 1, int(0.9 * SR)), 5000) * np.exp(-5 * seconds(0.9)), cut, 0.045)

fade = int(2.0 * SR)
buf[:, int(74.4 * SR) :] = 0
buf[:, int(74.4 * SR) - fade : int(74.4 * SR)] *= np.linspace(1, 0, fade) ** 1.5
buf = np.tanh(buf * 2.3)
buf *= 0.77 / np.max(np.abs(buf))


def write(path, data):
    pcm = (np.clip(data, -1, 1).T * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


write("out/music_full.wav", buf)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "out/music_full.wav", "-c:a", "flac",
                "-compression_level", "12", "media/music_full.flac"], check=True)

t = seconds(0.55)
noise = rng.normal(0, 1, len(t))
sweep = sum(band(noise, lo, lo * 2.2) * np.exp(-(((t - c) / 0.11) ** 2)) for lo, c in ((400, 0.14), (900, 0.24), (2000, 0.33), (4000, 0.4)))
sweep *= 0.7 / np.max(np.abs(sweep))
write("media/whoosh.wav", np.vstack([sweep, sweep]))
