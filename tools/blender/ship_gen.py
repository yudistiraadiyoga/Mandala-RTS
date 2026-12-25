"""Kapal perang skala medan laga untuk pertempuran laut. Tanpa bpy.

Meter, y ke atas, garis air di y = 0, haluan menghadap +z. Ukuran panjang, lebar, dan tinggi geladak sama dengan SHIPS di
game/src/data/naval.js (dijaga tests/sim3d/test_models.mjs). Layar, dayung, dan panji adalah bentuk sendiri supaya bisa bergerak:
letak pangkalnya ditulis ke `info` dan dibaca game/src/battle3d/ships.js. Bahannya memakai textures.build_fort().
"""
import numpy as np

from meshkit import rot, smooth
from siege_gen import BESI_TUA, EMAS, GADING, GELAP, JATI, KAYU, KAYU_TUA, Bentuk, gelapkan
from textures import BESI, IJUK, KAIN, PAPAN, POLOS

TER, MERAH_TUA, HIJAU, TIKAR = (.24, .17, .12), (.50, .15, .10), (.20, .34, .28), (.80, .66, .44)
# L panjang, B lebar, H tinggi geladak; haluan, buritan: naiknya geladak di ujung; lebar_h, lebar_b: lebar ujungnya (bagian dari B);
# datar: dasar kotak (0 bulat .. 1 kotak); condong: haluan menjorok ke depan.
KAPAL = {
    'jong': dict(L=46, B=13, H=4.6, haluan=2.6, buritan=3.2, lebar_h=.10, lebar_b=.52, datar=.25, condong=.16, badan=(.40, .27, .17), garis=(.66, .52, .34)),
    'jung': dict(L=36, B=10.5, H=3.8, haluan=1.5, buritan=3.0, lebar_h=.44, lebar_b=.66, datar=.55, condong=.12, badan=(.42, .28, .19), garis=(.82, .76, .64)),
    'maengseon': dict(L=28, B=9, H=3.4, haluan=.5, buritan=.7, lebar_h=.66, lebar_b=.74, datar=.95, condong=.10, badan=(.58, .43, .27), garis=(.44, .31, .20)),
    'kenminsen': dict(L=30, B=9, H=3.2, haluan=2.1, buritan=2.0, lebar_h=.06, lebar_b=.72, datar=.45, condong=.24, badan=(.52, .37, .24), garis=(.30, .20, .14)),
    'dau': dict(L=26, B=7.5, H=2.8, haluan=1.5, buritan=2.1, lebar_h=.05, lebar_b=.30, datar=.1, condong=.30, badan=(.48, .33, .20), garis=(.74, .66, .50)),
    'nau': dict(L=36, B=11, H=5.0, haluan=2.2, buritan=3.4, lebar_h=.14, lebar_b=.60, datar=.2, condong=.10, badan=(.36, .24, .16), garis=(.18, .13, .10)),
    'karavel': dict(L=23, B=7, H=2.9, haluan=1.3, buritan=1.9, lebar_h=.08, lebar_b=.56, datar=.15, condong=.12, badan=(.42, .29, .19), garis=(.20, .15, .11)),
    'lancaran': dict(L=30, B=5.5, H=1.9, haluan=1.7, buritan=1.8, lebar_h=.06, lebar_b=.16, datar=.15, condong=.20, badan=(.44, .29, .18), garis=(.70, .30, .16)),
    'perahu': dict(L=32, B=3.6, H=1.3, haluan=2.4, buritan=2.9, lebar_h=.08, lebar_b=.10, datar=.1, condong=.14, badan=(.52, .18, .12), garis=EMAS),
    'duolu': dict(L=25, B=5.5, H=2.0, haluan=.8, buritan=1.1, lebar_h=.40, lebar_b=.60, datar=.5, condong=.12, badan=(.44, .30, .20), garis=(.72, .24, .16)),
    'geomseon': dict(L=22, B=5, H=2.0, haluan=.4, buritan=.6, lebar_h=.62, lebar_b=.72, datar=.9, condong=.08, badan=(.55, .40, .25), garis=(.40, .28, .18)),
    'hayabune': dict(L=20, B=4.4, H=1.8, haluan=1.0, buritan=.6, lebar_h=.05, lebar_b=.62, datar=.5, condong=.28, badan=(.56, .41, .27), garis=(.32, .22, .15)),
    'parau': dict(L=24, B=4.4, H=1.6, haluan=1.6, buritan=1.5, lebar_h=.05, lebar_b=.10, datar=.1, condong=.24, badan=(.40, .26, .16), garis=(.72, .62, .46)),
    'terrada': dict(L=23, B=5, H=1.8, haluan=1.4, buritan=1.5, lebar_h=.05, lebar_b=.22, datar=.1, condong=.28, badan=(.50, .35, .22), garis=(.78, .72, .60)),
}
# Layar: (jenis, letak pada panjang kapal -0,5..0,5, tinggi tiang, lebar layar). Tinggi diukur dari geladak.
LAYAR = {
    'jong': [('tanja', .27, 15, 10), ('tanja', -.02, 19, 13), ('tanja', -.31, 13, 8.5)],
    'jung': [('bilah', .30, 12, 7), ('bilah', .02, 18, 10.5), ('bilah', -.33, 9.5, 5.5)],
    'maengseon': [('bilah', .20, 12, 7.5), ('bilah', -.16, 14, 8.5)],
    'kenminsen': [('tikar', .24, 10, 7), ('tikar', -.06, 14, 9.5)],
    'dau': [('segitiga', .12, 13, 15), ('segitiga', -.28, 8.5, 9)],
    'nau': [('persegi', .27, 14, 10.5), ('persegi', -.02, 18, 13), ('segitiga', -.34, 9, 8.5)],
    'karavel': [('segitiga', .14, 12, 13), ('segitiga', -.18, 10, 10)],
    'lancaran': [('tanja', .16, 9, 6), ('tanja', -.16, 9.5, 6.5)],
    'perahu': [],
    'duolu': [('bilah', .10, 9.5, 5.2)],
    'geomseon': [('bilah', .06, 9, 5)],
    'hayabune': [('tikar', .04, 8, 5)],
    'parau': [('segitiga', .10, 8.5, 10)],
    'terrada': [('segitiga', .10, 9, 10.5)],
}
DAYUNG = {'lancaran': 14, 'perahu': 17, 'duolu': 9, 'geomseon': 7, 'hayabune': 10, 'parau': 11, 'terrada': 9}  # banyak dayung tiap sisi
PAGAR = .95  # tinggi pagar geladak


