"""Miniatur peta: panglima berkuda atau bergajah, prajurit pengiring, dan empat agen, untuk delapan budaya. Meter, menghadap +z.
Kepalanya sama dengan kepala prajurit (face_gen), jadi mata, hidung, dan mulut selalu ada."""
import numpy as np

import armor_gen as ag
import face_gen as fg
import rig
from map_gen import DARK, GOLD, IRON, WHITE, WOOD, block, flag
from meshkit import Mesh, rot

REGION = {'nusantara': 'nusantara', 'tenggara': 'tenggara', 'tiongkok': 'asia_timur', 'korea': 'asia_timur', 'jepang': 'asia_timur', 'india': 'asia_selatan', 'persia': 'persia_turkik', 'stepa': 'stepa', 'portugal': 'eropa'}
# zirah, kain, topi, senjata, tunggangan (warna)
LOOK = {
    'nusantara': dict(armor=(.62, .43, .20), cloth=(.42, .22, .15), hat='jamang', weapon='tombak', mount=('kuda', (.36, .22, .14)), bare=True),
    'tenggara': dict(armor=(.58, .40, .18), cloth=(.55, .20, .14), hat='chada', weapon='glaif', mount=('gajah', (.45, .42, .41))),
    'tiongkok': dict(armor=(.48, .46, .44), cloth=(.62, .14, .10), hat='jumbai', weapon='glaif', mount=('kuda', (.52, .36, .24))),
    'korea': dict(armor=(.30, .30, .36), cloth=(.20, .30, .50), hat='jumbai', weapon='pedang', mount=('kuda', (.24, .17, .13))),
    'jepang': dict(armor=(.18, .17, .19), cloth=(.60, .56, .48), hat='kabuto', weapon='glaif', mount=('kuda', (.30, .20, .15))),
    'india': dict(armor=(.66, .56, .34), cloth=(.86, .80, .68), hat='serban', weapon='pedang', mount=('gajah', (.42, .39, .38))),
    'persia': dict(armor=(.52, .52, .54), cloth=(.18, .36, .50), hat='khud', weapon='pedang', mount=('kuda', (.72, .68, .62))),
    'portugal': dict(armor=(.60, .61, .64), cloth=(.46, .14, .12), hat='celada', weapon='pedang', mount=('kuda', (.40, .26, .17))),
    'stepa': dict(armor=(.44, .28, .18), cloth=(.40, .30, .22), hat='bulu', weapon='busur', mount=('kuda', (.58, .42, .26))),
}


