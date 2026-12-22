"""Composes MANDALA's music tracks. Run: python3 compose.py [track ...]"""
import os, sys, subprocess
import numpy as np
from synth import *

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'game', 'assets', 'audio', 'music')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)


def save(name, st):
    wav = f'/tmp/{name}.wav'
    write_wav(wav, st)
    out = os.path.join(OUT, f'{name}.ogg')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libopus', '-b:a', '80k', out], check=True)
    print(name, f'{st.shape[1] / SR:.1f}s', f'{os.path.getsize(out) / 1024:.0f} KB')


# ------------------------------------------------------------------ gamelan
def gamelan(name, scale, base, bpm, cycles, balungan, suling_on=True, light=False, seed=1):
    r = np.random.default_rng(seed)
    beat = 60 / bpm
    total = cycles * 16 * beat
    T = Track(total, tail=7)
    K = len(scale)
    for c in range(cycles):
        pat = balungan[c % len(balungan)]
        t0 = c * 16 * beat
        dyn = 0.55 if c in (0, cycles - 1) else 0.8 if c in (1, cycles - 2) else 1.0
        for b, deg in enumerate(pat):
            t = t0 + (b + 1) * beat
            f = note(scale, base, deg)
            # saron + demung
            T.add(metallophone(f, 2.2, 0.55 * dyn, bright=0.9, decay=1.3), t, 0.55, pan=-0.25)
            if not light:
                T.add(metallophone(f / 2, 3.0, 0.5 * dyn, bright=0.6, decay=2.0), t, 0.5, pan=0.15)
            # peking (doubles at 2x)
            prev = note(scale, base, pat[b - 1]) if b else f
            T.add(metallophone(f * 2, 1.2, 0.25 * dyn, bright=1.1, decay=0.6), t - beat / 2, 0.35, pan=0.45)
            T.add(metallophone(f * 2, 1.2, 0.25 * dyn, bright=1.1, decay=0.6), t, 0.35, pan=0.45)
            # bonang / gambang: 4 notes per beat around the core tone
            sub = beat / 4
            nb = pat[(b + 1) % 16]
            figure = [deg, deg + 1, nb, deg] if b % 2 == 0 else [deg + 2, deg + 1, deg, nb]
            for k, dd in enumerate(figure):
                ff = note(scale, base, dd)
                if light:
                    T.add(wood_bar(ff, 0.7, 0.32 * dyn), t + k * sub, 0.5, pan=0.3)
                else:
                    T.add(metallophone(ff, 1.3, 0.22 * dyn, bright=1.2, decay=0.7, ombak=6), t + k * sub, 0.45, pan=0.3)
            # gender: soft lower arpeggio
            for k in range(2):
                gg = note(scale, base / 2, deg + (2 if k else 0) + r.integers(-1, 2))
                T.add(metallophone(gg, 2.5, 0.16 * dyn, bright=0.5, decay=1.6, ombak=3), t + k * beat / 2, 0.5, pan=-0.45)
            # colotomic: kenong (every 4), kempul (6,10,14), kethuk (odd)
            bb = b + 1
            if bb % 4 == 0 and bb != 16:
                T.add(small_gong(f / 2, 3.5, 0.5 * dyn), t, 0.55, pan=0.1)
            if bb in (6, 10, 14):
                T.add(small_gong(f / 4 * 1.0, 4.0, 0.45 * dyn), t, 0.5, pan=-0.1)
            if bb % 2 == 1:
                T.add(small_gong(base * 0.75, 0.8, 0.18 * dyn), t + beat / 2, 0.35, pan=0.0)
            # kendang
            if dyn > 0.6:
                if bb % 4 == 1:
                    T.add(kendang('dhe', 0.55), t, 0.55, pan=0.05)
                if bb % 2 == 0:
                    T.add(kendang('dung', 0.45), t + beat * 0.5, 0.45)
                if r.random() < 0.35:
                    T.add(kendang('tak', 0.4), t + beat * 0.75, 0.4, pan=-0.1)
        # gong ageng at the end of each cycle
        T.add(gong(58 if not light else 66, 8.0, 0.95), t0 + 16 * beat, 0.6)
        T.add(kendang('dhe', 0.7), t0 + 16 * beat - beat * 0.5, 0.5)
        # suling phrase floating over the second half of the cycle
        if suling_on and c not in (0,):
            st = t0 + (5 + r.integers(0, 3)) * beat
            degs = [pat[7] + K, pat[8] + K, pat[9] + K, pat[11] + K, pat[15] + K]
            fr, du = [], []
            for i, d in enumerate(degs):
                fr.append(note(scale, base, int(d) + int(r.integers(-1, 2)) * (i % 2)))
                du.append(beat * float(r.choice([0.75, 1.0, 1.5, 2.0])))
                if r.random() < 0.3:
                    fr.append(0); du.append(beat * 0.5)
            fr.append(note(scale, base, pat[15] + K)); du.append(beat * 2.5)
            T.add(flute(fr, du, vel=0.35, vib=5.0, vib_depth=0.01), st, 0.6, pan=0.15)
    T.reverb(0.28, 2.6)
    save(name, T.render_loop())


