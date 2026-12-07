# Voice + score + foley for Happy Hangouts Reel 1. Run from the library root (build.sh does):
#   $LIB/.venv/bin/python <project>/audio.py <project> [--vo vo.wav]
# The voice is one file laid from 0 s (the founder's recording replaces vo_scratch.wav at the same timing).
# Music ducks ~16 dB under the voice and comes back up in the gaps; foley stays light and never covers the voice.
import sys, os, json, subprocess, re
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
sys.path.insert(0, '.')
from core.audio import sampler as S
from core.audio.sfx import SR, add, limit, lp, hp, bp, noise, brown, t_, env_exp, click, clack, thump, whoosh

P = sys.argv[1]
ARG = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
VOF, OUT = ARG('--vo', os.path.join(P, 'vo_scratch.wav')), ARG('--out', 'mix.wav')
EV = json.load(open(os.path.join(P, 'events.json')))['ev']
TL = next(e for e in EV if e['type'] == 'timeline'); T, SH, DUR = TL['T'], TL['S'], TL['DUR']
N = int(round(DUR * SR)); S.seed(7)
ev = lambda kind: [e for e in EV if e['type'] == kind]
sh = lambda i: SH[i - 1]

# ---------------- voice ----------------
x, sr = sf.read(VOF, dtype='float32')
if x.ndim > 1: x = x.mean(1)
if sr != SR: x = resample_poly(x, SR, sr).astype(np.float32)
vo = np.zeros(N, np.float32); L = min(N, len(x)); vo[:L] = x[:L]
vo = vo + .2 * hp(vo, 2500); vo /= np.abs(vo).max() + 1e-9
act = np.zeros(N, np.float32)
for e in ev('vo'): act[int(max(0, e['t'] - .12) * SR):int(min(DUR, e['t'] + e['dur'] + .08) * SR)] = 1
k = int(.45 * SR); duck = np.convolve(act, np.ones(k) / k, 'same').clip(0, 1)
music_gain = 10 ** (-16 * duck / 20)

# ---------------- score: 100 BPM, F major, soft piano + vibraphone, pizzicato under walking ----------------
sc = []
def n(t, inst, p, d, v, pan=0, g=1): sc.append((t, inst, p, d, v, pan, g))
def chord(t, ps, d, v, inst='piano', pan=.1, strum=.035):
    for i, p in enumerate(ps): n(t + i * strum, inst, p, d, v, pan)
CH = {'F': (['F2', 'C3'], ['A3', 'C4', 'F4', 'G4']), 'Bb': (['Bb1', 'F2'], ['A3', 'D4', 'F4']), 'Dm': (['D2', 'A2'], ['F3', 'A3', 'C4', 'E4']),
      'C': (['C2', 'G2'], ['E3', 'G3', 'C4', 'D4']), 'Gm': (['G2', 'D3'], ['F3', 'Bb3', 'D4']), 'Am': (['A1', 'E2'], ['G3', 'C4', 'E4']), 'Bbmaj': (['Bb1', 'F2'], ['A3', 'C4', 'D4', 'F4'])}
def bar(t, name, d, v=.32, inst='piano'):
    b, u = CH[name]; chord(t, b, d, v + .05, inst, -.1, 0); chord(t + .02, u, d, v, inst)