def hat(m, kind, lod, cloth):
    E, L = rig.EYE, lambda prof, n=12, y=0., color=IRON, **kw: m.lathe(prof, n if lod == 0 else 7, rig.EYE + [0, y, -.006], 'head', 0, color=color, squash=(1, 1.12), **kw)
    if kind in ('jamang', 'kabuto'):
        n0 = len(m.parts)
        ag.headgear(m, kind, 1)
        for p in m.parts[n0:]:
            p['layer'][:] = 0
        return
    if kind == 'chada':
        L([(.092, .036), (.098, .06), (.090, .075), (.092, .095), (.062, .13), (.045, .20), (.02, .27), (0, .36)], color=GOLD)
        for s in (1, -1):
            m.tube([E + [s * .095, .0, -.01], E + [s * .11, .05, -.03], E + [s * .10, .11, -.06]], [(.006, .014), (.008, .026), (.002, .004)], 4, color=GOLD)
    elif kind == 'jumbai':  # helm besi dengan jumbai merah
        L([(.094, .036), (.100, .046), (.094, .058), (.090, .09), (.060, .13), (.018, .155), (.014, .24), (0, .25)])
        L([(.0, .30), (.030, .26), (.052, .19), (.0, .20)][::-1], y=.03, color=(.72, .10, .07))
        a = np.linspace(1.2, 2 * np.pi - 1.2, 9)
        m.grid(np.array([np.stack([r * np.sin(a), np.full(9, y), r * 1.1 * np.cos(a)], 1) + E for y, r in ((.04, .099), (-.05, .112), (-.11, .135))]), team=.6, color=(.9, .9, .9))
    elif kind == 'serban':
        L([(.088, .030), (.118, .050), (.128, .080), (.112, .115), (.070, .140), (0, .15)], color=(.90, .84, .72) if cloth is None else cloth)
        L([(.112, .055), (.134, .078), (.112, .100)], color=(1, 1, 1), team=.9)
        m.lathe([(.016, 0), (.022, .02), (0, .10)], 5, E + [0, .10, .118], 'head', 0, color=GOLD)
    elif kind == 'khud':
        L([(.092, .036), (.096, .05), (.090, .09), (.060, .135), (.014, .17), (0, .26)])
        L([(.099, .034), (.104, .062)], color=(1, 1, 1), team=.9)
        a = np.linspace(1.15, 2 * np.pi - 1.15, 9)
        m.grid(np.array([np.stack([r * np.sin(a), np.full(9, y), r * 1.1 * np.cos(a)], 1) + E for y, r in ((.04, .096), (-.08, .115), (-.16, .15))]), color=(.42, .42, .44))
    elif kind == 'celada':  # helm salada berjambul
        L([(.098, .036), (.100, .052), (.092, .09), (.066, .122), (.03, .14), (0, .144)], color=(.62, .63, .66))
        a = np.linspace(1.1, 2 * np.pi - 1.1, 9)
        m.grid(np.array([np.stack([r * np.sin(a), np.full(9, y), r * 1.2 * np.cos(a)], 1) + E for y, r in ((.045, .100), (-.02, .106), (-.07, .130))]), color=(.62, .63, .66))
        m.tube([E + v for v in ([0, .13, .02], [0, .24, -.03], [0, .22, -.14], [0, .10, -.20])], [(.012, .012), (.032, .030), (.034, .030), (.008, .008)], 5, color=(.94, .92, .86), team=.7, cap=(True, True))
    elif kind == 'capacete':  # helm bertepi
        L([(.158, .016), (.100, .050), (.090, .09), (.060, .13), (.02, .156), (0, .162)], color=(.62, .63, .66))
    elif kind == 'gorro':  # topi beledu
        L([(.096, .036), (.100, .054), (.136, .080), (.112, .112), (0, .122)], color=(.20, .13, .15))
        m.tube([E + v for v in ([.06, .08, .09], [.12, .14, .02], [.11, .12, -.10])], [(.006, .004), (.026, .01), (.004, .004)], 4, color=(.94, .92, .86))
    elif kind == 'bulu':
        L([(.094, .026), (.124, .034), (.130, .062), (.100, .078)], color=(.34, .23, .15))
        L([(.096, .070), (.080, .12), (.030, .165), (0, .18)], color=(1, 1, 1), team=.8)
        m.lathe([(.02, 0), (.028, .03), (0, .12)], 5, E + [0, .165, 0], 'head', 0, color=(.70, .16, .10))
    elif kind == 'caping':
        L([(.20, .035), (.10, .10), (0, .17)], color=(.74, .62, .38))
    elif kind == 'tudung':  # tudung telik sandi, wajah tetap terbuka
        a = np.linspace(.62, 2 * np.pi - .62, 11)
        m.grid(np.array([np.stack([r * np.sin(a), np.full(11, y), r * 1.12 * np.cos(a) - .004], 1) + E for y, r in ((-.16, .15), (-.10, .105), (0, .100), (.07, .102))]), flip=True, color=(.20, .19, .22))
        L([(.103, .062), (.092, .095), (.05, .128), (0, .135)], color=(.20, .19, .22))
    elif kind == 'tonsur':  # rambut biarawan, ubun-ubunnya dicukur
        L([(.084, -.02), (.096, .03), (.090, .075), (.066, .100)], color=(.22, .15, .10))
    elif kind == 'peci':
        L([(.093, .040), (.096, .05), (.086, .125), (0, .13)], color=(.16, .13, .16))
        L([(.097, .046), (.099, .062)], color=GOLD)


def limb(m, pts, radii, n, color, **kw):
    m.tube(pts, radii, n, color=color, cap=(True, True), **kw)