class Lambung:
    """Bentuk kulit kapal: lebar, tinggi, dan dasar di tiap letak t (-1 buritan .. 1 haluan)."""

    def __init__(self, k):
        self.k = k
        self.D = min(2.6, k['H'] * .55 + .3)  # bagian di bawah air

    def lebar(self, t):
        k, t = self.k, np.asarray(t, float)
        ujung = np.where(t > 0, k['lebar_h'], k['lebar_b'])
        return k['B'] / 2 * (ujung + (1 - ujung) * (1 - np.abs(t) ** np.where(t > 0, 2.3, 2.8)))

    def geladak(self, t):
        k, t = self.k, np.asarray(t, float)
        return k['H'] + np.where(t > 0, k['haluan'], k['buritan']) * np.abs(t) ** 2.6

    def dasar(self, t):
        t = np.abs(np.asarray(t, float))
        return -self.D * (1 - t ** 4 * .75)

    def z(self, t, y=None):
        """Letak memanjang; haluan menjorok makin ke atas."""
        k, t = self.k, np.asarray(t, float)
        z = k['L'] / 2 * t
        if y is None:
            return z
        turun = np.clip((self.geladak(t) - y) / (k['H'] + self.D), 0, 1)
        return z - np.sign(t) * np.abs(t) ** 3 * k['condong'] * k['L'] * turun * np.where(t > 0, 1, .45)

    def penampang(self, t, f):
        """Titik kulit: f = 0 di lunas .. 1 di geladak."""
        d = self.k['datar']
        bulat, kotak = np.sin(f * np.pi / 2) ** .75, np.clip(f / .32, 0, 1) * .86 + .14 * f
        x = self.lebar(t) * (bulat * (1 - d) + kotak * d)
        naik = f ** (1.5 + 1.2 * d)
        return x, self.dasar(t) + (self.geladak(t) - self.dasar(t)) * naik