def menu():
    # pelog bem degrees (0..6); low tones use negative indices
    A = [1, 0, 1, -2, 1, 0, 1, 2, 4, 2, 1, 0, 2, 1, 0, -2]
    B = [4, 5, 4, 2, 4, 5, 4, 2, 5, 4, 2, 1, 2, 1, 0, -2]
    C = [-2, 0, 1, 2, 1, 0, -2, -3, -2, 0, 1, 4, 2, 1, 0, -2]
    gamelan('menu', PELOG, 290, 64, 8, [A, B, A, C], suling_on=True, seed=3)


def nusantara():
    A = [2, 1, 2, 0, 2, 1, 2, 3, 4, 3, 2, 1, 3, 2, 1, 0]
    B = [1, 0, 1, 3, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2, 1]
    gamelan('nusantara', SLENDRO, 262, 78, 8, [A, B, A, B], suling_on=True, light=True, seed=5)


# ------------------------------------------------------------------ Thai / Burmese / Khmer
def tenggara():
    beat = 60 / 92; bars = 40; total = bars * 4 * beat
    T = Track(total, tail=5)
    base = 262
    mel = [0, 2, 4, 2, 3, 4, 5, 4, 2, 1, 0, 1, 2, 4, 3, 2,
           4, 5, 7, 5, 4, 2, 4, 5, 4, 2, 1, 2, 0, 1, 2, 0]
    for bar in range(bars):
        t0 = bar * 4 * beat
        dyn = 0.6 if bar < 4 or bar >= bars - 2 else 1.0
        for k in range(8):
            d = mel[(bar * 8 + k) % len(mel)] + (7 if bar % 8 >= 4 else 0) * 0
            f = note(THAI, base, d)
            T.add(wood_bar(f * 2, 0.6, 0.35 * dyn), t0 + k * beat / 2, 0.5, pan=0.35)  # ranat ek
            T.add(wood_bar(f * 4, 0.4, 0.15 * dyn), t0 + k * beat / 2 + beat / 4, 0.4, pan=0.5)
        for k in range(4):  # khong wong: skeletal melody
            d = mel[(bar * 8 + 2 * k) % len(mel)]
            T.add(metallophone(note(THAI, base, d), 1.6, 0.3 * dyn, bright=0.8, decay=0.9, ombak=1.5), t0 + k * beat, 0.5, pan=-0.3)
            T.add(ching(0.35 if k % 2 == 0 else 0.15), t0 + k * beat, 0.35, pan=0.6)
        # taphon drum
        for pos, kind in [(0, 'dhe'), (1.5, 'tak'), (2, 'dung'), (3, 'tak'), (3.5, 'tak')]:
            if dyn > 0.7:
                T.add(kendang(kind, 0.5), t0 + pos * beat, 0.45, pan=-0.1)
        if bar % 8 == 7:
            T.add(small_gong(base / 2, 3.0, 0.5), t0 + 4 * beat, 0.6)
        # pi (reed) phrase every 4 bars
        if bar % 4 == 0 and 4 <= bar < bars - 4:
            seq = [mel[(bar * 8 + j * 3) % len(mel)] + 7 for j in range(6)]
            fr = [note(THAI, base, d) for d in seq]
            du = [beat * x for x in [1.5, 0.5, 1, 1, 2, 2]]
            T.add(flute(fr, du, vel=0.28, tone='reed', vib=6.0, vib_depth=0.012), t0, 0.5, pan=-0.15)
    T.reverb(0.22, 2.0)
    save('tenggara', T.render_loop())


