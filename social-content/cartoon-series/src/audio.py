"""Tiny synth: background music + sound effects, all generated (no samples, no licences)."""
import numpy as np
import wave

SR = 44100
rng = np.random.default_rng(7)


def silence(sec):
    return np.zeros(int(sec * SR))


def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))
    return e


def pluck(freq, dur=0.9, bright=0.5):
    """Karplus-Strong plucked string (ukulele-ish)."""
    n = int(dur * SR)
    p = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, p)
    out = np.empty(n)
    idx = 0
    damp = 0.996
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % p
        buf[idx] = damp * 0.5 * (buf[idx] + buf[nxt])
        idx = nxt
    return out * env(n, 0.002, dur * 0.5)


_pl_cache = {}


def pl(freq, dur=0.9):
    k = (round(freq, 2), dur)
    if k not in _pl_cache:
        _pl_cache[k] = pluck(freq, dur)
    return _pl_cache[k]


def note(name):
    names = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9,
             "A#": 10, "B": 11}
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o - 4) - 9) / 12)


CHORDS = {
    "C": ["C4", "E4", "G4", "C5"], "G": ["G3", "D4", "G4", "B4"], "Am": ["A3", "E4", "A4", "C5"],
    "F": ["F3", "C4", "F4", "A4"], "Dm": ["D4", "F4", "A4", "D5"], "Em": ["E4", "G4", "B4", "E5"],
}


def add(buf, sig, t, gain=1.0):
    i = int(t * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i] * gain


def kick():
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    f = 120 * np.exp(-t * 30) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.09)


def shaker():
    n = int(0.06 * SR)
    s = rng.uniform(-1, 1, n)
    s = np.diff(np.concatenate([[0], s]))     # crude high-pass
    return s * env(n, 0.004, 0.02)


def music(total, sad_until, bpm=104, gain=0.16):
    """Sparse sad plucks until sad_until, then a bouncy ukulele groove."""
    buf = silence(total)
    beat = 60 / bpm
    t = 0.0
    sad = ["Am", "F", "Am", "F"]
    i = 0
    while t < sad_until - 0.05:
        ch = CHORDS[sad[i % 4]]
        for k, nm in enumerate(ch[:3]):
            add(buf, pl(note(nm) / 1.0, 1.4), t + k * beat * 0.5, 0.55)
        t += beat * 2
        i += 1
    prog = ["C", "G", "Am", "F"]
    t = sad_until
    bar = 0
    while t < total:
        ch = CHORDS[prog[bar % 4]]
        # island strum: D . D U . U D U
        pattern = [(0, 1, 1.0), (1, 1, 0.8), (1.5, -1, 0.6), (2.5, -1, 0.6), (3, 1, 0.8),
                   (3.5, -1, 0.6)]
        for pos, direction, g in pattern:
            notes = ch if direction > 0 else ch[::-1]
            for k, nm in enumerate(notes):
                add(buf, pl(note(nm), 0.7), t + pos * beat + k * 0.012, 0.35 * g)
        for b in range(4):
            if b in (0, 2):
                add(buf, kick(), t + b * beat, 0.9)
            for h in (0, 0.5):
                add(buf, shaker(), t + (b + h) * beat, 0.18)
        # little melody bell on beat 1
        add(buf, bell(note(ch[-1]) * 2, 0.5), t, 0.10)
        t += 4 * beat
        bar += 1
    return buf * gain


def bell(freq, dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 6)
         + 0.25 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * 10))
    return s * env(n, 0.002, dur * 0.35)


def ding():
    return bell(1318.5, 1.2) * 0.6 + bell(1975.5, 1.2) * 0.4


def sparkle():
    out = silence(0.9)
    for k, f in enumerate([1568, 1976, 2349, 3136]):
        add(out, bell(f, 0.6), k * 0.07, 0.35)
    return out


def pop():
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = 900 * np.exp(-t * 25) + 250
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.035)


def whoosh(dur=0.45):
    n = int(dur * SR)
    s = rng.normal(0, 1, n)
    out = np.zeros(n)
    t = np.arange(n) / SR
    cut = 0.02 + 0.25 * np.sin(np.pi * t / dur)     # sweeping one-pole low-pass
    y = 0.0
    for i in range(n):
        y += cut[i] * (s[i] - y)
        out[i] = y
    return out * np.sin(np.pi * t / dur) ** 2 * 2.2


def boing():
    n = int(0.4 * SR)
    t = np.arange(n) / SR
    f = 220 + 160 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 6) + 200 * t
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.003, 0.14)


def sad_trombone():
    out = silence(1.6)
    for k, (nm, d) in enumerate([("D#4", 0.32), ("D4", 0.32), ("C#4", 0.32), ("C4", 0.7)]):
        f = note(nm)
        n = int(d * SR)
        t = np.arange(n) / SR
        vib = 1 + (0.012 * np.sin(2 * np.pi * 6 * t) if k == 3 else 0)
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        s = np.sign(np.sin(ph)) * 0.3 + np.sin(ph) * 0.7
        s = s * np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / 0.06)
        add(out, s * 0.5, 0.32 * k)
    # soften
    k = np.ones(30) / 30
    return np.convolve(out, k, mode="same")


def click():
    n = int(0.03 * SR)
    return rng.uniform(-1, 1, n) * env(n, 0.0005, 0.006)


def clack():
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1800 * t) * 0.6 + rng.uniform(-1, 1, n) * 0.4) * env(n, 0.0005, 0.02)


def write_wav(path, mono):
    peak = np.max(np.abs(mono)) or 1
    drive = 2.6                      # gentle soft-clip limiter for phone speakers
    mono = np.tanh(mono / peak * drive) / np.tanh(drive) * 0.78
    data = (mono * 32767).astype(np.int16)
    st = np.column_stack([data, data]).ravel()
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(st.tobytes())


# ---------------------------------------------------------------- cinematic -
def lowpass(x, fc, order=4):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / (1 + (f / fc) ** order)
    return np.fft.irfft(X, len(x))


def highpass(x, fc, order=4):
    return x - lowpass(x, fc, order)


def pad(chord, dur, gain=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for nm in chord:
        f = note(nm) / 2
        for det in (-0.005, 0.0, 0.005):
            s += 2 * ((f * (1 + det) * t) % 1) - 1
    s = lowpass(s / (3 * len(chord)), 900)
    e = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.7)
    return s * np.clip(e, 0, 1) * gain


def pad_track(total, changes):
    """changes: list of (time, chord_name, dur)."""
    buf = silence(total)
    for t, ch, d in changes:
        add(buf, pad(CHORDS[ch], d + 0.6), t, 1.0)
    return buf


def ambience(total):
    n = int(total * SR)
    s = lowpass(rng.normal(0, 1, n), 420) * 0.6 + highpass(lowpass(rng.normal(0, 1, n), 3000), 1200) * 0.05
    return s


def chirp(f0, f1, dur=0.09):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * t / dur
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / dur) ** 2


def birds(total, times):
    buf = silence(total)
    for t in times:
        base = rng.uniform(2600, 4200)
        for k in range(int(rng.integers(2, 5))):
            add(buf, chirp(base, base * rng.uniform(1.2, 1.5)), t + k * 0.11, 0.5)
    return buf


def riser(dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = highpass(rng.normal(0, 1, n), 800) * 0.25
    f = 180 + 900 * (t / dur) ** 2
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.3
    return (noise + tone) * (t / dur) ** 2.2


def boom():
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    f = 70 * np.exp(-t * 3) + 38
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6)
    s += lowpass(rng.normal(0, 1, n), 300) * np.exp(-t * 9) * 0.8
    return s
