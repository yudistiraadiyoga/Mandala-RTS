"""Kepala dan wajah modular. Satu topologi untuk semua orang; tiap wajah adalah sekumpulan angka (Face) yang mengubah bentuk dan lukisannya.

Kawasan hanya rentang angka, dan rentangnya sengaja bertumpuk: dua orang dari kawasan berbeda boleh tampak mirip.
Titik asal kepala ada di tengah garis mata. x ke kiri tokoh, y ke atas, z ke depan.
"""
from dataclasses import dataclass, fields

import numpy as np

from meshkit import Mesh, smooth

SKIN_LAYER = -1.0  # lapis khusus: warna diambil dari tekstur wajah, bukan dari tekstur bahan
EXPRESSIONS = ('focus', 'shout', 'pain', 'panic', 'dead')  # urutan sama dengan enum Face di Rust


@dataclass
class Face:
    width: float = 1.0        # lebar tengkorak
    length: float = 1.0       # panjang wajah
    jaw: float = 1.0          # lebar rahang
    chin: float = 0.0         # dagu maju
    cheek: float = 0.0        # tulang pipi
    brow: float = 0.0         # tonjolan alis
    nose_w: float = 1.0
    nose_l: float = 1.0
    nose_h: float = 1.0       # tinggi batang hidung
    eye_w: float = 1.0
    eye_open: float = 1.0
    eye_tilt: float = 0.0
    fold: float = 0.0         # lipatan kelopak dalam
    lip: float = 1.0
    mouth_w: float = 1.0
    skin: float = 0.5         # 0 gelap .. 1 terang di dalam rentang kawasan
    brow_thick: float = 1.0
    moustache: float = 0.0
    beard: float = 0.0
    stubble: float = 0.2
    age: float = 0.2          # 0 muda .. 1 tua
    scar: float = 0.0         # 0 tanpa bekas luka; lainnya memilih letaknya


# (terendah, tertinggi). Kulit: dua warna sRGB ujung rentang.
REGIONS = {
    'nusantara': dict(width=(.96, 1.05), length=(.94, 1.03), jaw=(.92, 1.08), chin=(-.3, .5), cheek=(.1, .8), brow=(.0, .7), nose_w=(1.05, 1.32), nose_l=(.9, 1.04), nose_h=(.62, .95), eye_w=(.95, 1.1), eye_open=(.85, 1.12), eye_tilt=(-.02, .10), fold=(.0, .6), lip=(1.0, 1.38), mouth_w=(.96, 1.12), brow_thick=(.8, 1.3), moustache=(.0, .9), beard=(.0, .5), tones=((.47, .31, .21), (.74, .54, .39))),
    'tenggara': dict(width=(.96, 1.05), length=(.94, 1.03), jaw=(.92, 1.08), chin=(-.3, .4), cheek=(.2, .9), brow=(.0, .5), nose_w=(1.0, 1.28), nose_l=(.9, 1.04), nose_h=(.62, .92), eye_w=(.92, 1.08), eye_open=(.78, 1.05), eye_tilt=(.0, .13), fold=(.2, .8), lip=(.95, 1.32), mouth_w=(.95, 1.1), brow_thick=(.75, 1.15), moustache=(.0, .7), beard=(.0, .3), tones=((.47, .31, .21), (.76, .57, .42))),
    'asia_timur': dict(width=(.95, 1.05), length=(.95, 1.08), jaw=(.86, 1.08), chin=(-.4, .5), cheek=(.2, 1.), brow=(-.2, .5), nose_w=(.88, 1.14), nose_l=(.94, 1.1), nose_h=(.68, 1.02), eye_w=(.9, 1.06), eye_open=(.66, .96), eye_tilt=(.02, .16), fold=(.4, 1.), lip=(.8, 1.12), mouth_w=(.9, 1.05), brow_thick=(.7, 1.2), moustache=(.0, 1.), beard=(.0, .8), tones=((.62, .44, .32), (.87, .69, .56))),
    'stepa': dict(width=(.99, 1.09), length=(.94, 1.04), jaw=(.95, 1.12), chin=(-.4, .3), cheek=(.5, 1.2), brow=(-.2, .5), nose_w=(.92, 1.15), nose_l=(.92, 1.05), nose_h=(.62, .95), eye_w=(.9, 1.04), eye_open=(.6, .9), eye_tilt=(.03, .16), fold=(.5, 1.), lip=(.8, 1.08), mouth_w=(.92, 1.08), brow_thick=(.65, 1.1), moustache=(.1, 1.), beard=(.0, .6), tones=((.56, .37, .26), (.80, .60, .47))),
    'asia_selatan': dict(width=(.93, 1.02), length=(.98, 1.1), jaw=(.88, 1.06), chin=(-.2, .6), cheek=(-.1, .6), brow=(.2, 1.), nose_w=(.92, 1.18), nose_l=(1.0, 1.18), nose_h=(.9, 1.28), eye_w=(1.0, 1.16), eye_open=(.92, 1.2), eye_tilt=(-.04, .07), fold=(.0, .2), lip=(.95, 1.3), mouth_w=(.95, 1.1), brow_thick=(1.0, 1.6), moustache=(.3, 1.), beard=(.0, 1.), tones=((.34, .21, .14), (.68, .48, .34))),
    'persia_turkik': dict(width=(.94, 1.04), length=(.98, 1.1), jaw=(.92, 1.1), chin=(-.1, .7), cheek=(.0, .7), brow=(.2, 1.), nose_w=(.9, 1.12), nose_l=(1.02, 1.2), nose_h=(.95, 1.32), eye_w=(.97, 1.12), eye_open=(.82, 1.12), eye_tilt=(-.04, .08), fold=(.0, .4), lip=(.82, 1.12), mouth_w=(.94, 1.08), brow_thick=(1.0, 1.6), moustache=(.3, 1.), beard=(.2, 1.), tones=((.58, .41, .30), (.86, .68, .55))),
    'eropa': dict(width=(.94, 1.04), length=(.98, 1.11), jaw=(.92, 1.1), chin=(-.1, .8), cheek=(-.1, .5), brow=(.2, 1.), nose_w=(.86, 1.08), nose_l=(1.0, 1.18), nose_h=(.98, 1.32), eye_w=(.95, 1.1), eye_open=(.82, 1.1), eye_tilt=(-.06, .05), fold=(.0, .2), lip=(.74, 1.04), mouth_w=(.94, 1.08), brow_thick=(.8, 1.4), moustache=(.3, 1.), beard=(.3, 1.), tones=((.66, .47, .36), (.92, .73, .61))),
}


