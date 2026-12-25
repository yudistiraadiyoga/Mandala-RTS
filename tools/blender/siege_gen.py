"""Benteng delapan budaya dan alat kepung dalam ukuran medan laga. Tanpa bpy.

Meter, y ke atas, sisi luar tembok menghadap +z, permukaan tanah di y = 0 (kaki tembok turun sampai BAWAH supaya tidak menggantung di lereng).
Tembok selebar 4 m, menara beralas 6 m, gerbang selebar 16 m; things.js menskalakannya menurut data/siege.js. Jalan jaga ada di JAGA meter,
sama dengan WALL_HIGH di game/src/render3d/field.js. `lapis` = nomor bahan di textures.build_fort(). Bentuk `jauh` hanya kehilangan hiasan.
"""
import numpy as np

from meshkit import Mesh, rot, smooth
from textures import BALOK, BATA, BATU, BESI, GENTING, KAIN, KALI, LATERIT, PAPAN, PLESTER, POLOS, PUING, UKIR

JAGA, TEBAL, BAWAH = 5.2, 2.7, -.8
GELAP, KAYU, KAYU_TUA, JATI, BESI_TUA = (.10, .08, .07), (.52, .36, .22), (.33, .22, .14), (.60, .36, .20), (.36, .36, .38)
EMAS, KAPUR, GADING, MERAH = (.86, .64, .24), (.93, .90, .83), (.86, .80, .68), (.62, .17, .11)
LUMPUR, PAPAN_JEPANG = (.68, .56, .40), (.40, .31, .22)  # benteng Jepang sebelum 1576: anyaman berlapis lumpur, papan, dan sirap; plester putih dan genting datang kemudian
# lapis dan warna: kaki tembok, badan tembok, atap
GAYA = {
    'nusantara': dict(kaki=(BATA, (.66, .35, .24)), badan=(BATA, (.78, .40, .27)), atap=(PAPAN, (.44, .33, .24))),
    'tenggara': dict(kaki=(LATERIT, (.56, .36, .25)), badan=(BATA, (.72, .44, .31)), atap=(GENTING, (.86, .42, .20))),
    'tiongkok': dict(kaki=(BATU, (.62, .61, .58)), badan=(BATA, (.58, .58, .57)), atap=(GENTING, (.44, .48, .47))),
    'korea': dict(kaki=(BATU, (.74, .71, .65)), badan=(BATU, (.90, .86, .78)), atap=(GENTING, (.36, .39, .41))),
    'jepang': dict(kaki=(KALI, (.60, .59, .57)), badan=(KALI, (.74, .72, .68)), atap=(PAPAN, (.46, .39, .32))),
    'india': dict(kaki=(BATU, (.62, .37, .28)), badan=(BATU, (.84, .50, .36)), atap=(PLESTER, (.88, .80, .70))),
    'persia': dict(kaki=(BATA, (.70, .56, .40)), badan=(BATA, (.86, .70, .50)), atap=(UKIR, (.80, 1., 1.))),
    'portugal': dict(kaki=(LATERIT, (.62, .47, .36)), badan=(BATU, (.80, .71, .58)), atap=(GENTING, (.88, .46, .26))),  # laterit dan batu karang, seperti A Famosa
    'stepa': dict(kaki=(PAPAN, KAYU_TUA), badan=(PAPAN, KAYU), atap=(KAIN, GADING)),
}
gelapkan = lambda c, k: tuple(np.clip(np.asarray(c, float) * k, 0, 1))