B = .6; BAR = 4 * B
# 0–12: piano alone, one chord a bar (the doubt)
for j, c in enumerate(['F', 'Am', 'Bb', 'F', 'Dm']): bar(j * BAR, c, BAR + .4, .3)
# 12–23.95: the walking figure (pizzicato) joins, shaker under the crossing
for j, c in enumerate(['Bb', 'F', 'C', 'Dm', 'Bb']): bar(12.4 + j * BAR, c, BAR + .3, .26)
t = 12.5; i = 0; walk = ['F4', 'A4', 'C5', 'A4', 'G4', 'Bb4', 'D5', 'Bb4']
while t < 23.85:
    n(t, 'violins_pizz', walk[i % 8], .3, .28 if i % 2 else .34, -.25)
    if i % 2 == 0: n(t, 'contrabass_pizz', ['F2', 'D2', 'Bb1', 'C2'][(i // 4) % 4], .5, .4, -.05)
    if t > sh(5)[0]: sc.append((t, 'shaker', 'down' if i % 2 == 0 else 'up', None, .12 if i % 2 else .17, .35, 1))
    t += B / 2; i += 1
# 23.95–26.3: everything stops but a low held root (silence 1); "cancel" lands on one low piano note
n(23.95, 'cellos', 'D2', 2.5, .2); n(24.87, 'piano', 'D2', 2.2, .42, -.05); n(24.87, 'piano', 'A2', 2.0, .25, -.05)
# 26.3–34.3: piano returns, the vibraphone answers each paid role
bar(26.3, 'Bb', BAR, .28); bar(26.3 + BAR, 'Gm', BAR, .28); bar(30.9, 'C', 1.8, .28); bar(32.7, 'Dm', 1.8, .3)
for e in ev('pop'): [n(e['t'] + j * .09, 'vibraphone', p, 1.0, .26, .2) for j, p in enumerate(['F4', 'A4', 'C5'])]
# 34.55: the lid — a rising glockenspiel run, the full chord as it clears
for j, p in enumerate(['C5', 'D5', 'F5', 'G5', 'A5', 'C6', 'D6', 'F6']): n(T['LID0'] + .05 + j * .1, 'glockenspiel', p, 1.0, .14 + .01 * j, .3)
bar(T['LID1'] - .2, 'F', 2.8, .36)
# 39–59: a fuller groove, one chord per rule, vibraphone per interest tile, glockenspiel per code digit
for j, c in enumerate(['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'Gm']): bar(39.0 + j * BAR, c, BAR + .3, .26)
for e in ev('tile'): n(e['t'], 'vibraphone', ['C5', 'D5', 'F5', 'A5'][int((e['t'] - 39) // .8) % 4], 1.4, .3, .2)
t = 43.8; i = 0
while t < 58.9:
    n(t, 'violins_pizz', ['C5', 'A4', 'F4', 'A4'][i % 4], .25, .18, -.3)
    if i % 2 == 0: n(t, 'contrabass_pizz', ['Bb1', 'C2', 'A1', 'D2'][int((t - 39) // BAR) % 4], .5, .34, -.05)
    t += B / 2; i += 1
for e in ev('beep'): bar(e['t'], 'F', 2.0, .28, 'vibraphone')
for e in ev('start'): n(e['t'], 'glockenspiel', 'F6', 1.4, .2, .3)
# 59.2: a short rest (silence 2), then the final chord as the camera rises; the last bar unresolved, ringing under COMMENT
bar(59.5, 'Bbmaj', 4.5, .34); n(59.5, 'cellos', 'Bb1', 4.5, .2)
bar(64.0, 'F', 4.4, .32); n(64.0, 'cellos', 'F2', 4.0, .18)
for j, p in enumerate(['C5', 'F5', 'G5']): n(64.0 + .2 + j * .25, 'vibraphone', p, 2.4, .24, .2)
# one vibraphone note per landing character of the floor type
for e in ev('char'):
    if e['p'].startswith('tile') or e['p'] == 'code': continue
    n(e['t'], 'vibraphone', ['C5', 'A4', 'G4', 'F4', 'D5', 'C5'][e['i'] % 6], .9, .2 if e['big'] else .13, .2)
    if e['acc']: n(e['t'], 'glockenspiel', 'C6', 1.0, .14, .25)
for e in ev('char'):
    if e['p'] == 'code' and e['i'] % 2 == 0: n(e['t'], 'glockenspiel', ['F5', 'A5', 'C6', 'F6'][(e['i'] // 2) % 4], 1.0, .2, .3)
mus = S.render(sc, dur=DUR + 3)
mus = S.room(mus, size=.45, mix=.2)
mus = mus[:N] if len(mus) >= N else np.pad(mus, ((0, N - len(mus)), (0, 0)))
for e in ev('silence'):   # the two rests: pull the score down (the held root stays faintly)
    a, b = int(e['t'] * SR), int((e['t'] + e['d']) * SR); r = int(.12 * SR)
    g = np.ones(N, np.float32); g[a:b] = .0; g[a - r:a] = np.linspace(1, 0, r); g[b:b + r] = np.linspace(0, 1, r)
    held = mus.copy(); mus = mus * g[:, None]
    if e['t'] < 30: mus[a:b] += held[a:b] * .55   # silence 1 keeps the held root and the low "cancel" note

# ---------------- foley ----------------
fx = np.zeros((N, 2), np.float32)
def put(x, t, g=1., pan=0.): add(fx, np.asarray(x, np.float32), t, g, pan)
def nz(x): m = np.abs(x).max(); return x / m if m > 0 else x
def bed(t0, t1, x, g, fade=.5):
    a, b = int(t0 * SR), min(N, int(t1 * SR)); L = b - a
    if L <= 0: return
    y = x[:L]; e = np.minimum(1, np.minimum(np.arange(L) / (fade * SR), (L - np.arange(L)) / (fade * SR)))
    fx[a:b, 0] += (y * e * g).astype(np.float32); fx[a:b, 1] += (np.roll(y, 911)[:L] * e * g).astype(np.float32)
street = nz(lp(brown(DUR + 1), 320)) + .2 * nz(bp(noise(DUR + 1), 400, 900))
room = nz(lp(brown(DUR + 1), 700)) * .6
bed(0, sh(9)[0] + .4, street, .04); bed(sh(9)[0], sh(11)[0] + .4, room, .035); bed(sh(11)[0], DUR, street, .04)
def clink():
    d = .7; tt = t_(d); return nz(sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt / dd) for f, dd in [(2850, .12), (4100, .08), (5300, .05)]))
for e in ev('clink'): put(clink(), e['t'], .05, .2)
for e in ev('whoosh') + ev('move') + ev('rise'): put(whoosh(.7, .7), e['t'], .035, 0)
for e in ev('steps'):
    t = e['t']
    while t < e['t'] + e['d']: put(thump(.12, 180) * .7, t, .012, (hash_ := ((t * 7) % 1)) - .5); t += .42
for e in ev('racket_down'): put(clack(.8, 1), e['t'] + .05, .06, .1)
for e in ev('pop'): put(click(1.1, .7), e['t'], .03, .2)
for e in ev('lid_open'): s = nz(bp(noise(.9), 600, 4500)) * np.sin(np.pi * t_(.9) / .9); put(s, e['t'], .035, -.2)
for e in ev('lid_clear'): put(thump(.5, 90), e['t'], .04, -.3)
for e in ev('tile'): put(click(1.4, .5), e['t'], .02, .2)
def beep(f=1760, d=.16): tt = t_(d); return np.sin(2 * np.pi * f * tt) * np.minimum(1, (d - tt) / .02)
for e in ev('beep'): put(beep(), e['t'], .035, .3); put(beep(2350, .2), e['t'] + .18, .035, .3)
for e in ev('pulse'): s = np.sin(2 * np.pi * 330 * t_(.5)) * np.exp(-t_(.5) / .15); put(s, e['t'], .03, 0)

# ---------------- mix + loudness (about −16 LUFS here; the master brings it to −14) ----------------
m = act[:N] > 0
vr = 20 * np.log10(np.sqrt(np.mean((vo[m] * .9) ** 2)) + 1e-9); mr0 = 20 * np.log10(np.sqrt(np.mean((mus[m] * music_gain[m, None]) ** 2)) + 1e-9)
MG = 10 ** ((vr - 16.5 - mr0) / 20)
music = mus * music_gain[:, None] * MG + fx * (1 - .45 * duck[:, None])
mix = np.stack([vo, vo], 1) * .9 + music
fade = int(.6 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
def measure(x):
    tmp = os.path.join(P, '.measure.wav'); sf.write(tmp, x.astype(np.float32), SR)
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', tmp, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    os.remove(tmp)
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', out)[-1])
raw = mix.copy(); ceil = -2.4
for _ in range(6):
    I, tp = measure(raw); mix = limit(raw * 10 ** ((-16 - I) / 20), 10 ** (ceil / 20)); I, tp = measure(mix)
    if tp <= -1.6: break
    ceil -= .5
mix = mix[:N].astype(np.float32)
sf.write(os.path.join(P, OUT), mix, SR)
mr = 20 * np.log10(np.sqrt(np.mean((mus[m] * music_gain[m, None] * MG) ** 2)) + 1e-9)
print(f'{OUT} {len(mix) / SR:.2f}s  integrated {I:.1f} LUFS  true peak {tp:.1f} dBFS  music under voice {vr - mr:.1f} dB')
print('\n'.join(S.credits(sorted({e[1] for e in sc}))))
