"""Synthesize the promo soundtrack: a soft 100 BPM lo-fi bed, two transition
thuds and one end-card boom. Pure numpy, no samples."""

import subprocess
import wave
import numpy as np

SR = 44100
DUR = 26.2
N = int(SR * DUR)
BPM = 100.0
BEAT = 60.0 / BPM
BAR = BEAT * 4.0

rng = np.random.default_rng(7)


def env(n, attack, release, sustain=1.0):
    a = int(attack * SR)
    r = int(release * SR)
    e = np.ones(n) * sustain
    if a > 0:
        e[:a] *= np.linspace(0, 1, a)
    if r > 0:
        tail = np.linspace(1, 0, r)
        e[-r:] *= np.minimum(e[-r:], tail)
    return e


def lowpass(x, cutoff):
    a = 2 * np.pi * cutoff / SR
    a = a / (1 + a)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc)
        y[i] = acc
    return y


def highpass(x, cutoff):
    return x - lowpass(x, cutoff)


def add(buf, sig, at, gain=1.0, pan=0.0):
    start = int(at * SR)
    if start >= N:
        return
    sig = sig[: N - start] * gain
    l = np.sqrt(0.5 * (1 - pan))
    r = np.sqrt(0.5 * (1 + pan))
    buf[0, start : start + len(sig)] += sig * l
    buf[1, start : start + len(sig)] += sig * r


def note(freq, dur, kind="sine", detune=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = freq * (1 + detune)
    if kind == "sine":
        return np.sin(2 * np.pi * f * t)
    if kind == "warm":
        return np.sin(2 * np.pi * f * t) + 0.32 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    raise ValueError(kind)


buf = np.zeros((2, N))

# --- chords: Am7 | Fmaj7 | Cmaj7 | G7, two bars each
prog = [
    ([110.00, 261.63, 329.63, 392.00], 55.00),
    ([87.31, 220.00, 261.63, 329.63], 43.65),
    ([130.81, 329.63, 392.00, 493.88], 65.41),
    ([98.00, 246.94, 293.66, 349.23], 49.00),
]
bars = int(np.ceil(DUR / BAR))
for b in range(bars):
    at = b * BAR
    notes, root = prog[(b // 2) % len(prog)]
    for k, f in enumerate(notes):
        d = min(BAR + 0.55, DUR - at)
        if d <= 0:
            continue
        pad = note(f, d, "warm") * env(int(d * SR), 0.32, 0.55, 0.85)
        add(buf, pad, at, gain=0.030, pan=-0.35 + 0.12 * (k % 3))
        pad2 = note(f, d, "warm", detune=0.0035) * env(int(d * SR), 0.32, 0.55, 0.85)
        add(buf, pad2, at, gain=0.030, pan=0.35 - 0.12 * (k % 3))

    # bass: beat 1 and the "and" of 3
    for off, g in ((0.0, 0.10), (BAR * 0.5, 0.08)):
        if at + off >= DUR:
            continue
        d = min(1.1, DUR - at - off)
        bass = note(root, d, "sine") * env(int(d * SR), 0.01, 0.9, 1.0) * np.exp(-2.2 * np.arange(int(d * SR)) / SR)
        add(buf, bass, at + off, gain=g)

# --- drums enter at 4.8 s (scene 2)
drums_start = 4.8
kicks, snares, hats = [], [], []
t = drums_start
while t < DUR - 0.2:
    kick = note(90, 0.18, "sine") * np.exp(-22 * np.arange(int(0.18 * SR)) / SR)
    sweep = np.sin(2 * np.pi * np.linspace(120, 42, int(0.18 * SR)) * np.arange(int(0.18 * SR)) / SR)
    kick = (kick + sweep) * 0.5
    kicks.append((t, kick))
    snare = highpass(rng.normal(0, 1, int(0.09 * SR)), 1400) * np.exp(-28 * np.arange(int(0.09 * SR)) / SR)
    snares.append((t + BEAT, snare))
    hats.append((t + BEAT * 0.5, highpass(rng.normal(0, 1, int(0.035 * SR)), 6500) * np.exp(-60 * np.arange(int(0.035 * SR)) / SR)))
    t += BEAT * 2

for at, s in kicks:
    add(buf, s, at, gain=0.16)
for at, s in snares:
    add(buf, s, at, gain=0.055, pan=0.08)
for at, s in hats:
    add(buf, s, at, gain=0.028, pan=-0.12)

# --- vinyl texture
vinyl = lowpass(rng.normal(0, 1, N), 2600) * 0.012
for _ in range(140):
    p = rng.integers(0, N - 400)
    burst = rng.normal(0, 1, 400) * np.exp(-np.arange(400) / 60)
    vinyl[p : p + 400] += burst * 0.012
buf[0] += vinyl
buf[1] += np.roll(vinyl, 37)

# --- riser into each scene cut
for cut in (4.8, 11.8, 17.2, 21.2):
    d = 0.5
    n = int(d * SR)
    noise = highpass(rng.normal(0, 1, n), 3000) * np.linspace(0, 1, n) ** 2
    add(buf, noise, cut - d, gain=0.030, pan=0.0)

# --- soft bell on the end card
for f, g in ((880.0, 0.035), (1318.5, 0.022)):
    d = 1.8
    bell = np.sin(2 * np.pi * f * np.arange(int(d * SR)) / SR) * np.exp(-3.2 * np.arange(int(d * SR)) / SR)
    add(buf, bell, 21.45, gain=g, pan=0.2)

# --- master fades, normalize
fade_in = int(0.08 * SR)
buf[:, :fade_in] *= np.linspace(0, 1, fade_in)
fade_out = int(1.6 * SR)
buf[:, -fade_out:] *= np.linspace(1, 0, fade_out)
buf *= 0.78 / np.max(np.abs(buf))


def write(path, data):
    pcm = (np.clip(data, -1, 1).T * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


write("out/music_drawn.wav", buf)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "out/music_drawn.wav", "-c:a", "flac",
                "-compression_level", "12", "media/music_drawn.flac"], check=True)

# transition thud
n = int(0.35 * SR)
thud = np.sin(2 * np.pi * np.linspace(95, 38, n) * np.arange(n) / SR) * np.exp(-14 * np.arange(n) / SR)
thud *= 0.75 / np.max(np.abs(thud))
write("media/thud.wav", np.vstack([thud, thud]))

# end-card boom
n = int(0.9 * SR)
tt = np.arange(n) / SR
boom = (np.sin(2 * np.pi * np.linspace(70, 32, n) * tt) * np.exp(-5.5 * tt)
        + highpass(rng.normal(0, 1, n), 900) * np.exp(-16 * tt) * 0.35)
boom *= 0.85 / np.max(np.abs(boom))
write("media/boom.wav", np.vstack([boom, boom]))

print("wrote music.wav, thud.wav, boom.wav")