class Bentuk(Mesh):
    """Mesh dengan uv dalam meter (satu ulangan tekstur = 2 m) dan perintah bangunan."""

    def __init__(self, jauh=False):
        super().__init__()
        self.jauh = jauh

    def pindah(self, mulai, geser=(0, 0, 0), R=np.eye(3)):
        """Putar lalu geser semua bagian sejak nomor `mulai`."""
        for p in self.parts[mulai:]:
            p['pos'] = p['pos'] @ np.asarray(R).T + geser

    def sisi(self, p, lapis, warna, team=0., baring=False, ao=1., geser=(0, 0)):
        """Segi banyak cembung datar, berlawanan arah jarum jam dilihat dari luar."""
        p = np.asarray(p, float)
        n = np.cross(p[1] - p[0], p[2] - p[0])
        if np.linalg.norm(n) < 1e-9:
            n = np.cross(p[2] - p[0], p[3] - p[0])
        n /= np.linalg.norm(n) + 1e-12
        if abs(n[1]) > .8:
            uv = np.stack([p[:, 0], p[:, 2]], 1)
        else:
            t = np.cross((0, 1., 0), n)
            t /= np.linalg.norm(t)
            uv = np.stack([p @ t, -p @ np.cross(n, t)], 1)
        if baring:
            uv = uv[:, ::-1]
        self.add(p, [[0, i, i + 1] for i in range(1, len(p) - 1)], uv / 2 + geser, lapis, warna, team, ao)

    def kotak(self, at, ukuran, lapis, warna, buang='b', puncak=1., R=None, **kw):
        """Kotak berdiri di `at` (tengah alas). `buang` = sisi yang tidak dibuat: b bawah, a atas, d depan, k belakang, l kiri (-x), r kanan."""
        (w, h, d), at = ukuran, np.asarray(at, float)
        x, z, X, Z = w / 2, d / 2, w / 2 * puncak, d / 2 * puncak
        a = np.array([[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], [-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]])
        a = (a if R is None else a @ np.asarray(R).T) + at
        for k, f in dict(d=(0, 1, 5, 4), r=(1, 2, 6, 5), k=(2, 3, 7, 6), l=(3, 0, 4, 7), a=(4, 5, 6, 7), b=(3, 2, 1, 0)).items():
            if k not in buang:
                self.sisi(a[list(f)], lapis, warna, **kw)

    def prisma(self, xy, z0, z1, lapis, warna, at=(0, 0, 0), alas=False, belakang=True, tepi=None, **kw):
        """Tarik bidang xy (berlawanan arah jarum jam dari depan) dari z0 sampai z1. Bidangnya dibagi dari titik tengahnya."""
        xy = np.asarray(xy, float)
        n, at = len(xy), np.asarray(at, float)
        for z, maju in ((z1, True), (z0, False)):
            if not maju and not belakang:
                continue
            p = np.vstack([np.column_stack([xy, np.full(n, z)]), [*xy.mean(0), z]]) + at
            f = np.array([[i, (i + 1) % n, n] for i in range(n)])
            self.add(p, f if maju else f[:, ::-1], np.stack([p[:, 0], -p[:, 1]], 1) / 2, lapis, warna, **kw)
        for i in range(n):
            a, b = xy[i], xy[(i + 1) % n]
            if not alas and abs(a[1]) < 1e-6 and abs(b[1]) < 1e-6:
                continue
            self.sisi(np.array([[*a, z1], [*a, z0], [*b, z0], [*b, z1]]) + at, *(tepi or (lapis, warna)), **kw)

    def putar(self, prof, seg, at, lapis, warna, **kw):
        """Bentuk bubut [(jari-jari, tinggi)] dengan uv dalam meter."""
        prof = np.asarray(prof, float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
        u = np.linspace(0, max(1, round(np.pi * prof[:, 0].max())), seg + 1)
        self.lathe(prof, seg, at, 'chest', lapis, uv=np.stack(np.broadcast_arrays(u[None], -s[:, None] / 2), -1), color=warna, **kw)

    def tiang(self, a, b, r, lapis=PAPAN, warna=KAYU, seg=5, ujung=None, tutup=False, **kw):
        """Batang bulat dari a ke b."""
        a, b, ujung = np.asarray(a, float), np.asarray(b, float), r if ujung is None else ujung
        long, u = np.linalg.norm(b - a), np.linspace(0, max(.5, round(np.pi * r * 2) / 2), seg + 1)
        self.tube([a, b], [r, ujung], seg, cap=(tutup, tutup and ujung > .01), uv=np.stack(np.broadcast_arrays(u[None], np.array([[0], [long / 2]])), -1), layer=lapis, color=warna, **kw)

    def atap(self, at, w, d, h, lapis, warna, nok=None, lift=.25, cekung=.16, jurai=True, bawah=True, puncak=0.):
        """Atap limasan dengan lereng cekung dan sudut terangkat. `nok` = setengah panjang bubungan; `puncak` = setengah lebar puncak yang dibiarkan rata."""
        at, nok = np.asarray(at, float), max((w - d) / 2, .02) if nok is None else nok
        t, s = np.linspace(0, 1, 2 if self.jauh else 4), np.linspace(-1, 1, 3 if self.jauh else 7)
        hx, hz, y = w / 2 + (nok - w / 2) * t, d / 2 + (puncak - d / 2) * t, h * (t - cekung * np.sin(np.pi * t))
        for k in range(4):
            a, b = (hx, hz) if k % 2 == 0 else (hz, hx)
            P = np.stack([np.outer(a, s), y[:, None] + lift * np.outer((1 - t) ** 2, np.abs(s) ** 3), np.repeat(b[:, None], len(s), 1)], -1)
            turun = np.concatenate([[0], np.cumsum(np.hypot(np.diff(b), np.diff(y)))])
            self.grid(P @ rot('y', k * np.pi / 2).T + at, uv=np.stack([P[..., 0] / 2, np.repeat(-turun[:, None] / 2, len(s), 1)], -1), flip=True, layer=lapis, color=warna)
            if bawah and not self.jauh:  # kasau di bawah teritisan
                Q = np.stack([P[0], np.stack([P[0][:, 0] * .72, np.full(len(s), h * .10), P[0][:, 2] * .72], 1)])
                self.grid(Q @ rot('y', k * np.pi / 2).T + at - [0, .05, 0], uv=np.stack([Q[..., 0] / 2, Q[..., 2] / 2], -1), flip=False, layer=PAPAN, color=KAYU_TUA)
        if jurai and not self.jauh:
            c = gelapkan(warna, .72)
            for x in (-1, 1):
                for z in (-1, 1):
                    self.tube(np.stack([x * hx, y + lift * (1 - t) ** 2 + .05, z * hz], 1) + at, [.10, .10, .11, .11], 4, layer=POLOS, color=c)
            if nok > .3:
                self.kotak(at + [0, h - .06, 0], (nok * 2 + .3, .30, .26), POLOS, c)
        return h

    def pelana(self, at, w, d, h, lapis, warna, dinding, tebal=.10, cekung=.06, naik=0.):
        """Atap pelana, bubungannya membujur x. `naik` mengangkat kedua ujung bubungan."""
        at, x = np.asarray(at, float), np.linspace(-1, 1, 5 if naik and not self.jauh else 2)
        t = np.linspace(0, 1, 2 if self.jauh else 3)
        for s in (1, -1):
            P = np.stack([np.stack([x * w / 2 * (1 + naik * .10 * f), h * (f - cekung * np.sin(np.pi * f)) + naik * f * x ** 2, np.full(len(x), s * d / 2 * (1 - f))], 1) for f in t]) + at
            uv = np.stack([P[..., 0] / 2, np.repeat(-t[:, None] * np.hypot(d / 2, h) / 2, len(x), 1)], -1)
            self.grid(P, uv=uv, flip=s > 0, layer=lapis, color=warna)
            if not self.jauh:
                self.grid(P - [0, tebal, 0], uv=uv, flip=s < 0, layer=PAPAN, color=KAYU_TUA)
                self.sisi(np.array([P[0][0] - [0, tebal, 0], P[0][-1] - [0, tebal, 0], P[0][-1], P[0][0]])[:: s], POLOS, gelapkan(warna, .6))
        for s in (1, -1):
            q = np.array([[s * w * .46, 0, d * .47 * s], [s * w * .46, 0, -d * .47 * s], [s * w * .46, h * .93, 0]]) + at
            self.sisi(q, *dinding)
            if not self.jauh:  # papan angin
                for z in (-1, 1):
                    self.tiang(at + [s * w / 2, 0, z * d / 2], at + [s * w / 2 * (1 + naik * .10), h + naik, 0], .06, POLOS, gelapkan(warna, .7), 4)


# ---------- badan tembok ----------
def lereng(s, y):
    """Tambahan tebal muka tembok pada ketinggian y (meter)."""
    k = np.clip(1 - np.asarray(y, float) / (3.4 if s in ('jepang', 'nusantara', 'tenggara') else JAGA), 0, 1.3)
    return dict(jepang=1.25, india=.55, persia=.50, tenggara=.30, tiongkok=.38, korea=.22, portugal=.45).get(s, .18) * k ** (1.8 if s == 'jepang' else 1.)


def badan(m, s, xs, tinggi, H, cekung=lambda x, y: 0, ujung=(False, False), belakang=True):
    """Muka, punggung, dan puncak tembok sepanjang xs. `tinggi(x)` = puncaknya, `cekung(x, y)` = kedalaman kawah meriam."""
    G, xs = GAYA[s], np.asarray(xs, float)
    T, ys = np.array([tinggi(x) for x in xs]), np.array([BAWAH, .8, H] if m.jauh else [BAWAH, .8, .8 + (H - .8) * .36, .8 + (H - .8) * .72, H])
    for depan in (True, False) if belakang else (True,):
        P = np.zeros((len(ys), len(xs), 3))
        for i, x in enumerate(xs):
            y = np.minimum(ys, T[i]) if T[i] > 1 else np.linspace(BAWAH, T[i], len(ys))
            y = np.where(ys == ys[-1], T[i], np.minimum(y, T[i]))
            z = TEBAL / 2 + (lereng(s, y) if depan else .12 * (1 - y / H))
            P[:, i] = np.stack([np.full(len(ys), x), y, z - np.array([cekung(x, q) if depan else 0 for q in y])], 1)
        if not depan:
            P[..., 2] *= -1
        pos, faces, uv, lap, col = [], [], [], [], []
        for r in range(len(ys) - 1):
            for c in range(len(xs) - 1):
                q = np.array([P[r, c], P[r, c + 1], P[r + 1, c + 1], P[r + 1, c]])
                rusak = (T[c] < H - .1 or T[c + 1] < H - .1) and r == len(ys) - 2 or depan and any(cekung(*k[:2]) > .1 for k in q)
                l, w = (PUING, gelapkan(G['badan'][1], .86)) if rusak else G['kaki'] if r == 0 else G['badan']
                b = len(pos) * 4
                pos.append(q)
                faces += [[b, b + 1, b + 2], [b, b + 2, b + 3]] if depan else [[b + 2, b + 1, b], [b + 3, b + 2, b]]
                uv.append(np.stack([q[:, 0], -q[:, 1]], 1) / 2)
                lap += [l] * 4
                col += [gelapkan(w, .78 if k[1] < .3 else 1.) for k in q]
        m.add(np.concatenate(pos), faces, np.concatenate(uv), np.array(lap, float), np.array(col))
    G2 = (PUING, G['badan'][1])
    for c in range(len(xs) - 1):  # jalan jaga
        a, b, f = xs[c], xs[c + 1], TEBAL / 2
        utuh = T[c] > H - .1 and T[c + 1] > H - .1
        m.sisi([[a, T[c], f], [b, T[c + 1], f], [b, T[c + 1], -f], [a, T[c], -f]], *((LATERIT if s == 'tenggara' else BATU, gelapkan(G['kaki'][1], 1.05)) if utuh and s != 'stepa' else G2))
    for i, on, k in ((0, ujung[0], -1), (-1, ujung[1], 1)):
        if on:
            m.sisi(np.array([[xs[i], BAWAH, TEBAL / 2 * k], [xs[i], BAWAH, -TEBAL / 2 * k], [xs[i], T[i], -TEBAL / 2 * k], [xs[i], T[i], TEBAL / 2 * k]]), PUING, G['badan'][1])


def retakan(m, jalur, z, lebar=.03):
    """Garis retak tipis tepat di depan muka tembok."""
    for (a, b), (c, d) in zip(jalur, jalur[1:]):
        za, zc = z(b) + .015, z(d) + .015
        m.sisi([[a - lebar, b, za], [a + lebar, b, za], [c + lebar * .8, d, zc], [c - lebar * .8, d, zc]][:: 1 if d > b else -1], POLOS, GELAP)


def serpihan(m, s, n, rng, xz, besar=(.25, .7), dasar=lambda x, z: 0.):
    """Balok pecahan yang berserakan."""
    if m.jauh:
        n = n // 4
    for _ in range(n):
        (x, z), q = xz(rng), rng.uniform(*besar)
        R = rot('y', rng.uniform(0, 6.3)) @ rot('x', rng.uniform(-.6, .6)) @ rot('z', rng.uniform(-.5, .5))
        lap, w = GAYA[s]['badan']
        m.kotak((x, dasar(x, z) - q * .22, z), (q * 1.3, q * .7, q), lap, gelapkan(w, rng.uniform(.72, 1.0)), R=R, geser=tuple(rng.random(2)))


def tumpukan(m, s, w, d, tinggi, rng, n=(13, 6), kasar=.16):
    """Gundukan puing rendah selebar w. Mengembalikan fungsi tingginya."""
    nx, nz = (n[0] // 2 + 1, 4) if m.jauh else n
    N = rng.uniform(-kasar, kasar, (nz, nx))
    x, z = np.linspace(-w / 2, w / 2, nx), np.linspace(-d / 2, d / 2, nz)
    h = lambda a, b: tinggi(a) * np.clip(1 - (2 * abs(b) / d) ** 2, 0, 1) ** .8 - .06
    P = np.array([[[a + (N[j, i] if 0 < i < nx - 1 else 0), h(a, b) + (N[j, i] * min(1, tinggi(a)) if 0 < j < nz - 1 else 0), b + N[j, i]] for i, a in enumerate(x)] for j, b in enumerate(z)])
    m.grid(P, uv=P[..., [0, 2]] / 2, layer=PUING, color=gelapkan(GAYA[s]['badan'][1], .80))
    return h


# ---------- puncak tembok tiap budaya ----------
def lubang(m, x, y, z, w=.14, h=.42):
    if not m.jauh:
        m.sisi([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], POLOS, GELAP)


def gigi(m, s, x, y, z, w=None, k=1.):
    """Satu gigi tembok di (x, y, z); z = tengah tebalnya."""
    lap, c = GAYA[s]['badan']
    j = m.jauh
    if s == 'tiongkok':
        m.kotak((x, y, z), (1.45 * k, 1.75, .55), lap, c)
        if not j:
            m.kotak((x, y + 1.75, z), (1.58 * k, .16, .70), BATU, (.60, .59, .56), buang='', puncak=.82)
            lubang(m, x, y + .75, z + .29, .20, .34)
    elif s == 'korea':
        m.kotak((x, y, z), (1.72 * k, 1.15, .62), lap, c, buang='ba')
        m.pelana((x, y + 1.13, z), 1.86 * k, 1.0, .34, *GAYA[s]['atap'], (POLOS, GAYA[s]['kaki'][1])) if not j else m.kotak((x, y + 1.13, z), (1.86 * k, .34, 1.0), *GAYA[s]['atap'], puncak=.5)
        lubang(m, x, y + .45, z + .33, .20, .30)
    elif s == 'india':
        w = .56 * k
        m.prisma([[-w, 0], [w, 0], [w, .95], [w * .62, 1.38], [0, 1.72], [-w * .62, 1.38], [-w, .95]], -.28, .28, lap, c, (x, y, z), belakang=not j)
        lubang(m, x, y + .45, z + .30)
    elif s == 'persia':
        w = .58 * k
        m.prisma([[-w, 0], [w, 0], [w, .70], [w * .64, .70], [w * .64, 1.08], [w * .30, 1.08], [w * .30, 1.44], [-w * .30, 1.44], [-w * .30, 1.08], [-w * .64, 1.08], [-w * .64, .70], [-w, .70]], -.25, .25, lap, c, (x, y, z), belakang=not j)
        lubang(m, x, y + .35, z + .27)


    elif s == 'portugal':  # gigi persegi dengan tutup miring
        m.kotak((x, y, z), (1.02 * k, 1.35, .62), lap, c, buang='ba' if not j else 'b')
        if not j:
            m.kotak((x, y + 1.35, z), (1.10 * k, .30, .70), BATU, GAYA[s]['badan'][1], puncak=.72)
        lubang(m, x, y + .45, z + .33, .14, .55)


def pagar_kayu(m, s, xs, y0, y1, z, patah=lambda x: 1.):
    """Pagar kayu bulat (nusantara) atau papan jati berujung daun (tenggara) di atas kaki bata atau laterit."""
    if m.jauh:
        for a, b in zip(xs, xs[1:]):
            q = y0 + (y1 - y0) * patah((a + b) / 2)
            for k in (1, -1):
                m.sisi([[a, y0, z + .12 * k], [b, y0, z + .12 * k], [b, q, z + .04 * k], [a, q, z + .04 * k]][::k], BALOK if s == 'nusantara' else PAPAN, KAYU if s == 'nusantara' else JATI)
        return
    w = (xs[-1] - xs[0]) / round((xs[-1] - xs[0]) / (.34 if s == 'nusantara' else .50))
    for i in range(round((xs[-1] - xs[0]) / w)):
        x, k = xs[0] + (i + .5) * w, patah(xs[0] + (i + .5) * w)
        h = (y1 - y0) * k + .10 * np.sin(i * 2.4 + x) * (s == 'nusantara')
        if h < .15:
            continue
        nada = .80 + .20 * ((i * 7) % 5) / 4
        if s == 'nusantara':
            c = gelapkan(KAYU, nada)
            m.tiang((x, y0, z), (x, y0 + h - .28, z), w * .50, PAPAN, c, 5)
            m.tiang((x, y0 + h - .28, z), (x, y0 + h + .12, z), w * .50, POLOS, gelapkan((.74, .56, .36), nada) if k > .98 else GELAP, 5, ujung=.015)
        else:
            q, c = w * .47, gelapkan(JATI, nada)
            m.prisma([[-q, 0], [q, 0], [q, h - .45], [0, h], [-q, h - .45]] if k > .98 else [[-q, 0], [q, 0], [q, h - .3], [0, h - .5], [-q, h]], -.06, .06, PAPAN, c, (x, y0, z))
    if patah(0) > .98:
        for y in (y0 + .55, y1 - .75):
            m.kotak(((xs[0] + xs[-1]) / 2, y, z - .20), (xs[-1] - xs[0], .16, .14), PAPAN, KAYU_TUA, buang='lr', baring=True)


def puncak_tembok(m, s, ada):
    """Bagian atas tembok selebar 4 m. `ada(x)` = 0..1 seberapa utuh di sekitar x."""
    lap, c = GAYA[s]['badan']
    j, f = m.jauh, TEBAL / 2
    if s in ('tiongkok', 'korea', 'india', 'persia', 'portugal'):
        for x in {'tiongkok': (-1, 1), 'korea': (-1, 1)}.get(s, (-4 / 3, 0, 4 / 3)):
            if ada(x) > .98:
                gigi(m, s, x, JAGA, f - .30)
        if ada(0) > .98:
            if not j:
                m.kotak((0, JAGA - .34, f + .06), (4, .20, .30), BATU, GAYA[s]['kaki'][1], buang='lr')
            if s == 'tiongkok':
                m.kotak((0, JAGA, f - .30), (4, .62, .50), lap, c, buang='blr')
            utuh = [q for q in np.arange(-1.5, 2) if min(ada(q - .5), ada(q), ada(q + .5)) > .98]  # pagar dalam; tidak menjembatani tembok yang gugur
            for q, w in [(0, 4)] if len(utuh) == 4 else [(q, 1) for q in utuh]:
                m.kotak((q, JAGA, .22 - f), (w, .75 if s != 'persia' else .9, .40), lap, c, buang='b' + ('l' if q - 1 in utuh or w == 4 or q == -1.5 else '') + ('r' if q + 1 in utuh or w == 4 or q == 1.5 else ''))
        if s == 'persia' and ada(0) > .98:  # penyangga setengah bundar
            a = np.linspace(-np.pi / 2, np.pi / 2, 4 if j else 7)
            y = np.array([BAWAH, .8, JAGA - .6, JAGA - .34])
            r = np.array([.95, .82, .50, .30])
            P = np.stack([np.outer(r, np.sin(a)), np.repeat(y[:, None], len(a), 1), f - .1 + lereng(s, y)[:, None] * .8 + np.outer(r, np.cos(a))], -1)
            m.grid(P, uv=np.stack(np.broadcast_arrays(a[None] * .45, -y[:, None] / 2), -1), flip=True, layer=lap, color=c)
    elif s == 'jepang':
        atas, x = JAGA - .45, 0
        ruas = [(-1, 2, ada(-1)), (1, 2, ada(1))] if ada(0) < .98 else [(0, 4, 1)]
        for x, w, k in ruas:
            if k < .98:
                continue
            z = f - .55
            m.kotak((x, 3.3, z), (w, .62, .42), PAPAN, (.17, .15, .14), buang='balr')
            m.kotak((x, 3.92, z), (w, atas - 3.92, .36), PLESTER, LUMPUR, buang='ba')
            m.pelana((x, atas - .02, z), w + (0 if w > 3 else .1), 1.15, .42, *GAYA[s]['atap'], (PLESTER, LUMPUR))
            for q in np.arange(x - w / 2 + .5, x + w / 2, 1.0):
                lubang(m, q, 4.12, z + .19, .22, .22 if int(round(q * 2)) % 4 else .36)
            if not j:
                m.kotak((x, atas + .36, z), (w, .14, .22), POLOS, gelapkan(GAYA[s]['atap'][1], .7), buang='blr')
                m.tiang((x, 3.3, z - 1.1), (x, 4.6, z - .2), .07, PAPAN, KAYU_TUA, 4)
    elif s in ('nusantara', 'tenggara'):
        dasar = 3.0
        m.kotak((0, dasar - .02, 0), (4, .22, TEBAL + .30), BATA if s == 'nusantara' else BATU, gelapkan(c, .9), buang='blr') if ada(0) > .98 else None
        if s == 'nusantara' and not j:  # pilaster dan pelipit bata
            for x in (-1.5, .5):
                m.kotak((x, .8, f + .08), (.5, 2.0, .22), lap, gelapkan(c, .92), buang='bak')
            m.kotak((0, .72, f + .12), (4, .18, .34), lap, gelapkan(c, .8), buang='lrk')
        pagar_kayu(m, s, np.linspace(-2, 2, 5), dasar + .15, 5.75, f - .30, ada)
        if ada(0) > .98:  # lantai jaga dari papan
            m.kotak((0, 4.30, -.10), (4, .12, 1.5), PAPAN, KAYU, buang='lr' if j else '')
            if not j:
                for x in (-1.6, .4):
                    m.tiang((x, dasar, -.75), (x, 4.95, -.75), .08, PAPAN, KAYU_TUA, 4)
                m.tiang((-2, 4.95, -.75), (2, 4.95, -.75), .05, PAPAN, KAYU_TUA, 4)


# ---------- tembok ----------
def gerobak(m, keadaan):
    """Satu gerobak ordu dengan papan perisai tinggi; lingkar gerobak dirangkai rantai."""
    j, k = m.jauh, keadaan
    m.kotak((0, .95, 0), (3.7, .22, 1.7), PAPAN, KAYU_TUA, buang='', baring=True)
    for z in (.95, -.95):
        for x in (-1.25, 1.25):
            if k == 2 and x > 0 and z > 0:
                continue
            roda(m, (x, .78, z), .78, 'z', 6 if j else 12)
    warna = (KAYU, gelapkan(KAYU, .82), (.60, .44, .28))
    for i in range(7):  # papan perisai
        x, h = -1.74 + i * .58, (3.05 + .22 * (i % 2)) * (1 if k == 0 or i not in ((2, 3) if k == 1 else (1, 2, 3, 5)) else (.45, .62, .30, .55)[i % 4])
        m.kotak((x, 1.15, .82), (.54, h, .12), PAPAN, warna[i % 3], R=rot('x', -.05), team=0)
        if not j and h > 2.5 and i % 2 == 0:
            m.sisi([[x - .20, 2.3, .89], [x + .20, 2.3, .89], [x + .20, 3.7, .97], [x - .20, 3.7, .97]], KAIN, KAPUR, team=1.)
    m.kotak((0, 1.17, -.55), (3.4, .75, .10), PAPAN, KAYU_TUA, baring=True)
    if k < 2:
        m.kotak((0, 2.05, .70), (3.9, .14, .12), PAPAN, KAYU_TUA, baring=True)
        m.kotak((0, 3.45, .86), (3.9, .14, .12), PAPAN, KAYU_TUA, baring=True)
    if not j:
        m.putar([(.62, 0), (.70, .3), (.45, .62), (0, .75)], 8, (-.8, 1.17, -.05), KAIN, (.70, .62, .48))
        m.putar([(.42, 0), (.46, .3), (.25, .5), (0, .55)], 7, (.75, 1.17, -.1), KAIN, (.52, .42, .30))
        m.tiang((1.85, 1.1, -.4), (1.85, 5.1, -.4), .045, PAPAN, KAYU, 4)
        m.tiang((1.85, 5.0, -.4), (1.85, 4.3, -.4), .16, KAIN, (.16, .13, .12), 6, ujung=.05)
        m.tiang((-2, .95, .3), (-1.7, .95, .3), .06, BESI, BESI_TUA, 4)


def roda(m, at, r, sumbu, seg=12, lebar=.14, jari=6):
    """Roda kayu berjari-jari dengan ban besi; porosnya sejajar `sumbu`."""
    R = rot('x', np.pi / 2) if sumbu == 'z' else rot('z', np.pi / 2)
    if m.jauh:
        m.lathe([(0, -lebar / 2), (r, -lebar / 2), (r, lebar / 2), (0, lebar / 2)], seg, at, 'chest', PAPAN, R=R, color=KAYU_TUA)
        return
    m.lathe([(r * .80, lebar / 2), (r * .80, -lebar / 2), (r * .98, -lebar / 2), (r * .98, lebar / 2), (r * .80, lebar / 2)], seg, at, 'chest', POLOS, R=R, color=KAYU_TUA)
    m.lathe([(r, -lebar * .4), (r, lebar * .4)], seg, at, 'chest', BESI, R=R, color=BESI_TUA)
    m.lathe([(0, -lebar), (r * .20, -lebar), (r * .20, lebar), (0, lebar)], 6, at, 'chest', POLOS, R=R, color=KAYU)
    for i in range(jari):
        S = R @ rot('y', i * 2 * np.pi / jari)
        m.kotak(np.asarray(at) + S @ [0, -.04, 0] + S @ [0, 0, r * .5], (.09, .08, r * .72), POLOS, KAYU, buang='dk', R=S)


def dinding(s, keadaan=0, jauh=False):
    """Ruas tembok 4 m. keadaan 0 utuh, 1 retak, 2 rusak berat. Kedua ujungnya selalu setinggi ruas utuh, jadi keadaan boleh berselang-seling."""
    m, rng = Bentuk(jauh), np.random.default_rng([1405, 7, keadaan])
    if s == 'stepa':
        gerobak(m, keadaan)
        return m
    H = 3.3 if s == 'jepang' else 3.0 if s in ('nusantara', 'tenggara') else JAGA
    if keadaan == 0:
        xs, tinggi, cekung, ada = [-2, 0, 2] if jauh else [-2, -1, 0, 1, 2], lambda x: H, lambda x, y: 0, lambda x: 1.
    else:
        xs = np.linspace(-2, 2, 5 if jauh else 9)
        dalam = {1: {.5: .5, 1.0: .85, 1.5: .4}, 2: {-1.5: .7, -1.0: 1.6, -.5: 2.5, 0.: 2.2, .5: 2.6, 1.0: 1.3, 1.5: .5}}[keadaan]
        tinggi = lambda x: H - dalam.get(round(float(x), 2), 0) * H / JAGA
        kawah = {1: [(-.9, H * .55, .75, .34)], 2: [(-.8, H * .30, .8, .40), (1.1, H * .45, .9, .45)]}[keadaan]
        cekung = lambda x, y: sum(d * smooth(1.35 - np.hypot(x - a, y - b) / r) for a, b, r, d in kawah)
        ada = lambda x: float(np.interp(x, xs, [1 - dalam.get(round(float(q), 2), 0) / 3 for q in xs])) if s in ('nusantara', 'tenggara') else 1. if abs(tinggi(round(x * 2) / 2) - H) < .1 and (keadaan == 1 or abs(x) > 1.9) else 0.
    badan(m, s, xs, tinggi, H, cekung)
    puncak_tembok(m, s, ada)
    if keadaan and not jauh:
        z = lambda y: TEBAL / 2 + float(lereng(s, y))
        retakan(m, [(1.0, H * .84), (.75, H * .66), (1.05, H * .5), (.8, H * .3), (1.0, H * .14)], z, .026)
        retakan(m, [(-.9, H * .30), (-1.25, H * .2), (-1.1, H * .08)], z, .02)
        if keadaan == 2:
            retakan(m, [(-1.5, H * .82), (-1.7, H * .6), (-1.45, H * .45), (-1.6, H * .25)], z, .03)
        serpihan(m, s, 4 + 8 * (keadaan - 1), rng, lambda r: (r.uniform(-1.7, 1.7), TEBAL / 2 + float(lereng(s, 0)) + r.uniform(.1, .9)), (.18, .5))
    return m


def runtuhan(s, jauh=False):
    """Ruas 16 m yang sudah jebol: sisa tembok di kedua ujung, gundukan rendah di tengah supaya pasukan bisa lewat."""
    m, rng = Bentuk(jauh), np.random.default_rng([1405, 8])
    if s == 'stepa':
        for x, t in ((-5.2, .5), (4.6, -.8)):
            i = len(m.parts)
            gerobak(m, 2)
            m.pindah(i, (x, .25, .4), rot('y', t) @ rot('z', .28 * np.sign(x)))
        for _ in range(4 if jauh else 14):
            m.kotak((rng.uniform(-6, 6), .02, rng.uniform(-1.8, 1.8)), (rng.uniform(1, 2.6), .1, .4), PAPAN, gelapkan(KAYU, rng.uniform(.5, 1)), R=rot('y', rng.uniform(0, 3)) @ rot('z', rng.uniform(-.1, .1)), baring=True)
        return m
    H = 3.3 if s == 'jepang' else 3.0 if s in ('nusantara', 'tenggara') else JAGA
    for k in (-1, 1):
        t = {8: H * .96, 7.4: H * .90, 6.9: H * .62, 6.4: H * .66, 5.8: H * .34, 5.2: .5}
        xs = sorted(k * x for x in t)
        badan(m, s, xs, lambda x: t[round(abs(x), 1)], H * 2, ujung=(k > 0, k < 0))
    h = tumpukan(m, s, 13.5, 6.4, lambda x: .55 + 1.1 * smooth((abs(x) - 3.4) / 3), rng, (19, 7))
    serpihan(m, s, 34, rng, lambda r: ((lambda a: a if abs(a) > 3 or r.random() < .35 else a * 2)(r.uniform(-6.5, 6.5)), r.uniform(-2.6, 3.2)), (.25, .8), h)
    if s in ('nusantara', 'tenggara') and not jauh:
        for _ in range(9):
            x, a = rng.uniform(-6, 6), rng.uniform(0, 6.3)
            m.tiang((x, .5, rng.uniform(-1, 2)), (x + np.cos(a) * 1.8, .5 + rng.uniform(-.2, .5), np.sin(a) * 1.8), .13, PAPAN, gelapkan(KAYU, rng.uniform(.5, 1)), 5, tutup=True)
    if s in ('jepang', 'korea') and not jauh:
        for x in (-4.6, 3.9):
            i = len(m.parts)
            m.pelana((0, 0, 0), 2.2, 1.1, .4, *GAYA[s]['atap'], (PLESTER, LUMPUR if s == 'jepang' else KAPUR))
            m.pindah(i, (x, .7, 1.7), rot('y', x) @ rot('x', .5))
    return m


# ---------- menara ----------
def keliling(m, hx, hz, ys, lapis, warna, at=(0, 0, 0), kaki=None, sela=1):
    """Dinding empat sisi; hx, hz = setengah lebar tiap ketinggian ys. `kaki` = (lapis, warna) baris terbawah."""
    ys, at = np.asarray(ys, float), np.asarray(at, float)
    hx, hz = np.broadcast_to(hx, len(ys)), np.broadcast_to(hz, len(ys))
    for k in range(4):
        R, a, b = rot('y', k * np.pi / 2), hx if k % 2 == 0 else hz, hz if k % 2 == 0 else hx
        for i in range(len(ys) - 1):
            l, c = kaki if kaki and i == 0 else (lapis, warna)
            P = np.stack([np.stack([np.linspace(-1, 1, sela + 1) * a[q], np.full(sela + 1, ys[q]), np.full(sela + 1, b[q])], 1) for q in (i, i + 1)])
            m.grid(P @ R.T + at, uv=np.stack([P[..., 0] / 2, -P[..., 1] / 2], -1), flip=True, layer=l, color=c)


def lantai(m, hx, hz, y, lapis, warna, at=(0, 0)):
    m.sisi(np.array([[-hx, y, hz], [hx, y, hz], [hx, y, -hz], [-hx, y, -hz]]) + [at[0], 0, at[1]], lapis, warna)


def deret_gigi(m, s, hx, hz, y, n, k=1.):
    """Gigi tembok di keempat tepi panggung persegi."""
    for sisi in range(4):
        a, b, i = (hx, hz, len(m.parts)) if sisi % 2 == 0 else (hz, hx, len(m.parts))
        c = max(1, round(n * a / hx))
        for x in np.linspace(-a, a, 2 * c + 1)[1::2]:
            gigi(m, s, x, y, b - .28, k=k * a / c / (.98 if s in ('tiongkok', 'korea') else .70))
        m.pindah(i, R=rot('y', sisi * np.pi / 2))


def balai(m, hx, hz, y, h, nx, nz, warna, r=.13, lapis=POLOS):
    """Tiang-tiang di tepi persegi."""
    for x in np.linspace(-hx, hx, nx):
        for z in np.linspace(-hz, hz, nz):
            if abs(x) > hx - .01 or abs(z) > hz - .01:
                m.tiang((x, y, z), (x, y + h, z), r, lapis, warna, 4 if m.jauh else 7)


def jendela(m, x, y, z, w, h, jeruji=4, turn=0., bingkai=KAYU_TUA):
    i = len(m.parts)
    m.sisi([[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]], POLOS, GELAP)
    if not m.jauh:
        for q in np.linspace(-w / 2, w / 2, jeruji + 1):
            m.kotak((q, 0, .03), (.06, h, .06), POLOS, bingkai, buang='abk')
        for q in (0, h):
            m.kotak((0, q - .04, .04), (w + .12, .08, .08), POLOS, bingkai, buang='k')
    m.pindah(i, (0, 0, 0))
    m.pindah(i, rot('y', turn) @ [x, y, z], rot('y', turn))


def irimoya(m, y, w, d, h, s, lift=.3, dinding=None, naik=.16):
    """Atap limasan berpuncak pelana (Tiongkok, Korea, Jepang)."""
    lap, c = GAYA[s]['atap']
    nok, pz = w * .34, d * .20
    m.atap((0, y, 0), w, d, h * .52, lap, c, nok=nok, puncak=pz, lift=lift, cekung=.10)
    m.pelana((0, y + h * .46, 0), nok * 2 + .35, pz * 2 + .5, h * .54, lap, c, dinding or (PLESTER, LUMPUR if s == 'jepang' else KAPUR), naik=naik)
    if m.jauh:
        return
    g = gelapkan(c, .66)
    m.kotak((0, y + h - .02, 0), (nok * 2 + .4, .26, .26), POLOS, g)
    for x in (-1, 1):
        if s != 'jepang':
            m.prisma([[-.24, 0], [.24, 0], [.30, .42], [.10, .78], [-.12, .60], [-.28, .40]], -.10, .10, POLOS, g, (x * (nok + .12), y + h + .05, 0))


def menara(s, jauh=False):
    """Menara beralas 6 m."""
    m, G = Bentuk(jauh), GAYA[s]
    lap, c = G['badan']
    atap, ca = G['atap']
    if s == 'tiongkok':
        keliling(m, [3.35, 3.2, 3.0], [3.35, 3.2, 3.0], [BAWAH, .8, 6.2], lap, c, kaki=G['kaki'])
        m.kotak((0, 5.85, 0), (6.25, .2, 6.25), BATU, G['kaki'][1], buang='')
        lantai(m, 3, 3, 6.2, BATU, G['kaki'][1])
        deret_gigi(m, s, 3, 3, 6.2, 2, .92)
        keliling(m, 1.75, 1.75, [6.2, 7.1, 8.7], PAPAN, MERAH, kaki=(lap, c))
        balai(m, 2.15, 2.15, 6.2, 2.5, 3, 3, MERAH)
        for k in range(4):
            jendela(m, 0, 7.4, 1.77, 1.3, .9, 5, k * np.pi / 2)
        m.atap((0, 8.55, 0), 5.6, 5.6, .85, atap, ca, nok=1.5, puncak=1.5, lift=.34, cekung=.10)
        keliling(m, 1.45, 1.45, [9.2, 10.0], PAPAN, MERAH)
        irimoya(m, 9.9, 4.8, 4.4, 1.9, s, .36, (PAPAN, MERAH))
    elif s == 'korea':
        keliling(m, [3.2, 3.1, 3.0], [3.2, 3.1, 3.0], [BAWAH, .8, 6.0], lap, c, kaki=G['kaki'], sela=1)
        lantai(m, 3, 3, 6.0, BATU, G['kaki'][1])
        deret_gigi(m, s, 3, 3, 6.0, 2, .9)
        balai(m, 2.0, 2.0, 6.0, 2.7, 3, 3, (.55, .20, .14), .15)
        m.kotak((0, 6.0, 0), (4.0, .55, 4.0), PAPAN, (.22, .42, .36))
        m.kotak((0, 8.35, 0), (4.5, .34, 4.5), PAPAN, (.20, .44, .38), buang='', baring=True)
        if not jauh:
            for k in range(4):
                i = len(m.parts)
                for x in np.linspace(-1.9, 1.9, 5):
                    m.kotak((x, 8.6, 2.45), (.20, .22, .7), POLOS, (.70, .30, .18) if round(x * 4) % 2 else (.24, .50, .42))
                m.pindah(i, R=rot('y', k * np.pi / 2))
        irimoya(m, 8.75, 6.6, 6.2, 2.3, s, .42, (PAPAN, (.55, .20, .14)))
    elif s == 'jepang':
        y = np.array([BAWAH, .8, 1.8, 3.3])
        q = 2.85 + np.array([1.05, .62, .25, 0])
        keliling(m, q, q, y, lap, c, kaki=G['kaki'])
        lantai(m, 2.85, 2.85, 3.3, PUING, c)
        for (a, b, y0, h), z in (((2.65, 2.65, 3.3, 2.6), 0), ((1.95, 1.95, 6.9, 2.0), 1)):
            keliling(m, a, b, [y0, y0 + h * .48, y0 + h], *((PLESTER, LUMPUR) if z else (PAPAN, PAPAN_JEPANG)), kaki=(PAPAN, gelapkan(PAPAN_JEPANG, .7)))
            for k in range(4):
                for x in ((-1.2, 1.2) if not z else (0,)):
                    jendela(m, x, y0 + h * .54, a + .02, .9 if not z else 1.3, .62, 4, k * np.pi / 2, (.62, .58, .52))
        m.atap((0, 5.8, 0), 7.2, 7.2, 1.25, atap, ca, nok=1.8, puncak=1.8, lift=.32, cekung=.10)
        irimoya(m, 8.8, 5.6, 5.2, 2.2, s, .34)
    elif s == 'nusantara':
        for (a, y0, h), k in zip(((3.2, BAWAH, 1.5), (2.95, .7, .3), (2.75, 1.0, 2.6), (2.95, 3.6, .3), (3.1, 3.9, .3)), (.86, .72, 1, .86, .74)):
            m.kotak((0, y0, 0), (a * 2, h, a * 2), lap, gelapkan(c, k))
        if not jauh:
            for k in range(4):
                i = len(m.parts)
                for x in (-1.9, 0, 1.9):
                    m.kotak((x, 1.0, 2.80), (.6, 2.6, .24), lap, gelapkan(c, .90), buang='bak')
                for x in (-2.75, 2.75):  # antefiks sudut
                    m.prisma([[-.34, 0], [.34, 0], [.26, .30], [.12, .42], [0, .85], [-.12, .42], [-.26, .30]], -.16, .16, lap, gelapkan(c, .92), (x, 4.2, 2.85))
                m.pindah(i, R=rot('y', k * np.pi / 2))
        balai(m, 2.1, 2.1, 4.2, 2.9, 3, 3, JATI, .13, PAPAN)
        m.kotak((0, 4.2, 0), (4.4, .9, 4.4), PAPAN, KAYU)
        m.kotak((0, 6.85, 0), (4.6, .22, 4.6), PAPAN, KAYU_TUA, buang='', baring=True)
        m.atap((0, 6.95, 0), 6.4, 6.4, 2.3, atap, ca, nok=.9, puncak=.02, lift=.10, cekung=.12)  # satu atap sirap; atap tumpang ijuk milik pelinggih (meru), bukan menara jaga
        m.kotak((0, 9.2, 0), (2.0, .16, .22), PAPAN, KAYU_TUA)
    elif s == 'tenggara':
        keliling(m, [3.2, 3.05, 2.75], [3.2, 3.05, 2.75], [BAWAH, .8, 4.2], lap, c, kaki=G['kaki'])
        m.kotak((0, 4.1, 0), (6.0, .28, 6.0), LATERIT, gelapkan(c, .8), buang='')
        for k in range(4):
            i = len(m.parts)
            pagar_kayu(m, s, np.linspace(-2.7, 2.7, 4), 4.35, 5.75, 2.65)
            m.pindah(i, R=rot('y', k * np.pi / 2))
        balai(m, 1.9, 1.9, 4.3, 3.1, 3, 3, (.62, .24, .14), .13)
        m.kotak((0, 7.3, 0), (4.2, .22, 4.2), PAPAN, JATI, buang='', baring=True)
        m.pelana((0, 7.35, 0), 6.2, 5.6, 2.9, atap, ca, (PAPAN, (.66, .30, .18)), naik=.30, cekung=.12)  # atap bersusun, chofa, dan puncak emas hanya untuk kuil dan istana
        if not jauh:
            m.kotak((0, 10.2, 0), (6.3, .16, .24), PAPAN, KAYU_TUA)
    elif s == 'india':
        seg = 8 if jauh else 14
        m.putar([(3.55, BAWAH), (3.35, .8)], seg, (0, 0, 0), *G['kaki'])
        m.putar([(3.35, .8), (2.8, 5.6), (3.0, 5.8), (3.0, 6.1)], seg, (0, 0, 0), lap, c)
        m.putar([(3.0, 6.1), (0, 6.12)], seg, (0, 0, 0), BATU, G['kaki'][1])
        for i in range(9):
            k = len(m.parts)
            gigi(m, s, 0, 6.1, 2.72, k=1.35)
            m.pindah(k, R=rot('y', i * 2 * np.pi / 9))
        balai(m, 1.15, 1.15, 6.1, 2.3, 2, 2, c, .15)
        m.kotak((0, 8.35, 0), (3.6, .16, 3.6), BATU, gelapkan(c, .9), buang='', puncak=.86)  # chhatri
        m.putar([(1.35, 0), (1.42, .15), (1.38, .55), (1.05, 1.05), (.45, 1.45), (.14, 1.62), (.16, 1.8), (0, 2.3)], seg, (0, 8.5, 0), atap, ca)
    elif s == 'portugal':  # menara persegi bertingkat dengan panggung meriam
        keliling(m, [3.45, 3.2, 2.95], [3.45, 3.2, 2.95], [BAWAH, .8, 6.6], lap, c, kaki=G['kaki'])
        m.kotak((0, 3.6, 0), (6.35, .22, 6.35), BATU, gelapkan(c, .92), buang='')
        m.kotak((0, 6.5, 0), (6.45, .30, 6.45), BATU, gelapkan(c, .92), buang='')
        lantai(m, 3.1, 3.1, 6.82, BATU, G['kaki'][1])
        deret_gigi(m, s, 3.2, 3.2, 6.8, 3)
        for k in range(4):
            jendela(m, 0, 4.4, 3.12, .55, 1.0, 2, k * np.pi / 2, gelapkan(c, .8))
        keliling(m, 1.5, 1.5, [6.8, 9.3], PLESTER, KAPUR)
        for k in range(4):
            jendela(m, 0, 7.6, 1.52, .6, .9, 2, k * np.pi / 2)
        m.atap((0, 9.2, 0), 4.0, 4.0, 1.5, atap, ca, nok=.1, puncak=.1, lift=0., cekung=.02)
    elif s == 'persia':
        seg = 8 if jauh else 14
        m.putar([(3.45, BAWAH), (3.25, .8)], seg, (0, 0, 0), *G['kaki'])
        m.putar([(3.25, .8), (2.75, 5.2)], seg, (0, 0, 0), lap, c)
        m.putar([(2.78, 5.2), (2.72, 6.0)], seg, (0, 0, 0), UKIR, (.62, .95, 1.))
        m.putar([(2.72, 6.0), (3.05, 6.5), (3.05, 6.9)], seg, (0, 0, 0), lap, c)
        m.putar([(3.05, 6.9), (0, 6.92)], seg, (0, 0, 0), PLESTER, c)
        for i in range(10):
            k = len(m.parts)
            gigi(m, s, 0, 6.9, 2.78, k=1.15)
            m.pindah(k, R=rot('y', i * 2 * np.pi / 10))
        m.putar([(1.55, 6.9), (1.50, 8.3)], seg, (0, 0, 0), PLESTER, gelapkan(c, 1.05))
        m.putar([(1.56, 8.3), (1.62, 8.6), (1.45, 9.3), (.85, 10.1), (.15, 10.6), (0, 11.2)], seg, (0, 0, 0), UKIR, (.70, 1., 1.))
        for k in range(4):
            jendela(m, 0, 7.2, 1.50, .6, .9, 2, k * np.pi / 2 + .4)
    return m


def menara_runtuh(s, jauh=False):
    m, rng, G = Bentuk(jauh), np.random.default_rng([1405, 9]), GAYA[s]
    n = 9 if jauh else 17
    a = np.linspace(0, 2 * np.pi, n)
    T = np.array([1.3 + 1.9 * abs(np.sin(q * 1.5 + .4)) + (.7 * np.sin(q * 5) if not jauh else 0) for q in a])
    T[-1] = T[0]
    r = (lambda q, k: k) if s in ('india', 'persia') else lambda q, k: k * min(1 / max(abs(np.sin(q)), abs(np.cos(q)), 1e-6), 1.38)
    for k, jari in ((1, (3.3, 3.05, 2.85)), (-1, (2.1, 2.1, 2.1))):
        P = np.array([[[np.sin(q) * r(q, w), y if y < 1 else T[i], np.cos(q) * r(q, w)] for i, q in enumerate(a)] for w, y in zip(jari, (BAWAH, .8, 9))])
        for i in (0, 1):
            m.grid(P[i:i + 2], uv=np.stack([np.repeat((a * 1.6)[None], 2, 0), -P[i:i + 2, :, 1] / 2], -1), flip=k > 0, layer=(G['kaki'] if i == 0 else G['badan'])[0], color=G['badan'][1])
    P = np.array([[[np.sin(q) * r(q, w), T[i] + d, np.cos(q) * r(q, w)] for i, q in enumerate(a)] for w, d in ((2.85, 0), (2.1, -.1))])
    m.grid(P, uv=P[..., [0, 2]] / 2, flip=True, layer=PUING, color=G['badan'][1])
    h = tumpukan(m, s, 9.5, 9.5, lambda x: 1.25 * np.clip(1.25 - abs(x) / 4.2, 0, 1), rng, (9, 9), .25)
    serpihan(m, s, 26, rng, lambda q: (lambda b, w: (np.cos(b) * w, np.sin(b) * w))(q.uniform(0, 6.3), q.uniform(.4, 4.6)), (.3, .9), h)
    if not jauh and s in ('nusantara', 'tenggara', 'tiongkok', 'korea', 'jepang'):
        for i in range(7):
            b = i * .9
            m.tiang((np.cos(b) * 1.2, .6, np.sin(b) * 1.2), (np.cos(b + .5) * 3.4, 1.4 + (i % 3) * .5, np.sin(b + .5) * 3.4), .13, PAPAN, gelapkan(KAYU_TUA, .7 + .1 * (i % 4)), 5, tutup=True)
        i = len(m.parts)
        m.pelana((0, 0, 0), 2.8, 2.2, .8, *G['atap'], (PAPAN, KAYU_TUA))
        m.pindah(i, (2.2, .9, 2.4), rot('y', .7) @ rot('x', .55) @ rot('z', -.2))
    return m


# ---------- gerbang ----------
BUKAAN = 4.2  # setengah lebar lubang gerbang


def daun(m, w, h, s, rusak=False):
    """Satu daun pintu; engselnya di x = 0, mukanya ke +z."""
    c = {'tiongkok': MERAH, 'korea': (.50, .20, .14), 'india': KAYU_TUA, 'jepang': (.30, .22, .16), 'tenggara': (.60, .26, .14)}.get(s, JATI)
    n = 6
    for i in range(n):
        x, k = (i + .5) * w / n, 1.
        if rusak and i in (3, 4):
            k = (.42, .60)[i - 3]
            m.kotak((x, h * (.80 if i == 3 else .86), 0), (w / n * .96, h * (.20 if i == 3 else .14), .14), PAPAN, gelapkan(c, .8))
        m.kotak((x, 0, 0), (w / n * .985, h * k, .16), PAPAN, gelapkan(c, .88 + .12 * (i % 2)), buang='blr' if k == 1 and not rusak else 'b')
    if m.jauh:
        return
    for y in (.14, .5, .84):
        if not rusak or y != .5:
            m.kotak((w / 2, h * y, .10), (w * .98, .20, .05), BESI, BESI_TUA, buang='bk', baring=True)
    if rusak:
        m.kotak((w * .28, h * .5, .10), (w * .5, .20, .05), BESI, BESI_TUA, buang='bk', baring=True)
    tajam = {'india': .24, 'tiongkok': .08, 'korea': .06}.get(s, .07)  # paku gajah di India, paku bundar di Tiongkok
    for iy, y in enumerate((.26, .38, .62, .74)):
        for x in np.linspace(.1, .9, 5):
            if rusak and .45 < x < .85:
                continue
            m.lathe([(.075, 0), (0, tajam)], 4, (x * w, h * y, .08), 'chest', BESI, R=rot('x', np.pi / 2), color=EMAS if s == 'tiongkok' else BESI_TUA)


def daun_gerbang(s, keadaan=0, jauh=False):
    """Kedua daun pintu gerbang(s). keadaan 0 tertutup, 1 pecah, 2 terbuka ke dalam."""
    m = Bentuk(jauh)
    h, z = dict(tiongkok=(5.6, .35), korea=(5.4, .35), jepang=(4.4, .45), nusantara=(4.6, .3), tenggara=(4.7, .4), india=(6.2, .35), persia=(6.9, .35), portugal=(5.6, .35))[s]
    for k in (-1, 1):
        i = len(m.parts)
        rusak = keadaan == 1 and k > 0
        daun(m, BUKAAN, h, s, rusak)
        if k > 0:  # daun kanan: cermin, engsel di x = +BUKAAN
            for p in m.parts[i:]:
                p['pos'] = p['pos'] * [-1, 1, 1]
                p['faces'] = p['faces'][:, ::-1]
        sudut = {0: 0., 1: -.10 * (k > 0), 2: 1.42}[keadaan]
        m.pindah(i, (k * BUKAAN, .02, z), rot('y', k * -sudut) @ rot('z', .035 * rusak))
    return m


def lengkung(kind, x, hs, rise):
    q = np.clip(np.abs(x) / BUKAAN, 0, 1)
    if kind == 'bulat':
        return hs + rise * np.sqrt(1 - q ** 2)
    if kind == 'lancip':
        return hs + rise * ((1 - q ** 2.4) ** .62 * .72 + .28 * (1 - q))
    return np.full_like(q, hs)


def massa(m, s, kind, hs, rise, atas, D, W=8., bingkai=None):
    """Bangunan gerbang masif dengan satu lubang lebar: dua pilar, pelengkung, dan panggung di atasnya."""
    G = GAYA[s]
    lap, c = G['badan']
    n = 1 if kind == 'datar' else 6 if m.jauh else 12
    x = BUKAAN * -np.cos(np.linspace(0, np.pi, n + 1)) if n > 1 else np.array([-BUKAAN, BUKAAN])
    y = lengkung(kind, x, hs, rise)
    f, miring = D / 2, lambda q: 0. if s == 'persia' else float(lereng(s, q)) * .8  # muka iwan tegak lurus
    for k in (1, -1):
        tulis = lambda P, l, w: m.sisi(np.array([[a * k, b, z * k] for a, b, z in P]), l, w)
        for sx in (-1, 1):
            a, b = sorted((sx * BUKAAN, sx * W))
            ya = [BAWAH, .8, hs, atas]
            for i in range(3):
                l, w = G['kaki'] if i == 0 else (lap, c)
                tulis([[a, ya[i], f + miring(ya[i])], [b, ya[i], f + miring(ya[i])], [b, ya[i + 1], f + miring(ya[i + 1])], [a, ya[i + 1], f + miring(ya[i + 1])]], l, w)
        for i in range(n):
            tulis([[x[i] * k, y[i], f + miring(y[i])], [x[i + 1] * k, y[i + 1], f + miring(y[i + 1])], [x[i + 1] * k, atas, f + miring(atas)], [x[i] * k, atas, f + miring(atas)]][:: k], lap, c)
        if bingkai and not m.jauh:  # batu lengkung di tepi lubang
            for i in range(n):
                p, q = np.array([x[i], y[i]]), np.array([x[i + 1], y[i + 1]])
                P, Q = (np.array([v[0] * 1.09, hs + (v[1] - hs) * 1.10 + .04]) for v in (p, q))
                zz = f + miring(hs) + .06
                tulis([[p[0] * k, p[1], zz], [q[0] * k, q[1], zz], [Q[0] * k, Q[1], zz], [P[0] * k, P[1], zz]][:: k], *bingkai)
    pj = f + miring(0)
    for i in range(n):  # langit-langit lubang
        m.sisi([[x[i], y[i], pj], [x[i], y[i], -pj], [x[i + 1], y[i + 1], -pj], [x[i + 1], y[i + 1], pj]], lap, gelapkan(c, .75))
    for sx in (-1, 1):
        for a, arah in ((BUKAAN, -sx), (W, sx)):
            h = hs if a == BUKAAN else atas
            m.sisi(np.array([[sx * a, BAWAH, pj * arah], [sx * a, BAWAH, -pj * arah], [sx * a, h, -pj * arah], [sx * a, h, pj * arah]]), lap, gelapkan(c, .85))
    lantai(m, W, f, atas, BATU, G['kaki'][1])


def gerbang(s, jauh=False):
    """Gerbang 16 m tanpa daun pintunya."""
    m, G = Bentuk(jauh), GAYA[s]
    lap, c = G['badan']
    atap, ca = G['atap']
    D = 5.
    if s == 'tiongkok':
        massa(m, s, 'bulat', 2.6, 3.0, 6.8, D, bingkai=(BATU, (.70, .69, .66)))
        for z, k in ((D / 2 - .3, 1), (.22 - D / 2, 0)):
            for x in np.linspace(-7.1, 7.1, 9) if k else ():
                gigi(m, s, x, 6.8, z, k=.86)
            m.kotak((0, 6.8, z), (16, .65, .45), lap, c)
        m.kotak((0, 6.42, 0), (16, .2, D + .3), BATU, G['kaki'][1], buang='lr')
        keliling(m, 5.0, 1.35, [6.8, 7.5, 9.7], PAPAN, MERAH, kaki=(lap, c))
        balai(m, 5.4, 1.75, 6.8, 2.9, 7, 2, MERAH, .16)
        for x in np.linspace(-3.6, 3.6, 5):
            for t in (0, np.pi):
                jendela(m, x, 7.9, 1.37, 1.1, 1.2, 4, t, (.80, .55, .25))
        m.kotak((0, 9.45, 0), (11.2, .3, 3.9), PAPAN, (.20, .40, .40), buang='', baring=True)
        m.atap((0, 9.6, 0), 13.4, 6.4, 1.1, atap, ca, nok=4.7, puncak=1.15, lift=.45, cekung=.10)
        keliling(m, 4.6, 1.1, [10.5, 11.5], PAPAN, MERAH)
        irimoya(m, 11.4, 12., 5.2, 2.3, s, .5, (PAPAN, MERAH), .22)
    elif s == 'korea':
        massa(m, s, 'bulat', 2.4, 3.0, 6.6, D, bingkai=(BATU, (.96, .93, .86)))
        for x in np.linspace(-7, 7, 8):
            gigi(m, s, x, 6.6, D / 2 - .35, k=1.)
        balai(m, 4.8, 1.6, 6.6, 2.9, 5, 2, (.55, .20, .14), .19)
        m.kotak((0, 6.6, 0), (9.6, .6, 3.2), PAPAN, (.22, .42, .36))
        for y in (9.1, 9.4):
            m.kotak((0, y, 0), (10.6 + (y - 9.1) * 2, .26, 4.2 + (y - 9.1) * 2), PAPAN, (.20, .46, .40) if y < 9.2 else (.62, .24, .16), buang='', baring=True)
        if not jauh:
            for x in np.linspace(-5, 5, 11):
                for z in (-1, 1):
                    m.kotak((x, 9.55, z * 2.35), (.24, .26, .7), POLOS, (.24, .50, .42))
        m.atap((0, 9.7, 0), 13., 6.4, 1.1, atap, ca, nok=4.4, puncak=1.1, lift=.5, cekung=.10)
        keliling(m, 4.3, 1.05, [10.6, 11.4], PAPAN, (.55, .20, .14))
        irimoya(m, 11.3, 11.4, 5.2, 2.3, s, .55, (PAPAN, (.55, .20, .14)), .24)
    elif s == 'jepang':
        for k in (-1, 1):  # sayap batu kali di kiri dan kanan
            i = len(m.parts)
            y = np.array([BAWAH, .8, 2.2, 4.4])
            keliling(m, 1.85 + np.array([.75, .45, .18, 0]), 2.4 + np.array([.9, .55, .2, 0]), y, lap, c, kaki=G['kaki'])
            m.pindah(i, (k * 6.3, 0, 0))
        for x in (-BUKAAN - .1, BUKAAN + .1):
            for z in (-1.6, .5):
                m.kotak((x, BAWAH, z), (.55, 5.2, .6), PAPAN, (.30, .22, .16))
        m.kotak((0, 4.4, .5), (11.6, .75, .75), PAPAN, (.32, .24, .17), buang='', baring=True)
        m.kotak((0, 4.4, -1.6), (11.6, .6, .6), PAPAN, (.28, .20, .14), buang='', baring=True)
        m.kotak((0, 5.1, 0), (13.4, .26, 5.0), PAPAN, (.26, .20, .15), buang='', baring=True)
        keliling(m, 6.2, 2.15, [5.36, 6.4, 7.9], PLESTER, LUMPUR, kaki=(PAPAN, PAPAN_JEPANG))
        for x in (-4.4, -1.5, 1.5, 4.4):
            for t in (0, np.pi):
                jendela(m, x, 6.6, 2.17, 1.7, .8, 6, t, (.62, .58, .52))
        irimoya(m, 7.8, 15.4, 7.0, 3.6, s, .45, naik=.16)
    elif s == 'nusantara':  # candi bentar: satu candi terbelah dua
        for k in (-1, 1):
            i = len(m.parts)
            y = BAWAH
            for w, d, h, g in ((3.7, 4.6, 1.5, .80), (3.4, 4.2, .3, .68), (3.0, 3.7, 2.5, 1.), (3.3, 4.0, .28, .80), (3.5, 4.2, .28, .68), (2.7, 3.3, 1.05, 1.), (2.95, 3.6, .24, .74), (2.1, 2.6, .95, 1.), (2.35, 2.9, .22, .74), (1.5, 1.9, .85, 1.), (1.7, 2.1, .2, .74), (.9, 1.2, .8, 1.), (1.05, 1.35, .16, .74), (.45, .7, .75, .95)):
                m.kotak((BUKAAN + w / 2, y, 0), (w, h, d), lap, gelapkan(c, g), buang='b')
                if h < .3 and not jauh and w > 1.2:  # antefiks di sudut tiap tingkat
                    for z in (-1, 1):
                        m.prisma([[-.26, 0], [.26, 0], [.20, .26], [0, .62], [-.20, .26]], -.12, .12, lap, gelapkan(c, .9), (BUKAAN + w - .28, y + h, z * (d / 2 - .16)))
                y += h
            if not jauh:
                for z, t in ((1.86, 0), (-1.86, np.pi)):  # relung bertabur ukiran
                    m.kotak((BUKAAN + 1.5, 1.35, z), (1.5, 1.9, .16), lap, gelapkan(c, .88), buang='b')
                    m.kotak((BUKAAN + 1.5, 1.55, z * 1.05), (.85, 1.3, .10), PLESTER, (.72, .62, .48), buang='b')
                m.kotak((BUKAAN + .06, .7, 0), (.14, 4.4, 3.2), PLESTER, gelapkan(c, 1.05), buang='b')  # belahan yang licin
            m.pindah(i, R=np.diag([k, 1, k]))
        for x in (-BUKAAN + .18, BUKAAN - .18):
            m.kotak((x, BAWAH, .2), (.36, 6.0, .40), PAPAN, JATI)
        m.kotak((0, 4.75, .2), (BUKAAN * 2, .30, .36), PAPAN, KAYU_TUA, buang='', baring=True)
    elif s == 'tenggara':
        massa(m, s, 'datar', 5.0, 0, 5.8, D)
        m.kotak((0, 4.75, 0), (BUKAAN * 2, .3, D * .9), PAPAN, KAYU_TUA, buang='', baring=True)
        for x in (-BUKAAN + .2, BUKAAN - .2):
            m.kotak((x, BAWAH, .4), (.42, 5.7, .5), PAPAN, (.62, .24, .14))
        m.kotak((0, 5.8, 0), (16.3, .25, D + .5), LATERIT, gelapkan(c, .8), buang='')
        for k in (0, 1):
            i = len(m.parts)
            pagar_kayu(m, s, np.linspace(-8, 8, 5), 6.0, 7.1, D / 2 - .1)
            m.pindah(i, R=rot('y', k * np.pi))
        balai(m, 4.6, 1.6, 6.0, 2.6, 5, 2, (.62, .24, .14), .16)
        m.kotak((0, 8.5, 0), (10, .26, 3.8), PAPAN, JATI, buang='', baring=True)
        for w, d, y, h in ((13.0, 6.0, 8.55, 2.5), (9., 4.6, 9.5, 2.7)):
            m.pelana((0, y, 0), w, d, h, atap, ca, (PAPAN, (.66, .30, .18)), naik=.45, cekung=.12)
        m.putar([(.9, 0), (.95, .3), (.6, .5), (.55, 1.0), (.25, 1.5), (.2, 2.1), (0, 3.4)], 6 if jauh else 8, (0, 11.9, 0), POLOS, MERAH)  # puncak gerbang Ayutthaya bercat merah
    elif s == 'india':
        massa(m, s, 'lancip', 3.0, 3.1, 7.6, D, bingkai=(BATU, (.94, .82, .68)))
        m.kotak((0, 7.2, 0), (16, .28, D + .5), BATU, (.92, .78, .64), buang='lr')
        for z in (1, -1):
            i = len(m.parts)
            for x in np.linspace(-6.9, 6.9, 10):
                gigi(m, s, x, 7.6, D / 2 - .28, k=1.05)
            for x in (-6.1, 6.1) if not jauh else ():  # jharokha
                m.kotak((x, 4.6, D / 2 + .35), (1.7, .22, .9), BATU, (.92, .78, .64), buang='k')
                m.kotak((x, 4.8, D / 2 + .30), (1.4, 1.3, .7), BATU, gelapkan(c, .95), buang='kb')
                jendela(m, x, 5.0, D / 2 + .66, .8, .85, 3, 0, (.92, .78, .64))
                m.putar([(.85, 0), (.70, .35), (0, .8)], 6, (x, 6.1, D / 2 + .25), atap, ca)
            m.pindah(i, R=rot('y', 0 if z > 0 else np.pi))
        for x in (-5.4, 0, 5.4):  # chhatri
            i, k = len(m.parts), 1.25 if x == 0 else 1.
            balai(m, 1.0 * k, 1.0 * k, 0, 1.9 * k, 2, 2, c, .14)
            m.kotak((0, 0, 0), (2.6 * k, .3, 2.6 * k), BATU, gelapkan(c, .9))
            m.kotak((0, 1.85 * k, 0), (3.1 * k, .16, 3.1 * k), BATU, gelapkan(c, .9), buang='', puncak=.86)
            m.putar(np.array([(1.18, 0), (1.24, .14), (1.2, .5), (.9, .95), (.4, 1.3), (.12, 1.45), (.14, 1.6), (0, 2.05)]) * k, 7 if jauh else 12, (0, 2.0 * k, 0), atap, ca)
            m.pindah(i, (x, 7.6, 0))
    elif s == 'portugal':  # gerbang batu bulat dengan perisai kerajaan di atasnya
        massa(m, s, 'bulat', 2.5, 3.0, 7.2, D, bingkai=(BATU, (.90, .84, .72)))
        m.kotak((0, 6.9, 0), (16.2, .30, D + .7), BATU, gelapkan(c, .92), buang='')
        for k in (0, 1):
            i = len(m.parts)
            for x in np.linspace(-7.3, 7.3, 9):
                gigi(m, s, x, 7.2, D / 2 - .1)
            m.pindah(i, R=rot('y', k * np.pi))
        for x in (-6.1, 6.1):  # pilaster
            m.kotak((x, .8, D / 2 + .22), (.8, 6.1, .5), BATU, gelapkan(c, 1.08), buang='bk')
        if not jauh:
            m.prisma([[-.62, 0], [0, -.45], [.62, 0], [.62, 1.05], [-.62, 1.05]], -.1, .1, POLOS, KAPUR, (0, 6.05, D / 2 + .42))
            for x, y in ((0, 6.25), (0, 6.55), (0, 6.85), (-.32, 6.55), (.32, 6.55)):  # lima perisai kecil (quinas)
                m.kotak((x, y - .10, D / 2 + .54), (.17, .20, .06), POLOS, (.16, .28, .56), buang='k')
        keliling(m, 4.6, 1.4, [7.2, 9.7], PLESTER, KAPUR)
        for x in (-3.2, 0, 3.2):
            for t in (0, np.pi):
                jendela(m, x, 8.0, 1.42, .8, 1.1, 3, t)
        m.atap((0, 9.6, 0), 10.6, 4.2, 1.6, atap, ca, nok=3.4, puncak=.1, lift=0., cekung=.02)
    elif s == 'persia':  # iwan: bingkai tinggi berubin dengan satu lengkung lancip
        massa(m, s, 'lancip', 3.4, 3.4, 9.4, D, W=6.2, bingkai=(UKIR, (.62, .95, 1.)))
        for x in (-7.1, 7.1):
            m.kotak((x, BAWAH, 0), (1.8, 7.2, D - 1), lap, c)
        z = D / 2 + .05
        for x in (-5.55, 5.55):
            m.kotak((x, .9, z), (.95, 7.4, .12), UKIR, (.70, 1., 1.), buang='kb')
        m.kotak((0, 8.3, z), (12.1, .85, .14), UKIR, (.55, .85, 1.), buang='k')
        if not jauh:
            for x in (-3.4, 3.4):  # panel sudut di atas lengkung
                m.sisi([[x - 1.1, 6.9, z], [x + 1.1, 6.9, z], [x + 1.1, 8.1, z], [x - 1.1, 8.1, z]], UKIR, (.90, 1., .90))
        for x in np.linspace(-4.9, 4.9, 8):
            gigi(m, s, x, 9.4, D / 2 - .28, k=1.05)
            gigi(m, s, x, 9.4, .28 - D / 2, k=1.05)
        for x in (-6.2, 6.2):  # menara kecil di sudut iwan
            m.putar([(.85, BAWAH), (.72, 6), (.66, 9.6)], 7 if jauh else 10, (x, 0, D / 2 - .5), lap, c)
            m.putar([(.68, 9.6), (.90, 10.0), (.90, 10.3), (.62, 10.35), (.60, 11.4)], 7 if jauh else 10, (x, 0, D / 2 - .5), PLESTER, c)
            m.putar([(.68, 11.4), (.72, 11.7), (.55, 12.2), (0, 12.9)], 7 if jauh else 10, (x, 0, D / 2 - .5), UKIR, (.70, 1., 1.))
    return m


def gerbang_runtuh(s, jauh=False):
    m, rng, G = Bentuk(jauh), np.random.default_rng([1405, 10]), GAYA[s]
    for k in (-1, 1):
        t = {8.: 4.6, 7.2: 4.9, 6.4: 3.4, 5.6: 3.7, 4.9: 1.9, 4.2: .8}
        i = len(m.parts)
        badan(m, s, sorted(k * x for x in t), lambda x: t[round(abs(x), 1)], 20., ujung=(k > 0, k < 0))
        for p in m.parts[i:]:
            p['pos'] = p['pos'] * [1, 1, 1.5]
    h = tumpukan(m, s, 14., 7.5, lambda x: .45 + 1.3 * smooth((abs(x) - 3.2) / 3), rng, (17, 7))
    serpihan(m, s, 30, rng, lambda r: ((lambda a: a if abs(a) > 2.8 or r.random() < .3 else a * 2)(r.uniform(-6.6, 6.6)), r.uniform(-3, 3.4)), (.3, .9), h)
    for x, t, w in ((-1.6, .4, 1.8), (2.3, -.7, 2.8)):  # daun pintu yang tumbang
        i = len(m.parts)
        daun(m, w, 3.6, s, True)
        m.pindah(i, (x, .58, -1.2), rot('y', t) @ rot('x', np.pi / 2 - .06))
    if not jauh:
        for i in range(6):
            x = -5 + i * 2
            m.tiang((x, .5, -1.5 + (i % 3)), (x + 1.8 * (-1) ** i, .8 + .25 * (i % 2), 1.4 - (i % 2)), .14, PAPAN, gelapkan(KAYU_TUA, .6 + .1 * (i % 4)), 5, tutup=True)
        if G['atap'][0] in (GENTING, PAPAN) and s != 'stepa':
            for x, q in ((-4.4, .5), (4.7, -.9)):
                i = len(m.parts)
                m.pelana((0, 0, 0), 3., 2.4, .8, *G['atap'], (PAPAN, KAYU_TUA))
                m.pindah(i, (x, 1.1, 1.6), rot('y', q) @ rot('x', .5))
    return m


# ---------- alat kepung ----------
def pendobrak(jauh=False):
    """Kepala besi pada batang kayu, digantung dengan rantai di bawah atap kulit basah. Panjang 7 m, maju ke +z."""
    m = Bentuk(jauh)
    for x in (-1.15, 1.15):
        m.kotak((x, .62, 0), (.26, .28, 5.6), PAPAN, KAYU_TUA, buang='')
        for z in (-2.2, 0, 2.2):
            roda(m, (x * 1.22, .62, z), .62, 'x', 7 if jauh else 12)
        for z in (-2.5, -.85, .85, 2.5):
            m.tiang((x, .85, z), (x * .95, 2.55, z), .11, PAPAN, KAYU, 5)
        m.kotak((x * .96, 2.45, 0), (.2, .2, 5.6), PAPAN, KAYU_TUA, buang='')
        for i in range(0 if jauh else 3):  # perisai samping dari anyaman kulit
            z = -1.68 + i * 1.68
            m.kotak((x * 1.10, 1.25, z), (.07, 1.25, 1.55), KAIN, ((.50, .36, .24), (.42, .30, .20), (.56, .42, .28))[i], buang='')
    for z in (-2.5, -.85, .85, 2.5):
        m.kotak((0, .66, z), (2.3, .2, .2), PAPAN, KAYU_TUA, buang='')
        for x in (-1, 1):
            m.tiang((x * 1.3, 2.55, z), (0, 3.75, z), .08, PAPAN, KAYU, 4)
    m.tiang((0, 3.72, -2.9), (0, 3.72, 2.9), .10, PAPAN, KAYU_TUA, 5, tutup=True)
    for k in (-1, 1):  # atap papan berlapis kulit
        a, b = np.array([k * 1.62, 2.38, 0]), np.array([0, 3.84, 0])
        for lap, c, z0, z1, t in ((PAPAN, KAYU, -3., 3., 0.), *(((KAIN, (.46, .33, .23), -2.8, -1.0, .05), (KAIN, (.56, .44, .32), -1.1, .9, .07), (KAIN, (.40, .29, .20), .8, 2.75, .05)) if not jauh else ())):
            o = np.array([k * .63, .77, 0]) * t
            P = [a + o + [0, 0, z1], a + o + [0, 0, z0], b + o + [0, 0, z0], b + o + [0, 0, z1]]
            m.sisi(P if k > 0 else P[::-1], lap, c)
            if t == 0:
                m.sisi((np.array(P) - [k * .05, .07, 0])[:: -1 if k > 0 else 1], lap, gelapkan(c, .7))
    m.sisi([[-.55, 3.05, 3.02], [.55, 3.05, 3.02], [0, 3.62, 3.02]], KAIN, KAPUR, team=1.)
    m.sisi([[-1.55, 2.42, 3.0], [1.55, 2.42, 3.0], [0, 3.8, 3.0]], PAPAN, KAYU_TUA)
    m.sisi([[1.55, 2.42, -3.0], [-1.55, 2.42, -3.0], [0, 3.8, -3.0]], PAPAN, KAYU_TUA)
    m.tube([(0, 1.55, -3.1), (0, 1.55, 0), (0, 1.55, 3.6)], [.24, .27, .27], 6 if jauh else 10, cap=(True, False), uv_scale=(1, 3), layer=PAPAN, color=(.46, .31, .19))
    m.tube([(0, 1.55, 3.35), (0, 1.55, 3.8), (0, 1.55, 4.15), (0, 1.55, 4.35)], [.31, .33, .27, .10], 6 if jauh else 10, cap=(False, True), uv_scale=(1, .5), layer=BESI, color=(.44, .44, .46))
    if not jauh:
        for z in (-2., -.2, 1.6, 3.2):
            m.tube([(0, 1.55, z - .08), (0, 1.55, z + .08)], [.30, .30], 10, layer=BESI, color=BESI_TUA)
        for z in (-1.8, 1.8):  # rantai
            for x in (-.26, .26):
                m.tiang((x, 1.6, z), (x * .4, 3.7, z), .03, BESI, BESI_TUA, 4)
        for x in (-1, 1):  # tanduk kepala domba
            m.tube([(x * .22, 1.72, 3.75), (x * .48, 1.85, 3.6), (x * .56, 1.55, 3.55), (x * .42, 1.36, 3.8)], [.10, .09, .07, .02], 5, layer=BESI, color=(.52, .50, .46))
            for z in (-1.6, -.4, .8, 2.0):
                m.tiang((x * .22, 1.55, z), (x * .85, 1.50, z), .04, PAPAN, KAYU, 4)
    return m


def menara_kepung(sandar=False, jauh=False):
    """Menara beroda setinggi 8,8 m. Lantai serbunya setinggi jalan jaga; `sandar` = jembatannya sudah turun ke tembok (+z)."""
    m = Bentuk(jauh)
    hx, hz, atas = 1.75, 1.55, 7.6
    miring = lambda y: 1 - .10 * y / atas
    for x in (-1, 1):
        for z in (-1, 1):
            m.tiang((x * hx, .55, z * hz), (x * hx * miring(atas), atas, z * hz * miring(atas)), .15, PAPAN, KAYU_TUA, 5, tutup=True)
        for z in (-1.05, 1.05):
            roda(m, (x * (hx + .22), .62, z), .62, 'x', 8 if jauh else 12)
        m.kotak((x * hx, .5, 0), (.28, .3, 4.0), PAPAN, KAYU_TUA, buang='')
    for z in (-hz, hz):
        m.kotak((0, .5, z), (hx * 2, .3, .28), PAPAN, KAYU_TUA, buang='', baring=True)
    for y in (.95, 3.0, JAGA):
        k = miring(y)
        m.kotak((0, y - .12, 0), (hx * 2 * k, .12, hz * 2 * k), PAPAN, KAYU, buang='')
        for x in (-1, 1) if not jauh else ():
            m.tiang((x * hx * k, y - .2, -hz * k - .1), (x * hx * k, y - .2, hz * k + .1), .10, PAPAN, KAYU_TUA, 4, tutup=True)
    # dinding: papan, lalu kulit basah yang menggantung di muka dan samping
    def lembar(k, y0, y1, u0, u1, lap, c, luar, **kw):
        R, a, b = rot('y', k * np.pi / 2), hx if k % 2 == 0 else hz, hz if k % 2 == 0 else hx
        P = np.array([[u * a * miring(y), y, b * miring(y) + luar] for u, y in ((u0, y0), (u1, y0), (u1, y1), (u0, y1))]) @ R.T
        m.sisi(P, lap, c, **kw)
    for k in (0, 1, 3):
        lembar(k, .8, 5.1 if k == 0 else 6.3, -1, 1, PAPAN, KAYU, .06)
        lembar(k, .8, 5.1 if k == 0 else 6.3, 1, -1, PAPAN, gelapkan(KAYU, .6), .02)
        if not jauh:
            for i, (y0, y1, u0, u1) in enumerate(((3.4, 5.0, -.96, .02), (3.3, 5.05, -.04, .97), (1.5, 3.5, -.97, .10), (1.6, 3.45, .02, .95))):
                lembar(k, y0, y1, u0, u1, KAIN, ((.50, .36, .25), (.58, .45, .32), (.42, .30, .21), (.52, .40, .28))[(i + k) % 4], .09 + .02 * (i % 2))
            for y in (1.45, 3.4):
                R = rot('y', k * np.pi / 2)
                a, b = (hx, hz) if k == 0 else (hz, hx)
                m.tiang(R @ [-a * miring(y), y, b * miring(y) + .16], R @ [a * miring(y), y, b * miring(y) + .16], .06, PAPAN, KAYU_TUA, 4)
    for x in (-1, 1):  # panji di muka
        lembar(0, 2.2, 4.6, x * .52 - .17, x * .52 + .17, KAIN, KAPUR, .16, team=1.)
    # jembatan
    k = miring(JAGA)
    i = len(m.parts)
    m.kotak((0, -.08, 1.05), (2.6, .12, 2.1), PAPAN, KAYU, buang='')
    for x in (-1, 1):
        m.kotak((x * 1.25, -.02, 1.05), (.10, .16, 2.1), PAPAN, KAYU_TUA, buang='')
        for z in (1.95,) if not jauh else ():
            m.tiang((x * 1.1, 0, z), (x * 1.1, .02, z + .32), .05, BESI, BESI_TUA, 4)
    m.pindah(i, (0, JAGA, hz * k), rot('x', .02 if sandar else -1.42))
    if sandar and not jauh:
        for x in (-1, 1):
            m.tiang((x * 1.3, 7.3, hz * miring(7.3)), (x * 1.25, JAGA + .02, hz * k + 2.0), .025, KAIN, GADING, 4)
    # dada pelindung dan atap
    for q in (1, 3):
        lembar(q, 6.3, 6.9, -.9, .9, PAPAN, KAYU_TUA, .08)
    m.pelana((0, 7.5, 0), 4.0, 3.9, 1.15, KAIN, (.46, .34, .24), (PAPAN, KAYU_TUA))
    m.tiang((0, 8.6, 0), (0, 10.4, 0), .05, PAPAN, KAYU, 4)
    x, y = np.meshgrid(np.linspace(0, 1.3, 4), (10.3, 9.5))
    for f in (False, True):
        m.grid(np.stack([x, y - .1 * x * (y > 10), .10 * np.sin(x * 4)], -1), uv=np.stack([x / 2, -y / 2], -1), flip=not f, layer=KAIN, color=KAPUR, team=1.)
    if not jauh:  # tangga di punggung
        for y0, y1, x in ((.95, 3.0, -.7), (3.0, 5.2, .7)):
            for s in (-.28, .28):
                m.tiang((x + s, y0, -hz - .1), (x + s, y1 + .5, -hz * .72), .045, PAPAN, KAYU_TUA, 4)
            for q in np.linspace(.12, .92, 7):
                m.tiang((x - .28, y0 + (y1 - y0) * q, -hz - .1 + q * hz * .24), (x + .28, y0 + (y1 - y0) * q, -hz - .1 + q * hz * .24), .03, PAPAN, KAYU, 4)
    return m


def tangga(usung=False, jauh=False):
    """Tangga panjat 6,6 m berkait besi. Kakinya di z = 0 dan puncaknya di atas jalan jaga pada z = 1,9; `usung` = rebah setinggi bahu."""
    m = Bentuk(jauh)
    L, seg = 6.6, 4 if jauh else 6
    for x in (-.32, .32):
        m.tiang((x, 0, 0), (x * .86, L, 0), .06, PAPAN, (.64, .47, .28), seg, ujung=.048, tutup=True)
        if not jauh:
            m.tube([(x * .86, L - .25, 0), (x * .86, L + .12, .06), (x * .86, L + .16, .32), (x * .86, L - .08, .42)], [.035, .035, .03, .012], 5, layer=BESI, color=BESI_TUA)
            for y in (1.4, 3.2, 5.0):
                m.tiang((x * (1 - .14 * y / L), y - .07, 0), (x * (1 - .14 * y / L), y + .07, 0), .075, KAIN, GADING, 5)
    for y in np.linspace(.35, L - .35, 9 if jauh else 17):
        w = .32 * (1 - .14 * y / L)
        m.tiang((-w - .06, y, 0), (w + .06, y, 0), .032, PAPAN, (.56, .40, .24), 3 if jauh else 5)
    m.pindah(0, (0, 1.42, -L / 2), rot('x', np.pi / 2)) if usung else m.pindah(0, R=rot('x', np.arctan2(1.9, 6.2)))
    return m


def bentuk():
    """(nama, Bentuk) semua benda. Akhiran `_jauh` = bentuk ringan untuk kejauhan."""
    for j in (False, True):
        a = '_jauh' * j
        for s in GAYA:
            for k in range(3):
                yield f'dinding{k}_{s}{a}', dinding(s, k, j)
            yield f'dinding3_{s}{a}', runtuhan(s, j)
            if s != 'stepa':
                yield f'menara_{s}{a}', menara(s, j)
                yield f'menara3_{s}{a}', menara_runtuh(s, j)
                yield f'gerbang_{s}{a}', gerbang(s, j)
                for k in range(3):
                    yield f'daun{k}_{s}{a}', daun_gerbang(s, k, j)
                yield f'gerbang3_{s}{a}', gerbang_runtuh(s, j)
        yield 'pendobrak' + a, pendobrak(j)
        yield 'menara_kepung' + a, menara_kepung(False, j)
        yield 'menara_kepung_sandar' + a, menara_kepung(True, j)
        yield 'tangga' + a, tangga(False, j)
        yield 'tangga_usung' + a, tangga(True, j)