def person(m, culture, lod, seat=0.0, hatname=None, robe=None, arms=None, team=.5, face=None, legs=True):
    """Badan dari pinggul ke atas, lengan menuju `arms` = (kiri, kanan), dan kaki berdiri atau menunggang."""
    S, n = LOOK[culture], 9 if lod == 0 else 5
    base = len(m.parts)
    face = face or mean_face(REGION[culture])
    h = fg.head_mesh(face, lod)
    for p in h.parts:
        p['pos'] = p['pos'] * 1.12 + rig.EYE
        m.parts.append(p)
    n0 = len(m.parts)
    hat(m, hatname or S['hat'], lod, None)
    for p in m.parts[n0:]:
        p['pos'] = (p['pos'] - rig.EYE) * 1.12 + rig.EYE
    skin = dict(layer=fg.SKIN_LAYER, uv=None)

    def flesh(k0):
        for p in m.parts[k0:]:
            p['layer'][:] = fg.SKIN_LAYER
            p['uv'][:] = ag.SKIN_UV
            p['color'][:] = 1
    k = len(m.parts)
    m.tube([(0, 1.42, -.01), (0, 1.56, 0)], [(.062, .062), (.052, .054)], n)
    if S.get('bare') and robe is None:  # dada terbuka berkalung emas
        m.lathe([(.13, 1.06), (.15, 1.20), (.18, 1.34), (.17, 1.42), (.07, 1.47)], n + 3, (0, 0, 0), 'chest', 0, squash=(1, .68), color=(1, 1, 1))
        flesh(k)
        m.lathe([(.165, 1.36), (.155, 1.42), (.085, 1.462)], n + 3, (0, 0, .004), 'chest', 0, squash=(1.04, .74), color=GOLD)
    else:
        flesh(k)
        c = robe or S['armor']
        m.lathe([(.15, 1.0), (.155, 1.16), (.185, 1.33), (.175, 1.41), (.075, 1.475)], n + 3, (0, 0, 0), 'chest', 0, squash=(1, .72), color=c, team=team if robe else 0.)
        if not robe:  # selempang warna kerajaan
            m.lathe([(.162, 1.03), (.166, 1.12)], n + 3, (0, 0, 0), 'chest', 0, squash=(1, .74), color=(1, 1, 1), team=1.)
    m.lathe([(.160, .985), (.158, 1.045)], n + 3, (0, 0, 0), 'chest', 0, squash=(1.02, .76), color=GOLD if not robe else DARK)
    arms = arms or ((.30, 1.02, .22), (-.36, 1.16, .20))
    for s, hand in zip((1, -1), np.asarray(arms, float)):
        a = np.array([s * .185, 1.385, -.01])
        _, e = rig.two_bone(a, hand, .27, .25, np.array([s * .8, -1, -.4]))[:2] if False else (None, elbow(a, hand, s))
        k = len(m.parts)
        if robe:
            limb(m, [a, e, hand], [(.062, .062), (.060, .060), (.068, .055)], n - 2, robe, team=team)
        else:
            limb(m, [a, (a + e) / 2, e], [(.056, .056), (.050, .050), (.042, .042)], n - 2, S['armor'])
            if S.get('bare'):
                flesh(k)
            limb(m, [e, hand], [(.044, .044), (.034, .034)], n - 2, S['cloth'])
            if S.get('bare'):
                flesh(k)
            m.lathe([(0, -.13), (.085, -.10), (.082, 0), (.05, .05), (0, .06)], n - 2, a + [s * .02, 0, 0], 'chest', 0, color=(1, 1, 1) if not S.get('bare') else GOLD, team=.9 if not S.get('bare') else 0.)
        k = len(m.parts)
        m.lathe([(0, -.05), (.036, -.02), (.036, .03), (0, .055)], 6, hand, 'chest', 0)
        flesh(k)
    if robe:
        m.lathe([(.27, .06), (.22, .45), (.17, .85), (.15, 1.02)], n + 3, (0, 0, 0), 'chest', 0, squash=(1, .82), color=robe, team=team)
        for s in (1, -1):
            m.lathe([(.05, 0), (.045, .05), (0, .07)], 6, (s * .09, 0, .12), 'chest', 0, squash=(1, 2), color=DARK)
    elif legs and not seat:
        for s in (1, -1):
            limb(m, [(s * .09, .95, 0), (s * .12, .5, .03 * s), (s * .13, .06, -.06 * s)], [(.09, .09), (.065, .065), (.045, .045)], n - 2, S['cloth'])
            m.lathe([(.05, 0), (.045, .06), (0, .08)], 6, (s * .13, 0, .03 - .06 * s), 'chest', 0, squash=(1, 2), color=DARK)
        m.lathe([(.24, .56), (.20, .80), (.155, 1.03)], n + 3, (0, 0, 0), 'chest', 0, squash=(1, .8), color=S['armor'] if not S.get('bare') else (.9, .86, .8), team=.0 if not S.get('bare') else .8)
    if seat:
        for s in (1, -1):
            limb(m, [(s * .10, .98, 0), (s * .36, .86, .28), (s * .40, .44, .20)], [(.10, .10), (.08, .08), (.05, .05)], n - 2, S['cloth'])
            m.lathe([(.05, 0), (.045, .06), (0, .08)], 6, (s * .40, .38, .27), 'chest', 0, squash=(1, 2), color=DARK)
        m.lathe([(.30, .80), (.20, .95), (.155, 1.03)], n + 3, (0, 0, 0), 'chest', 0, squash=(1.1, 1), color=S['armor'], team=.4)
        for p in m.parts[base:]:
            p['pos'] = p['pos'] + [0, seat, 0]
    return np.asarray(arms, float) + [0, seat, 0]