# ------------------------------------------------------------------ East Asia
def timur():
    beat = 60 / 70; bars = 32; total = bars * 4 * beat
    T = Track(total, tail=6)
    base = 293.7
    r = np.random.default_rng(21)
    chords = [[0, 2, 4], [3, 0, 2], [4, 1, 3], [0, 2, 4], [2, 4, 1], [3, 0, 2], [4, 1, 3], [0, 4, 2]]
    for bar in range(bars):
        t0 = bar * 4 * beat
        ch = chords[bar % len(chords)]
        dyn = 0.6 if bar < 2 or bar >= bars - 2 else 1.0
        # guzheng arpeggio (8ths), occasional bends
        for k in range(8):
            d = ch[k % 3] + (5 if k >= 4 else 0)
            f = note(PENTA, base / 2, d)
            bend = (0.15, 0.2, 2) if (k == 7 and r.random() < 0.4) else None
            T.add(pluck(f, 2.5, 0.5 * dyn, bright=0.55, decay=0.997, bend=bend), t0 + k * beat / 2, 0.45, pan=-0.3 + 0.08 * k)
        # low bass string
        T.add(pluck(note(PENTA, base / 4, ch[0]), 3.5, 0.6 * dyn, bright=0.3, decay=0.998), t0, 0.5, pan=0.0)
        # woodblock / frame drum
        if 4 <= bar < bars - 2:
            for k in range(4):
                T.add(wood_bar(1400, 0.15, 0.25), t0 + k * beat, 0.3, pan=0.5)
            T.add(membrane(120, 80, 0.8, 0.6, 0.3, 0.2), t0, 0.45)
            if bar % 2:
                T.add(membrane(120, 80, 0.8, 0.45, 0.3, 0.2), t0 + 2.5 * beat, 0.35)
        if bar % 8 == 0:
            T.add(gong(90, 6.0, 0.5), t0, 0.4)
        # dizi melody in bars 8..28
        if bar in (8, 12, 16, 20, 24):
            degs = [ch[2] + 10, ch[1] + 10, ch[0] + 10, ch[2] + 5, ch[1] + 10, ch[0] + 10]
            fr = [note(PENTA, base, d - 5) for d in degs]
            du = [beat * x for x in [2, 1, 1, 3, 1, 8]]
            T.add(flute(fr, du, vel=0.32, vib=5.5, vib_depth=0.014, breath=0.04), t0, 0.55, pan=0.2)
        T.add(pad([note(PENTA, base / 4, ch[0]), note(PENTA, base / 4, ch[0]) * 1.5], 4 * beat + 1, 0.08), t0, 0.5)
    T.reverb(0.3, 3.0)
    save('timur', T.render_loop())