def random_face(region, rng, beard=1.0):
    """Wajah acak di dalam rentang kawasan. Sebagian besar prajurit bercukur atau berkumis tipis."""
    r, f = REGIONS[region], Face()
    for fd in fields(Face):
        if fd.name in r:
            lo, hi = r[fd.name]
            setattr(f, fd.name, lo + (hi - lo) * (rng.random() + rng.random()) / 2)
    f.skin = rng.random()
    f.stubble, f.age = rng.uniform(.05, .6), rng.beta(1.6, 3)
    for k, chance in (('moustache', .45), ('beard', .25)):
        setattr(f, k, r[k][1] * rng.uniform(.5, 1) * beard if rng.random() < chance else 0.0)
    f.scar = rng.uniform(.1, 1) if rng.random() < .22 else 0.0
    return f


# ---------- bentuk ----------
# Garis tinggi dari puncak ke leher: (y, letak v di tekstur). Baris di antara dua bibir tidak punya tinggi pada wajah diam,
# tetapi punya tempat di tekstur; saat mulut membuka, bagian itu meregang dan tampak sebagai gigi dan rongga mulut.
STOPS = [(.119, .0), (.066, .14), (.024, .27), (.010, .335), (-.010, .43), (-.043, .585), (-.0605, .665), (-.0705, .715), (-.0705, .735), (-.0705, .775), (-.0705, .795), (-.0815, .845), (-.101, .925), (-.115, .975), (-.119, 1.)]
MOUTH = range(7, 11)  # nomor STOPS di antara bibir
ROWS = {'P': (9, 8, 6, 12, 14, 8, 6, 1, 2, 1, 5, 7, 5, 2), 0: (3, 2, 2, 4, 5, 2, 1, 1, 1, 1, 1, 2, 1, 1), 1: (2, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0), 2: (1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0)}
COLS = {'P': 64, 0: 24, 1: 12, 2: 5}

_Y = np.array([-.121, -.115, -.108, -.098, -.082, -.062, -.040, -.018, .000, .018, .042, .068, .092, .108, .116, .119])
_W = np.array([.050, .050, .051, .053, .0575, .0625, .067, .0705, .073, .0750, .0760, .0715, .0595, .0425, .0230, .000])
_F = np.array([.028, .038, .056, .0715, .0795, .082, .0825, .0825, .083, .086, .087, .081, .066, .046, .025, .000])
_B = np.array([.052, .053, .055, .057, .064, .074, .083, .090, .094, .096, .096, .090, .075, .053, .029, .000])