def elbow(a, h, s):
    mid, d = (a + h) / 2, h - a
    L = np.linalg.norm(d)
    out = np.array([s * .7, -1, -.5])
    out -= d * (out @ d) / L ** 2
    return mid + out / np.linalg.norm(out) * np.sqrt(max(0, .27 ** 2 - (L / 2) ** 2))


def mean_face(region):
    f = fg.Face()
    for k, r in fg.REGIONS[region].items():
        if k not in ('tones', 'moustache', 'beard'):
            setattr(f, k, sum(r) / 2)
    return f


def weapon(m, kind, h, tilt=0.12):
    d = rot('z', tilt) @ [0, 1, 0]
    if kind == 'pedang':
        t = rot('z', .5) @ rot('x', .5) @ [0, 1, 0]
        m.tube([h - t * .08, h + t * .10], [.016, .016], 5, color=DARK)
        block(m, h + t * .1 - [0, .01, 0], .14, .02, .05, GOLD)
        m.tube([h + t * .1, h + t * .5 + [0, 0, .02], h + t * .92 + [0, 0, -.05]], [(.024, .006), (.024, .006), (.004, .002)], 4, color=(.82, .84, .88), cap=(False, True))
        return
    if kind == 'busur':
        q = np.array([[0, -.62, -.12], [0, -.42, .07], [0, 0, .0], [0, .42, .07], [0, .62, -.12]]) + h
        m.tube(q, [.008, .018, .022, .018, .008], 5, color=(.50, .28, .14))
        m.tube([q[0], q[-1]], [.004, .004], 3, color=WHITE)
        return
    top = h + d * 1.45
    m.tube([h - d * .95, top], [.018, .016], 5, color=WOOD)
    if kind == 'glaif':
        m.tube([top, top + d * .22 + [0, 0, .03], top + d * .46 + [0, 0, -.03]], [(.012, .03), (.012, .045), (.002, .004)], 4, color=(.80, .82, .86), cap=(False, True))
    else:
        m.lathe([(.012, 0), (.045, .08), (.0, .32)], 4, top, 'chest', 0, R=rot('z', tilt), squash=(1, .35), color=(.80, .82, .86))
    m.lathe([(.045, -.12), (.02, 0)], 6, top, 'chest', 0, R=rot('z', tilt), color=(.72, .12, .08))