# ------------------------------------------------------------------ South & Central Asia
def selatan():
    sa = 220.0
    T = Track(108, tail=6)
    T.add(drone(sa, 112, 0.22), 0, 0.5, pan=-0.2)
    T.add(drone(sa, 112, 0.18), 0.47, 0.4, pan=0.25)
    r = np.random.default_rng(31)
    # alap (free, slow) for 0..28s
    t = 2.0
    alap = [0, 1, 2, 1, 0, -1, 0, 2, 3, 4, 3, 2, 1, 2, 4, 5, 4, 6, 7, 6, 4, 2, 0]
    for i, d in enumerate(alap):
        f = note(YAMAN, sa, d)
        bend = (0.25, 0.35, int(r.choice([-1, 1, 2]))) if r.random() < 0.35 else None
        T.add(pluck(f, 3.0, 0.7, bright=0.8, decay=0.9985, buzz=0.5, bend=bend), t, 0.6, pan=0.1)
        t += float(r.choice([0.8, 1.1, 1.6]))
        if t > 28:
            break
    # gat with tabla, teental 16 beats at 92 bpm
    beat = 60 / 92
    t0 = 30.0
    theka = [('ge', 'na'), ('tin', None), ('tin', None), ('ge', 'na'), ('ge', 'na'), ('tin', None), ('tin', None), ('ge', 'na'),
             ('na', None), ('tin', None), ('tin', None), ('na', None), ('ge', 'na'), ('tin', None), ('tin', None), ('ge', 'na')]
    gat = [0, 2, 4, 3, 4, 6, 7, 6, 4, 3, 2, 4, 3, 2, 1, 0]
    cyc = 0
    while t0 + 16 * beat < 106:
        for b in range(16):
            tt = t0 + b * beat
            for kind in theka[b]:
                if kind:
                    T.add(tabla(kind, 0.8), tt, 0.5, pan=-0.15)
            if b % 2 == 1:
                T.add(tabla('ka', 0.4), tt + beat / 2, 0.3, pan=-0.15)
            d = gat[b] + (7 if cyc % 2 else 0)
            T.add(pluck(note(YAMAN, sa, d), 1.6, 0.6, bright=0.85, decay=0.997, buzz=0.5), tt, 0.5, pan=0.15)
            if b % 4 == 3:
                T.add(pluck(note(YAMAN, sa, d + 1), 1.0, 0.45, bright=0.85, decay=0.996, buzz=0.5), tt + beat / 2, 0.4, pan=0.15)
        t0 += 16 * beat; cyc += 1
    T.reverb(0.25, 2.2)
    save('selatan', T.render_loop())


def stepa():
    T = Track(100, tail=6)
    base = 196.0
    T.add(throat_drone(98.0, 104, 0.35), 0, 0.5)
    r = np.random.default_rng(41)
    # morin khuur phrases
    t = 3.0
    phrases = [[0, 1, 2, 4, 3, 2], [2, 3, 4, 5, 4, 2, 1], [4, 5, 7, 5, 4, 2, 0], [0, 2, 1, 0, -1, 0]]
    k = 0
    while t < 92:
        ph = phrases[k % len(phrases)]
        fr = [note(MONGOL, base, d) for d in ph]
        du = [float(r.choice([0.8, 1.2, 1.6, 2.4])) for _ in ph]
        du[-1] = 3.5
        T.add(bowed(fr, du, vel=0.32, vib=5.0, depth=0.018), t, 0.6, pan=0.1)
        t += sum(du) + 1.5; k += 1
    # hoofbeats from 35 s: gallop "ta-ta-DUM"
    beat = 60 / 110
    t = 35.0
    while t < 97:
        T.add(membrane(130, 100, 0.3, 0.35, 0.08, 0.4), t, 0.35, pan=-0.2)
        T.add(membrane(130, 100, 0.3, 0.4, 0.08, 0.4), t + beat * 0.33, 0.35, pan=-0.2)
        T.add(membrane(90, 60, 0.6, 0.6, 0.2, 0.3), t + beat * 0.66, 0.45, pan=-0.2)
        if int((t - 35) / beat) % 8 == 0:
            T.add(gong(110, 4.0, 0.25), t, 0.3)
        t += beat * 2
    T.reverb(0.3, 3.2)
    save('stepa', T.render_loop())


