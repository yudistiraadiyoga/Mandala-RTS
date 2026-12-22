"""Small offline synthesizer for MANDALA's music and sound effects (numpy + scipy)."""
import numpy as np
from scipy import signal

SR = 44100
RNG = np.random.default_rng(7)


def t_arr(n):
    return np.arange(n) / SR


def env_exp(n, decay):
    return np.exp(-np.arange(n) / (decay * SR))


def adsr(n, a=0.01, d=0.1, s=0.7, r=0.2):
    a_n, d_n, r_n = int(a * SR), int(d * SR), int(r * SR)
    s_n = max(0, n - a_n - d_n - r_n)
    e = np.concatenate([
        np.linspace(0, 1, max(1, a_n), endpoint=False),
        np.linspace(1, s, max(1, d_n), endpoint=False),
        np.full(s_n, s),
        np.linspace(s, 0, max(1, r_n)),
    ])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def lowpass(x, fc, order=2):
    b, a = signal.butter(order, min(0.99, fc / (SR / 2)), 'low')
    return signal.lfilter(b, a, x)


def highpass(x, fc, order=2):
    b, a = signal.butter(order, min(0.99, fc / (SR / 2)), 'high')
    return signal.lfilter(b, a, x)


def bandpass(x, lo, hi, order=2):
    b, a = signal.butter(order, [max(1e-4, lo / (SR / 2)), min(0.99, hi / (SR / 2))], 'band')
    return signal.lfilter(b, a, x)


def noise(n, rng=RNG):
    return rng.standard_normal(n)


# ---------------------------------------------------------------- instruments
def metallophone(f, dur=2.5, vel=1.0, bright=1.0, ombak=4.0, decay=1.6):
    """Saron/gender/bonang style bronze bar: inharmonic partials, slight beating."""
    n = int(dur * SR); t = t_arr(n)
    parts = [(1.0, 1.0, decay), (2.76, 0.32 * bright, decay * 0.35), (5.40, 0.14 * bright, decay * 0.18), (8.93, 0.06 * bright, decay * 0.1)]
    x = np.zeros(n)
    for ratio, amp, dec in parts:
        fr = f * ratio
        if fr > SR * 0.45:
            continue
        x += amp * np.sin(2 * np.pi * fr * t) * env_exp(n, dec)
        x += amp * 0.6 * np.sin(2 * np.pi * (fr + ombak) * t + 0.7) * env_exp(n, dec)
    click = bandpass(noise(n), f * 2, min(f * 8, 15000)) * env_exp(n, 0.004) * 0.25 * bright
    x = (x + click) * vel
    att = np.minimum(1, np.arange(n) / (0.002 * SR))
    return x * att


def wood_bar(f, dur=0.8, vel=1.0):
    """Gambang / ranat: wooden bar, short decay, partials ~1, 3.9, 9.2."""
    n = int(dur * SR); t = t_arr(n)
    x = np.sin(2 * np.pi * f * t) * env_exp(n, 0.28) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * env_exp(n, 0.06) + 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * env_exp(n, 0.02)
    x += bandpass(noise(n), 1500, 6000) * env_exp(n, 0.003) * 0.4
    return x * vel


def gong(f=62.0, dur=7.0, vel=1.0):
    n = int(dur * SR); t = t_arr(n)
    x = np.zeros(n)
    for ratio, amp, dec in [(1.0, 1.0, 3.5), (1.0 + 1.5 / f, 0.7, 3.2), (2.03, 0.35, 2.0), (2.71, 0.25, 1.4), (3.95, 0.12, 0.8), (5.3, 0.06, 0.5)]:
        x += amp * np.sin(2 * np.pi * f * ratio * t + ratio) * env_exp(n, dec)
    hum = 0.5 + 0.5 * np.sin(2 * np.pi * 0.9 * t)
    x *= (0.75 + 0.25 * hum)
    x += lowpass(noise(n), 400) * env_exp(n, 0.05) * 0.4
    att = np.minimum(1, np.arange(n) / (0.012 * SR))
    return x * att * vel


def small_gong(f, dur=3.0, vel=1.0):
    """Kenong / kempul / khong: pitched pot gong."""
    n = int(dur * SR); t = t_arr(n)
    x = np.sin(2 * np.pi * f * t) * env_exp(n, 1.6) + 0.3 * np.sin(2 * np.pi * f * 2.0 * t + 1) * env_exp(n, 0.8) + 0.15 * np.sin(2 * np.pi * f * 3.1 * t) * env_exp(n, 0.4)
    x *= 1 + 0.15 * np.sin(2 * np.pi * 3.0 * t)
    x += bandpass(noise(n), f, f * 6) * env_exp(n, 0.01) * 0.2
    return x * np.minimum(1, np.arange(n) / (0.004 * SR)) * vel