def kuda(m, color, lod):
    n, dark, mane = 10 if lod == 0 else 6, tuple(c * .55 for c in color), tuple(c * .30 for c in color)
    m.tube([(0, 1.12, -.86), (0, 1.16, -.70), (0, 1.14, -.35), (0, 1.12, .10), (0, 1.16, .48), (0, 1.22, .68)], [(.08, .10), (.27, .30), (.29, .31), (.28, .31), (.25, .30), (.10, .14)], n, color=color, cap=(True, True))
    m.tube([(0, 1.24, .52), (0, 1.52, .80), (0, 1.80, .98), (0, 1.86, 1.06)], [(.15, .24), (.11, .18), (.085, .13), (.05, .07)], n, color=color, cap=(False, True))
    m.tube([(0, 1.86, .94), (0, 1.80, 1.12), (0, 1.62, 1.36), (0, 1.56, 1.46)], [(.07, .08), (.095, .115), (.062, .075), (.055, .055)], n, color=color, cap=(True, True))
    for s in (1, -1):
        m.lathe([(.03, 0), (.024, .06), (0, .14)], 4, (s * .055, 1.90, .98), 'chest', 0, color=color)
        m.lathe([(0, -.018), (.018, 0), (0, .018)], 5, (s * .088, 1.80, 1.14), 'chest', 0, color=(.03, .02, .02))
        for z, k in ((.50, 1), (-.62, -1)):  # berjalan: kaki depan kiri dan belakang kanan terangkat
            up = (s * k > 0)
            foot = np.array([s * .15, .30 if up else .05, z + (.32 if up else -.02) * (1 if k > 0 else .5)])
            knee = np.array([s * .16, .66 if up else .60, z + (.26 if up else .03) * (1 if k > 0 else -.4)])
            m.tube([(s * .15, 1.10, z), knee, foot], [(.10, .13), (.055, .06), (.036, .04)], n - 3, color=color)
            m.lathe([(.055, -.05), (.042, .05)], 6, foot, 'chest', 0, color=dark)
    a = np.linspace(0, 1, 6)
    M = np.array([[(0, 1.36 + .56 * t, .46 + .50 * t - .02), (0, 1.50 + .52 * t, .36 + .50 * t)] for t in a])
    for f in (False, True):
        m.grid(M, flip=f, color=mane)
    m.tube([(0, 1.24, -.92), (0, 1.10, -1.12), (0, .70, -1.16)], [(.03, .03), (.07, .06), (.02, .02)], 5, color=mane, cap=(False, True))
    # kain pelana warna kerajaan, berumbai emas
    b = np.linspace(-1.75, 1.75, 11)
    for r, z0, z1, team, c in ((1.05, -.62, .30, 1., (1, 1, 1)), (1.08, -.30, .16, 0., (.40, .20, .12))):
        P = np.array([[(np.sin(t) * .30 * r, 1.13 + np.cos(t) * .325 * r - (max(0, abs(t) - 1.5) * .5), z) for t in b] for z in np.linspace(z0, z1, 3)])
        m.grid(P, team=team, color=c, flip=True)
    m.tube([(.07, 1.66, 1.30), (.12, 1.60, .70), (.22, 1.72, .30)], [.008] * 3, 3, color=DARK)
    m.tube([(-.07, 1.66, 1.30), (-.12, 1.60, .70), (0, 1.72, .30)], [.008] * 3, 3, color=DARK)


