"""Badan, zirah, penutup kepala, dan senjata. Semua bagian dibuat dari ukuran, untuk tiga tingkat detail.

LOD0 sekitar 6.000 segitiga, LOD1 900, LOD2 120, termasuk kepala dari face_gen.py.
Warna faksi memakai `team`; kulit memakai lapis wajah supaya warnanya sama dengan wajah prajurit itu.
"""
import numpy as np

import face_gen as fg
import rig
from meshkit import Mesh, rot, smooth
from textures import BATIK, CLOTH, GOLD, HAIR, IRON, LAMELLAR, LEATHER, PLAIN, SKIN, WOOD

GOLDC, IRONC, STEEL = (.86, .60, .24), (.40, .41, .43), (.72, .74, .76)
WOODC, LEATHERC, DARK = (.42, .26, .15), (.30, .19, .12), (.10, .08, .08)
X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])
AX = (X, Z)
SKIN_UV = (float(fg.a_to_u(1.0)), .60)  # petak kulit polos di tekstur wajah


def by(lod, *v):
    return v[lod]


def two(a, b, t):
    t = float(np.clip(t, 0, 1))
    return ((a, 1.),) if t < .01 else ((b, 1.),) if t > .99 else ((a, 1 - t), (b, t))


def skin(m, n0):
    """Arahkan uv bagian kulit yang ditambahkan sejak n0 ke petak kulit polos."""
    for p in m.parts[n0:]:
        u = p['uv']
        p['uv'] = np.stack([SKIN_UV[0] + .035 * np.sin(u[:, 0] * 5), SKIN_UV[1] + .03 * np.sin(u[:, 1] * 4)], 1)
        p['layer'][:] = SKIN


def limb(m, k, names, profile, seg, off=0.0, **kw):
    """Pipa di sepanjang dua ruas tulang. profile: [(t 0..2, rx, rz), ...]; t = 1 di siku atau lutut."""
    a, b, c = (rig.J[f'{n}_{k}'] for n in names)
    if names[0] == 'arm' and profile[0][0] < -.05 and len(profile) > 2:  # pangkal lengan ditutup kubah, supaya bahu tidak bolong saat lengan terangkat
        _, x, z = profile[0]
        profile = [(-.195, 0, 0), (-.170, x * .80, z * .76), (-.110, x * 1.32, z * 1.22), *profile[1:]] if len(profile) > 5 else [(-.170, 0, 0), *profile[1:]]
    pts = [(a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1)) for t, *_ in profile]
    bones = [two(f'{names[0]}_{k}', f'{names[1]}_{k}', smooth((t - .86) / .28)) for t, *_ in profile]
    return m.tube(np.array(pts) + [0, 0, off], [(r[1], r[2] if len(r) > 2 else r[1]) for r in profile], seg, axes=AX, bones=bones, **kw)


def rings(m, rows, seg, bones, cap=(False, False), **kw):
    """Pipa tegak dari baris (y, rx, rz, geser z)."""
    r = np.array([(*q, 0)[:4] for q in rows], float)
    return m.tube(np.stack([0 * r[:, 0], r[:, 0], r[:, 3]], 1), r[:, 1:3], seg, axes=AX, bones=bones, cap=cap, **kw)


def hang(top, bottom, amount):
    """Kain atau rok zirah: makin ke bawah makin ikut paha di sisinya."""
    def f(p):
        k = 'leg_L' if p[0] > 0 else 'leg_R'
        return two('hips', k, amount * smooth((top - p[1]) / (top - bottom)) * smooth(abs(p[0]) / .09))
    return f


def fist(m, k, lod):
    s = 1 if k == 'L' else -1
    w, b, n0 = rig.J[f'hand_{k}'], f'hand_{k}', len(m.parts)
    c = w + rig.FIST
    if lod == 0:
        rows = [(w + [0, .015, 0], .027, .030), (w + [0, -.020, 0], .025, .036), (c + [s * .020, .028, 0], .017, .041), (c + [s * .026, -.004, 0], .014, .040), (c + [s * .018, -.024, 0], .010, .036)]
        m.tube([r[0] for r in rows], [r[1:] for r in rows], 8, axes=AX, bones=b, cap=(False, True))
        a = np.linspace(-.35, 3.6, 4)  # jari melingkari gagang
        for i in range(4):
            z, r = (.0285 - .019 * i), .0095 - .0008 * abs(i - 1)
            path = np.stack([c[0] + s * .0255 * np.cos(a), c[1] - .0265 * np.sin(a), np.full(4, c[2] + z)], 1)
            m.tube(path, np.linspace(r, r * .85, 4) * 1.1, 4, axes=None, bones=b, cap=(False, True))
        m.tube([c + [s * .014, .030, .034], c + [-s * .008, .030, .040], c + [-s * .024, .012, .030]], [.0125, .0115, .0095], 4, bones=b, cap=(False, True))
    else:
        m.box(c + [0, .01, 0], (.062, .092, .072), b, SKIN)
    skin(m, n0)


def legs_skin(m, lod, seg, top=.5):
    for k in 'LR':
        n0 = len(m.parts)
        prof = [(top, .066, .070), (.90, .052, .055), (1.0, .050, .054), (1.12, .046, .050), (1.32, .050, .062), (1.60, .040, .048), (1.88, .030, .034), (2.02, .034, .040)]
        if top > 1.5:  # hanya mata kaki, di bawah celana panjang
            prof = [(top, .036, .042), (1.88, .032, .037), (2.02, .034, .040)]
        limb(m, k, ('leg', 'shin', 'foot'), prof if lod == 0 or top > 1.5 else by(lod, None, [prof[i] for i in (0, 2, 4, 6)], [prof[i] for i in (0, 6)]), seg)
        skin(m, n0)