def membrane(f0=110, f1=70, dur=0.6, vel=1.0, decay=0.25, snap=0.3, noise_band=(200, 1500)):
    """Pitched drum: sine with pitch drop + noise slap."""
    n = int(dur * SR)
    f = f1 + (f0 - f1) * np.exp(-np.arange(n) / (0.04 * SR))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * env_exp(n, decay) + 0.25 * np.sin(2 * ph * 1.5) * env_exp(n, decay * 0.4)
    x += bandpass(noise(n), *noise_band) * env_exp(n, 0.02) * snap
    return x * vel


def kendang(kind, vel=1.0):
    if kind == 'dhe':
        return membrane(150, 85, 0.7, vel, 0.22, 0.25)
    if kind == 'dung':
        return membrane(220, 160, 0.5, vel * 0.8, 0.15, 0.2, (300, 2000))
    if kind == 'tak':
        return membrane(420, 380, 0.25, vel * 0.6, 0.03, 0.9, (900, 4000))
    return membrane(320, 300, 0.2, vel * 0.5, 0.04, 0.6, (1200, 5000))


def taiko(vel=1.0, big=True):
    if big:
        return membrane(95, 48, 1.4, vel, 0.45, 0.18, (80, 500))
    return membrane(160, 110, 0.6, vel, 0.18, 0.22, (200, 1200))


def tabla(kind, vel=1.0):
    if kind == 'ge':  # bass bayan with bend up
        n = int(0.6 * SR); f = 90 + 40 * (1 - np.exp(-np.arange(n) / (0.15 * SR)))
        ph = 2 * np.pi * np.cumsum(f) / SR
        return np.sin(ph) * env_exp(n, 0.25) * vel
    if kind == 'na':
        n = int(0.5 * SR); t = t_arr(n)
        x = sum(a * np.sin(2 * np.pi * 520 * r * t) * env_exp(n, 0.3 / r) for r, a in [(1, 1), (2.0, 0.6), (3.0, 0.4), (4.1, 0.2)])
        return (x + bandpass(noise(n), 2000, 7000) * env_exp(n, 0.006) * 0.5) * vel * 0.6
    if kind == 'tin':
        n = int(0.35 * SR); t = t_arr(n)
        return (np.sin(2 * np.pi * 520 * t) * env_exp(n, 0.12) + bandpass(noise(n), 1500, 5000) * env_exp(n, 0.008) * 0.4) * vel * 0.5
    n = int(0.15 * SR)
    return bandpass(noise(n), 300, 2500) * env_exp(n, 0.02) * vel * 0.6


def shaker(vel=0.3, dur=0.12):
    n = int(dur * SR)
    return highpass(noise(n), 5000) * env_exp(n, 0.02) * vel


def cymbal(vel=0.4, dur=1.6):
    n = int(dur * SR); t = t_arr(n)
    x = highpass(noise(n), 3000) * env_exp(n, 0.35)
    for fr in [3150, 4210, 5730, 7310]:
        x += 0.15 * np.sin(2 * np.pi * fr * t) * env_exp(n, 0.5)
    return x * vel


def ching(vel=0.3):
    n = int(0.9 * SR); t = t_arr(n)
    x = sum(np.sin(2 * np.pi * fr * t) * env_exp(n, 0.4) for fr in [2840, 3720, 5130])
    return (x / 3 + highpass(noise(n), 6000) * env_exp(n, 0.01) * 0.3) * vel


def pluck(f, dur=2.0, vel=1.0, bright=0.6, decay=0.996, buzz=0.0, bend=None):
    """Karplus-Strong string (guzheng, kecapi, sitar). Optional pitch bend via resampling."""
    n = int(dur * SR)
    N = max(2, int(round(SR / f)))
    exc = noise(N) * (0.5 + 0.5 * bright)
    exc = lowpass(exc, 500 + 4500 * bright, 4)
    x = np.zeros(n); x[:N] = exc
    a = np.zeros(N + 2); a[0] = 1.0; a[N] = -decay * 0.5; a[N + 1] = -decay * 0.5
    y = signal.lfilter([1.0], a, x)
    if buzz > 0:
        y = y + buzz * lowpass(np.tanh(3 * highpass(y, 1200)), 5000) * 0.12
    y = lowpass(y, 7000)
    if bend is not None:
        # bend: (start_s, length_s, semitones)
        s0, ln, semi = bend
        ratio = np.ones(n)
        i0, i1 = int(s0 * SR), int((s0 + ln) * SR)
        ramp = np.linspace(0, 1, max(1, i1 - i0)) ** 0.7
        ratio[i0:i1] = 2 ** (semi * ramp / 12)
        ratio[i1:] = 2 ** (semi / 12)
        pos = np.cumsum(ratio); pos = pos[pos < n - 1]
        y = np.interp(pos, np.arange(n), y)
        y = np.pad(y, (0, n - len(y)))
    y *= np.minimum(1, np.arange(n) / (0.001 * SR))
    fade = np.ones(n); fade[-int(0.05 * SR):] = np.linspace(1, 0, int(0.05 * SR))
    return y * fade * vel / (np.max(np.abs(y)) + 1e-9)