def kulit(m, K):
    H, k = Lambung(K), K
    ts = np.linspace(-1, 1, 9 if m.jauh else 19)
    fs = np.linspace(0, 1, 4 if m.jauh else 8)
    g = k['garis']
    for s in (1, -1):
        P = np.empty((len(fs), len(ts), 3))
        for i, f in enumerate(fs):
            x, y = H.penampang(ts, f)
            P[i] = np.stack([s * x, y, H.z(ts, y)], 1)
        busur = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, len(ts) // 2], axis=0), axis=1))])
        uv = np.stack([np.broadcast_to(busur[:, None] / 2, P.shape[:2]), P[..., 2] / 2], -1)
        warna = np.array([gelapkan(k['badan'], .55) if f < .3 else k['badan'] for f in fs])
        m.grid(P, uv=uv, flip=s < 0, layer=PAPAN, color=warna)
        # pagar geladak dengan pita warna kerajaan, dan balok lambung
        x, y = H.lebar(ts), H.geladak(ts)
        z = H.z(ts, y)
        Q = np.stack([np.stack([s * x, y, z], 1), np.stack([s * (x + .06), y + PAGAR * .55, z], 1), np.stack([s * (x + .06), y + PAGAR, z], 1)])
        uq = np.stack([np.broadcast_to(np.array([0, .28, .5])[:, None], Q.shape[:2]), Q[..., 2] / 2], -1)
        for luar in (True, False):
            m.grid(Q if luar else Q - [s * .12, 0, 0], uv=uq, flip=(s < 0) == luar, layer=PAPAN, color=np.array([k['badan'], (1, .97, .92), (1, .97, .92)]) if luar else k['badan'], team=np.array([0, .9, .9]) if luar else 0.)
        for tinggi, tebal, w in ((PAGAR, .10, gelapkan(k['badan'], .8)), (0., .17, g)) if not m.jauh else ((PAGAR, .13, g),):
            jalur = np.stack([s * (x + .02), y + tinggi, z], 1)
            m.tube(jalur, np.full(len(ts), tebal), 3 if m.jauh else 5, uv_scale=(.3, k['L'] / 2), layer=PAPAN, color=w)
        if not m.jauh and k['H'] > 2.5:  # sabuk kedua di lambung tinggi
            xx, yy = H.penampang(ts[1:-1], .78)
            m.tube(np.stack([s * (xx + .03), yy, H.z(ts[1:-1], yy)], 1), np.full(len(ts) - 2, .13), 5, uv_scale=(.3, k['L'] / 2), layer=PAPAN, color=gelapkan(k['badan'], .72))
    # ujung rata di buritan dan haluan
    for t, luar in ((-1, -1), (1, 1)):
        baris = [H.penampang(t, f) for f in fs] + [(float(H.lebar(t)), float(H.geladak(t)) + PAGAR)]
        for a, b in zip(baris[:-1], baris[1:]):
            q = np.array([[-a[0], a[1], H.z(t, a[1])], [a[0], a[1], H.z(t, a[1])], [b[0], b[1], H.z(t, b[1])], [-b[0], b[1], H.z(t, b[1])]], float)
            if a[0] < 1e-6:
                q = q[1:]
            m.sisi(q if luar > 0 else q[::-1], PAPAN, k['badan'], baring=True)
    # geladak
    ts = np.linspace(-1, 1, 7 if m.jauh else 13)
    x, y = H.lebar(ts) - .05, H.geladak(ts)
    n = 2 if m.jauh else 5
    P = np.stack([np.stack([x * q, y + .12 * (1 - q * q), H.z(ts, y)], 1) for q in np.linspace(-1, 1, n)])
    m.grid(P, uv=np.stack([P[..., 0] / 2, P[..., 2] / 2], -1), flip=True, layer=PAPAN, color=(.70, .54, .36))
    return H


def meriam(m, at, s, besar=1.):
    """Meriam di sisi `s` menghadap keluar; s = 0 menghadap haluan."""
    R = rot('y', s * np.pi / 2)
    at = np.asarray(at, float)
    p = lambda *q: np.asarray(q, float) * besar @ R.T + at
    m.tube([p(0, .62, -.75), p(0, .62, -.4), p(0, .66, .9), p(0, .67, 1.0)], np.array([.17, .19, .12, .15]) * besar, 4 if m.jauh else 8, cap=(True, True), layer=BESI, color=(.62, .50, .30))
    if not m.jauh:
        mulai = len(m.parts)
        m.kotak((0, .1, -.15), (.5, .38, 1.1), PAPAN, KAYU_TUA)
        m.pindah(mulai, at, R * besar)