def foot(m, k, lod, bare, sandal=None):
    sandal = not bare if sandal is None else sandal
    s = 1 if k == 'L' else -1
    j, b, n0 = rig.J[f'foot_{k}'], f'foot_{k}', len(m.parts)
    x = j[0]
    if lod == 2:
        return
    rows = [(-.062, .024, .030, .030), (-.040, .033, .043, .040), (.000, .034, .052, .055), (.055, .039, .036, .036), (.105, .044, .024, .024), (.150, .038, .015, .016), (.172, .020, .008, .010)]
    if lod == 1:
        rows = [rows[i] for i in (0, 2, 5)]  # tumit ikut dan ditutup, supaya tidak bolong dari belakang
    path = np.array([(x + s * .010 * max(z, 0) / .15, y, z) for z, _, _, y in rows])
    kw = dict(layer=PLAIN) if bare else dict(layer=CLOTH, color=(.93, .91, .85))  # tabi putih
    m.tube(path, [r[1:3] for r in rows], by(lod, 8, 4), axes=(X, np.array([0, 1., 0])), bones=b, cap=(True, lod == 0), **kw)
    if bare:
        skin(m, n0)
        if lod == 0:
            for i in range(5):
                m0 = len(m.parts)
                q = x + s * (-.027 + .0135 * i)
                m.tube([(q, .016, .150 - .004 * i), (q, .013, .188 - .007 * i)], [(.0085, .0095), (.006, .006)], 4, axes=(X, np.array([0, 1., 0])), bones=b, cap=(False, True))
                skin(m, m0)
    if sandal:
        m.box((x, .007, .055), (.092, .014, .255), b, LEATHER, color=(.62, .50, .30))  # waraji
        if lod == 0:
            for z, h, tilt in ((.095, .046, .3), (.030, .072, -.2)):
                m.tube([(x + .046 * np.cos(a), .012 + h * np.sin(a), z + tilt * .03 * np.sin(a)) for a in np.linspace(0, np.pi, 6)], [.006] * 6, 4, bones=b, layer=LEATHER, color=(.62, .50, .30))


def neck_and_head(m, lod, face, expr='focus'):
    """Kepala selalu bagian pertama, supaya nomor titiknya sama untuk semua wajah."""
    h = fg.head_mesh(face, lod, expr)
    for p in h.parts:
        p['pos'] = p['pos'] + rig.EYE
        m.parts.append(p)


def neck(m, lod, seg):
    if lod < 2:
        n0 = len(m.parts)
        rings(m, [(1.44, .066, .062, -.012), (1.485, .056, .056, -.006), (1.525, .053, .055, .000), (1.575, .050, .050, .000)][:: by(lod, 1, 3)], seg, [two('chest', 'head', t) for t in (0, .3, .8, 1)][:: by(lod, 1, 3)], ao=[.85, .88, .84, .74][:: by(lod, 1, 3)])
        skin(m, n0)


def tassel(m, center, length, r, bone, color, team=0.0, n=9, R=np.eye(3)):
    if n < 8:
        m.lathe([(r * .5, 0), (r, -length * .35), (r * .75, -length)][::-1], n, center, bone, HAIR, R=R, color=color, team=team)
        return
    a = np.linspace(0, 2 * np.pi, 2 * n + 1)  # helai yang mengembang, berselang panjang dan pendek
    lekuk, ujung = 1 - .30 * (np.arange(2 * n + 1) % 2), 1 - .10 * np.abs(np.sin(a * 2.5)) - .20 * (np.arange(2 * n + 1) % 2)
    rows = [np.stack([r * q * (1 + (lekuk - 1) * w) * np.sin(a), -length * h * (1 + (ujung - 1) * w), r * q * (1 + (lekuk - 1) * w) * np.cos(a)], 1) for h, q, w in ((1.12, 1.22, 1), (.66, .94, .9), (.26, .60, .5), (0, .32, 0))]
    m.grid(np.array(rows) @ np.asarray(R).T + np.asarray(center), (6, 1), flip=True, layer=HAIR, color=color, team=team, bones=bone, ao=[.72, .9, 1, .8])


def rope(m, pts, r, bone, seg=3, **kw):
    m.tube(pts, [r] * len(pts), seg, bones=bone, **kw)


