"""Renders MANDALA's sound effects to game/assets/audio/sfx/*.ogg."""
import os, subprocess
import numpy as np
from synth import *

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'game', 'assets', 'audio', 'sfx')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(99)


def save(name, x, stereo=False):
    wav = f'/tmp/sfx_{name}.wav'
    write_wav(wav, x if stereo else mono_fx(x))
    out = os.path.join(OUT, f'{name}.ogg')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libopus', '-b:a', '64k', out], check=True)


def P(*xs):
    n = max(len(x) for x in xs); out = np.zeros(n)
    for x in xs:
        out[:len(x)] += x
    return out


def mix(length, items):
    out = np.zeros(int(length * SR))
    for x, at, g in items:
        i = int(at * SR)
        if i >= len(out):
            continue
        x = x[: len(out) - i]
        out[i:i + len(x)] += x * g
    return out


def rev(x, wet=0.2, size=1.0, seed=1):
    r = np.random.default_rng(seed)
    m = int(size * SR)
    ir = r.standard_normal(m) * np.exp(-np.arange(m) / (size / 6.9 * SR)); ir = lowpass(ir, 4000)
    ir /= np.sqrt(np.sum(ir ** 2))
    w = np.pad(signal.fftconvolve(x, ir), (0, 1))[: len(x) + m]
    y = np.pad(x, (0, m)) * (1 - wet * 0.5) + w * wet
    return y


def clang(seed, dur=0.35):
    r = np.random.default_rng(seed); n = int(dur * SR); t = t_arr(n)
    x = np.zeros(n)
    for _ in range(6):
        f = r.uniform(1800, 7000); d = r.uniform(0.04, 0.18)
        x += np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * env_exp(n, d) * r.uniform(0.3, 1)
    x += highpass(noise(n, r), 2500) * env_exp(n, 0.008) * 1.5
    return x


def thud(seed, dur=0.25):
    r = np.random.default_rng(seed); n = int(dur * SR)
    x = lowpass(noise(n, r), 600) * env_exp(n, 0.03) * 2 + np.sin(2 * np.pi * r.uniform(90, 140) * t_arr(n)) * env_exp(n, 0.05)
    return x


def whoosh(dur=0.5, lo=600, hi=3000, seed=0):
    r = np.random.default_rng(seed); n = int(dur * SR)
    x = bandpass(noise(n, r), lo, hi)
    e = np.sin(np.linspace(0, np.pi, n)) ** 2
    return x * e


