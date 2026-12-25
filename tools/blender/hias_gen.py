"""Perlengkapan khas tiap budaya di atas badan dasar kit_gen.py: kerah, pelat, sabuk, selempang, pelindung lengan, dan lis.

Tiap fungsi HIAS menerima (m, lod, S). Semua ditempelkan ke permukaan terluar badan itu lewat `luar()`, jadi tidak tembus dan tidak melayang.
LOD0 memuat rincian; LOD1 hanya yang mengubah siluet atau bidang warna besar; LOD2 tidak disentuh.
"""
import numpy as np

import rig
from armor_gen import AX, GOLDC, IRONC, STEEL, X, Z, by, hang, limb, rings, rope, two
from meshkit import rot, smooth
from textures import BATIK, CLOTH, FUR, GOLD, HAIR, IRON, LAMELLAR, LEATHER, MAIL, PLAIN, SILK, STUD, WOOD

BONE, INK, CRIMSON, WHITE = (.90, .85, .72), (.12, .10, .11), (.62, .10, .08), (.92, .90, .84)
EMAS, BAJA = (GOLD, GOLDC, 0), (IRON, STEEL, 0)
LENGAN, KAKI = ('arm', 'fore', 'hand'), ('leg', 'shin', 'foot')
isi = lambda mat: dict(layer=mat[0], color=mat[1], team=mat[2])
pinggang = lambda y: two('hips', 'chest', smooth((y - 1.0) / .14))


def tebal(S):
    return 0 if not S.get('zirah') else .024 if S['zirah'][0] == IRON else .016


def luar(S, y, lebih=0.):
    """Jari-jari (x, z) dan geseran z permukaan terluar badan pada tinggi y."""
    if y >= 1.0:
        f = tebal(S)
        if S.get('zirah') and (S.get('penuh') or S['zirah'][0] == STUD):
            r = [(1.005, .152 + f, .122 + f, 0), (1.06, .146 + f, .116 + f, 0), (1.14, .150 + f, .117 + f, 0), (1.24, .163 + f, .124 + f, .002), (1.33, .176 + f, .128 + f, .003), (1.395, .176 + f * .6, .114 + f * .6, 0), (1.440, .150, .098, -.007), (1.468, .104, .088, -.010)]
        elif S.get('zirah'):
            r = [(1.005, .152 + f, .122 + f, 0), (1.06, .148 + f, .118 + f, 0), (1.14, .152 + f, .119 + f, 0), (1.24, .165 + f, .126 + f, .002), (1.33, .178 + f, .130 + f, .003), (1.385, .172 + f * .6, .116 + f * .6, 0), (1.415, .152, .100, -.004), (1.455, .120, .081, -.010), (1.485, .070, .067, -.012)]
        else:
            g = .012 if S.get('rompi') else 0
            r = [(.98, .142 + g, .110 + g, 0), (1.06, .139 + g, .108 + g, 0), (1.14, .144 + g, .110 + g, 0), (1.22, .156 + g, .117 + g, .002), (1.31, .174 + g, .124 + g, .004), (1.375, .188 + g, .114 + g, .001), (1.425, .184 + g, .084 + g, -.004), (1.455, .128, .078, -.010), (1.485, .068, .065, -.012)]
        t = np.array(r)
        return [np.interp(y, t[:, 0], t[:, k]) + (lebih if k < 3 else 0) for k in (1, 2, 3)]
    if S.get('rok') and y >= S['rok']:
        u = np.interp(y, [S['rok'], .76 if S['rok'] < .74 else .83, .90, 1.01], [3, 2, 1, 0])
        x = np.interp(u, [0, 1, 2, 3], [.160, .186, .212, .234])
        return x + lebih, x - .022 + lebih, 0
    hem, flare = S['hem'], S.get('kembang', .085 if not S.get('kain') else .062)
    k = np.clip((1.02 - y) / max(1.02 - hem, .01), 0, 1)
    return .146 + flare * k ** .8 + .008 + lebih, .114 + (flare + .012) * k ** .8 + .008 + lebih, 0


def titik(S, y, a, lebih=.004):
    rx, rz, z = luar(S, y, lebih)
    return np.array([rx * np.sin(a), y, rz * np.cos(a) + z])


def bilah(S):
    """Tulang untuk benda di pinggang ke bawah: ikut rok di belakangnya."""
    return hang(1.0, min(S['hem'], .55), .85 if S['hem'] < .7 else .6)


def lingkar(m, lod, S, y0, y1, mat, lebih=.004, a=(-np.pi, np.pi), uv=(9, 1), n=(21, 9)):
    """Sabuk atau lis mendatar yang mengikuti permukaan badan, sedikit cembung."""
    t = np.linspace(*a, by(lod, *n))
    ys = (y0, (y0 + y1) / 2, y1) if lod == 0 else (y0, y1)
    pts = [[titik(S, y, q, lebih + (.005 if k == 1 and lod == 0 else 0)) for q in t] for k, y in enumerate(ys)]
    m.grid(pts, uv, flip=True, bones=bilah(S) if y1 < .99 else [pinggang(y) for y in ys], **isi(mat))


def tegak(m, lod, S, a, y0, y1, w, mat, lebih=.006, n=6, a1=None):
    """Lis tegak selebar w dari y0 ke y1 pada sudut a (boleh bergeser ke a1), misalnya belahan depan baju."""
    ys, a1 = np.linspace(y0, y1, by(lod, n, 3)), a if a1 is None else a1
    rows = []
    for y, q in zip(ys, np.linspace(a, a1, len(ys))):
        rx = luar(S, y)[0]
        rows.append([titik(S, y, q + d * w / 2 / rx, lebih + (.003 if d == 0 else 0)) for d in ((-1, 0, 1) if lod == 0 else (-1, 1))])
    m.grid(rows, (1, max(1, abs(y1 - y0) * 8)), flip=y1 > y0, bones=(lambda p: pinggang(p[1])) if min(y0, y1) >= .99 else (lambda p: bilah(S)(p) if p[1] < 1.0 else pinggang(p[1])), **isi(mat))


def kancing(m, S, a, ys, r, mat=EMAS, lebih=.006):
    for y in ys:
        c = titik(S, y, a, lebih)
        m.lathe([(r, 0), (r * .8, r * .5), (0, r * .75)], 6, c, bilah(S)(c) and (lambda p, b=pinggang(y) if y >= 1 else bilah(S)(c): b), mat[0], R=rot('y', a) @ rot('x', np.pi / 2), color=mat[1])