# ---------- Bhayangkara: pengawal elite Majapahit ----------
def bhayangkara(lod, face, expr='focus', head=True, hat='jamang', weapons=True):
    m, seg = Mesh(), by(lod, 16, 8, 5)
    if head:
        neck_and_head(m, lod, face, expr)
    neck(m, lod, by(lod, 14, 6, 4))
    # badan dan otot dada
    n0 = len(m.parts)
    body = [(.98, .138, .104), (1.06, .132, .100), (1.14, .138, .104), (1.22, .152, .112, .002), (1.30, .165, .118, .004), (1.365, .172, .112, .002), (1.415, .166, .092, -.004), (1.448, .120, .074, -.010), (1.468, .070, .062, -.012)]
    rows = by(lod, body, [body[i] for i in (0, 2, 4, 6, 8)], [body[i] for i in (0, 4, 8)])
    p = rings(m, rows, seg, [two('hips', 'chest', smooth((r[0] - 1.0) / .14)) for r in rows], ao=by(lod, [.6, .75, .85, .9, 1, 1, .95, .8, .55], 1., 1.))
    if lod == 0:
        q, f = p['pos'], smooth(p['pos'][:, 2] / .06)
        q[:, 2] += f * (.012 * np.exp(-((np.abs(q[:, 0]) - .075) / .05) ** 2 - ((q[:, 1] - 1.325) / .045) ** 2) - .006 * np.exp(-(q[:, 0] / .012) ** 2) * (q[:, 1] > 1.05))
    skin(m, n0)
    # lengan
    for k in 'LR':
        n0 = len(m.parts)
        prof = [(-.12, .030, .040), (-.03, .054, .060), (.14, .058, .062), (.40, .048, .050), (.72, .042, .045), (.95, .038, .041), (1.08, .040, .043), (1.30, .041, .042), (1.65, .031, .033), (1.98, .025, .029)]
        limb(m, k, ('arm', 'fore', 'hand'), by(lod, prof, [prof[i] for i in (0, 2, 5, 7, 9)], [prof[i] for i in (1, 9)]), by(lod, 10, 6, 3))
        skin(m, n0)
        if lod < 2:
            fist(m, k, lod)
            limb(m, k, ('arm', 'fore', 'hand'), [(.42, .053, .055), (.50, .058, .060), (.58, .052, .054)], by(lod, 10, 6), layer=GOLD, color=GOLDC, uv_scale=(4, .5))  # kelat bahu
        if lod == 0:
            limb(m, k, ('arm', 'fore', 'hand'), [(1.60, .037, .039), (1.63, .040, .042), (1.86, .034, .037), (1.89, .031, .034)], 12, layer=GOLD, color=GOLDC, uv_scale=(3, 1))
            a, b = rig.J[f'arm_{k}'], rig.J[f'fore_{k}']
            c, s = a + (b - a) * .46, 1 if k == 'L' else -1
            m.tube([c + [s * .055, -.03, 0], c + [s * .068, .025, 0], c + [s * .066, .062, 0]], [(.010, .030), (.008, .024), (.002, .004)], 6, axes=AX, bones=f'arm_{k}', layer=GOLD, color=GOLDC)
    # zirah dada logam (karambalangan) dan kalung
    if lod < 2:
        a = np.linspace(-1.12, 1.12, by(lod, 15, 6))
        for back in (0, np.pi):
            pts, cols = [], []
            for y, rx, rz, k in by(lod, [(1.12, .144, .112, .55), (1.135, .150, .118, .7), (1.22, .160, .122, .92), (1.31, .173, .137, 1.), (1.375, .178, .128, .82), (1.405, .172, .112, .62), (1.412, .166, .106, .58)], [(1.12, .150, .118, .6), (1.28, .172, .134, 1.), (1.41, .172, .110, .6)]):
                pts.append(np.stack([rx * np.sin(a * k + back), y + .018 * (np.abs(a) / 1.12) ** 2 * (y > 1.3), rz * np.cos(a * k + back)], 1))
            m.grid(pts, (4, 3), flip=True, layer=GOLD, color=(.90, .68, .30), bones=lambda q: two('hips', 'chest', smooth((q[1] - 1.0) / .14)))
            if lod == 0:
                for e in (0, -1):
                    rope(m, np.array(pts)[:, e], .006, 'chest', layer=GOLD, color=GOLDC)
                rope(m, np.array(pts)[0] * [1.01, 1, 1.01], .007, 'chest', layer=GOLD, color=GOLDC)
                c = pts[3][7] + [0, 0, .004 if not back else -.004]
                m.lathe([(.040, 0), (.034, .006), (.022, .008), (.016, .015), (0, .018)], 14, c, 'chest', GOLD, R=rot('x', np.pi / 2 if not back else -np.pi / 2), color=GOLDC)
        for k, s in (('L', 1), ('R', -1)):  # tali bahu
            m.tube([(s * .092, 1.385, .118), (s * .098, 1.446, .050), (s * .100, 1.455, -.015), (s * .098, 1.440, -.070), (s * .092, 1.385, -.112)][:: by(lod, 1, 2)], [(.020, .006)] * by(lod, 5, 3), by(lod, 6, 4), bones='chest', layer=LEATHER, color=(.42, .20, .11))
        if lod == 0:
            rope(m, [(.078 * np.sin(t), 1.452 - .048 * np.cos(t) ** 2 * (np.cos(t) > 0) , -.008 + .112 * np.cos(t) if np.cos(t) > 0 else -.008 + .068 * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 19)], .009, 'chest', 5, layer=GOLD, color=GOLDC, uv_scale=(1, 12))
    # kain batik, sampur warna faksi, dan ikat pinggang
    kain = [(1.03, .142, .110), (.96, .160, .126), (.84, .182, .150), (.70, .196, .168), (.56, .204, .178), (.52, .206, .180)]
    kain = by(lod, kain, [kain[i] for i in (0, 2, 4)], [kain[0], kain[4]])[::-1]
    p = rings(m, kain, by(lod, 20, 9, 5), hang(1.03, .5, .85), layer=BATIK, color=(1, .92, .78), team=by(lod, .04, .08, .30), uv_scale=(5, 2.4), ao=by(lod, np.linspace(.85, .9, len(kain)), .92, .92))
    if lod == 0:
        q = p['pos']
        a, d = np.arctan2(q[:, 0], q[:, 2]), smooth((.98 - q[:, 1]) / .4)
        q[:, [0, 2]] *= (1 + .045 * d * np.sin(a * 9))[:, None]
    if lod < 2:
        rings(m, [(.965, .166, .134), (.985, .172, .140), (1.035, .160, .128), (1.052, .148, .116)][:: by(lod, 1, 3)], seg, 'hips', layer=CLOTH, color=(1, 1, 1), team=1., uv_scale=(6, 1))
        for x, w, l, z in ((.0, .062, .47, .146), (.105, .040, .36, .120), (-.105, .040, .36, .120)):
            n = by(lod, 6, 3)
            u = np.linspace(0, 1, n)[:, None]
            c = np.linspace(-1, 1, by(lod, 5, 2))[None, :]
            y = 1.03 - l * u
            pts = np.stack([x * (1 + .55 * u) + w * c * (.75 + .35 * u), np.broadcast_to(y, (n, c.size)), z + .062 * u ** .7 + .006 * np.sin(c * 5 + u * 3) * (lod == 0)], -1)
            m.grid(pts, (1, 3), layer=CLOTH, team=1., color=(1, .97, .92), bones=hang(1.03, .5, .85), flip=False)
            m.grid(pts - [0, 0, .002], (1, 3), layer=CLOTH, team=1., color=(.5, .5, .5), bones=hang(1.03, .5, .85), flip=True) if lod == 0 else None
        m.lathe([(.044, 0), (.040, .009), (.026, .012), (.018, .020), (0, .023)], by(lod, 14, 6), (0, 1.008, .134), 'hips', GOLD, R=rot('x', np.pi / 2), color=GOLDC)
        # keris di pinggang belakang, hulunya ke kanan
        R = rot('z', -.95)
        c = np.array([.02, 1.04, -.150])
        m.tube([c + R @ [0, y, 0] for y in (-.24, -.16, 0, .075)], [(.007, .006), (.014, .008), (.020, .010), (.024, .011)], by(lod, 7, 4), axes=(R @ X, Z), bones='hips', layer=WOOD, color=(.46, .25, .12), cap=(True, True))
        m.box(c + R @ [.004, .085, 0], (.105, .026, .022), 'hips', WOOD, R=R, color=(.36, .19, .10))
        if lod == 0:
            m.tube([c + R @ v for v in ([0, .095, 0], [.004, .13, 0], [-.004, .17, -.012], [-.018, .19, -.02])], [(.011, .010), (.012, .012), (.015, .014), (.007, .007)], by(lod, 7, 4), axes=(R @ X, Z), bones='hips', layer=GOLD, color=GOLDC, cap=(False, True))
    legs_skin(m, lod, by(lod, 10, 6, 3))
    for k in 'LR':
        foot(m, k, lod, True)
        if lod == 0:
            limb(m, k, ('leg', 'shin', 'foot'), [(1.80, .035, .040), (1.84, .042, .046), (1.89, .042, .046), (1.93, .037, .042)], 12, layer=GOLD, color=GOLDC, uv_scale=(4, .4))
    headgear(m, hat, lod)
    if weapons:
        spear(m, lod)
        shield(m, lod)
    return m