def flute(freqs, durs, vel=0.5, vib=5.2, vib_depth=0.012, breath=0.025, gliss=0.06, tone='suling'):
    """Legato flute line. freqs: list of Hz (0 = rest), durs: seconds."""
    total = int(sum(durs) * SR) + int(0.6 * SR)
    fcurve = np.zeros(total); amp = np.zeros(total)
    pos = 0; prev = None
    for f, d in zip(freqs, durs):
        n = int(d * SR)
        if f > 0:
            seg = np.full(n, f, dtype=float)
            if prev and prev > 0:
                g = min(n, int(gliss * SR)); seg[:g] = np.geomspace(prev, f, g)
            fcurve[pos:pos + n] = seg
            e = adsr(n, 0.06 if not prev else 0.02, 0.1, 0.85, min(0.25, d * 0.3))
            amp[pos:pos + n] = np.maximum(amp[pos:pos + n], e)
        prev = f
        pos += n
    # fill gaps in frequency (forward fill) to avoid phase jumps
    valid = fcurve > 0
    if valid.any():
        idx = np.where(valid, np.arange(total), 0)
        idx = np.maximum.accumulate(idx)
        first = np.argmax(valid)
        idx[:first] = first
        fcurve = fcurve[idx]
    else:
        fcurve[:] = 440.0
    t = t_arr(total)
    vibr = 1 + vib_depth * np.sin(2 * np.pi * vib * t) * np.minimum(1, t / 0.5)
    ph = 2 * np.pi * np.cumsum(fcurve * vibr) / SR
    if tone == 'reed':
        x = sum(a * np.sin(k * ph) for k, a in [(1, 1), (2, 0.7), (3, 0.55), (4, 0.4), (5, 0.3), (6, 0.18), (7, 0.1)])
        x = bandpass(x, 500, 4000) * 1.6
    else:
        x = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    br = bandpass(noise(total), 1200, 6000) * breath
    amp_s = lowpass(amp, 30)
    return (x * amp_s + br * amp_s) * vel


def bowed(freqs, durs, vel=0.5, vib=5.5, depth=0.015, bright=2500):
    total = int(sum(durs) * SR) + int(0.4 * SR)
    fcurve = np.full(total, 220.0); amp = np.zeros(total)
    pos = 0; prev = None
    for f, d in zip(freqs, durs):
        n = int(d * SR)
        if f > 0:
            seg = np.full(n, f, dtype=float)
            if prev and prev > 0:
                g = min(n, int(0.08 * SR)); seg[:g] = np.geomspace(prev, f, g)
            fcurve[pos:pos + n] = seg
            amp[pos:pos + n] = adsr(n, 0.12, 0.2, 0.8, min(0.3, d * 0.35))
            prev = f
        else:
            prev = None
        pos += n
    t = t_arr(total)
    ph = 2 * np.pi * np.cumsum(fcurve * (1 + depth * np.sin(2 * np.pi * vib * t))) / SR
    x = sum(np.sin(k * ph) / k for k in range(1, 14))
    x = lowpass(x, bright) + 0.05 * bandpass(noise(total), 2000, 6000)
    return x * lowpass(amp, 20) * vel


def horn(f, dur=1.5, vel=0.6, scoop=True):
    n = int(dur * SR); t = t_arr(n)
    fc = np.full(n, f)
    if scoop:
        s = int(0.12 * SR); fc[:s] = f * np.linspace(0.8, 1.0, s)
    ph = 2 * np.pi * np.cumsum(fc * (1 + 0.004 * np.sin(2 * np.pi * 4.5 * t))) / SR
    x = sum(np.sin(k * ph) / (k ** 0.9) for k in range(1, 16) if f * k < 12000)
    e = adsr(n, 0.08, 0.15, 0.85, 0.35)
    bright = lowpass(e, 10)
    x = lowpass(x, 900) * (1 - bright * 0.5) + lowpass(x, 3200) * bright * 0.5
    return x * e * vel


def pad(freqs, dur, vel=0.25, cutoff=1400, a=1.0, r=1.5):
    n = int(dur * SR); t = t_arr(n); x = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            ph = 2 * np.pi * f * (1 + det / 100) * t + RNG.random() * 6
            x += sum(np.sin(k * ph) / k for k in range(1, 9))
    x = lowpass(x / (len(freqs) * 3), cutoff)
    return x * adsr(n, a, 0.4, 0.8, r) * vel