def rumah_geladak(m, at, w, h, d, atap, warna_atap=KAYU_TUA, dinding=JATI, tinggi=1.0, lapis=PAPAN, team=0.):
    at = np.asarray(at, float)
    # [letak, setengah panjang, setengah lebar, tinggi lantai atas]; -1 = beratap, awak lewat di sampingnya
    m.rumah = getattr(m, 'rumah', []) + [[round(float(q), 3) for q in (at[2], d / 2, w / 2, at[1] + h + .18 if atap == 'geladak' else -1)]]
    m.kotak(at, (w, h, d), PAPAN, dinding, team=team)
    if not m.jauh:
        for z in np.linspace(-d * .3, d * .3, max(1, int(d / 2))):
            for s in (1, -1):
                m.kotak(at + [s * (w / 2 + .01), h * .3, z], (.06, h * .42, .55), POLOS, GELAP)
        m.kotak(at + [0, 0, d / 2 + .02], (.8, h * .8, .06), POLOS, GELAP)
    if atap == 'pelana':
        mulai = len(m.parts)
        m.pelana((0, 0, 0), d + 1.0, w + 1.2, tinggi, lapis, warna_atap, (PAPAN, dinding), naik=.25)
        m.pindah(mulai, at + [0, h, 0], rot('y', np.pi / 2))
    elif atap == 'limas':
        m.atap(at + [0, h, 0], w + 1.2, d + 1.0, tinggi, lapis, warna_atap)
    else:  # geladak tempur berpagar
        m.kotak(at + [0, h, 0], (w + .3, .16, d + .3), PAPAN, KAYU)
        for x, z, ww, dd in ((0, d / 2 + .1, w + .3, .1), (0, -d / 2 - .1, w + .3, .1), (w / 2 + .1, 0, .1, d + .3), (-w / 2 - .1, 0, .1, d + .3)):
            m.kotak(at + [x, h + .16, z], (ww, .85, dd), PAPAN, dinding, team=team)


def kemudi(m, H, ganda):
    z, y = float(H.z(-.94)), float(H.geladak(-.94))
    for s in ((1, -1) if ganda else (0,)):
        x = s * (float(H.lebar(-.9)) + .25)
        m.tiang((x, y + 1.4, z + (.4 if ganda else -.2)), (x, -1.6, z - (.6 if ganda else .5)), .16, PAPAN, KAYU_TUA)
        m.kotak((x, -2.2, z - (.9 if ganda else .7)), (.16, 2.6 if ganda else y + 1.0, 1.1 if ganda else 1.5), PAPAN, KAYU_TUA)


def perisai(m, H, n, bulat, warna):
    """Deretan perisai di pagar: papan persegi atau bulat."""
    for t in np.linspace(-.72, .72, n):
        for s in (1, -1):
            x, y, z = float(H.lebar(t)) + .16, float(H.geladak(t)), float(H.z(t))
            if bulat:
                a = np.linspace(0, 2 * np.pi, 5 if m.jauh else 9)[:-1]
                m.sisi(np.stack([np.full(len(a), s * x), y + .75 + .52 * np.sin(a), z - s * .52 * np.cos(a)], 1), POLOS, warna, team=.7)
            else:
                m.kotak((s * x, y + .15, z), (.1, 1.75, .92), PAPAN, warna, team=.45)


def tiang_layar(m, K, nama):
    H, out = Lambung(K), []
    for jenis, t, h, _ in LAYAR[nama]:
        y, z = float(H.geladak(t * 2)), float(H.z(t * 2))
        r = .10 + h * .012
        if jenis == 'tanja' and K['L'] > 40:  # tiang kaki tiga
            for x, dz in ((-1.1, -.5), (1.1, -.5), (0, .9)):
                m.tiang((x, y, z + dz), (0, y + h, z), r * .8, PAPAN, JATI, 4 if m.jauh else 7, ujung=r * .5)
        else:
            m.tiang((0, y - .2, z), (0, y + h, z), r, PAPAN, JATI, 4 if m.jauh else 8, ujung=r * .55, tutup=not m.jauh)
        if not m.jauh:  # tali
            for s in (1, -1):
                for dz in (-1.6, -.8) if h > 11 else (-1.2,):
                    x = float(H.lebar(t * 2)) + .05
                    m.tiang((s * x, y + PAGAR, z + dz), (0, y + h * .93, z), .035, POLOS, TER, 3)
        if nama in ('nau',) and jenis == 'persegi':  # keranjang pengintai
            m.putar([(.55, 0), (.95, .9)], 6 if m.jauh else 10, (0, y + h * .86, z), PAPAN, KAYU)
            m.putar([(0, .05), (.6, .05)], 6 if m.jauh else 10, (0, y + h * .86, z), PAPAN, KAYU)
        out.append([0, round(y, 3), round(z, 3), h])
    return out


def tanduk(m, H, r, warna):
    """Penubruk logam di garis air, menempel pada haluan."""
    z = float(H.z(1, .15))
    m.tiang((0, .15, z - 2.4), (0, .30, z + 1.9), r, BESI, warna, 6, ujung=r * .5, tutup=True)