def spear(m, lod):
    g, b = rig.J['weapon'], 'weapon'
    m.tube([g + [0, y, 0] for y in ((-1.00, 0, 1.24) if lod == 0 else (-1.0, 1.24))], [.0145] * by(lod, 3, 2, 2), by(lod, 8, 4, 3), axes=AX, bones=b, layer=WOOD, color=WOODC, uv_scale=(1, 6), cap=(lod == 0, False))
    if lod == 2:
        m.box(g + [0, 1.36, 0], (.05, .26, .012), b, IRON, taper=.1, color=STEEL)
        return
    m.lathe([(.019, 1.16), (.023, 1.18), (.021, 1.25), (.013, 1.27)][:: by(lod, 1, 3)], by(lod, 10, 5), g, b, GOLD, color=GOLDC)
    blade = [(1.26, .010, .008), (1.30, .012, .008), (1.35, .034, .009), (1.41, .030, .008), (1.50, .016, .006), (1.56, .002, .002)]
    m.tube([g + [0, y, 0] for y, *_ in blade][:: by(lod, 1, 1)], [r[1:] for r in blade], by(lod, 8, 4), axes=AX, bones=b, layer=IRON, color=STEEL)
    tassel(m, g + [0, 1.17, 0], .13, .040, b, (.70, .10, .07), 0, by(lod, 10, 5))


def shield(m, lod):
    """Tameng bundar rotan berlapis kulit, gagangnya di genggaman kiri; mukanya ke +x pada sikap diam."""
    c = rig.J['hand_L'] + rig.FIST
    R = np.stack([np.cross([1., 0, 0], [0, 0, 1.]), [1., 0, 0], [0, 0, 1.]], 1)  # sumbu putar (y setempat) ke +x
    c = c + [.052, .02, 0]
    prof = [(.335, .000), (.340, .010), (.328, .020), (.300, .022), (.200, .052), (.085, .070), (.080, .074), (.060, .098), (.030, .110), (0, .113)]
    seg = by(lod, 22, 10, 5)
    if lod == 0:
        m.lathe(prof[:4], seg, c, 'hand_L', GOLD, R=R, color=GOLDC)
        m.lathe(prof[3:6], seg, c, 'hand_L', LEATHER, R=R, color=(1, .96, .92), team=1., uv_scale=(6, 2))
        m.lathe(prof[5:], 12, c, 'hand_L', GOLD, R=R, color=GOLDC, uv_scale=(3, 1))
        for i in range(6):
            a = i * np.pi / 3 + .39
            q = c + R @ [.255 * np.sin(a), .034, .255 * np.cos(a)]
            m.lathe([(.022, 0), (0, .013)], 6, q, 'hand_L', GOLD, R=R, color=GOLDC)
    else:
        m.lathe([prof[0], prof[4], prof[9]] if lod == 1 else [prof[0], prof[9]], seg, c, 'hand_L', LEATHER, R=R, color=(1, .96, .92), team=1.)
    if lod < 2:
        back = [(0, .020), (.200, .010), (.335, .0)] if lod == 0 else [(0, .02), (.335, 0)]
        m.lathe(back, seg, c, 'hand_L', WOOD, R=R, color=(.45, .32, .20))
    if lod == 0:
        m.tube([c + [.02, 0, z] if abs(z) > .07 else c + [-.052, -.02, z] for z in (-.10, -.05, .05, .10)], [.011] * 4, 6, bones='hand_L', layer=LEATHER, color=LEATHERC)