def _curve(y, v):
    d = np.linspace(_Y[0], _Y[-1], 400)
    e = np.interp(d, _Y, v)
    k = np.hanning(23)
    e2 = np.convolve(np.pad(e, 11, 'edge'), k / k.sum(), 'valid')
    w = smooth((d - .100) / .012)  # puncak tetap tajam menuju nol
    return np.interp(y, d, e2 * (1 - w) + e * w)


def _bump(x, y, cx, cy, sx, sy):
    return np.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)


def eye_shape(f):
    return dict(cx=.0318 * (.5 + .5 * f.width), w=.0148 * f.eye_w, up=.0062 * f.eye_open, lo=.0044 * (.6 + .4 * f.eye_open), tilt=f.eye_tilt)


def eye_local(x, y, f):
    """Koordinat di dalam mata: s -1..1 dari sudut dalam ke luar, dan tinggi dari garis mata yang sudah dimiringkan."""
    e = eye_shape(f)
    ax = np.abs(x)
    s = (ax - e['cx']) / e['w']
    return s, y - e['tilt'] * (ax - e['cx']), e


def lid_height(s, up, lo, fold):
    s = np.clip(s, -1, 1)
    inner = 1 - .30 * fold * smooth((-s - .1) / .9)
    return up * np.maximum(1 - np.abs(s + .06) ** 2.3, 0) ** .8 * inner, -lo * np.maximum(1 - np.abs(s - .10) ** 2.4, 0) ** .9


def head_surface(a, y, f, expr='focus', gap=None):
    """Titik kulit di sudut `a` (0 = depan) dan tinggi `y`. `gap` 0..1: letak di antara dua bibir, atau NaN."""
    a, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float))
    gap = np.full(y.shape, np.nan) if gap is None else np.broadcast_to(gap, y.shape)
    low = smooth(-y / .05)
    w = _curve(y, _W) * f.width * (1 + (f.jaw - 1) * low * smooth((y + .119) / .02) * 1.1)
    fr, bk = _curve(y, _F), _curve(y, _B)
    s, c = np.sin(a), np.cos(a)
    front = c > 0
    chin = .60 * smooth((-.034 - y) / .070) * (1.35 - .35 * f.jaw)  # rahang menyempit ke dagu
    q = np.abs(s) ** np.where(front, .92 + .08 * smooth((-.040 - y) / .03), 1.)
    x = w * np.sign(s) * q * np.where(front, 1 - chin * (1 - s * s), 1)
    z = np.where(front, fr * np.abs(c) ** .78, -bk * np.abs(c) ** .92)
    jawline = .024 * smooth((-.070 - y) / .040) * np.exp(-((np.abs(a) - 1.30) / .55) ** 2)  # garis rahang naik dari dagu ke bawah telinga
    vis = smooth(c / .35)  # ciri wajah hanya di sisi depan
    ax = np.abs(x)
    nl = f.nose_l
    d = np.zeros_like(x)
    # dahi, alis, rongga mata
    d += .0035 * f.brow * _bump(ax, y, .026, .0215, .020, .0075) + .0018 * _bump(ax, y, .0, .055, .035, .02)
    d -= .0105 * _bump(ax, y, .0315, .0035, .0175, .0125) * (1 - .25 * f.fold)
    d -= .0045 * _bump(ax, y, .0145, .004, .007, .010)
    # bola mata dan kelopak
    es, ey, e = eye_local(x, y, f)
    d += .0068 * np.exp(-(es / 1.02) ** 2 - (ey / .0105) ** 2)
    up, lo = lid_height(es, e['up'], e['lo'], f.fold)
    inside = np.exp(-np.maximum(np.abs(es) - .9, 0) ** 2 / .05)
    d += .0016 * np.exp(-((ey - up - .0016) / .0017) ** 2) * inside + .0009 * np.exp(-((ey - lo + .0012) / .0014) ** 2) * inside
    d -= .0012 * np.exp(-((ey - up - .0062) / .0020) ** 2) * inside * (1 - f.fold)
    d -= .0016 * f.age * _bump(ax, y, .030, -.0165, .013, .004)
    # hidung
    ty = -.0405 * nl
    t = np.clip((.012 - y) / (.012 - ty), 0, 1.4)
    ridge = np.where(t <= 1, .0055 * f.nose_h + (.0195 * (.55 + .45 * f.nose_h)) * t ** 1.35, 0)
    ridge = np.where(t > 1, (.0250 * (.55 + .45 * f.nose_h)) * np.exp(-((t - 1) / .11) ** 2), ridge)
    ridge *= smooth((.026 - y) / .016)
    nw = (.0062 + .0052 * np.clip(t, 0, 1) ** 1.6) * f.nose_w
    d += ridge * np.exp(-np.abs(ax / nw) ** 2.2)
    d += .0088 * _bump(ax, y, .0128 * f.nose_w, ty - .0005, .0058, .0062)
    d -= .0035 * _bump(ax, y, .0066 * f.nose_w, ty - .0075, .0034, .0024)
    # pipi, lipatan senyum, bibir, dagu
    d += .0050 * f.cheek * _bump(ax, y, .0475, -.019, .017, .013) + .0022 * _bump(ax, y, .040, -.030, .02, .018)
    d -= (.0012 + .0026 * f.age) * np.exp(-((ax - (.021 + (-.040 - y) * .42)) / .0036) ** 2) * smooth((-.036 - y) / .008) * smooth((y + .074) / .012)
    mw = .0245 * f.mouth_w
    lip = np.maximum(1 - (ax / mw) ** 2, 0)
    cup = 1 - .16 * np.exp(-(ax / .0045) ** 2)
    d += .0062 * f.lip * lip ** .6 * np.exp(-((y + .0655) / (.0052 * np.sqrt(f.lip))) ** 2) * cup
    d += .0072 * f.lip * lip ** .7 * np.exp(-((y + .0765) / (.0056 * np.sqrt(f.lip))) ** 2)
    d -= .0046 * lip ** .4 * np.exp(-((y + .0705) / .0017) ** 2)
    d += .0035 * _bump(ax, y, 0, -.064, .026, .012)
    d -= .0030 * _bump(ax, y, 0, -.0865, .016, .0035)
    d += (.0055 + .0045 * f.chin) * _bump(ax, y, 0, -.101, .016, .0095)
    nx, nz = s * .35, np.maximum(c, .2)
    x, z = x + d * vis * nx, z + d * vis * nz
    P = np.stack([x, y * np.where(y < 0, f.length, 1) + jawline, z], -1)
    return _express(P, x, y, f, expr, gap, vis, es, ey, e)