# ------------------------------------------------------------------ battle
def battle():
    bpm = 104; beat = 60 / bpm; bars = 40
    T = Track(bars * 4 * beat, tail=5)
    D = 146.8
    ost = [0, 0, 1, 0, 2, 0, 3, 1]  # pentatonic degrees
    r = np.random.default_rng(51)
    for bar in range(bars):
        t0 = bar * 4 * beat
        sect = bar // 8  # 0..4
        intens = [0.6, 0.8, 1.0, 1.0, 0.75][sect]
        # big taiko on 1 and 3, small on 8ths
        T.add(taiko(0.9 * intens, True), t0, 0.7, pan=-0.1)
        T.add(taiko(0.75 * intens, True), t0 + 2 * beat, 0.6, pan=0.1)
        for k in range(8):
            if sect >= 1 and (k % 2 == 1 or r.random() < 0.3):
                T.add(taiko(0.45 * intens, False), t0 + k * beat / 2, 0.45, pan=0.3 if k % 2 else -0.3)
        if bar % 4 == 3:
            for k in range(4):
                T.add(taiko(0.4 + 0.12 * k, False), t0 + 3 * beat + k * beat / 4, 0.5, pan=0.0)
        # low string ostinato
        for k in range(8):
            f = note(PENTA, D / 2, ost[k] + (2 if bar % 4 == 2 else 0))
            T.add(pluck(f, 1.0, 0.55 * intens, bright=0.45, decay=0.993), t0 + k * beat / 2, 0.55, pan=-0.2)
        # bronze pattern
        if sect in (2, 3):
            for k in range(16):
                d = [4, 3, 2, 3, 4, 5, 4, 2][k % 8] + (0 if bar % 2 == 0 else 1)
                T.add(metallophone(note(PENTA, D * 2, d), 0.8, 0.12, bright=1.0, decay=0.35), t0 + k * beat / 4, 0.35, pan=0.45)
        # horns
        if bar % 2 == 0:
            T.add(horn(D / 2, 1.2 * beat, 0.5 * intens), t0, 0.5, pan=0.15)
            T.add(horn(D / 2 * 1.5, 1.2 * beat, 0.35 * intens), t0, 0.45, pan=-0.15)
        if sect == 3 and bar % 4 == 0:
            mel = [(4, 1.5), (5, 0.5), (4, 1), (2, 1), (3, 2), (2, 1), (0, 1)]
            tt = t0
            for d, ln in mel:
                T.add(horn(note(PENTA, D, d), ln * beat + 0.1, 0.45, scoop=True), tt, 0.5, pan=0.05)
                tt += ln * beat
        if bar % 8 == 0:
            T.add(gong(55, 6.0, 0.9), t0, 0.7)
            T.add(cymbal(0.4, 2.5), t0, 0.35, pan=0.3)
        T.add(pad([D / 2, D / 2 * 1.5, D], 4 * beat + 0.8, 0.1 * intens, cutoff=900), t0, 0.5)
    T.reverb(0.2, 2.0)
    save('battle', T.render_loop())


# ------------------------------------------------------------------ stingers
def stingers():
    D = 293.7
    T = Track(6, tail=3)
    T.add(gong(62, 8, 0.9), 0, 0.7)
    for i, d in enumerate([0, 2, 3, 4, 7]):
        T.add(horn(note(PENTA, D, d), 0.9 if i < 4 else 2.4, 0.5), 0.3 + i * 0.32, 0.6)
        T.add(metallophone(note(PENTA, D * 2, d), 2.0, 0.4, bright=1.2), 0.3 + i * 0.32, 0.4, pan=0.3)
    T.add(taiko(0.9), 0, 0.6); T.add(taiko(0.9), 1.6, 0.6)
    T.reverb(0.3, 2.5); save('victory', T.render())
    T = Track(6, tail=3)
    T.add(gong(48, 9, 0.9), 0, 0.8)
    T.add(flute([note(BHAIRAV, 440, d) for d in [4, 3, 1, 0]], [0.8, 0.8, 1.0, 2.6], vel=0.35), 0.6, 0.6)
    T.add(pad([110, 130.8, 164.8], 5.5, 0.15, 700), 0.2, 0.6)
    T.reverb(0.35, 3.0); save('defeat', T.render())
    T = Track(3, tail=3)
    for i in range(3):
        T.add(taiko(0.9), i * 0.42, 0.7)
    T.add(horn(146.8, 1.8, 0.6), 1.2, 0.6); T.add(horn(220, 1.8, 0.4), 1.2, 0.5)
    T.reverb(0.25, 2.0); save('war', T.render())
    T = Track(2.5, tail=3)
    for i, d in enumerate([0, 2, 4, 7]):
        T.add(metallophone(note(PELOG, 580, d), 2.5, 0.5, bright=1.0, decay=1.2), i * 0.14, 0.5, pan=-0.3 + i * 0.2)
    T.reverb(0.35, 2.5); save('event', T.render())


ALL = {'menu': menu, 'nusantara': nusantara, 'tenggara': tenggara, 'timur': timur, 'selatan': selatan, 'stepa': stepa, 'battle': battle, 'stingers': stingers}
if __name__ == '__main__':
    names = sys.argv[1:] or list(ALL)
    for n in names:
        ALL[n]()