# ---------- Samurai: pengawal Ashikaga ----------
def samurai(lod, face, expr='focus', head=True, hat='kabuto', weapons=True):
    m, seg = Mesh(), by(lod, 16, 8, 5)
    if head:
        neck_and_head(m, lod, face, expr)
    neck(m, lod, by(lod, 14, 6, 4))
    # jubah dalam
    robe = [(.98, .140, .108), (1.20, .150, .112), (1.36, .176, .114), (1.425, .164, .092, -.004), (1.468, .088, .072, -.012), (1.492, .070, .066, -.012)]
    rows = by(lod, robe, [robe[i] for i in (2, 3, 5)], [robe[3], robe[5]])
    rings(m, rows, seg, 'chest', layer=CLOTH, color=(.86, .84, .78), team=.0, uv_scale=(6, 4), ao=by(lod, [.7, .8, .9, .9, .75, .7], .9, .9))
    # dō: lamelar diikat tali warna faksi
    do = [(1.015, .150, .120), (1.06, .152, .122), (1.12, .160, .127), (1.20, .172, .134), (1.28, .182, .140), (1.345, .184, .138), (1.375, .172, .128)]
    rows = by(lod, do, [do[i] for i in (0, 3, 6)], [do[0], do[5]])
    rings(m, rows, by(lod, 20, 9, 5), [two('hips', 'chest', smooth((r[0] - 1.0) / .14)) for r in rows], layer=LAMELLAR, color=(1, 1, 1), team=by(lod, .9, .9, .95), uv_scale=(10, 3), ao=by(lod, [.7, .8, .95, 1, 1, 1, .85], .95, .95))
    if lod == 0:
        for y, rx, rz in ((1.375, .176, .132), (1.020, .154, .124)):
            rope(m, [(rx * np.sin(t), y, rz * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 21)], .0065, 'chest' if y > 1.2 else 'hips', layer=LEATHER, color=(.16, .10, .08))
        a = np.linspace(-.62, .62, 7)  # pelat dada berlapis kulit
        m.grid([np.stack([rx * np.sin(a), np.full(7, y), rz * np.cos(a)], 1) for y, rx, rz in ((1.325, .188, .145), (1.36, .187, .143), (1.398, .176, .132))], (2, 1), flip=True, layer=LEATHER, color=(.42, .30, .18), bones='chest')
    if lod < 2:
        for s in (1, -1):
            m.tube([(s * .090, 1.375, .132), (s * .100, 1.450, .060), (s * .104, 1.462, -.010), (s * .100, 1.446, -.070), (s * .092, 1.370, -.128)][:: by(lod, 1, 2)], [(.026, .009)] * by(lod, 5, 3), by(lod, 6, 4), bones='chest', layer=LEATHER, color=(.18, .11, .08))
        rings(m, by(lod, [(.995, .160, .130), (1.012, .166, .136), (1.040, .164, .134), (1.055, .156, .126)], [(.995, .176, .146), (1.055, .174, .144)]), seg, 'hips', layer=CLOTH, color=(.95, .93, .88), uv_scale=(6, 1))  # obi
    # kusazuri: rok lamelar berpanel
    skirt = [(1.01, .152, .122), (.93, .176, .148), (.82, .204, .178), (.70, .226, .200)]
    if lod == 0:
        n = 7
        for i in range(n):
            a = (i + np.linspace(-.03, 1.03, 4)) * 2 * np.pi / n + np.pi / n  # panel saling menindih sedikit, supaya celahnya tidak tembus
            o = .004 * np.linspace(1, -1, 4)
            pts = np.array([np.stack([(rx + o) * np.sin(a), np.full(4, y), (rz + o) * np.cos(a)], 1) for y, rx, rz in skirt])
            m.grid(pts, (1.6, 4), layer=LAMELLAR, color=(1, 1, 1), team=.9, bones=hang(1.0, .7, .55), ao=[.7, .9, 1, .95])
            for u, r, c in ((1., .0065, (.72, .12, .09)), (.86, .0045, (.92, .90, .84)), (.74, .0045, (.72, .12, .09))):  # tali bawah merah dan putih
                rope(m, (pts[-1] * u + pts[-2] * (1 - u)) * [1.006, 1, 1.006], r, hang(1.0, .7, .55), 3, layer=CLOTH, color=c)
    else:
        rings(m, [skirt[0], skirt[3]][::-1] if lod == 2 else [skirt[0], skirt[2], skirt[3]][::-1], by(lod, 0, 9, 5), hang(1.0, .7, .55), layer=LAMELLAR, team=.9, uv_scale=(10, 4))
    # lengan: kote berantai di atas kain
    for k in 'LR':
        s = 1 if k == 'L' else -1
        prof = [(-.10, .040, .050), (.0, .064, .070), (.25, .070, .074), (.60, .064, .070), (.95, .056, .060), (1.10, .056, .058), (1.40, .050, .052), (1.75, .038, .040), (1.98, .030, .034)]
        limb(m, k, ('arm', 'fore', 'hand'), by(lod, prof, [prof[i] for i in (0, 2, 4, 6, 8)], [prof[i] for i in (1, 8)]), by(lod, 10, 6, 3), layer=CLOTH, color=(.20, .25, .40), team=.22, uv_scale=(3, 5))
        if lod < 2:
            fist(m, k, lod)
        if lod == 0:
            a = np.linspace(-1.15, 1.15, 5)
            for t0, t1, r0, r1 in ((1.18, 1.86, .061, .040), (.62, .92, .070, .063)):
                pts = []
                for u in np.linspace(0, 1, 4):
                    t, r = t0 + (t1 - t0) * u, r0 + (r1 - r0) * u
                    A, B, C = (rig.J[f'{q}_{k}'] for q in ('arm', 'fore', 'hand'))
                    c = A + (B - A) * t if t <= 1 else B + (C - B) * (t - 1)
                    pts.append(np.stack([c[0] + s * r * np.cos(a), np.full(5, c[1]), c[2] + r * np.sin(a)], 1))
                m.grid(pts, (1, 1), flip=s < 0, layer=IRON, color=(.17, .16, .17), bones=f'fore_{k}' if t0 > 1 else f'arm_{k}')
        # ō-sode: pelat bahu lebar
        x0 = abs(rig.J[f'arm_{k}'][0])
        c = np.linspace(-1, 1, by(lod, 7, 3, 2))
        rows = [np.stack([np.full(c.size, s * (x0 + .078 + .050 * u - .020 * u * u)) - s * .030 * c ** 2, np.full(c.size, 1.452 - .27 * u), .115 * c - .005], 1) for u in np.linspace(0, 1, by(lod, 6, 2, 2))]
        kw = dict(layer=LAMELLAR, team=.9, bones=f'sode_{k}')
        m.grid(rows, (3, 5), flip=s > 0, **kw)
        if lod == 0:
            m.grid(np.array(rows) - [s * .006, 0, 0], (3, 5), flip=s < 0, layer=LEATHER, color=LEATHERC, bones=f'sode_{k}')
            m.tube(rows[0], [(.012, .008)] * 7, 5, bones=f'sode_{k}', layer=IRON, color=(.16, .15, .16), cap=(True, True))
            for u, r, c in ((1., .007, (.72, .12, .09)), (.70, .0045, (.92, .90, .84)), (.45, .0045, (.72, .12, .09))):
                rope(m, rows[-1] * u + rows[-2] * (1 - u) + [s * .003, 0, 0], r, f'sode_{k}', 3, layer=CLOTH, color=c)
    # hakama dan pelindung tulang kering
    for k in 'LR':
        prof = [(.05, .090, .098), (.40, .102, .108), (.75, .098, .104), (.98, .088, .094), (1.10, .070, .078), (1.18, .052, .058)]
        limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 3, 5)], [prof[2], (2.0, .045, .05)]), by(lod, 12, 6, 3), layer=CLOTH, color=(.19, .23, .38), team=.26, uv_scale=(4, 5), ao=by(lod, [.5, .7, .9, .95, .8, .7], .85, .85))
        if lod < 2:
            prof = [(1.10, .056, .064), (1.16, .060, .070), (1.35, .057, .070), (1.65, .046, .055), (1.92, .040, .047), (1.98, .038, .044)]
            limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 3, 5)]), by(lod, 10, 6), layer=IRON, color=(.17, .16, .17), uv_scale=(2, 3))
        foot(m, k, lod, False)
    if lod == 0:  # agemaki: simpul merah di punggung
        c, red = np.array([0, 1.335, -.152]), dict(bones='chest', layer=CLOTH, color=(.74, .11, .08))
        for s in (1, -1):
            m.tube([c, c + [s * .034, .020, -.006], c + [s * .062, .002, -.006], c + [s * .034, -.016, -.006], c], [(.007, .007)] * 5, 5, **red)
            m.tube([c, c + [s * .012, -.060, -.004], c + [s * .018, -.120, .004]], [(.006, .006), (.006, .006), (.012, .012)], 5, cap=(False, True), **red)
    sword(m, lod)
    headgear(m, hat, lod)
    if weapons:
        naginata(m, lod)
    return m