def _express(P, x, y, f, expr, gap, vis, es, ey, e):
    """Lima ekspresi: rahang membuka mengelilingi sendinya, sudut bibir, alis, dan pipi."""
    jaw, wide, brow_in, brow_out, squint, sneer = dict(focus=(.02, 0, -.0012, 0, .0, 0), shout=(.34, .0015, -.0050, .0012, .25, 1.), pain=(.15, .0050, -.0030, -.0030, .7, .9), panic=(.24, -.0010, .0060, .0030, -.4, .1), dead=(.13, -.0010, .0008, 0, 0, 0), blink=(.02, 0, -.0008, 0, .15, 0))[expr]  # blink hanya untuk potret
    ax, sg = np.abs(x), np.sign(x)
    mw = .0245 * f.mouth_w
    P = P.copy()
    inner = np.where(np.isnan(gap), 0., 1.)
    below = np.where(np.isnan(gap), (y < -.0706).astype(float), np.nan_to_num(gap))
    corner = np.maximum(1 - (ax / (mw * 1.06)) ** 2, 0) ** .5
    # rahang: bagian bawah wajah ikut penuh di dagu, dan mengecil ke arah telinga dan sudut bibir
    amount = np.where(inner > 0, below * corner, below * np.maximum(corner, smooth((-.0706 - y) / .022)))
    amount = amount * smooth((P[..., 2] + .035) / .07) * smooth((y + .1195) / .008)
    hinge = np.array([-.012, -.018])  # y, z sendi rahang
    ang = jaw * amount
    dy, dz = P[..., 1] - hinge[0], P[..., 2] - hinge[1]
    P[..., 1] = hinge[0] + dy * np.cos(ang) - dz * np.sin(ang)
    P[..., 2] = hinge[1] + dz * np.cos(ang) + dy * np.sin(ang)
    P[..., 2] -= inner * corner * (.004 + jaw * .040) * np.where((np.nan_to_num(gap) > .01) & (np.nan_to_num(gap) < .99), 1, 0)
    near = _bump(ax, y, mw, -.0705, .010, .010) * vis
    P[..., 0] += sg * near * wide * 1.6
    P[..., 1] += near * (wide * .5 - .003 * (expr == 'dead'))
    up_lip = _bump(ax, y, .010, -.060, .014, .008) * vis
    P[..., 1] += up_lip * .0028 * sneer
    b = smooth((y - .008) / .010) * smooth((.060 - y) / .025) * vis
    P[..., 1] += b * (brow_in * np.exp(-(ax / .018) ** 2) + brow_out * np.exp(-((ax - .036) / .016) ** 2))
    P[..., 2] += b * -.25 * min(brow_in, 0) * np.exp(-((ax - .012) / .012) ** 2)
    P[..., 1] += .0035 * max(squint, 0) * _bump(ax, y, .034, -.018, .016, .010) * vis
    return P