def crowd(dur=1.6, vowel=(700, 1150, 2600), f0=(110, 170), voices=26, seed=0, rise=0.15, pitch_up=0.0):
    r = np.random.default_rng(seed); n = int(dur * SR); t = t_arr(n)
    out = np.zeros(n)
    for v in range(voices):
        f = r.uniform(*f0)
        start = r.uniform(0, 0.15)
        fc = f * (1 + pitch_up * np.minimum(1, t / dur) + 0.02 * np.sin(2 * np.pi * r.uniform(3, 6) * t))
        ph = 2 * np.pi * np.cumsum(fc) / SR
        src = sum(np.sin(k * ph) / k for k in range(1, 30))  # buzzy glottal source
        e = np.clip((t - start) / rise, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
        out += src * e * r.uniform(0.5, 1)
    y = sum(bandpass(out, fm * 0.85, fm * 1.15) * g for fm, g in zip(vowel, (1.0, 0.6, 0.25)))
    y += bandpass(noise(n, r), 800, 3500) * 0.02 * voices * np.clip(t / rise, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
    return y


# ---------------------------------------------------------------- UI
save('ui_click', P(wood_bar(1900, 0.09, 1.0), wood_bar(950, 0.09, 0.3)))
save('ui_hover', wood_bar(2600, 0.05, 1.0))
save('ui_open', rev(P(whoosh(0.28, 900, 4000, 1) * 0.6, metallophone(1760, 0.6, 0.25, bright=0.6, decay=0.25)), 0.25, 0.8))
save('ui_close', whoosh(0.2, 600, 2500, 2))
save('ui_error', mix(0.4, [(wood_bar(320, 0.2, 1), 0, 1), (wood_bar(280, 0.2, 1), 0.12, 1)]))
save('coin', rev(mix(0.7, [(metallophone(2637, 0.5, 1, 1.4, 0, 0.12), 0, 1), (metallophone(3322, 0.5, 1, 1.4, 0, 0.1), 0.07, 0.8), (metallophone(2960, 0.5, 1, 1.4, 0, 0.1), 0.16, 0.6)]), 0.2, 0.6))
save('build', rev(mix(1.0, [(P(thud(1, 0.2), clang(1, 0.15) * 0.25), 0, 1), (P(thud(2, 0.2), clang(2, 0.15) * 0.25), 0.28, 0.9), (P(thud(3, 0.2), clang(3, 0.15) * 0.25), 0.56, 1)]), 0.2, 0.7))
save('recruit', rev(mix(1.4, [(membrane(150, 85, 0.7, 1, 0.22, 0.2), 0, 1), (membrane(150, 85, 0.7, 1, 0.22, 0.2), 0.2, 0.8), (horn(196, 0.9, 0.8), 0.35, 0.7)]), 0.25, 1.2))
save('gong', rev(gong(66, 5.0, 1.0), 0.3, 2.0))
save('war_horn', rev(mix(2.6, [(horn(146.8, 1.0, 1), 0, 1), (horn(220, 1.4, 1), 0.9, 1)]), 0.3, 2.0))
save('select', mix(0.35, [(membrane(200, 140, 0.3, 1, 0.08, 0.3), 0, 1), (highpass(noise(int(0.2 * SR)), 4000) * env_exp(int(0.2 * SR), 0.03) * 0.5, 0.02, 1)]))
save('march', mix(0.9, [(thud(10 + i, 0.15), i * 0.22, 0.8 - i * 0.1) for i in range(4)]))
save('notify', rev(mix(1.0, [(metallophone(1318, 1.0, 1, 0.8, 2, 0.4), 0, 1), (metallophone(1760, 1.0, 1, 0.8, 2, 0.4), 0.12, 0.8)]), 0.3, 1.2))
save('page', mix(0.4, [(bandpass(noise(int(0.35 * SR)), 1500, 7000) * np.sin(np.linspace(0, np.pi, int(0.35 * SR))) ** 2 * (0.6 + 0.4 * (rng.random(int(0.35 * SR)) > 0.97)), 0, 1)]))

# ---------------------------------------------------------------- battle
for i in range(4):
    save(f'clash{i}', rev(P(clang(20 + i, 0.4), thud(30 + i, 0.2) * 0.4), 0.15, 0.6, seed=i))
for i in range(3):
    save(f'hit{i}', thud(40 + i, 0.3))
# continuous melee loop (4 s), seamless
n = int(4 * SR); loop = np.zeros(n + SR)
r = np.random.default_rng(5)
for k in range(60):
    at = r.uniform(0, 4); x = clang(100 + k, 0.35) * r.uniform(0.2, 0.7) if r.random() < 0.6 else thud(200 + k, 0.25) * r.uniform(0.4, 0.9)
    i = int(at * SR); loop[i:i + len(x)] += x[: len(loop) - i]
loop += lowpass(noise(len(loop), r), 400) * 0.25
loop += crowd(5.0, (650, 1100, 2500), (110, 200), 18, 3, 0.4)[: len(loop)] * 0.015
loop[:SR] += loop[n:n + SR]; loop = loop[:n]
save('melee_loop', loop)
# arrows
vol = np.zeros(int(1.2 * SR))
for k in range(24):
    x = whoosh(r.uniform(0.25, 0.5), r.uniform(700, 1500), r.uniform(2500, 5000), k)
    i = int(r.uniform(0, 0.5) * SR); vol[i:i + len(x)] += x * r.uniform(0.4, 1)
save('arrows', vol)
hits = np.zeros(int(0.8 * SR))
for k in range(30):
    x = (wood_bar(r.uniform(900, 2200), 0.05, 1) if r.random() < 0.5 else thud(300 + k, 0.1) * 0.5)
    i = int(r.uniform(0, 0.6) * SR); hits[i:i + len(x)] += x[: len(hits) - i] * r.uniform(0.3, 1)
save('arrow_hits', hits)
g = np.zeros(int(1.6 * SR))
for k in range(16):
    m = int(0.25 * SR)
    shot = highpass(noise(m, r), 800) * env_exp(m, 0.012) * 1.2 + lowpass(noise(m, r), 300) * env_exp(m, 0.05) * 1.5
    i = int(r.uniform(0, 0.45) * SR); g[i:i + m] += shot * r.uniform(0.5, 1)
save('guns', rev(g, 0.35, 1.4))
m = int(2.6 * SR); t = t_arr(m)
boom = np.sin(2 * np.pi * np.cumsum(35 + 45 * np.exp(-t / 0.08)) / SR) * env_exp(m, 0.5) * 1.5 + lowpass(noise(m, r), 900) * env_exp(m, 0.25) * 1.2 + highpass(noise(m, r), 2000) * env_exp(m, 0.01)
save('cannon', rev(boom, 0.35, 2.5))
m = int(1.6 * SR); t = t_arr(m)
wh = np.sin(2 * np.pi * np.cumsum(1700 - 900 * t / 1.6) / SR) * np.clip(t / 0.1, 0, 1) * np.clip((1.2 - t) / 0.2, 0, 1) * 0.5 + bandpass(noise(m, r), 1500, 5000) * 0.3 * np.clip((1.2 - t) / 0.2, 0, 1)
for k in range(8):
    i = int((1.15 + r.uniform(0, 0.35)) * SR); burst = highpass(noise(int(0.08 * SR), r), 1000) * env_exp(int(0.08 * SR), 0.015)
    wh[i:i + len(burst)] += burst[: m - i] * 0.8
save('rocket', wh)
# hooves loop (1.2 s)
n = int(1.2 * SR); hv = np.zeros(n + SR)
for k in range(30):
    base = r.uniform(0, 1.2)
    for j, off in enumerate([0, 0.09, 0.18]):
        x = membrane(r.uniform(140, 220), 90, 0.18, r.uniform(0.4, 1), 0.04, 0.6, (300, 2500))
        i = int((base + off) * SR); hv[i:i + len(x)] += x
hv[:SR] += hv[n:n + SR]; hv = hv[:n] + lowpass(noise(n, r), 200) * 0.3
save('hooves_loop', hv)
save('charge', rev(crowd(1.8, (650, 1050, 2500), (120, 190), 30, 7, 0.12, pitch_up=0.15), 0.25, 1.2))
save('warcry', rev(crowd(1.4, (500, 900, 2400), (100, 160), 26, 8, 0.1, pitch_up=0.05), 0.25, 1.2))
save('rout', rev(crowd(1.5, (800, 1400, 2800), (180, 280), 16, 9, 0.08, pitch_up=-0.2), 0.2, 1.0))
m = int(1.4 * SR); t = t_arr(m)
fc = 420 + 320 * np.sin(np.pi * np.clip(t / 1.0, 0, 1)) ** 0.7
ph = 2 * np.pi * np.cumsum(fc) / SR
tr = sum(np.sin(k * ph + 0.8 * np.sin(ph * 0.5)) / k for k in range(1, 18))
tr = bandpass(tr, 500, 3500) * np.clip(t / 0.05, 0, 1) * np.clip((1.3 - t) / 0.3, 0, 1)
save('elephant', rev(P(tr, bandpass(noise(m, r), 800, 3000) * 0.15 * np.clip((1.3 - t) / 0.3, 0, 1)), 0.3, 1.4))
# battle ambience loop (8 s): distant rumble and murmur
n = int(8 * SR)
amb = lowpass(noise(n + SR, r), 250) * 0.5 + crowd(9.0, (600, 1000, 2400), (100, 220), 40, 11, 1.0)[: n + SR] * 0.01
for k in range(25):
    x = clang(500 + k, 0.3) * 0.12; i = int(r.uniform(0, 8) * SR); amb[i:i + len(x)] += x[: len(amb) - i]
amb = lowpass(amb, 3000)
amb[:SR] += amb[n:n + SR]; amb = amb[:n]
save('ambience', amb)
save('drums_start', rev(mix(3.0, [(taiko(1.0, True), 0, 1), (taiko(0.8, True), 0.45, 1), (taiko(0.9, True), 0.9, 1)] + [(taiko(0.3 + 0.05 * k, False), 1.2 + k * 0.08, 1) for k in range(12)] + [(gong(55, 3, 1), 2.2, 0.8)]), 0.3, 1.8))
save('horn_signal', rev(horn(196, 1.2, 1.0), 0.3, 1.5))
print('sfx files:', len(os.listdir(OUT)), 'total KB', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024)