def sword(m, lod):
    """Tachi di pinggul kiri."""
    if lod < 2:
        t = np.linspace(-1, 1, by(lod, 9, 3))
        path = np.stack([np.full(t.size, .205) + .02 * t, .955 + .10 * t - .05 * t * t + .02, -.12 + .40 * t], 1) + [0, 0, -.10]
        m.tube(path, [(.013, .021)] * t.size, by(lod, 8, 4), bones='hips', layer=LEATHER, color=(.12, .07, .06), cap=(True, True), uv_scale=(1, 5))
        d = rig.unit(path[-1] - path[-2])
        m.tube([path[-1], path[-1] + d * .22], [(.014, .019)] * 2, by(lod, 8, 4), bones='hips', layer=LAMELLAR, color=(.75, .70, .60), cap=(False, True), uv_scale=(1, 2))
        if lod == 0:
            m.tube([path[-1] - d * .004, path[-1] + d * .004], [(.036, .040)] * 2, 14, bones='hips', layer=GOLD, color=GOLDC, cap=(True, True))


def naginata(m, lod):
    g, b = rig.J['weapon'], 'weapon'
    m.tube([g + [0, y, 0] for y in ((-1.02, 0, 1.06) if lod == 0 else (-1.02, 1.06))], [(.0135, .0165)] * by(lod, 3, 2, 2), by(lod, 8, 4, 3), axes=AX, bones=b, layer=WOOD, color=(.24, .10, .07), uv_scale=(1, 6), cap=(lod == 0, False))
    u = np.linspace(0, 1, by(lod, 8, 4, 2))
    spine = np.stack([0 * u, 1.05 + .50 * u, -.012 - .085 * u ** 2.2], 1) + g  # punggung melengkung ke belakang
    edge = spine + np.stack([0 * u, 0 * u, .036 * (1 - .15 * u) * (1 - u ** 7) + .002], 1)
    ridge = (spine * .55 + edge * .45)
    for s in (1, -1):
        m.grid(np.stack([spine, ridge + [s * .005, 0, 0], edge], 1), (1, 3), flip=s < 0, layer=IRON, color=STEEL, bones=b)
    if lod < 2:
        m.lathe([(.024, 1.01), (.029, 1.025), (.029, 1.04), (.021, 1.055)][:: by(lod, 1, 3)], by(lod, 12, 5), g, b, GOLD, color=GOLDC)
    if lod == 0:
        for y in np.linspace(.74, .98, 5):
            m.lathe([(.0165, y), (.020, y + .007), (.0165, y + .014)], 8, g, b, CLOTH, color=(.66, .14, .10))


# ---------- penutup kepala ----------
def dome(m, lod, rows, bone='head', flat=1.0, **kw):
    """Tutup kepala dari cincin (y dari mata, rx, z depan, z belakang)."""
    n = by(lod, 20, 9, 5)
    a = np.linspace(-np.pi, np.pi, n + 1)
    pts = [np.stack([rx * np.sin(a), y(a) if callable(y) else np.full(n + 1, y), np.where(np.cos(a) > 0, zf, zb) * np.cos(a)], 1) + rig.EYE + [0, 0, -.004] for y, rx, zf, zb in rows]
    return m.grid(pts, kw.pop('uv_scale', (4, 2)), flip=True, bones=bone, **kw), np.array(pts)