def drone(f, dur, vel=0.25):
    """Tanpura-like shimmering drone: repeated long plucks Pa Sa Sa Sa'."""
    out = np.zeros(int(dur * SR) + SR * 4)
    seq = [f * 1.5 / 2, f, f, f / 2]
    tt = 0.0; k = 0
    while tt < dur:
        p = pluck(seq[k % 4], 4.0, 1.0, bright=0.6, decay=0.9993, buzz=0.4)
        i = int(tt * SR); out[i:i + len(p)] += p * vel
        tt += 0.95; k += 1
    return out[:int(dur * SR)]


def throat_drone(f, dur, vel=0.3):
    """Overtone-singing style drone: rich buzz with slowly moving formant bands."""
    n = int(dur * SR); t = t_arr(n)
    ph = 2 * np.pi * f * t
    x = sum(np.sin(k * ph) / k ** 0.6 for k in range(1, 24))
    out = lowpass(x, 450) * 0.35
    for i, c in enumerate([720, 1050, 1480]):
        g = 0.5 + 0.5 * np.sin(2 * np.pi * (0.05 + 0.03 * i) * t + i * 2.1)
        out += bandpass(x, c * 0.95, c * 1.05, 2) * g * 2.2
    return out * adsr(n, 2.0, 0.5, 0.9, 2.0) * vel


# ---------------------------------------------------------------- mixing helpers
class Track:
    def __init__(self, seconds, tail=6.0):
        self.n = int((seconds + tail) * SR)
        self.L = np.zeros(self.n); self.R = np.zeros(self.n)
        self.length = int(seconds * SR)

    def add(self, x, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if i >= self.n:
            return
        x = x[: self.n - i]
        gl = gain * np.cos((pan + 1) * np.pi / 4); gr = gain * np.sin((pan + 1) * np.pi / 4)
        self.L[i:i + len(x)] += x * gl * 1.414
        self.R[i:i + len(x)] += x * gr * 1.414

    def reverb(self, wet=0.25, size=2.4, damp=5000, seed=3):
        rng = np.random.default_rng(seed)
        m = int(size * SR)
        irs = []
        for k in range(2):
            ir = rng.standard_normal(m) * np.exp(-np.arange(m) / (size / 6.9 * SR))
            ir = lowpass(ir, damp)
            ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
            irs.append(ir / np.sqrt(np.sum(ir ** 2)))
        wl = signal.fftconvolve(self.L, irs[0])[: self.n]
        wr = signal.fftconvolve(self.R, irs[1])[: self.n]
        self.L = self.L * (1 - wet * 0.5) + wl * wet
        self.R = self.R * (1 - wet * 0.5) + wr * wet

    def render_loop(self):
        """Fold the tail back onto the start so the track loops seamlessly."""
        full = highpass(np.stack([self.L, self.R]), 30)
        L = full[0, : self.length].copy(); R = full[1, : self.length].copy()
        tail = self.n - self.length
        L[:tail] += full[0, self.length:]; R[:tail] += full[1, self.length:]
        return master(np.stack([L, R]), hp=False)

    def render(self):
        return master(np.stack([self.L, self.R]))


def master(st, target_rms=0.12, ceiling=0.95, hp=True):
    if hp:
        st = st - st.mean(axis=1, keepdims=True)
        st = highpass(st, 30)
    rms = np.sqrt(np.mean(st ** 2)) + 1e-9
    st = st * (target_rms / rms)
    # soft limiter
    st = np.tanh(st / ceiling) * ceiling
    return st


def write_wav(path, st):
    from scipy.io import wavfile
    if st.ndim == 1:
        st = st[None, :]
    data = (np.clip(st.T, -1, 1) * 32767).astype(np.int16)
    wavfile.write(path, SR, data)


def mono_fx(x, target_peak=0.9):
    x = x - np.mean(x)
    x = highpass(x, 25)
    p = np.max(np.abs(x)) + 1e-9
    fade = np.ones(len(x)); k = min(len(x), int(0.01 * SR)); fade[-k:] = np.linspace(1, 0, k)
    return x / p * target_peak * fade


# scales (ratios from a base frequency)
def cents(c):
    return 2 ** (np.array(c) / 1200)


PELOG = cents([0, 120, 270, 540, 670, 785, 950])          # 7 tones
SLENDRO = cents([0, 240, 480, 720, 960])
THAI = cents([0, 171, 343, 514, 686, 857, 1029])
PENTA = cents([0, 200, 400, 700, 900])                     # gong shang jue zhi yu
YAMAN = cents([0, 200, 400, 600, 700, 900, 1100])
BHAIRAV = cents([0, 100, 400, 500, 700, 800, 1100])
MONGOL = cents([0, 200, 500, 700, 900])


def note(scale, base, deg):
    """Degree index into a scale across octaves."""
    k = len(scale)
    octv, i = divmod(int(deg), k)
    return base * scale[i] * (2.0 ** octv)