LID = dict(focus=.10, shout=.18, pain=.72, panic=-.10, dead=1.0, blink=1.0)


def eyelid(side, f, expr, nu, nv):
    """Kelopak atas: lembar kulit tipis di depan bola mata, turun menurut ekspresi."""
    e = eye_shape(f)
    s = np.linspace(-1.08, 1.08, nu)
    up, lo = lid_height(s, e['up'], e['lo'], f.fold)
    ax = e['cx'] + s * e['w']
    line = e['tilt'] * (ax - e['cx'])
    edge = up + (lo - up) * LID[expr] - .0003
    top = up + .0030
    t = np.linspace(0, 1, nv)[:, None]
    y = line + top * (1 - t) + edge * t
    # cari sudut azimut untuk x ini, lalu baca permukaannya
    a = np.linspace(0, 1.3, 260)
    X = head_surface(a[None, :], y.mean(0)[:, None], f)[..., 0]
    az = np.array([np.interp(v, row, a) for v, row in zip(ax, X)])
    P = head_surface(az[None, :] * side, np.broadcast_to(y, (nv, nu)), f)
    P[..., 2] += .0011 * np.sin(np.pi * np.clip(t, 0, .82)) + .0006
    return P, az * side, line + top


def head_mesh(f, lod, expr='focus'):
    """Kepala lengkap. Jumlah dan urutan titik sama untuk semua wajah dan ekspresi pada LOD yang sama."""
    m = Mesh()
    ys, vs, gap = [], [], []
    for i, n in enumerate(ROWS[lod]):
        (y0, v0), (y1, v1) = STOPS[i], STOPS[i + 1]
        for k in range(n):
            ys.append(y0 + (y1 - y0) * k / n)
            vs.append(v0 + (v1 - v0) * k / n)
    ys.append(STOPS[-1][0])
    vs.append(1.)
    if lod == 2:
        ys, vs = np.array([.119, .066, -.010, -.0815, -.119]), np.array([0, .14, .43, .845, 1.])
    ys, vs = np.array(ys), np.array(vs)
    v_mouth = (STOPS[7][1], STOPS[10][1])
    gap = np.where((vs >= v_mouth[0] - 1e-9) & (vs <= v_mouth[1] + 1e-9), (vs - v_mouth[0]) / (v_mouth[1] - v_mouth[0]), np.nan) if lod in ('P', 0) else np.full(len(ys), np.nan)
    s = np.linspace(-1, 1, COLS[lod] + 1)
    a = np.pi * (.42 * s + .58 * s ** 3) if lod != 2 else np.pi * s
    A, Y = np.meshgrid(a, ys)
    P = head_surface(A, Y, f, expr, gap[:, None])
    uv = np.stack(np.broadcast_arrays(a_to_u(a)[None, :], vs[:, None]), -1)
    m.grid(P, uv=uv, layer=SKIN_LAYER, bones='head')
    if lod in ('P', 0):
        nu, nv = (17, 6) if lod == 'P' else (7, 3)
        for side in (-1, 1):
            L, az, y_top = eyelid(side, f, expr, nu, nv)
            v = np.interp(-(y_top + np.linspace(.0045, .0005, nv)[:, None]), [-p[0] for p in STOPS[:6]], [p[1] for p in STOPS[:6]])
            ao = np.linspace(1, .25, nv) ** np.where(np.linspace(0, 1, nv) > .9, 1, .12)
            m.grid(L, uv=np.stack([np.broadcast_to(a_to_u(az), v.shape), v], -1), flip=side > 0, layer=SKIN_LAYER, bones='head', ao=ao)
            ear(m, side, f, lod)
    return m