def headgear(m, kind, lod):
    E = rig.EYE
    if kind in ('jamang', 'ikat', 'destar', 'hachimaki'):  # ikat kepala, rambut digelung, jamang emas untuk pengawal. Selain `ikat`, rambutnya terbuka di atas ikatan
        tilt = lambda h, k=.018: (lambda a: h - k * np.cos(a) * 0 + .010 * np.cos(a * 2))
        rows = [(tilt(.036), .087, .095, .104), (tilt(.050), .090, .098, .107), (tilt(.078), .086, .092, .104), (.104, .068, .070, .086), (.122, .040, .040, .052), (.129, .0, .0, .0)]
        rows = rows if lod == 0 else [rows[i] for i in by(lod, (), (0, 2, 5), (0, 5))]
        cloth = dict(layer=CLOTH, team=.95, color=(.95, .92, .88)) if kind != 'hachimaki' else dict(layer=CLOTH, color=(.94, .92, .86))
        if kind == 'ikat' or lod == 2:
            dome(m, lod, rows, uv_scale=(5, 2), ao=by(lod, [.75, 1, 1, .95, 1, 1], 1., 1.), **cloth)
        else:
            dome(m, lod, [(tilt(.036), .087, .095, .104), (tilt(.052), .092, .100, .109), (tilt(.070), .088, .095, .106)][:: by(lod, 1, 2)], uv_scale=(5, 1), **cloth)
            dome(m, lod, [(tilt(.062), .084, .090, .102), (.092, .076, .080, .094), (.114, .052, .053, .066), (.126, 0, 0, 0)][:: by(lod, 1, 3)] if lod == 0 else [(tilt(.062), .084, .090, .102), (.100, .068, .071, .086), (.126, 0, 0, 0)], uv_scale=(6, 2), layer=HAIR, color=(.07, .055, .05))
        if lod < 2:
            top = [0, .134, -.052] if kind == 'hachimaki' else [0, .080, -.126]  # sanggul kecil di puncak, atau gelung di belakang
            m.lathe([(.0, -.034), (.026, -.026), (.036, -.004), (.030, .020), (.012, .034), (0, .036)][:: by(lod, 1, 5)] if lod == 0 else [(.012, -.03), (.036, 0), (0, .036)], by(lod, 12, 5), E + top, 'head', HAIR, R=rot('x', -.5), color=(.07, .055, .05))
            for s in (1, -1) if lod == 0 else ():  # ujung ikatan
                m.tube([E + [s * .012, .046, -.112], E + [s * .045, .040, -.128], E + [s * .070, .004, -.128]], [(.012, .005), (.018, .004), (.010, .003)], by(lod, 5, 3), bones='head', **cloth)
        if kind == 'jamang' and lod < 2:
            a = np.linspace(-1.75, 1.75, by(lod, 21, 7))
            peak = lambda t: .014 + .030 * np.exp(-(t / .28) ** 2) + .012 * np.abs(np.cos(t * 5)) * (np.abs(t) > .3)
            lo = np.stack([.0935 * np.sin(a), .040 + .010 * np.cos(2 * a), np.where(np.cos(a) > 0, .1015, .110) * np.cos(a) - .004], 1) + E
            hi = lo + np.stack([.002 * np.sin(a), .012 + peak(a), .004 * np.cos(a)], 1)
            m.grid([lo, (lo + hi) / 2 + (lo - E) * [.03, 0, .03], hi], (8, 1), flip=True, layer=GOLD, color=GOLDC, bones='head')
            if lod == 0:
                m.grid([lo, hi], (8, 1), layer=GOLD, color=(.5, .34, .14), bones='head')
                m.lathe([(.011, 0), (.009, .006), (0, .009)], 8, E + [0, .066, .101], 'head', PLAIN, R=rot('x', np.pi / 2), color=(.55, .03, .04))
                for s in (1, -1):  # sumping di atas telinga
                    m.tube([E + [s * .092, .004, -.010], E + [s * .100, .034, -.022], E + [s * .098, .072, -.050]], [(.005, .010), (.006, .020), (.002, .004)], 6, axes=AX, bones='head', layer=GOLD, color=GOLDC)
    elif kind == 'makuta':  # mahkota raja
        rows = [(.036, .089, .097, .105), (.056, .094, .102, .110), (.060, .088, .094, .102), (.092, .080, .084, .094), (.096, .086, .090, .100), (.108, .084, .088, .098), (.112, .068, .070, .080), (.142, .052, .053, .062), (.146, .058, .060, .068), (.156, .055, .056, .064), (.160, .036, .036, .042), (.200, .016, .016, .018), (.212, .021, .021, .021), (.228, .0, .0, .0)]
        dome(m, lod, rows, layer=GOLD, color=GOLDC, uv_scale=(8, 5))
        for s in (1, -1):
            m.tube([E + [s * .094, -.004, -.010], E + [s * .106, .040, -.026], E + [s * .100, .095, -.066]], [(.006, .012), (.007, .026), (.002, .004)], 8, axes=AX, bones='head', layer=GOLD, color=GOLDC)
            m.lathe([(0, -.022), (.009, -.014), (.005, .0), (0, .003)], 8, E + [s * .080, -.045, -.012], 'head', GOLD, color=GOLDC)
        m.lathe([(.014, 0), (.011, .008), (0, .012)], 10, E + [0, .074, .092], 'head', PLAIN, R=rot('x', np.pi / 2), color=(.55, .03, .04))
        m.lathe([(0, -.034), (.026, -.024), (.038, .0), (.028, .024), (0, .034)], 14, E + [0, .030, -.130], 'head', HAIR, color=(.07, .055, .05))
    elif kind == 'kabuto':
        rim = lambda a: .046 - .022 * smooth((np.abs(a) - .9) / .9)
        rows = [(rim, .094, .104, .112), (.066, .096, .106, .114), (.092, .088, .095, .104), (.116, .068, .071, .080), (.132, .038, .039, .044), (.137, .010, .010, .010), (.137, .0, .0, .0)]
        rows = rows if lod == 0 else [rows[i] for i in by(lod, (), (0, 2, 5), (0, 5))]
        _, P = dome(m, lod, rows, layer=IRON, color=(.17, .165, .18), uv_scale=(8, 2))
        if lod == 0:
            for i in range(0, 20, 2):
                rope(m, P[1:6, i] + [0, .001, 0], .0032, 'head', 3, layer=IRON, color=(.30, .28, .28))
            m.lathe([(.016, 0), (.018, .004), (.010, .010), (.010, .016), (0, .016)], 10, E + [0, .134, -.004], 'head', GOLD, color=GOLDC)
        # mabizashi: lidah topi pendek, mata tetap terlihat
        if lod < 2:
            a = np.linspace(-1.05, 1.05, by(lod, 11, 4))
            o = np.stack([.097 * np.sin(a), np.full(a.size, .050), .107 * np.cos(a) - .004], 1) + E
            i = o + np.stack([.012 * np.sin(a), -.012 + 0 * a, .034 * np.cos(a)], 1)
            m.grid([o, i], (3, 1), layer=LEATHER, color=(.20, .11, .07), bones='head')
            m.grid([o - [0, .003, 0], i - [0, .002, 0]], (3, 1), flip=True, layer=LEATHER, color=(.40, .09, .06), bones='head') if lod == 0 else None
        # shikoro: pelindung tengkuk melebar, terbuka di depan
        a = np.linspace(1.22, 2 * np.pi - 1.22, by(lod, 17, 7, 4))
        lam = [(.030, .098, .114), (-.004, .118, .134), (-.036, .140, .152), (-.066, .160, .168)]
        lam = by(lod, lam, [lam[0], lam[2], lam[3]], [lam[0], lam[3]])
        pts = np.array([np.stack([rx * np.sin(a), np.full(a.size, y), rz * np.cos(a) - .004], 1) + E for y, rx, rz in lam])
        m.grid(pts, (9, 3), flip=False, layer=LAMELLAR, team=.9, bones='head')
        if lod == 0:
            m.grid(pts - [0, .004, 0], (9, 3), flip=True, layer=LEATHER, color=(.36, .10, .07), bones='head')
            for s in (1, -1):  # fukigaeshi
                q = E + np.array([s * .098, .022, .030])
                m.tube([q, q + [s * .026, -.006, .006], q + [s * .040, -.020, -.012]], [(.022, .004), (.024, .004), (.018, .003)], 6, bones='head', layer=LEATHER, color=(.46, .32, .18), cap=(True, True))
            # tali dagu
            rope(m, [E + v for v in ([.088, .010, .012], [.078, -.050, .030], [.050, -.104, .052], [.018, -.128, .070], [-.018, -.128, .070], [-.050, -.104, .052], [-.078, -.050, .030], [-.088, .010, .012])], .0055, 'head', 5, layer=CLOTH, color=(.70, .13, .09))
        if lod < 2:  # kuwagata
            for s in (1, -1):
                path = [E + v for v in ([s * .012, .062, .108], [s * .042, .084, .116], [s * .070, .130, .120], [s * .088, .185, .118], [s * .104, .238, .112])]
                m.tube(path[:: by(lod, 1, 2)], [(.008, .003), (.014, .003), (.019, .003), (.021, .003), (.017, .002)][:: by(lod, 1, 2)], by(lod, 6, 3), axes=None, bones='head', layer=GOLD, color=GOLDC, cap=(True, True))
            m.lathe([(.022, 0), (.018, .006), (0, .009)], by(lod, 12, 5), E + [0, .064, .102], 'head', GOLD, R=rot('x', np.pi / 2), color=GOLDC)
    elif kind == 'eboshi':  # topi resmi istana
        rows = [(.046, .088, .096, .104), (.070, .090, .097, .106), (.110, .076, .078, .098), (.150, .058, .052, .092), (.185, .040, .026, .086), (.196, .020, .004, .070), (.196, .0, .0, -.030)]
        dome(m, 0, rows, layer=CLOTH, color=(.055, .05, .06), uv_scale=(4, 3))
        rope(m, [E + v for v in ([.084, .040, .010], [.074, -.050, .030], [.048, -.104, .052], [.016, -.126, .070], [-.016, -.126, .070], [-.048, -.104, .052], [-.074, -.050, .030], [-.084, .040, .010])], .0035, 'head', 5, layer=CLOTH, color=(.86, .84, .78))
    elif kind == 'gelung':  # rambut disanggul tinggi, untuk ratu dan pejabat tanpa topi
        dome(m, 0, [(.040, .084, .080, .102), (.070, .086, .086, .106), (.100, .070, .070, .090), (.124, .042, .042, .056), (.130, 0, 0, 0)], layer=HAIR, color=(.07, .055, .05), uv_scale=(6, 2))
        m.lathe([(.020, 0), (.036, .016), (.040, .036), (.026, .058), (0, .066)], 14, E + [0, .120, -.030], 'head', HAIR, color=(.07, .055, .05))
        m.lathe([(.030, .0), (.036, .006), (.030, .013)], 14, E + [0, .122, -.030], 'head', GOLD, color=GOLDC)