def kapal(nama, jauh=False):
    """Kembalikan (Bentuk, info)."""
    m, K = Bentuk(jauh), KAPAL[nama]
    H = kulit(m, K)
    L, B, D = K['L'], K['B'], lambda t: float(H.geladak(t))
    w = lambda t: float(H.lebar(t)) * 2
    Z = lambda t: float(H.z(t))
    if nama == 'jong':
        rumah_geladak(m, (0, D(-.62), Z(-.66)), w(-.7) * .74, 2.3, L * .17, 'pelana', (.62, .50, .32), JATI, 1.9, IJUK)
        rumah_geladak(m, (0, D(.0) - .05, Z(-.24)), B * .46, 1.7, L * .11, 'pelana', (.60, .48, .30), JATI, 1.3, IJUK)
        rumah_geladak(m, (0, D(.66) - .7, Z(.66)), w(.66) * .7, 1.2, 3.4, 'geladak', dinding=JATI, team=.4)
        kemudi(m, H, True)
        m.tiang((0, D(1) - .2, Z(.96)), (0, D(1) + 2.6, Z(1) + 5.5), .22, PAPAN, JATI, 6, ujung=.10)
    elif nama == 'jung':
        rumah_geladak(m, (0, D(-.6), Z(-.68)), w(-.7) * .84, 2.5, L * .20, 'limas', (.40, .46, .46), MERAH_TUA, 1.2)
        rumah_geladak(m, (0, D(.72) - .45, Z(.74)), w(.8) * .8, 1.0, 3.0, 'geladak', dinding=MERAH_TUA, team=.3)
        kemudi(m, H, False)
        if not jauh:  # mata di haluan
            for s in (1, -1):
                y = K['H'] * .74
                x = np.interp(y, *[np.array(v) for v in zip(*[(H.penampang(.9, f)[1], H.penampang(.9, f)[0]) for f in np.linspace(0, 1, 20)])]) + .03
                for r, c in ((.62, GADING), (.32, GELAP)):
                    a = np.linspace(0, 2 * np.pi, 13)[:-1]
                    x += .03
                    m.sisi(np.stack([np.full(12, s * x) - s * np.maximum(0, r * -np.cos(a) * s) * 0, y + r * np.sin(a), Z(.9) - L * K['condong'] * .16 - s * r * np.cos(a)], 1), POLOS, c)
    elif nama == 'maengseon':
        rumah_geladak(m, (0, D(0), Z(-.34)), B * .52, 2.6, 5.2, 'limas', (.36, .40, .42), (.70, .30, .20), 1.3)
        perisai(m, H, 13, False, (.62, .46, .30))
        kemudi(m, H, False)
    elif nama == 'kenminsen':
        rumah_geladak(m, (0, D(0) - .05, Z(-.36)), B * .62, 2.1, 7.0, 'pelana', (.44, .36, .28), (.62, .48, .32), 1.3)
        rumah_geladak(m, (0, D(0) - .05, Z(.50)), B * .44, 1.5, 3.2, 'geladak', dinding=(.58, .44, .30), team=.4)
        kemudi(m, H, False)
    elif nama == 'dau':
        rumah_geladak(m, (0, D(-.6) - .2, Z(-.72)), w(-.7) * .78, 1.4, 5.0, 'geladak', dinding=JATI, team=.4)
        kemudi(m, H, False)
        m.tiang((0, D(1) - .2, Z(.94)), (0, D(1) + 1.5, Z(1) + 3.4), .15, PAPAN, JATI, 6, ujung=.08)
    elif nama == 'nau':
        rumah_geladak(m, (0, D(-.5) - .2, Z(-.62)), w(-.6) * .92, 2.4, L * .30, 'geladak', dinding=K['badan'], team=.35)
        rumah_geladak(m, (0, D(-.5) + 2.35, Z(-.78)), w(-.75) * .82, 1.9, L * .15, 'geladak', dinding=K['badan'], team=.5)
        rumah_geladak(m, (0, D(.6) - .5, Z(.76)), w(.62) * .72, 2.2, L * .17, 'geladak', dinding=K['badan'], team=.5)
        kemudi(m, H, False)
        m.tiang((0, D(1), Z(.94)), (0, D(1) + 4.2, Z(1) + 7.5), .24, PAPAN, JATI, 6, ujung=.12)
    elif nama == 'karavel':
        rumah_geladak(m, (0, D(-.5) - .1, Z(-.66)), w(-.65) * .88, 1.9, L * .26, 'geladak', dinding=K['badan'], team=.45)
        kemudi(m, H, False)
        m.tiang((0, D(1) - .1, Z(.92)), (0, D(1) + 1.8, Z(1) + 3.6), .14, PAPAN, JATI, 6, ujung=.07)
    elif nama == 'lancaran':
        m.kotak((0, D(0) + 1.35, 0), (B * .62, .14, L * .52), PAPAN, KAYU)  # geladak tempur di atas pendayung
        for z in np.linspace(-L * .25, L * .25, 3 if jauh else 6):
            for s in (1, -1):
                m.tiang((s * B * .28, D(0) - .1, z), (s * B * .28, D(0) + 1.4, z), .07, PAPAN, KAYU, 4)
        perisai(m, H, 11, True, (.80, .62, .30))
        rumah_geladak(m, (0, D(-.7) - .1, Z(-.72)), w(-.7) * .8, 1.3, 3.2, 'pelana', (.62, .50, .32), JATI, 1.0, IJUK)
        m.tube([(0, D(1) + .2, Z(1) - .6), (0, D(1) + 1.9, Z(1) + .5), (0, D(1) + 2.7, Z(1) + .1), (0, D(1) + 2.6, Z(1) + 1.0)], [.34, .24, .26, .06], 4 if jauh else 7, layer=POLOS, color=EMAS)  # kepala naga
        tanduk(m, H, .24, (.58, .46, .28))
    elif nama == 'perahu':
        for t, h, maju in ((1, 3.1, 1.0), (-1, 3.6, -1.4)):  # haluan dan ekor naga yang tinggi
            m.tube([(0, D(t) + .1, Z(t) - np.sign(t) * .7), (0, D(t) + h * .55, Z(t) + maju * .8), (0, D(t) + h, Z(t) + maju * .7)], [.36, .26, .08], 4 if jauh else 7, layer=POLOS, color=EMAS)
        rumah_geladak(m, (0, D(0) + .1, 0), B * .60, 1.35, 3.0, 'pelana', (.70, .22, .14), (.80, .58, .24), 1.0)
        tanduk(m, H, .18, BESI_TUA)
    elif nama in ('duolu', 'geomseon'):
        korea = nama == 'geomseon'
        perisai(m, H, 11 if korea else 9, False, (.62, .46, .30) if korea else (.60, .22, .15))
        rumah_geladak(m, (0, D(0), Z(-.42)), B * .56, 2.0, 3.4, 'limas' if korea else 'pelana', (.36, .40, .42) if korea else (.42, .34, .26), (.66, .30, .20) if korea else JATI, 1.0)
        if korea:  # bilah pedang di sepanjang tepi
            for t in np.linspace(-.85, .85, 12 if jauh else 26):
                for s in (1, -1):
                    x, y, z = float(H.lebar(t)) + .12, D(t) + PAGAR, Z(t)
                    m.tiang((s * x, y, z), (s * (x + .95), y + .62, z), .075, BESI, (.90, .92, .96), 3, ujung=.01)
        kemudi(m, H, False)
        tanduk(m, H, .22, BESI_TUA)
    elif nama == 'hayabune':
        for t in np.linspace(-.56, .56, 9):  # papan pelindung (tate)
            for s in (1, -1):
                m.kotak((s * (float(H.lebar(t)) - .08), D(t) + .1, Z(t)), (.09, 1.55, 1.12), PAPAN, (.66, .50, .32), team=.35)
        rumah_geladak(m, (0, D(0), Z(-.50)), B * .5, 1.5, 2.4, 'geladak', dinding=(.60, .45, .30), team=.4)
        kemudi(m, H, False)
    else:  # parau dan terrada
        perisai(m, H, 9, True, (.72, .50, .26) if nama == 'parau' else (.66, .56, .40))
        rumah_geladak(m, (0, D(-.62) - .1, Z(-.70)), w(-.6) * .72, 1.0, 2.6, 'geladak', dinding=JATI, team=.4)
        kemudi(m, H, False)
        tanduk(m, H, .18, (.58, .46, .28))
    tiang = tiang_layar(m, K, nama)
    if nama in DAYUNG:  # meriam haluan
        meriam(m, (0, D(.74), Z(.74)), 0, .8)
    else:
        for t in {'nau': (-.42, -.2, .02, .24, .44), 'karavel': (-.25, .05, .34)}.get(nama, (-.12, .28)):
            for s in (1, -1):
                meriam(m, (s * (float(H.lebar(t)) - .75), D(t), Z(t)), s)
    if not jauh and nama not in ('perahu',):  # muatan di geladak: peti dan gulungan tali
        for x, t, c in ((.22, .12, JATI), (-.24, .16, KAYU), (-.2, -.06, KAYU_TUA)):
            m.kotak((x * B, D(t) + .08, Z(t)), (.8, .62, .8), PAPAN, c)
    info = dict(panjang=L, lebar=B, tiang=tiang, geladak=[[round(float(q), 3) for q in (Z(t), D(t) + (1.5 if nama == 'lancaran' and abs(t) < .5 else .1), H.lebar(t) * (.55 if nama == 'lancaran' and abs(t) < .5 else 1))] for t in np.linspace(-.9, .9, 13)],
                dayung=[[round(float(q), 3) for q in (H.lebar(t) + .02, D(t) + .25, Z(t))] for t in np.linspace(-.62, .66, DAYUNG.get(nama, 0))])
    info['rumah'] = getattr(m, 'rumah', [])
    return m, info