def keping(m, S, sudut, y, w, h, mat=EMAS, lebih=.020):
    """Keping persegi di sabuk."""
    for a in sudut:
        m.box(titik(S, y, a, lebih), (w, h, .009), 'hips', mat[0], R=rot('y', a), color=mat[1])


def bertingkat(rows, n, langkah=.006):
    """Baris (y, rx, rz, geser) menjadi n lajur pelat yang saling menindih seperti genting: tepi bawah tiap lajur menonjol."""
    r = np.array([(*q, 0)[:4] for q in rows], float)
    r = r[np.argsort(r[:, 0])]
    out, tepi = [], np.linspace(r[0, 0], r[-1, 0], n + 1)
    at = lambda y, d: (y, *(np.interp(y, r[:, 0], r[:, k]) + d for k in (1, 2)), np.interp(y, r[:, 0], r[:, 3]))
    for a, b in zip(tepi[:-1], tepi[1:]):
        out += [at(a, langkah), at(b - .0015, 0)]
    return out


def cincin(m, k, lod, t0, t1, r0, r1, n, mat, names=LENGAN, langkah=.0055):
    """Pelindung lengan atau betis dari n gelang pelat yang bertumpuk; dari jauh satu pipa."""
    if lod:
        limb(m, k, names, [(t0, *r0), (t1, *r1)], by(lod, 0, 5), uv_scale=(2, 2), **isi(mat))
        return
    prof, e = [], np.linspace(t0, t1, n + 1)
    f = lambda t, d: (t, *(np.interp(t, (t0, t1), (r0[q], r1[q])) + d for q in (0, 1)))
    for a, b in zip(e[:-1], e[1:]):
        prof += [f(a, 0), f(b - .004, langkah)]
    limb(m, k, names, prof, 8, uv_scale=(3, n * .5), **isi(mat))


def ujung_sabuk(m, lod, S, a, panjang, w, mat, lis=None, dua=True):
    """Simpul sabuk dengan ujung yang menjuntai di atas rok."""
    for i, s in enumerate((1, -1) if dua and lod == 0 else (1,)):
        ys = np.linspace(1.0, 1.0 - panjang * (1 - .18 * i), by(lod, 5, 3))
        rows = [[titik(S, y, a + s * (.07 + .10 * k) + d * w / .4, .016 + .012 * k + (.004 if d == 0 else 0)) for d in ((-1, 0, 1) if lod == 0 else (-1, 1))] for k, y in zip(np.linspace(0, 1, len(ys)), ys)]
        m.grid(rows, (1, 3), bones=bilah(S), **isi(mat))
        if lis and lod == 0:
            e = np.array(rows)
            m.grid([e[-2] * .35 + e[-1] * .65 + [0, 0, .002], e[-1] + [0, 0, .003]], (2, 1), bones=bilah(S), **isi(lis))
    if lod == 0:
        m.lathe([(.0, -.016), (.018, -.010), (.022, 0), (.018, .010), (0, .016)], 7, titik(S, 1.008, a, .024), 'hips', mat[0], squash=(1.2, .8), color=mat[1], team=mat[2])


def kerah_lebar(m, lod, mat, tepi, r=.165, gantung=0):
    """Kerah bundar lebar di atas bahu dan dada."""
    t = np.linspace(-np.pi, np.pi, by(lod, 23, 9))
    kaki = lambda q: np.where(np.cos(q) > 0, 1.0, .82)
    baris = [(1.472, .070, .066, -.010), (1.462, .110, .084, -.010), (1.440, .150, .106, -.004), (1.392, .176, .136, .000)]
    if lod:
        baris = [baris[0], baris[2], baris[3]]
    pts = np.array([np.stack([x * np.sin(t), y - (.028 * np.maximum(np.cos(t), 0) ** 2 if k == len(baris) - 1 else 0 * t), z * np.cos(t) * kaki(t) + g + (.004 if k else 0)], 1) for k, (y, x, z, g) in enumerate(baris)])
    m.grid(pts, (12, 2), bones='chest', **isi(mat))
    if lod == 0:
        rope(m, pts[-1], .0065, 'chest', 4, **isi(tepi))
        rope(m, pts[1] + [0, .003, 0], .0045, 'chest', 3, **isi(tepi))
        for i in range(gantung):
            q = pts[-1][int(round((i + .5) * (len(t) - 1) / gantung))]
            m.lathe([(0, -.030), (.010, -.014), (0, 0)], 4, q, 'chest', GOLD, color=GOLDC)


def pita(m, pts, w, mat, tebal_=.0035, sumbu=(0, -.008), **kw):
    """Pita selebar w di sepanjang `pts`, mukanya menghadap keluar dari sumbu badan. Tengahnya sedikit timbul."""
    p = np.asarray(pts, float)
    d = np.gradient(p, axis=0)
    keluar = p - np.stack([np.full(len(p), sumbu[0]), p[:, 1], np.full(len(p), sumbu[1])], 1)
    keluar += np.stack([0 * d[:, 0], np.abs(d[:, 2]) / (np.linalg.norm(d, axis=1) + 1e-9) * .06, 0 * d[:, 0]], 1)
    lebar = np.cross(d, keluar)
    lebar /= np.linalg.norm(lebar, axis=1, keepdims=True) + 1e-9
    keluar = np.cross(lebar, d)
    keluar /= np.linalg.norm(keluar, axis=1, keepdims=True) + 1e-9
    w = np.broadcast_to(np.asarray(w, float), (len(p),))[:, None] / 2
    baris = np.stack([p - lebar * w - keluar * tebal_, p - lebar * w * .8 + keluar * tebal_, p + lebar * w * .8 + keluar * tebal_, p + lebar * w - keluar * tebal_], 1)
    a, b, c = baris[0, 1], baris[1, 1], baris[0, 2]
    m.grid(baris, kw.pop('uv', (1, 6)), flip=np.cross(b - a, c - a) @ keluar[0] < 0, bones=kw.pop('bones', 'chest'), **isi(mat))


def kerah_silang(m, S, luar_=(.95, .92, .86), dalam=(.30, .24, .22)):
    """Kerah baju yang menyilang ke sisi kanan badan, menempel pada permukaan."""
    turun = [(1.452, .60), (1.40, .34), (1.34, .06), (1.28, -.20), (1.21, -.50), (1.13, -.80), (1.04, -1.05)] if not S.get('zirah') else [(1.452, .60), (1.415, .40)]
    for s, c, d in ((-1, dalam, .003), (1, luar_, .007)):
        ys = turun if s > 0 else turun[:3]
        pita(m, [(s * .060, 1.500, -.050), (s * .070, 1.488, -.008), (s * .072, 1.470 , .038), *[titik(S, y, s * a, d) for y, a in ys]], .034, (CLOTH, c, 0))