# ---------- jubah istana, hanya untuk potret ----------
def robe(culture, hat, female=False):
    m = Mesh()
    neck(m, 0, 14)
    jp = culture == 'jepang'
    rows = [(1.05, .170, .130), (1.20, .182, .140), (1.33, .200, .142), (1.405, .200, .118, -.004), (1.450, .140, .092, -.010), (1.478, .082, .074, -.012)] if jp else [(1.05, .145, .110), (1.18, .152, .116), (1.29, .172, .128), (1.33, .176, .130)]
    if female:  # busana ratu: kain batik menutup bahu dan dada
        rows = [(1.05, .145, .112), (1.18, .155, .120), (1.30, .176, .134, .004), (1.365, .182, .128, .004), (1.418, .176, .102, -.002), (1.452, .126, .084, -.008), (1.470, .088, .074, -.010)]
    elif not jp:
        n0 = len(m.parts)
        rings(m, [(1.20, .150, .110), (1.30, .165, .118, .004), (1.365, .172, .112, .002), (1.415, .166, .092, -.004), (1.448, .120, .074, -.010), (1.468, .070, .062, -.012)], 22, 'chest')
        skin(m, n0)
    if not jp:
        for r, y in ((.112, 1.458), (.140, 1.446)):  # kalung bersusun
            rope(m, [(.72 * r * np.sin(t), y - (r - .06) * np.cos(t) * (np.cos(t) > 0), -.010 + (r + .010 if np.cos(t) > 0 else .070) * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 33)], .009, 'chest', 6, layer=GOLD, color=GOLDC, uv_scale=(1, 14))
    rings(m, rows, 26, 'chest', layer=CLOTH if jp else BATIK, team=.55 if jp else .3, color=(.62, .60, .66) if jp else (.70, .46, .28), uv_scale=(8, 5))
    if jp:
        for r, col in ((0, (.92, .90, .86)), (.010, (.52, .12, .10))):  # kerah berlapis menyilang
            for s in (1, -1):
                m.tube([(s * (.074 + r), 1.500, -.040), (s * (.074 + r), 1.480, .020), (s * .045 + s * r, 1.430, .094 + r * .4), (-s * .020, 1.330, .150 + r * .3 + .003 * s)], [(.006, .016)] * 4, 6, bones='chest', layer=CLOTH, color=col)
    for k in 'LR':
        n0 = len(m.parts)
        jp = jp or female  # lengan berkain
        prof = [(-.12, .034, .044), (-.02, .058, .064), (.20, .060, .064), (.60, .046, .049), (1.0, .040, .043), (1.6, .034, .036), (1.98, .026, .030)]
        limb(m, k, ('arm', 'fore', 'hand'), [(t, a * (1.35 + .5 * max(t, 0)) if jp else a, b * (1.3 + .5 * max(t, 0)) if jp else b) for t, a, b in prof], 14, **(dict(layer=BATIK, team=.3, color=(.70, .46, .28), uv_scale=(5, 7)) if female else dict(layer=CLOTH, team=.55, color=(.62, .60, .66), uv_scale=(4, 5)) if jp else {}))
        if not jp:
            skin(m, n0)
            limb(m, k, ('arm', 'fore', 'hand'), [(.30, .058, .061), (.38, .064, .067), (.48, .056, .059)], 14, layer=GOLD, color=GOLDC, uv_scale=(4, .5))
    headgear(m, hat, 0)
    return m