# ---------- layar ----------
def kain(m, P, warna, team, uv=None, lapis=KAIN):
    """Selembar kain bolak-balik."""
    if uv is None:
        uv = np.stack([P[..., 2] / 2, -P[..., 1] / 2], -1)
    for f in (False, True):
        m.grid(P, uv=uv, flip=f, layer=lapis, color=warna, team=team)


def salib(m, titik, w, t):
    """Salib berujung melebar di tengah layar; `titik(u, v)` memberi letak di permukaan layar."""
    r, merah = min(w, t) * .34, (.70, .10, .10)
    for tegak in (False, True):
        for arah in (-1, 1):
            q = [[(b * lb * r, arah * b2 * r) if tegak else (arah * b2 * r, b * lb * r) for b in (-1, 1)] for b2, lb in (((0, .16), (1, .34)) if m.jauh else ((0, .16), (.55, .16), (1, .42)))]
            kain(m, np.array([[titik(x / w, .5 + y / t) for x, y in baris] for baris in q]), merah, 0.)


def layar(nama, i, jauh=False):
    """Layar dengan pangkal di kaki tiang. Cembung ke +x; ships.js membalik dan memutarnya menurut angin."""
    m = Bentuk(jauh)
    jenis, _, h, w = LAYAR[nama][i]
    nu, nv = (5, 5) if jauh else (9, 9)
    u, v = np.meshgrid(np.linspace(-.5, .5, nu), np.linspace(0, 1, nv))
    kerajaan = lambda a, b: np.repeat(np.where((v[:, 0] > a) & (v[:, 0] < b), .85, 0.)[:, None], 1, 1).ravel()
    if jenis == 'tanja':  # persegi panjang yang digantung miring, ditepi dua bambu
        t = h * .62
        P = np.stack([w * .17 * np.cos(u * np.pi) * np.sin(np.pi * np.clip(v * .9 + .05, 0, 1)), (v - .5) * t, u * w], -1)
        R, at = rot('x', -.30), np.array([.35, h * .58, w * .06])
        kain(m, P @ R.T + at, np.array([TIKAR if k % 2 else gelapkan(TIKAR, .9) for k in range(nv)]), kerajaan(.36, .64))
        for y in (-t / 2, t / 2):
            m.tiang(np.array([.02, y, -w * .54]) @ R.T + at, np.array([.02, y, w * .54]) @ R.T + at, .11, PAPAN, (.66, .54, .32), 5)
    elif jenis == 'bilah':  # layar jung berbilah bambu
        miring, n = .30, 7 if jauh else 9
        baris = np.linspace(0, 1, n)
        lebar = w * (1 - .30 * baris ** 2)
        naik = h * .10 + h * .84 * baris
        P = np.stack([np.stack([.35 + w * .10 * np.sin(np.pi * (u[0] + .5)), y + (u[0] + .5) * miring * w * .30 * (k + .25), (-u[0] * lb) + .18 * lb * -1 + w * .02], 1) for k, y, lb in zip(baris, naik, lebar)])
        c = (.72, .50, .32) if nama != 'maengseon' and nama != 'geomseon' else (.86, .78, .60)
        kain(m, P, np.array([c if k % 2 else gelapkan(c, .88) for k in range(n)]), np.where((baris > .35) & (baris < .72), .8, 0.))
        for k in range(n):
            m.tube(P[k][:: nu - 1] if jauh else P[k], np.full(2 if jauh else nu, .06), 3, layer=PAPAN, color=(.60, .48, .28))
    elif jenis == 'tikar':  # layar persegi dari tikar jerami
        t = h * .72
        P = np.stack([w * .13 * np.cos(u * np.pi) * np.sin(np.pi * np.clip(v, .04, .9)), h * .2 + v * t, u * w], -1) + [.3, 0, 0]
        kain(m, P, np.array([(.84, .76, .56)] * nv), 0.)
        for z in (-.25, 0, .25):  # pita kerajaan
            Q = np.stack([P[:, nu // 2 + round(z * (nu - 1))] + [.05, 0, -w * .15], P[:, nu // 2 + round(z * (nu - 1))] + [.05, 0, w * .15]], 1)
            kain(m, Q, (1, 1, 1), .9 if z == 0 else .0) if z == 0 else None
        for y in (P[0], P[-1]):
            m.tiang(y[0] + [-.05, 0, -.3], y[-1] + [-.05, 0, .3], .11, PAPAN, JATI, 5)
    elif jenis == 'persegi':
        for a, b, lb in ((.16, .60, 1.), (.64, .92, .72)):
            t = h * (b - a)
            P = np.stack([w * .16 * lb * np.cos(u * np.pi) * np.sin(np.pi * np.clip(v * .92 + .02, 0, 1)), h * a + v * t, u * w * lb], -1) + [.35, 0, 0]
            kain(m, P, np.array([(.93, .89, .79)] * nv), 0.)
            m.tiang((.3, h * b, -w * lb * .55), (.3, h * b, w * lb * .55), .13, PAPAN, JATI, 5)
            if nama == 'nau' and lb == 1.:  # salib merah Ordo Kristus, seperti armada India milik Manuel I
                salib(m, lambda a, b: np.array([w * .16 * lb * np.cos(a * np.pi) * np.sin(np.pi * np.clip(b * .92 + .02, 0, 1)) + .42, h * .16 + b * t, a * w * lb]), w, t)
            else:
                Q = P[-2:] + [.05, 0, 0]
                kain(m, Q, (1, 1, 1), .85)
    else:  # segitiga (lateen): batang miring panjang, sudut depan rendah
        a, b = np.array([.25, h * .22, w * .50]), np.array([.25, h * 1.12, -w * .34])
        c = np.array([.25, h * .16, -w * .46])
        s, t = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
        atas = a + (b - a) * t[..., None]
        bawah = a + (c - a) * t[..., None]
        P = bawah + (atas - bawah) * s[..., None]
        P[..., 0] += w * .13 * np.sin(np.pi * s) * np.sin(np.pi * np.clip(t, 0, .95) ** .8)
        kain(m, P, (.93, .87, .74), np.where((t[:, 0] > .55) & (t[:, 0] < .72), .85, 0.))
        m.tiang(a + (a - b) * .04, b + (b - a) * .05, .13, PAPAN, JATI, 5, ujung=.06)
    return m


def dayung():
    """Satu dayung; pangkal di (0, 0, 0), menjulur ke +x dan turun ke air."""
    m = Bentuk(True)
    m.tiang((-.7, .28, 0), (3.6, -1.45, 0), .045, PAPAN, (.66, .50, .32), 4)
    m.sisi(np.array([[2.9, -1.05, -.11], [3.9, -1.45, -.16], [3.9, -1.68, .16], [2.9, -1.28, .11]]), PAPAN, (.60, .44, .28))
    m.sisi(np.array([[2.9, -1.05, -.11], [3.9, -1.45, -.16], [3.9, -1.68, .16], [2.9, -1.28, .11]])[::-1], PAPAN, (.60, .44, .28))
    return m


def panji():
    """Panji panjang di puncak tiang, menjulur ke +z searah angin."""
    m = Bentuk(True)
    s = np.linspace(0, 1, 7)
    P = np.stack([np.stack([.18 * np.sin(s * 7 + q), .9 * (1 - s * .75) * (q - .5) - .35 * s, s * 5.2], 1) for q in (0, 1)])
    kain(m, P, (1, 1, 1), 1.)
    return m


def awak():
    """Awak kapal sederhana untuk kejauhan, setinggi 1,7 m."""
    m = Bentuk(True)
    m.tube([(0, 0, 0), (0, .8, 0), (0, 1.38, 0)], [(.17, .13), (.17, .13), (.22, .14)], 5, layer=KAIN, color=np.array([(.34, .26, .20), (.6, .55, .5), (1, 1, 1)]), team=np.array([0, .5, .9]))
    m.tube([(0, 1.36, 0), (0, 1.52, 0), (0, 1.7, 0)], [.09, .12, .05], 5, cap=(False, True), layer=POLOS, color=np.array([(.62, .42, .28), (.62, .42, .28), (.20, .15, .12)]))
    m.tiang((.26, .2, .08), (.26, 2.3, .16), .02, PAPAN, (.5, .38, .24), 3)
    return m


def bentuk():
    """(nama, Bentuk, info atau None)."""
    for nama in KAPAL:
        for j in (False, True):
            m, info = kapal(nama, j)
            yield 'kapal_' + nama + '_jauh' * j, m, None if j else info
            for i in range(len(LAYAR[nama])):
                yield f'layar{i}_{nama}' + '_jauh' * j, layar(nama, i, j), None
    yield 'dayung', dayung(), None
    yield 'panji', panji(), None
    yield 'awak', awak(), None