def syal(m, lod, mat):
    """Kain leher yang disimpul di depan."""
    rings(m, [(1.440, .118, .086, -.006), (1.462, .104, .090, -.004), (1.488, .082, .078, -.008), (1.500, .068, .066, -.009)][:: by(lod, 1, 3)], by(lod, 14, 7), 'chest', uv_scale=(6, 1), **isi(mat))
    if lod == 0:
        for s in (1, -1):
            m.tube([(s * .004, 1.446, .084), (s * .020, 1.405, .126), (s * .034, 1.345, .150)], [(.012, .010), (.020, .006), (.012, .004)], 5, axes=AX, bones='chest', cap=(True, True), **isi(mat))


def tali_dada(m, lod, S, a0, y0, a1, y1, w, mat, lebih=.012):
    """Tali menyilang dada dari (a0, y0) ke (a1, y1) mengikuti permukaan."""
    n = by(lod, 5, 4)
    pita(m, [titik(S, y, a, lebih) for a, y in zip(np.linspace(a0, a1, n), np.linspace(y0, y1, n))], w * 2, mat)


def cermin(m, lod, c, r, rim=EMAS, back=False, inti=BAJA, tombol=True):
    """Pelat dada bundar bertingkat dengan tepi emas dan jari-jari timbul."""
    R = rot('x', -np.pi / 2 if back else np.pi / 2)
    if lod:
        return m.lathe([(r, 0), (0, .02)], 7, c, 'chest', inti[0], R=R, color=inti[1])
    if back:
        return m.lathe([(r, 0), (r * .94, .009), (r * .4, .018), (0, .020)], 12, c, 'chest', inti[0], R=R, color=inti[1])
    m.lathe([(r, 0), (r * 1.0, .007), (r * .88, .010), (r * .84, .005)], 13, c, 'chest', rim[0], R=R, color=rim[1], uv_scale=(8, 1))
    m.lathe([(r * .86, .006), (r * .60, .013), (r * .34, .018), (r * .30, .013)], 13, c, 'chest', inti[0], R=R, color=inti[1], uv_scale=(6, 2))
    if not tombol:  # cembung polos
        return m.lathe([(r * .34, .013), (r * .22, .020), (0, .023)], 10, c, 'chest', inti[0], R=R, color=inti[1])
    m.lathe([(r * .32, .014), (r * .22, .024), (0, .029)], 10, c, 'chest', rim[0], R=R, color=rim[1])


def belati(m, lod, S, a, miring, sarung, hulu=EMAS, panjang=.26):
    """Belati bersarung yang diselipkan di sabuk."""
    if lod:
        return
    c, R = titik(S, 1.03, a, .030), rot('y', a) @ rot('z', miring)
    m.tube([c + R @ [0, y, 0] for y in (-panjang * .72, -panjang * .4, .03)], [(.006, .005), (.013, .008), (.017, .010)], 6, axes=(R @ X, R @ Z), bones='hips', cap=(True, True), **isi(sarung))
    m.tube([c + R @ [0, y, 0] for y in (.03, .075, .105)], [(.010, .009), (.009, .009), (.016, .011)], 6, axes=(R @ X, R @ Z), bones='hips', cap=(True, True), **isi(hulu))


def kantong(m, S, a, warna=(.40, .24, .14)):
    c = titik(S, .955, a, .034)
    m.lathe([(0, -.052), (.030, -.046), (.038, -.020), (.030, .012), (.016, .022), (.020, .032)], 8, c, 'hips', LEATHER, squash=(1, .62), color=warna)


def lutut(m, lod, mat=BAJA):
    for k in 'LR' if lod == 0 else ():
        c = rig.J[f'shin_{k}'] + [0, .010, .066]
        m.lathe([(.050, -.004), (.046, .010), (.026, .022), (0, .028)], 8, c, f'shin_{k}', mat[0], R=rot('x', np.pi / 2), color=mat[1])


def balut(m, lod, mat, tali=None, t0=1.14, t1=1.90, r=.058):
    """Kain pembalut betis yang dililit miring."""
    for k in 'LR':
        cincin(m, k, lod, t0, t1, (r, r + .008), (.041, .049), 6, mat, KAKI, .004)
        if tali and lod == 0:
            limb(m, k, KAKI, [(t0 - .01, r + .001, r + .009), (t0 + .02, r + .008, r + .016), (t0 + .05, r + .001, r + .009)], 9, **isi(tali))