def ear(m, side, f, lod):
    """Daun telinga: cincin belakang yang menempel ke kepala, tepi, lekuk dalam, lalu tengahnya."""
    n = 15 if lod == 'P' else 8
    rings = [(.55, -.013, .8), (1, -.001, 1), (.95, .0035, 1), (.78, .0040, 1), (.60, -.0005, .6), (.25, -.0030, .45), (0, -.0030, .4)] if lod == 'P' else [(.55, -.013, .8), (1, 0, 1), (.70, .0035, .9), (0, -.002, .45)]
    t = np.linspace(0, 2 * np.pi, n)
    back, out = np.array([side * .34, 0, -.94]), np.array([side * .94, 0, .34])
    rows = []
    for r, h, _ in rings:
        y = .0285 * np.sin(t) * (1 - .10 * (np.sin(t) < 0))
        d = .0145 * np.cos(t) * (1 + .28 * np.sin(t)) + .004 * np.sin(t)
        rows.append(np.array([side * (.0735 * f.width + .0015), -.012, -.014]) + r * (np.outer(y, [0, 1, 0]) + np.outer(d, back)) + h * out)
    v = np.linspace(.47, .50, len(rings))[:, None]
    uv = np.stack(np.broadcast_arrays(a_to_u(np.full(n, .95 * side))[None, :], v), -1)
    m.grid(np.array(rows), uv=uv, flip=side > 0, layer=SKIN_LAYER, bones='head', ao=np.array([r[2] for r in rings]))


def a_to_u(a):
    """Sudut ke koordinat u tekstur. Bagian depan mendapat dua pertiga lebar tekstur."""
    t = np.asarray(a, float) / np.pi
    return .5 + .5 * np.sign(t) * np.where(np.abs(t) < .4, np.abs(t) / .4 * .68, .68 + (np.abs(t) - .4) / .6 * .32)


def u_to_a(u):
    t = (np.asarray(u) - .5) * 2
    return np.sign(t) * np.pi * np.where(np.abs(t) < .68, np.abs(t) / .68 * .4, .4 + (np.abs(t) - .68) / .32 * .6)