def gajah(m, color, lod):
    n, dark = 12 if lod == 0 else 7, tuple(c * .8 for c in color)
    m.tube([(0, 1.55, -1.30), (0, 1.68, -1.05), (0, 1.80, -.45), (0, 1.82, .20), (0, 1.80, .75), (0, 1.75, 1.0)], [(.20, .25), (.55, .62), (.66, .74), (.64, .74), (.50, .62), (.25, .35)], n, color=color, cap=(True, True))
    m.tube([(0, 2.02, .80), (0, 2.22, 1.05), (0, 2.12, 1.42), (0, 1.90, 1.56)], [(.24, .30), (.38, .42), (.34, .36), (.16, .18)], n, color=color, cap=(True, True))
    m.tube([(0, 1.98, 1.50), (0, 1.60, 1.76), (0, 1.05, 1.80), (0, .62, 1.76), (0, .46, 1.92)], [(.17, .17), (.14, .14), (.10, .10), (.075, .075), (.05, .05)], n - 2, color=color, cap=(False, True))
    for s in (1, -1):
        m.tube([(s * .20, 1.78, 1.52), (s * .27, 1.50, 1.86), (s * .22, 1.52, 2.20)], [.05, .042, .008], 6, color=(.90, .86, .74))
        a = np.linspace(0, 2 * np.pi, 9)
        ear = np.stack([s * (.36 + .22 * (1 - np.cos(a)) * .5), 2.06 + .40 * np.sin(a), 1.0 - .42 * (1 - np.cos(a)) * .5], 1)
        for f in (1, -1):
            P = np.vstack([ear[:-1], ear[:-1].mean(0)])
            F = np.array([[i, (i + 1) % 8, 8] for i in range(8)])
            m.add(P, F if f > 0 else F[:, ::-1], np.zeros((9, 2)), color=dark)
        m.lathe([(0, -.03), (.03, 0), (0, .03)], 5, (s * .325, 2.20, 1.36), 'chest', 0, color=(.03, .02, .02))
        for z, k in ((.70, 1), (-.95, -1)):
            d = .14 * s * k
            m.tube([(s * .34, 1.6, z), (s * .35, .85, z + d * .6), (s * .35, .0, z + d)], [(.24, .27), (.18, .20), (.19, .21)], n - 4, color=color)
    m.tube([(0, 1.75, -1.48), (0, 1.2, -1.62), (0, .9, -1.58)], [.05, .03, .04], 4, color=dark)
    b = np.linspace(-1.6, 1.6, 11)
    P = np.array([[(np.sin(t) * .70, 1.80 + np.cos(t) * .78, z) for t in b] for z in np.linspace(-.85, .55, 3)])
    m.grid(P, team=1., color=(1, 1, 1), flip=True)
    P = np.array([[(np.sin(t) * .715, 1.80 + np.cos(t) * .79, z) for t in b] for z in (-.85, -.74)])
    m.grid(P, color=GOLD, flip=True)
    block(m, (0, 2.54, -.15), .85, .10, 1.0, (.52, .14, .10))
    for x in (-.40, .40):  # howdah
        block(m, (x, 2.62, -.15), .06, .26, 1.0, GOLD)
    m.lathe([(.12, 2.52), (.10, 2.60), (0, 2.62)], 8, (0, 0, 1.12), 'chest', 0, color=GOLD)


def panji(m, culture, at, h=2.9):
    at = np.asarray(at, float)
    m.tube([at, at + [0, h, 0]], [.024, .018], 5, color=(.30, .13, .08))
    top = at + [0, h, 0]
    m.lathe([(.035, 0), (.05, .06), (0, .22)], 6, top, 'chest', 0, color=GOLD)
    if culture == 'jepang':  # nobori: panji tegak panjang
        block(m, top + [.24, -.05, 0], .5, .03, .03, DARK)
        flag(m, top + [0, -1.55, 0], .48, 1.5, cols=4)
    elif culture == 'stepa':  # tug bulu kuda
        m.lathe([(.10, -.55), (.16, -.35), (.06, 0)], 8, top, 'chest', 0, color=(.10, .08, .07))
        flag(m, top + [0, -1.25, 0], .95, .6, tail=True)
    elif culture in ('nusantara', 'tenggara', 'korea'):
        flag(m, top + [0, -.95, 0], 1.35, .9, tail=True, cols=7)
    elif culture == 'persia':
        flag(m, top + [0, -.75, 0], 1.3, .7, tail=True)
        flag(m, top + [0, -1.15, 0], .8, .3, tail=True, team=0., color=GOLD)
    else:
        flag(m, top + [0, -.95, 0], 1.25, .9, cols=7)


def jenderal(culture, lod):
    m, S = Mesh(), LOOK[culture]
    kind, color = S['mount']
    (kuda if kind == 'kuda' else gajah)(m, color, lod)
    seat = .46 if kind == 'kuda' else 1.66
    n0 = len(m.parts)
    hands = person(m, culture, lod, seat=seat)
    weapon(m, S['weapon'], hands[1])
    n1 = len(m.parts)
    for p in m.parts[n0:n1]:
        p['pos'] = p['pos'] + [0, 0, -.10]
    panji(m, culture, (0, seat + .85, -.52 if kind == 'kuda' else -.62))
    return m