def kalung(m, S, y, turun, r, mat, seg=4, manik=0):
    t = np.linspace(-np.pi, np.pi, 21)
    pts = [np.array([.084 * np.sin(q) * (1 + .4 * turun), y - turun * max(np.cos(q), 0) ** 1.4, -.008 + (.072 + .45 * turun) * np.cos(q) if np.cos(q) > 0 else -.008 + .066 * np.cos(q)]) for q in t]
    for p in pts:
        if p[2] > 0:
            p[2] = max(p[2], titik(S, p[1], np.arctan2(p[0], .13), .006)[2] * (1 if p[1] < 1.42 else 0))
    rope(m, pts, r, 'chest', seg, uv_scale=(1, 14), **isi(mat))
    for i in range(manik):
        q = pts[10 + (i - manik // 2) * 2]
        m.lathe([(0, -.022), (.010, -.010), (.006, 0), (0, .004)], 5, q, 'chest', PLAIN, color=BONE)


def tepi_rok(m, lod, S, mat, h=.030, lebih=.005):
    lingkar(m, lod, S, S['hem'] + .004, S['hem'] + h, mat, lebih, uv=(12, 1))


# ---------- daratan Asia Tenggara ----------
def tenggara_1(m, lod, S):
    if lod == 0:
        lingkar(m, lod, S, 1.395, 1.420, (CLOTH, (.52, .16, .10), 0), .003)
        for k in 'LR':  # kain jimat di lengan atas
            limb(m, k, LENGAN, [(.40, .052, .054), (.44, .058, .060), (.48, .052, .054)], 8, layer=CLOTH, color=(.66, .14, .09), uv_scale=(4, 1))
        tegak(m, lod, S, 0, 1.06, 1.40, .020, (CLOTH, (.40, .26, .17), 0), .003)
        kancing(m, S, 0, (1.12, 1.20, 1.28, 1.36), .008, (WOOD, (.30, .18, .10)))
        kalung(m, S, 1.462, .06, .005, (LEATHER, (.30, .18, .11), 0), 3, 3)
        belati(m, lod, S, -.9, .5, (WOOD, (.40, .22, .12), 0), (WOOD, (.62, .42, .22), 0))


def tenggara_2(m, lod, S):
    kerah_lebar(m, lod, (CLOTH, (1, .95, .88), .95), EMAS)
    for k in 'LR':
        cincin(m, k, lod, 1.36, 1.84, (.048, .050), (.038, .042), 4, (LEATHER, (.36, .20, .11), 0))
    if lod == 0:
        for y in (1.10, 1.20, 1.30):
            lingkar(m, lod, S, y - .005, y + .005, EMAS, .009, n=(17, 0))
        kancing(m, S, 0, (1.15, 1.25, 1.345), .014, lebih=.012)
        kancing(m, S, .55, (1.15, 1.25), .009, lebih=.012)
        kancing(m, S, -.55, (1.15, 1.25), .009, lebih=.012)
        belati(m, lod, S, -.9, .5, (WOOD, (.40, .22, .12), 0))


def tenggara_3(m, lod, S):
    kerah_lebar(m, lod, (SILK, (1, .92, .80), .85), EMAS, gantung=7)
    for k, s in (('L', 1), ('R', -1)):
        if lod == 0:  # inthanu: lidah bahu emas yang melengkung ke atas
            a = rig.J[f'arm_{k}']
            for z, h in ((-.040, .050), (0, .072), (.040, .050)):
                m.tube([a + [s * .060, .030, z], a + [s * .098, .036, z * 1.1], a + [s * .124, .036 + h * .55, z * 1.05], a + [s * .126, .036 + h, z]], [(.006, .026), (.007, .024), (.005, .015), (.002, .002)], 5, axes=(Z, X), bones=f'sode_{k}', **isi(EMAS))
        cincin(m, k, lod, 1.40, 1.88, (.046, .048), (.036, .040), 4, EMAS)
        cincin(m, k, lod, 1.20, 1.84, (.054, .064), (.040, .048), 3, EMAS, KAKI)
    if lod == 0:
        for s in (1, -1):  # sangwan: rantai emas menyilang
            tali_dada(m, lod, S, s * 1.05, 1.415, -s * .95, 1.09, .009, EMAS, .014)
            tali_dada(m, lod, S, np.pi + s * 1.05, 1.40, np.pi - s * .95, 1.09, .009, EMAS, .014)
        cermin(m, lod, titik(S, 1.252, 0, .012), .036, inti=(PLAIN, (.55, .05, .06), 0))
        keping(m, S, (-.95, -.65, -.35, .35, .65, .95), 1.008, .036, .040, lebih=.026)
        for a in (-.42, .42):  # juntai berlis emas di samping kain depan
            tegak(m, lod, S, a, .97, .72, .060, (SILK, (1, .95, .86), .9), .016)
            tegak(m, lod, S, a, .745, .72, .066, EMAS, .021, 2)
    tepi_rok(m, lod, S, EMAS)


# ---------- Tiongkok ----------
def tiongkok_1(m, lod, S):
    syal(m, lod, (CLOTH, (.72, .12, .08), 0))
    balut(m, lod, (CLOTH, (.82, .78, .68), 0), (CLOTH, (.30, .22, .16), 0))
    if lod == 0:  # jaket kapas berjahit lajur
        for a in np.linspace(-np.pi, np.pi, 15)[:-1]:
            if abs(a) > .2:
                rope(m, [titik(S, y, a, .001) for y in (1.06, 1.20, 1.31, 1.39)], .0032, 'chest', 3, layer=CLOTH, color=(.55, .42, .24), team=.5)
        tegak(m, lod, S, .16, 1.00, 1.40, .026, (CLOTH, (.30, .24, .20), 0), .004)
        kancing(m, S, .16, (1.08, 1.17, 1.26, 1.35), .009, (IRON, (.74, .52, .24)))
        ujung_sabuk(m, lod, S, -.35, .22, .036, (CLOTH, (.72, .12, .08), 0))
        kantong(m, S, -1.25)
    tepi_rok(m, lod, S, (CLOTH, (.30, .24, .20), 0), .022, .004)


def tiongkok_2(m, lod, S):
    syal(m, lod, (CLOTH, (.72, .12, .08), 0))
    for k in 'LR':
        cincin(m, k, lod, .66, 1.86, (.064, .068), (.042, .046), 6, (IRON, (.56, .57, .60), 0))
    if lod == 0:
        tegak(m, lod, S, 0, 1.01, 1.40, .034, (CLOTH, (.24, .17, .14), 0), .003)
        kancing(m, S, 0, (1.07, 1.14, 1.21, 1.28, 1.35), .012, lebih=.009)
        keping(m, S, (-1.1, -.75, -.4, .4, .75, 1.1), 1.008, .034, .036)
        for a in (-.10, .10):
            tegak(m, lod, S, a, .985, S['rok'] + .01, .016, (CLOTH, (.66, .12, .09), 0), .005)
        kantong(m, S, -1.35)
    lingkar(m, lod, S, S['rok'] + .003, S['rok'] + .030, (CLOTH, (.66, .12, .09), 0), .004)


def tiongkok_3(m, lod, S):
    syal(m, lod, (SILK, (.76, .12, .08), 0))
    for k, s in (('L', 1), ('R', -1)):
        cincin(m, k, lod, .70, 1.88, (.064, .068), (.042, .046), 6, (IRON, (.66, .67, .70), 0))
        if lod == 0:  # kepala binatang di bahu
            c = rig.J[f'arm_{k}'] + [s * .052, .036, .004]
            R = rot('z', -s * .75)
            m.lathe([(.056, 0), (.054, .014), (.036, .030), (.014, .038), (0, .038)], 8, c, f'sode_{k}', GOLD, R=R, color=GOLDC)
            for z in (-.026, .026):  # telinga dan rahangnya
                m.tube([c + R @ [s * .006, .026, z], c + R @ [-s * .012, .052, z * 1.4], c + R @ [-s * .030, .060, z * 1.5]], [.010, .009, .002], 4, bones=f'sode_{k}', **isi(EMAS))
            m.tube([c + R @ [s * .044, .010, -.024], c + R @ [s * .064, .004, 0], c + R @ [s * .044, .010, .024]], [.009, .012, .009], 4, bones=f'sode_{k}', **isi(EMAS))
    cermin(m, lod, titik(S, 1.288, 0, .004), .078)  # cermin pelindung jantung, digantung tali sutra merah
    if lod == 0:
        cermin(m, lod, titik(S, 1.288, np.pi, .004), .078, back=True)
        for s in (1, -1):
            tali_dada(m, lod, S, s * .72, 1.405, s * .36, 1.325, .009, (CLOTH, (.72, .12, .08), 0))
            tali_dada(m, lod, S, s * .36, 1.250, s * 1.0, 1.180, .009, (CLOTH, (.72, .12, .08), 0))
        rope(m, [titik(S, y, 0, .012) for y in (1.21, 1.15, 1.10)], .009, 'chest', 5, layer=CLOTH, color=(.72, .12, .08))
        lingkar(m, lod, S, 1.165, 1.182, (CLOTH, (.72, .12, .08), 0), .011)
        # pelat perut bermulut binatang
        t = np.linspace(-.72, .72, 9)
        rows = [[titik(S, y - .035 * np.cos(q * 2.1) * k, q * (1 - .28 * k), .030 - .004 * k) for q in t] for y, k in ((1.075, 0), (1.03, .1), (.985, .55), (.95, 1.0))]
        m.grid(rows, (5, 2), bones='hips', **isi(EMAS))
        rope(m, rows[-1], .006, 'hips', 4, layer=CLOTH, color=(.72, .12, .08))
        tegak(m, lod, S, 0, .93, .60, .115, (LAMELLAR, (1, .96, .92), .25), .018)
        for a in (-.29, .29):
            tegak(m, lod, S, a, .93, .60, .012, (CLOTH, (.72, .12, .08), 0), .022)
        m.box(titik(S, .597, 0, .018), (.125, .022, .010), hang(1.0, .5, .5), CLOTH, color=(.72, .12, .08))
    lingkar(m, lod, S, S['rok'] + .003, S['rok'] + .034, (CLOTH, (.72, .12, .08), 0), .005)


# ---------- Joseon ----------
def korea_1(m, lod, S):
    balut(m, lod, (CLOTH, (.84, .81, .74), 0), (CLOTH, (.38, .34, .30), 0), 1.46, 1.92, .060)
    if lod == 0:
        for s in (1, -1):  # kerah putih menyilang di atas rompi
            pita(m, [(s * .060, 1.500, -.050), (s * .070, 1.486, -.006), (s * .072, 1.468, .040), titik(S, 1.42, s * .42, .006), titik(S, 1.36, s * .16, .006), titik(S, 1.29, -s * .10, .006 + .003 * s)], .030, (CLOTH, WHITE, 0))
        tegak(m, lod, S, 0, 1.29, .985, .020, (CLOTH, (.18, .16, .18), 0), .004)
        lingkar(m, lod, S, 1.392, 1.424, (CLOTH, (.18, .16, .18), 0), .007, n=(23, 0))
        ujung_sabuk(m, lod, S, .55, .24, .034, (CLOTH, WHITE, 0))
        kantong(m, S, -1.2, (.72, .64, .50))
    lingkar(m, lod, S, S['hem'] - .015, S['hem'] + .010, (CLOTH, (.18, .16, .18), 0), .010)


def korea_2(m, lod, S):
    tinta = (CLOTH, (.13, .12, .14), 0)
    balut(m, lod, (CLOTH, (.22, .21, .24), 0), (CLOTH, WHITE, 0), 1.46, 1.92, .060)
    if lod == 0:
        tegak(m, lod, S, 0, S['hem'] - .01, 1.40, .040, tinta, .006, 9)
        tegak(m, lod, S, 0, S['hem'] - .01, .97, .016, (CLOTH, (.70, .12, .09), 0), .012, 5)
        for s in (1, -1):
            pita(m, [(s * .060, 1.500, -.050), (s * .070, 1.486, -.006), (s * .072, 1.468, .040), titik(S, 1.42, s * .36, .008), titik(S, 1.36, s * .12, .008), titik(S, 1.32, 0, .008)], .028, (CLOTH, WHITE, 0))
        lingkar(m, lod, S, 1.392, 1.424, tinta, .007, n=(23, 0))
        kancing(m, S, 0, (1.09, 1.18, 1.27), .010, lebih=.013)
        ujung_sabuk(m, lod, S, .50, .34, .036, (SILK, (.70, .13, .10), 0), EMAS)
    lingkar(m, lod, S, S['hem'] - .015, S['hem'] + .022, tinta, .010)


def korea_3(m, lod, S):
    bulu = (FUR, (.34, .23, .15), 0)
    lingkar(m, lod, S, S['rok'] - .006, S['rok'] + .036, bulu, .008, uv=(9, 1))
    if lod == 0:  # dujeong-gap: mantel berpaku keling, belahan depan dan ujungnya berlis bulu
        for a in (-.085, .085):
            tegak(m, lod, S, a, 1.40, S['rok'] + .02, .022, bulu, .008, 10)
        tegak(m, lod, S, 0, 1.40, S['rok'] + .02, .020, (CLOTH, (.70, .12, .09), 0), .004, 9)
        for y in (1.10, 1.19, 1.28, 1.36):  # paku besar
            for a in (.32, .70, 1.10):
                for s in (1, -1):
                    m.lathe([(.0085, 0), (0, .007)], 5, titik(S, y, s * a, .001), 'chest', GOLD, R=rot('y', s * a) @ rot('x', np.pi / 2), color=GOLDC)
        keping(m, S, (-1.0, -.65, .65, 1.0), 1.008, .036, .038)
        kantong(m, S, -1.35, (.30, .17, .11))
        for k, s in (('L', 1), ('R', -1)):  # naga di pelat bahu
            c = rig.J[f'arm_{k}'] + [s * .072, .040, 0]
            m.tube([c + [s * (.010 + .006 * np.cos(q * 5)), -.020 * q, .052 * np.sin(q * 4)] for q in np.linspace(-.6, 2.4, 9)], np.linspace(.013, .005, 9), 5, bones=f'sode_{k}', cap=(True, True), **isi(EMAS))
    for k in 'LR':
        cincin(m, k, lod, 1.18, 1.68, (.056, .060), (.048, .052), 4, (IRON, (.50, .50, .54), 0))


# ---------- India ----------
def india_1(m, lod, S):
    if lod == 0:
        kalung(m, S, 1.462, .05, .006, EMAS, 4, 0)
        kalung(m, S, 1.462, .12, .005, (PLAIN, (.42, .16, .10), 0), 4, 3)
        for k in 'LR':
            limb(m, k, LENGAN, [(.44, .051, .053), (.48, .057, .059), (.52, .051, .053)], 9, uv_scale=(4, .5), **isi(EMAS))
            limb(m, k, LENGAN, [(1.80, .032, .035), (1.84, .037, .040), (1.88, .031, .034)], 9, uv_scale=(3, .5), **isi(EMAS))
            limb(m, k, KAKI, [(1.84, .037, .042), (1.88, .042, .047), (1.92, .037, .042)], 9, uv_scale=(4, .5), **isi((IRON, STEEL, 0)))
        belati(m, lod, S, -.75, .6, (LEATHER, (.52, .14, .09), 0), (IRON, STEEL, 0), .24)


def india_2(m, lod, S):
    if lod == 0:
        tegak(m, lod, S, .75, 1.36, 1.00, .018, (CLOTH, (.62, .22, .10), 0), .004, a1=.95)  # belahan jama di sisi kanan, diikat pita
        for y in (1.33, 1.24, 1.15):
            c = titik(S, y, .80, .008)
            m.tube([c, c + [.014, -.028, .010], c + [.006, -.060, .012]], [(.004, .003), (.009, .003), (.006, .002)], 5, bones='chest', layer=CLOTH, color=(.70, .16, .10), cap=(True, True))
        for k in 'LR':
            limb(m, k, LENGAN, [(.56, .060, .064), (.64, .063, .067), (.72, .059, .063)], 9, uv_scale=(5, .7), **isi((SILK, (.94, .72, .32), 0)))
            limb(m, k, LENGAN, [(1.84, .040, .044), (1.90, .043, .047), (1.97, .040, .044)], 9, uv_scale=(5, .7), **isi((SILK, (.94, .72, .32), 0)))
        kancing(m, S, .20, (1.235,), .020, lebih=.034)
        belati(m, lod, S, -.75, .6, (LEATHER, (.52, .14, .09), 0), (IRON, STEEL, 0), .24)
    ujung_sabuk(m, lod, S, .05, .40, .056, (SILK, (1, .94, .82), .9), EMAS)
    tepi_rok(m, lod, S, (SILK, (.94, .72, .32), 0), .034)


def india_3(m, lod, S):
    for k, s in (('L', 1), ('R', -1)):  # bahu rantai dan pelat bundar
        if lod == 0:
            cincin(m, k, lod, .10, .78, (.072, .078), (.066, .070), 1, (MAIL, (.80, .78, .74), 0), langkah=.004)
            c = rig.J[f'arm_{k}'] + [s * .060, .012, 0]
            m.lathe([(.052, 0), (.048, .010), (.026, .020), (0, .024)], 12, c, f'sode_{k}', IRON, R=rot('z', -s * 1.15), color=STEEL)
            m.lathe([(.055, -.002), (.057, .004), (.050, .008)], 12, c, f'sode_{k}', GOLD, R=rot('z', -s * 1.15), color=GOLDC)
    if lod == 0:  # empat lajur pelat mendatar pada zirah rantai
        for y in (1.10, 1.15, 1.345):
            for i, a in enumerate((-.72, -.24, .24, .72)):
                t = np.linspace(a - .205, a + .205, 4)
                m.grid([[titik(S, y + d, q, .006 + .005 * e) for q in t] for d, e in ((-.021, 1), (0, .8), (.021, 0))], (1, 1), flip=True, bones='chest', **isi((IRON, (.70, .71, .74), 0)))
        for y in (1.10, 1.15, 1.345):
            kancing(m, S, 0, (y,), .008, lebih=.010)
            kancing(m, S, .48, (y,), .006, lebih=.010)
            kancing(m, S, -.48, (y,), .006, lebih=.010)
        lutut(m, lod)
        belati(m, lod, S, -.75, .6, (LEATHER, (.52, .14, .09), 0), EMAS, .26)
    cermin(m, lod, titik(S, 1.246, 0, .004), .070)
    if lod == 0:
        cermin(m, lod, titik(S, 1.262, np.pi, .004), .085, back=True)
    ujung_sabuk(m, lod, S, .05, .34, .056, (SILK, (1, .94, .82), .95), EMAS)
    tepi_rok(m, lod, S, (SILK, (.94, .72, .32), 0), .030)


# ---------- Persia dan Turkik ----------
def persia_1(m, lod, S):
    emas = (SILK, (.90, .68, .30), 0)
    if lod == 0:
        for k in 'LR':  # tiraz: pita bertulisan di lengan atas
            limb(m, k, LENGAN, [(.46, .061, .065), (.54, .063, .067), (.62, .060, .064)], 9, uv_scale=(6, .7), **isi(emas))
            limb(m, k, LENGAN, [(1.86, .040, .044), (1.92, .042, .046), (1.98, .040, .044)], 9, uv_scale=(4, .5), **isi(emas))
        tegak(m, lod, S, .10, 1.33, S['hem'] + .02, .028, (CLOTH, (.34, .22, .16), 0), .005, 10, a1=.30)
        kantong(m, S, -1.25)
        belati(m, lod, S, -.7, .55, (LEATHER, (.28, .16, .10), 0), (WOOD, (.86, .82, .72), 0))
    ujung_sabuk(m, lod, S, .45, .34, .044, (CLOTH, (1, .96, .90), .95))
    tepi_rok(m, lod, S, emas, .026)


def persia_2(m, lod, S):
    if lod == 0:  # lajur pelat kecil yang dianyam ke zirah rantai
        for y in (1.10, 1.17, 1.24, 1.31):
            lingkar(m, lod, S, y - .022, y + .022, (LAMELLAR, (.74, .75, .79), 0), .006, (-1.05, 1.05), (7, 1), (11, 0))
        for s in (1, -1):
            tegak(m, lod, S, s * 1.08, 1.07, 1.35, .014, (LEATHER, (.36, .18, .11), 0), .012, 4)
        kancing(m, S, 0, (1.135, 1.205, 1.275), .008, lebih=.012)
        lutut(m, lod)
        kantong(m, S, -1.35)
        for k in 'LR':
            limb(m, k, LENGAN, [(.62, .064, .068), (.68, .068, .072), (.74, .062, .066)], 9, uv_scale=(6, .5), **isi((LEATHER, (.36, .18, .11), 0)))
    for k in 'LR':
        cincin(m, k, lod, 1.24, 1.86, (.056, .060), (.042, .046), 3, (IRON, (.62, .63, .66), 0))
    ujung_sabuk(m, lod, S, .45, .30, .044, (CLOTH, (1, .96, .90), .95))
    tepi_rok(m, lod, S, (SILK, (.90, .68, .30), 0), .030)


def persia_3(m, lod, S):
    if lod == 0:
        cermin(m, lod, titik(S, 1.262, 0, .004), .098)
        cermin(m, lod, titik(S, 1.262, np.pi, .004), .098, back=True)
        for s in (1, -1):  # dua pelat samping, disambung tali kulit
            for a in (.98, 2.16):
                t = np.linspace(a - .26, a + .26, 4)
                m.grid([[titik(S, y, s * q, .012) for q in (t if s > 0 else t[::-1])] for y in (1.13, 1.24, 1.33)], (2, 2), flip=True, bones='chest', **isi(BAJA))
                rope(m, [titik(S, y, s * q, .014) for y, q in ((1.13, t[0]), (1.13, t[-1]), (1.33, t[-1]), (1.33, t[0]), (1.13, t[0]))], .0045, 'chest', 3, **isi(EMAS))
            tali_dada(m, lod, S, s * .80, 1.41, s * .42, 1.32, .012, (LEATHER, (.36, .18, .11), 0))
        keping(m, S, (-1.0, -.65, .65, 1.0), 1.008, .034, .036, lebih=.026)
        lutut(m, lod, EMAS)
        for k in 'LR':
            limb(m, k, LENGAN, [(1.24, .060, .064), (1.28, .063, .067), (1.32, .058, .062)], 9, uv_scale=(5, .5), **isi(EMAS))
            limb(m, k, LENGAN, [(1.82, .043, .047), (1.86, .046, .050), (1.90, .042, .046)], 9, uv_scale=(5, .5), **isi(EMAS))
    elif lod == 1:
        cermin(m, lod, titik(S, 1.262, 0, .004), .098)
    ujung_sabuk(m, lod, S, .30, .32, .050, (SILK, (1, .96, .90), .95), EMAS)
    tepi_rok(m, lod, S, (SILK, (.92, .70, .30), 0), .034)


# ---------- Portugis ----------
def kerah_kemeja(m, S):
    rings(m, [(1.466, .080, .074, -.010), (1.496, .068, .066, -.010), (1.512, .072, .070, -.009)], 16, 'chest', layer=CLOTH, color=WHITE)


def portugal_1(m, lod, S):
    if lod == 0:  # rompi pelaut bertali di depan, kemeja linen di bawahnya
        kerah_kemeja(m, S)
        tegak(m, lod, S, 0, 1.02, 1.42, .030, (CLOTH, WHITE, 0), .012)
        for y in (1.08, 1.16, 1.24, 1.32, 1.39):
            a = .16
            rope(m, [titik(S, y, -a, .018), titik(S, y + .035, a, .018)], .0035, 'chest', 3, layer=LEATHER, color=(.30, .18, .11))
        kantong(m, S, -1.25)
        belati(m, lod, S, .8, .5, (LEATHER, (.24, .14, .09), 0), (WOOD, (.44, .27, .16), 0), .24)
        for k in 'LR':
            limb(m, k, LENGAN, [(1.84, .040, .044), (1.90, .045, .049), (1.97, .041, .045)], 9, uv_scale=(4, .5), layer=CLOTH, color=WHITE)


def dada_baja(m, lod, S, lis):
    """Rusuk tengah, lis berpaku, dan kerah baja pada pelat dada Eropa."""
    if lod:
        return
    kerah_kemeja(m, S)
    m.tube([titik(S, y, 0, .003) for y in (1.03, 1.12, 1.22, 1.31, 1.37)], [(.004, .003), (.010, .010), (.014, .016), (.011, .011), (.004, .003)], 6, bones='chest', layer=IRON, color=STEEL, axes=AX)
    rings(m, [(1.405, .158, .104, -.003), (1.432, .128, .096, -.006), (1.484, .077, .074, -.010)], 16, 'chest', layer=IRON, color=STEEL, uv_scale=(6, 1))
    for y in (1.020, 1.372):
        lingkar(m, lod, S, y - .008, y + .008, lis, .006)
    for a in (-.75, -.45, .45, .75):
        kancing(m, S, a, (1.045, 1.345), .007, (IRON, IRONC), .008)


def portugal_2(m, lod, S):
    dada_baja(m, lod, S, (LEATHER, (.32, .18, .11), 0))
    if lod == 0:
        for k in 'LR':  # lengan jubah bergelembung dengan belahan
            limb(m, k, LENGAN, [(.10, .066, .070), (.30, .082, .086), (.52, .078, .082), (.68, .060, .064)], 11, uv_scale=(5, 2), **isi(S['baju']))
        kantong(m, S, -1.35)
        belati(m, lod, S, .85, .5, (LEATHER, (.24, .14, .09), 0), (IRON, IRONC, 0), .28)
    ujung_sabuk(m, lod, S, .55, .24, .050, (CLOTH, (1, .96, .92), .95), dua=False)


def portugal_3(m, lod, S):
    dada_baja(m, lod, S, EMAS)
    if lod == 0:
        for k in 'LR':  # siku dan lutut baja
            limb(m, k, LENGAN, [(.92, .056, .060), (1.00, .066, .072), (1.10, .056, .060)], 8, uv_scale=(3, .6), **isi(BAJA))
            cincin(m, k, lod, .30, .86, (.070, .074), (.060, .064), 1, BAJA)
        lutut(m, lod)
        belati(m, lod, S, .85, .5, (LEATHER, (.24, .14, .09), 0), EMAS, .30)
    tali_dada(m, lod, S, .95, 1.40, -.95, 1.05, .034, (SILK, (1, .95, .90), 1.)) if lod < 2 else None  # selempang warna kerajaan
    ujung_sabuk(m, lod, S, -.85, .26, .054, (SILK, (1, .95, .90), .95), EMAS)


# ---------- stepa ----------
def stepa_1(m, lod, S):
    lis = (CLOTH, (.40, .16, .10), .25)
    if lod == 0:  # deel: belahan menyilang ke kanan lalu turun di sisi
        for d, mat in ((0, lis), (.028, (SILK, (.88, .66, .30), 0))):
            pita(m, [titik(S, y, a, .005) for y, a in ((1.452, .75), (1.43, .40), (1.40 - d, .02), (1.37 - d, -.36), (1.335 - d, -.72), (1.30 - d, -1.05))], .032 if d == 0 else .011, mat)
        tegak(m, lod, S, -1.10, 1.30, S['hem'] + .02, .026, lis, .005, 9)
        kancing(m, S, -1.0, (1.315, 1.19, 1.08), .010, lebih=.012)
        kantong(m, S, .95, (.34, .20, .12))
        belati(m, lod, S, -.75, .45, (WOOD, (.34, .20, .12), 0), (WOOD, (.86, .82, .72), 0), .28)
        ujung_sabuk(m, lod, S, .55, .26, .030, (SILK, (.88, .62, .22), 0))
    tepi_rok(m, lod, S, (FUR, (.46, .32, .20), 0), .036)


def stepa_2(m, lod, S):
    for k in 'LR':
        cincin(m, k, lod, 1.20, 1.76, (.056, .060), (.044, .048), 4, (LEATHER, (.44, .26, .15), 0))
    if lod == 0:
        for y in (1.06, 1.36):
            lingkar(m, lod, S, y - .012, y + .012, (LEATHER, (.34, .19, .12), 0), .009)
        cermin(m, lod, titik(S, 1.262, 0, .006), .056, rim=(IRON, IRONC, 0))
        keping(m, S, (-1.0, -.65, .65, 1.0), 1.008, .030, .034, (IRON, STEEL))
        kantong(m, S, .95, (.34, .20, .12))
        belati(m, lod, S, -.75, .45, (WOOD, (.34, .20, .12), 0), (WOOD, (.86, .82, .72), 0), .28)
    tepi_rok(m, lod, S, (FUR, (.46, .32, .20), 0), .036)


def stepa_3(m, lod, S):
    if lod == 0:
        for y in (1.06, 1.375):
            lingkar(m, lod, S, y - .012, y + .012, (LEATHER, (.52, .16, .10), 0), .009)
        cermin(m, lod, titik(S, 1.262, 0, .006), .080)
        cermin(m, lod, titik(S, 1.262, np.pi, .006), .080, back=True)
        for s in (1, -1):
            tali_dada(m, lod, S, s * .75, 1.41, s * .30, 1.325, .010, (LEATHER, (.52, .16, .10), 0))
        keping(m, S, (-1.25, -.95, -.65, .65, .95, 1.25), 1.008, .030, .036)
        kantong(m, S, 1.45, (.34, .20, .12))
        lutut(m, lod)
        belati(m, lod, S, -.75, .45, (LEATHER, (.52, .16, .10), 0), EMAS, .28)
    elif lod == 1:
        cermin(m, lod, titik(S, 1.262, 0, .006), .080)
    lingkar(m, lod, S, S['rok'] + .002, S['rok'] + .026, (LEATHER, (.52, .16, .10), 0), .005)


# ---------- Kalimantan, Maluku, dan pesisir ----------
def dayak(m, lod, S):
    for back in (0, np.pi):  # cawat: juntai panjang di depan dan belakang, berpita manik
        tegak(m, lod, S, back, .985, .52, .150, (CLOTH, (.36, .15, .10), .30), .016)
        if lod == 0:
            for y in (.60, .545):
                tegak(m, lod, S, back, y, y - .024, .152, (PLAIN, BONE if y < .58 else (.86, .56, .16), 0), .021, 2)
    if lod:
        return
    for t, w, r in ((.045, (.86, .56, .16), .007), (.075, (.62, .12, .08), .007), (.110, BONE, .008)):  # kalung manik bersusun
        kalung(m, S, 1.462, t, r, (PLAIN, w, 0), 4, 3 if t > .1 else 0)
    kancing(m, S, 0, (1.215,), .042, (PLAIN, BONE), .014)  # cakram kerang di dada
    for s in (1, -1):
        kancing(m, S, s * .55, (1.16, 1.27), .018, (PLAIN, BONE), .014)
        for i in range(3):  # bulu enggang di bahu
            a = np.pi + s * (.55 + .22 * i)
            c = titik(S, 1.40, a, .012)
            m.tube([c, c + [s * (.030 + .02 * i), -.10, -.040], c + [s * (.040 + .03 * i), -.23, -.050]], [(.004, .003), (.022, .003), (.004, .002)], 5, axes=AX, bones='chest', layer=HAIR, color=WHITE, cap=(True, True))
            m.tube([c + [s * (.036 + .025 * i), -.155, -.046], c + [s * (.038 + .028 * i), -.190, -.049]], [(.0195, .0045), (.014, .0045)], 5, axes=AX, bones='chest', layer=HAIR, color=INK)
    for k in 'LR':  # gelang rotan di bawah lutut
        for t in (1.14, 1.19, 1.24):
            limb(m, k, KAKI, [(t - .016, .048, .054), (t, .053, .059), (t + .016, .048, .054)], 8, layer=WOOD, color=INK, uv_scale=(4, .3))


def pesisir(m, lod, S):
    emas = (SILK, (.94, .72, .30), 0)
    if lod == 0:
        rings(m, [(1.462, .078, .074, -.008), (1.500, .067, .066, -.009), (1.512, .062, .062, -.008)], 14, 'chest', **isi(S['baju'] if S['baju'] else emas))  # kerah tegak
        tegak(m, lod, S, 0, 1.05, 1.44, .030, emas, .003)
        kancing(m, S, 0, (1.10, 1.18, 1.26, 1.34, 1.41), .008, lebih=.009)
        for k in 'LR':
            limb(m, k, LENGAN, [(.64, .067, .071), (.68, .068, .072), (.72, .066, .070)], 9, uv_scale=(6, .4), **isi(emas))
            limb(m, k, LENGAN, [(1.78, .032, .035), (1.83, .037, .040), (1.88, .031, .034)], 9, uv_scale=(3, .5), **isi(EMAS))
            limb(m, k, KAKI, [(1.78, .051, .058), (1.84, .053, .060), (1.90, .050, .057)], 9, uv_scale=(6, .5), **isi(emas))
        m.lathe([(.056, 0), (.052, .008), (.034, .012), (.028, .020), (0, .024)], 14, titik(S, 1.008, 0, .022), 'hips', GOLD, R=rot('x', np.pi / 2), squash=(1, .72), color=GOLDC)  # pending
        lingkar(m, lod, S, S['hem'] + .075, S['hem'] + .088, emas, .005)
    tepi_rok(m, lod, S, emas, .040)


HIAS = {f.__name__: f for f in (tenggara_1, tenggara_2, tenggara_3, tiongkok_1, tiongkok_2, tiongkok_3, korea_1, korea_2, korea_3, india_1, india_2, india_3, persia_1, persia_2, persia_3, portugal_1, portugal_2, portugal_3, stepa_1, stepa_2, stepa_3, dayak, pesisir)}