# ---------- lukisan ----------
def noise(shape, cells, rng):
    """Derau halus yang tidak bergantung pada pustaka lain."""
    h, w = shape
    g = rng.random((cells + 2, cells + 2))
    y, x = np.linspace(0, cells, h, endpoint=False), np.linspace(0, cells, w, endpoint=False)
    iy, ix = y.astype(int), x.astype(int)
    fy, fx = smooth(y - iy)[:, None], smooth(x - ix)[None, :]
    a, b = g[iy][:, ix], g[iy][:, ix + 1]
    c, d = g[iy + 1][:, ix], g[iy + 1][:, ix + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def paint_face(f, region, seed, size=512, female=False):
    """Tekstur wajah sRGB [size, size, 3]. Baris 0 di puncak kepala."""
    rng = np.random.default_rng(seed)
    u, v = (np.arange(size) + .5) / size, (np.arange(size) + .5) / size
    y = np.interp(v, [p[1] for p in STOPS], [p[0] for p in STOPS])[:, None]
    a = u_to_a(u)[None, :]
    # x di kulit berubah halus, jadi cukup dihitung kasar lalu diinterpolasi
    k = 129
    uu, yy = np.linspace(0, 1, k), np.interp(np.linspace(0, 1, k), [p[1] for p in STOPS], [p[0] for p in STOPS])
    X = head_surface(u_to_a(uu)[None, :], np.broadcast_to(yy[:, None], (k, k)), f)[..., 0]
    X = np.stack([np.interp(u, uu, row) for row in X])
    j = np.minimum((v * (k - 1)).astype(int), k - 2)
    w = (v * (k - 1) - j)[:, None]
    x = X[j] * (1 - w) + X[j + 1] * w
    y = np.broadcast_to(y, x.shape)
    x, y = x.astype(np.float32), y.astype(np.float32)
    ax = np.abs(x)
    face = smooth(np.cos(a) / .3).astype(np.float32)
    lo, hi = np.array(REGIONS[region]['tones'])
    base = lo + (hi - lo) * f.skin
    img = np.ones((size, size, 3), np.float32) * base.astype(np.float32)
    n1, n2, fine = noise((size, size), 9, rng), noise((size, size), 38, rng), rng.random((size, size))
    img *= (1 + (n1 - .5) * .10 + (n2 - .5) * .07 + (fine - .5) * .045)[..., None]

    def mix(mask, color, k=1.0):
        nonlocal img
        m = np.asarray(np.clip(mask, 0, 1) * k, np.float32)[..., None]
        img = img * (1 - m) + np.asarray(color, np.float32) * m

    red = base * np.array([1.10, .80, .74])
    mix(_bump(ax, y, .040, -.026, .018, .014) * face, red, .18)
    mix(_bump(ax, y, 0, -.038, .015, .010) * face, red, .28)
    # bayangan tetap: rongga mata, sisi hidung, bawah bibir, garis usia
    dark = base * .52
    mix(_bump(ax, y, .0275, .007, .017, .0085) * face, dark, .34)
    mix(_bump(ax, y, .0125, .000, .005, .010) * face, dark, .30)
    mix(_bump(ax, y, .0175 * f.nose_w, -.042 * f.nose_l, .0035, .007) * face, dark, .42)
    mix(_bump(ax, y, .0062 * f.nose_w, -.0405 * f.nose_l - .0062, .0030, .0017) * face, base * .16, .95)
    mix(_bump(ax, y, 0, -.0865, .017, .0030) * face, dark, .36)
    mix(np.exp(-((ax - (.0215 + (-.040 - y) * .42)) / .0017) ** 2) * smooth((-.038 - y) / .008) * smooth((y + .072) / .012) * face, dark, .15 + .5 * f.age)
    for k in range(3):
        mix(np.exp(-((y - .040 - k * .0085 - .002 * np.cos(x * 60)) / .0009) ** 2) * smooth((.040 - ax) / .015) * face, dark, .45 * max(f.age - .25, 0))
        mix(np.exp(-((y - .002 + (k - 1) * .0055 * (ax - .046) / .012) / .0008) ** 2) * smooth((ax - .0475) / .003) * smooth((.062 - ax) / .008) * face, dark, .7 * max(f.age - .3, 0))
    mix(smooth((-.102 - y) / .018), dark, .28)

    # bibir
    mw = .0245 * f.mouth_w
    cup = .0011 * np.exp(-(ax / .0042) ** 2) - .0008 * np.exp(-((ax - .006) / .004) ** 2)
    body = np.maximum(1 - (ax / mw) ** 2, 0)
    top = -.0705 + (.0074 * np.sqrt(f.lip)) * body ** .7 - cup
    bot = -.0705 - (.0092 * np.sqrt(f.lip)) * body ** .55
    lips = smooth((top - y) / .0011 + .5) * smooth((y - bot) / .0011 + .5) * (ax < mw) * face
    tint = base * (np.array([.94, .72, .70]) if not female else np.array([1.12, .62, .62]))
    mix(lips, tint * (1 + (n2[..., None] - .5) * .12), .78)
    vv = np.broadcast_to(v[:, None], x.shape)
    v0, v1 = STOPS[7][1], STOPS[10][1]
    inside = (vv > v0) & (vv < v1) & (ax < mw * 1.02)
    line = np.exp(-(np.minimum(np.abs(vv - v0), np.abs(vv - v1)) / .004) ** 2) * (ax < mw) * face
    mix(line, base * .20, .8)
    img[inside] = np.array([.22, .07, .06])
    teeth = inside & (vv < v0 + .034) & (vv > v0 + .006) & (ax < mw * .80)
    gaps = .80 + .20 * smooth(np.abs(np.sin(ax * np.pi / .0072)) * 4)
    img[teeth] = (np.array([.80, .74, .62]) * gaps[..., None])[teeth]

    # mata
    es, ey, e = eye_local(x, y, f)
    up, low = lid_height(es, e['up'], e['lo'], f.fold)
    px = .0007
    open_ = smooth((up - ey) / px + .5) * smooth((ey - low) / px + .5) * (np.abs(es) < 1) * face
    white = np.array([.84, .80, .75]) * (1 - .22 * np.clip(np.abs(es) - .35, 0, 1))[..., None]
    mix(open_, white, 1)
    r = np.hypot((ax - e['cx'] - .0002) / .0058, (ey - .0006) / .0058)
    iris = np.array([.20, .11, .06]) * (.75 + .6 * smooth((r - .45) / .5))[..., None]
    mix(open_ * smooth((1.0 - r) / .16), iris, 1)
    mix(open_ * smooth((r - .86) / .1) * smooth((1.06 - r) / .1), [.06, .04, .03], .7)
    mix(open_ * smooth((.42 - r) / .12), [.015, .012, .012], 1)
    glint = np.hypot(x - np.sign(x) * e['cx'] - .0018, ey - .0028) / .0012
    mix(open_ * smooth((1.15 - glint) / .4), [1, 1, 1], .92)
    mix(open_ * np.exp(-((up - ey) / .0016) ** 2), [.10, .06, .05], .55)
    lash = np.exp(-((ey - up) / (.00085 if not female else .0013)) ** 2) * smooth((1.10 - np.abs(es)) / .15) * face
    mix(lash, [.05, .035, .03], .9)
    mix(np.exp(-((ey - low) / .0006) ** 2) * smooth((1.0 - np.abs(es)) / .15) * face, base * .45, .55)
    mix(np.exp(-((ey - up - .0042) / .0007) ** 2) * smooth((1.0 - np.abs(es)) / .2) * face, dark, .7 * (1 - f.fold))
    mix(_bump(ax, y, .030, -.0145, .012, .0030) * face, dark, .18 + .35 * f.age)

    # rambut, alis, kumis, janggut: goresan searah tumbuhnya
    grey = np.clip((f.age - .55) / .45, 0, 1) * .6
    hair = np.array([.055, .042, .038]) * (1 - grey) + np.array([.52, .50, .47]) * grey
    streak = noise((size, size), 150, rng) * .6 + rng.random((size, 1)) * .1 + rng.random((1, size)) * .3
    by = .0170 + .0030 * np.sin(np.clip((ax - .012) / .036, 0, 1) * np.pi * .85) + f.eye_tilt * (ax - .03) * .6
    thick = (.0026 * f.brow_thick * (.6 if female else 1)) * (1 - .55 * smooth((ax - .030) / .020))
    mix(np.exp(-np.abs((y - by) / thick) ** 3) * smooth((ax - .0095) / .004) * smooth((.0515 - ax) / .008) * face, hair, .55 + .40 * np.clip(streak, 0, 1).mean())
    line_y = .070 - .030 * smooth((ax - .030) / .034) - .05 * smooth((np.abs(np.broadcast_to(a, x.shape)) - 1.15) / .22)
    mix(smooth((y - line_y) / .006 + .5 + (streak - .5) * .8), hair * (1 + (streak[..., None] - .5) * .9), .97)
    if not female:
        st = np.maximum.reduce([_bump(ax, y, .012, -.0565, .020, .0065), smooth((-.078 - y) / .010) * smooth((.062 - ax) / .02), smooth((ax - .046) / .010) * smooth((-.020 - y) / .02) * smooth((.071 - ax) / .01)]) * (1 - lips) * face
        mix(st, base * .45 + hair * .1, f.stubble * .5 * .8)
        ms = np.exp(-((y - (-.0572 + .0012 * np.cos(ax * 160) - .16 * np.maximum(ax - .014, 0))) / ((.0036 + .0014 * f.moustache) * (1 - .6 * smooth((ax - .010) / .020)))) ** 2) * (.35 + .65 * smooth(ax / .0035)) * smooth((.0275 + .004 * f.moustache - ax) / .006) * face
        mix(ms * np.clip(.35 + streak * 1.1, 0, 1), hair, min(f.moustache * 1.25, 1))
        bd = np.maximum(_bump(ax, y, 0, -.100, .019, .013), smooth((f.beard - .55) / .3) * smooth((-.060 - y) / .016) * smooth((ax - .026) / .010)) * (1 - lips) * (~inside) * face
        mix(bd * np.clip(.35 + streak * 1.1, 0, 1), hair, min(f.beard * 1.3, 1))
    if f.scar:
        sx, sy, ang, ln = [(.044, -.026, 1.0, .022), (-.034, .030, 1.35, .020), (-.046, -.040, .5, .020), (.020, .046, 1.8, .018)][int(f.scar * 3.99)]
        dx, dy = x - sx, y - sy
        along, across = dx * np.cos(ang) + dy * np.sin(ang), -dx * np.sin(ang) + dy * np.cos(ang)
        cut = smooth((ln - np.abs(along)) / .006) * face
        mix(cut * np.exp(-((across - .0016) / .0010) ** 2), base * .62, .7)
        mix(cut * np.exp(-(across / .0011) ** 2), np.minimum(base * np.array([1.30, 1.16, 1.12]), 1), .9)
    return np.clip(img, 0, 1)