def prajurit(culture, lod=1):
    m = Mesh()
    S = LOOK[culture]
    foot = {'jepang': 'kabuto', 'nusantara': 'jamang', 'tenggara': 'caping', 'tiongkok': 'jumbai', 'korea': 'jumbai', 'india': 'serban', 'persia': 'khud', 'stepa': 'bulu', 'portugal': 'capacete'}[culture]
    hands = person(m, culture, lod, hatname=foot, arms=((.24, 1.06, .20), (-.28, 1.10, .18)))
    weapon(m, 'tombak' if S['weapon'] != 'busur' else 'busur', hands[1], .04)
    if culture not in ('jepang', 'stepa'):  # perisai warna kerajaan
        m.lathe([(0, .05), (.12, .035), (.30, -.01), (.31, -.03)][::-1], 9, hands[0] + [.02, -.02, .07], 'chest', 0, R=rot('x', np.pi / 2), color=(1, 1, 1), team=.9)
        m.lathe([(.09, 0), (0, .05)], 6, hands[0] + [.02, -.02, .10], 'chest', 0, R=rot('x', np.pi / 2), color=GOLD)
    return m


def agen(kind, culture):
    m = Mesh()
    if kind == 'telik':
        hands = person(m, culture, 0, hatname='tudung', robe=(.17, .16, .20), team=.12, arms=((.20, 1.12, .24), (-.30, 1.02, .24)))
        weapon(m, 'pedang', hands[1])
    elif kind == 'duta':
        hands = person(m, culture, 0, hatname={'jepang': 'peci', 'persia': 'serban', 'india': 'serban', 'portugal': 'gorro'}.get(culture, 'peci'), robe=(.92, .88, .80), team=.75, arms=((.12, 1.12, .30), (-.12, 1.12, .30)))
        m.tube([(-.24, 1.14, .33), (.24, 1.14, .33)], [.035, .035], 7, color=(.92, .85, .66), cap=(True, True))
        for x in (-.26, .26):
            m.tube([(x - .03, 1.14, .33), (x + .03, 1.14, .33)], [.045, .045], 6, color=(.60, .14, .10), cap=(True, True))
    elif kind == 'pemuka':
        robe = {'portugal': (.36, .27, .21), 'india': (.86, .48, .16), 'tenggara': (.86, .48, .14), 'persia': (.90, .90, .86), 'nusantara': (.92, .90, .84)}.get(culture, (.74, .34, .16))
        hands = person(m, culture, 0, hatname='serban' if culture in ('persia', 'india', 'nusantara') else 'tonsur' if culture == 'portugal' else 'caping', robe=robe, team=.0, arms=((.10, 1.20, .26), (-.34, 1.12, .22)))
        m.tube([hands[1] - [0, 1.12, 0], hands[1] + [0, .75, 0]], [.02, .02], 5, color=DARK)
        m.lathe([(.02, 0), (.09, .06), (.09, .10), (.02, .16)], 8, hands[1] + [0, .74, 0], 'chest', 0, color=GOLD, squash=(1, .3))
        m.lathe([(.225, 1.18), (.235, 1.24)], 12, (0, 0, .02), 'chest', 0, squash=(.8, .72), color=(.40, .20, .10))
        flag(m, hands[1] + [0, .3, 0], .4, .3, cols=4, tail=True)
    else:
        person(m, culture, 0, hatname={'persia': 'serban', 'india': 'serban', 'stepa': 'bulu', 'portugal': 'gorro'}.get(culture, 'caping'), robe=(.60, .40, .24), team=.45, arms=((.26, 1.0, .24), (-.22, 1.14, .28)))
        m.lathe([(.05, 0), (.10, .04), (.09, .13), (.03, .17), (.05, .20)], 8, (-.22, 1.14, .32), 'chest', 0, color=(.72, .55, .22))
        for x, y, z, w in ((.55, 0, .15, .42), (.62, .32, .10, .32), (-.55, 0, .05, .40)):
            block(m, (x, y, z), w, .32, w, WOOD)
            block(m, (x, y + .13, z), w * 1.04, .05, w * 1.04, DARK)
        m.lathe([(.16, 0), (.19, .15), (.10, .32), (.06, .36), (.08, .40)], 8, (-.5, .33, .05), 'chest', 0, color=(.86, .88, .90))
    return m
