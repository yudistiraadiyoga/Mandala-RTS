"""Bentuk peta kampanye: rumah dan benteng delapan budaya, tempat ibadah, bangunan ekonomi, kapal, pohon, dan perkakas pengepungan.
Satuan bangunan sama dengan satuan peta. `layer`: 0 biasa, 1 kain berkibar (uv.x = jarak dari tiang), 2 menyala, 3 air."""
import numpy as np

from meshkit import Mesh, rot

WOOD, DARK, STONE, THATCH = (.46, .31, .19), (.27, .19, .13), (.62, .58, .52), (.60, .47, .28)
GOLD, WHITE, IRON = (.84, .62, .22), (.90, .86, .78), (.30, .30, .32)
# dinding, tiang, atap, atap istana, tembok kota
STYLE = {
    'nusantara': dict(wall=(.62, .45, .29), post=(.36, .24, .15), roof=(.42, .32, .22), palace=(.36, .25, .19), city=(.66, .33, .23)),
    'tenggara': dict(wall=(.66, .48, .31), post=(.42, .27, .16), roof=(.70, .33, .17), palace=(.74, .36, .14), city=(.78, .70, .58)),
    'tiongkok': dict(wall=(.86, .80, .70), post=(.62, .16, .11), roof=(.34, .37, .39), palace=(.80, .58, .18), city=(.55, .54, .52)),
    'korea': dict(wall=(.88, .83, .73), post=(.45, .27, .18), roof=(.62, .52, .34), palace=(.27, .31, .33), city=(.66, .63, .57)),
    'jepang': dict(wall=(.42, .31, .22), post=(.24, .17, .12), roof=(.40, .37, .34), palace=(.25, .29, .33), city=(.88, .86, .80)),
    'india': dict(wall=(.85, .74, .58), post=(.70, .44, .30), roof=(.80, .67, .50), palace=(.77, .46, .32), city=(.72, .42, .30)),
    'persia': dict(wall=(.78, .65, .47), post=(.62, .48, .33), roof=(.74, .61, .43), palace=(.20, .55, .60), city=(.74, .61, .44)),
    'portugal': dict(wall=(.92, .88, .79), post=(.56, .48, .39), roof=(.72, .36, .20), palace=(.72, .36, .20), city=(.66, .58, .48)),
    'stepa': dict(wall=(.88, .84, .76), post=(.55, .25, .16), roof=(.80, .76, .68), palace=(.92, .88, .78), city=(.44, .31, .20)),
}


def sq(m, prof, at=(0, 0, 0), color=STONE, lift=0.0, n=2, turn=0.0, cap=True, **kw):
    """Limas bertingkat: prof [(setengah lebar x, setengah lebar z, y)] dari bawah ke atas. `lift` mengangkat sudut bawah seperti atap Asia."""
    R, at = rot('y', turn), np.asarray(at, float)
    t = np.linspace(-1, 1, n)
    up = np.linspace(1, 0, len(prof))
    for k in range(4):
        S = rot('y', k * np.pi / 2)
        rows = []
        for (hx, hz, y), u in zip(prof, up):
            a, b = (hx, hz) if k % 2 == 0 else (hz, hx)
            rows.append(np.stack([t * a, y + lift * u * np.abs(t) ** 3, np.full(n, b)], 1) @ S.T @ R.T + at)
        m.grid(np.array(rows), flip=True, color=color, **kw)
    hx, hz, y = prof[-1]
    if cap and min(hx, hz) > .01:
        m.add(np.array([[-hx, y, -hz], [-hx, y, hz], [hx, y, hz], [hx, y, -hz]]) @ R.T + at, [[0, 1, 2], [0, 2, 3]], np.zeros((4, 2)), color=color, **kw)


def block(m, at, w, h, d, color, top=1.0, **kw):
    sq(m, [(w / 2, d / 2, 0), (w / 2 * top, d / 2 * top, h)], at, color, **kw)


def eaves(m, at, w, d, h, color, lift=.12, turn=0.0, ridge=.35):
    """Atap limasan melengkung dengan sudut terangkat."""
    sq(m, [(w / 2, d / 2, 0), (w / 2 * .74 + ridge * w * .06, d / 2 * .66, h * .28), (max(.02, (w - d) / 2 + ridge * d * .3), .03, h)], at, color, lift=lift, n=5, turn=turn, cap=False)
    sq(m, [(w / 2 * .9, d / 2 * .9, -.02), (w / 2, d / 2, 0)], at, tuple(c * .5 for c in color), lift=0, turn=turn, cap=False)


def gable(m, at, w, d, h, color, wall, saddle=0.0, turn=0.0, sag=.12):
    """Atap pelana membujur sumbu x. `saddle` menaikkan kedua ujung bubungan."""
    R, at = rot('y', turn), np.asarray(at, float)
    x = np.linspace(-1, 1, 5 if saddle else 2)
    for s in (1, -1):
        rows = [np.stack([x * w / 2 * (1 + .0 * f) * (1 + saddle * f * .35), h * f - sag * h * np.sin(f * np.pi) + saddle * h * .55 * f * x ** 2, np.full(len(x), s * d / 2 * (1 - f))], 1) @ R.T + at for f in (0, .5, 1)]
        m.grid(np.array(rows), flip=s > 0, color=color)
    for s in (1, -1):
        tri = np.array([[s * w * .44, 0, -d * .4], [s * w * .44, 0, d * .4], [s * w * .44, h * .85, 0]]) @ R.T + at
        m.add(tri, [[0, 2, 1]] if s > 0 else [[0, 1, 2]], np.zeros((3, 2)), color=wall)


def door(m, at, w, h, turn=0.0, color=(.10, .07, .05)):
    block(m, at, w, h, .06, color, turn=turn)


def posts(m, at, w, d, h, color, nx=2, nz=2, r=.05):
    for x in np.linspace(-w / 2, w / 2, nx):
        for z in np.linspace(-d / 2, d / 2, nz):
            block(m, np.add(at, (x, 0, z)), r * 2, h, r * 2, color, cap=False)


def dome(m, at, r, h, color, seg=10, onion=0.0):
    a = np.linspace(0, np.pi / 2, 5)
    prof = [(r * (np.cos(t) + onion * np.sin(2 * t)), h * np.sin(t)) for t in a]
    m.lathe(prof, seg, at, 'chest', 0, color=color)


def spire(m, at, r, h, color, seg=6):
    m.lathe([(r, 0), (r * .5, h * .3), (r * .22, h * .6), (0, h)], seg, at, 'chest', 0, color=color)


def flag(m, at, w, h, turn=0.0, team=1.0, color=(1, 1, 1), cols=6, tail=False):
    """Kain di sebelah tiang, melambai menurut uv.x di shader."""
    x, y = np.meshgrid(np.linspace(0, 1, cols), np.linspace(1, 0, 3))
    k = 1 - .75 * x if tail else np.ones_like(x)
    P = np.stack([x * w, (y - .5) * h * k + h / 2, np.zeros_like(x)], -1) @ rot('y', turn).T + np.asarray(at, float)
    m.grid(P, layer=1, team=team, color=color)


# ---------- rumah ----------
def rumah(s, big):
    m, S = Mesh(), STYLE[s]
    w, d = (1.5, 1.0) if big else (1.05, .85)
    if s in ('nusantara', 'tenggara'):
        posts(m, (0, 0, 0), w * .8, d * .7, .32, S['post'])
        block(m, (0, .3, 0), w * .9, .42, d * .8, S['wall'])
        door(m, (0, .3, d * .4), .2, .32)
        gable(m, (0, .68, 0), w * 1.12, d * 1.25, .72 if s == 'nusantara' else .85, S['roof'], S['wall'], saddle=.5 if s == 'nusantara' else .15)
        if big and s == 'tenggara':
            gable(m, (0, .95, 0), w * .8, d * .95, .75, S['roof'], S['wall'], .15)
    elif s in ('tiongkok', 'korea', 'jepang'):
        block(m, (0, 0, 0), w * 1.02, .08, d * 1.02, STONE)
        block(m, (0, .06, 0), w * .9, .5, d * .82, S['wall'])
        posts(m, (0, .05, d * .42), w * .84, 0, .5, S['post'], 4, 1, .035)
        door(m, (0, .06, d * .41), .24, .36)
        (eaves if s != 'jepang' or big else lambda m, a, w, d, h, c, l: gable(m, a, w, d, h, c, S['wall'], .05))(m, (0, .54, 0), w * 1.16, d * 1.3, .46 if s != 'korea' else .4, S['roof'], .0 if s == 'korea' else .1)
        if big and s == 'jepang':
            block(m, (0, .72, 0), w * .55, .3, d * .5, S['wall'])
            gable(m, (0, 1.0, 0), w * .7, d * .75, .3, S['roof'], S['wall'], .05)
    elif s in ('india', 'persia'):
        h = .62 if not big else .55
        block(m, (0, 0, 0), w * .95, h, d, S['wall'], .96)
        block(m, (0, h, 0), w * .98, .07, d * 1.03, S['roof'])
        door(m, (0, 0, d * .5), .2, .34)
        if big:
            block(m, (-w * .2, h, 0), w * .5, .42, d * .75, S['wall'], .97)
            if s == 'persia':
                dome(m, (-w * .2, h + .42, 0), .34, .26, S['roof'], 8)
            else:
                block(m, (-w * .2, h + .42, 0), w * .54, .06, d * .8, S['post'])
        elif s == 'persia':
            dome(m, (0, h + .05, 0), .34, .28, S['roof'], 8)
    elif s == 'portugal':  # rumah berkapur beratap genting merah
        h = .78 if big else .52
        block(m, (0, 0, 0), w * .95, h, d * .86, S['wall'], .99)
        door(m, (0, 0, d * .43), .2, .34, color=(.16, .26, .20))
        for x in (-w * .3, w * .3):
            door(m, (x, h - .30, d * .43), .13, .16, color=(.18, .22, .24))
        eaves(m, (0, h, 0), w * 1.08, d * 1.02, .34, S['roof'], .0, ridge=.45)
        if big:
            block(m, (w * .28, h, 0), .14, .5, .14, S['post'])
    else:
        r = .62 if big else .48
        m.lathe([(r, 0), (r * 1.02, .38)], 12, (0, 0, 0), 'chest', 0, color=S['wall'])
        m.lathe([(r * 1.07, .36), (r * .62, .60), (r * .16, .74), (0, .76)], 12, (0, 0, 0), 'chest', 0, color=S['roof'])
        m.lathe([(r * 1.045, .20), (r * 1.045, .26)], 12, (0, 0, 0), 'chest', 0, color=S['post'])
        door(m, (0, 0, r), .22, .32, color=(.62, .22, .12))
    return m


# ---------- istana dan benteng utama ----------
def istana(s):
    m, S = Mesh(), STYLE[s]
    if s == 'nusantara':
        block(m, (0, 0, 0), 3.4, .35, 2.8, S['city'])
        posts(m, (0, .35, 0), 2.6, 2.0, .8, S['post'], 4, 3, .07)
        block(m, (0, .35, 0), 1.6, .8, 1.2, S['wall'])
        for k, (w, y, h) in enumerate([(3.3, 1.1, .7), (2.1, 1.7, .7), (1.15, 2.3, .95)]):
            sq(m, [(w / 2, w * .42, 0), (w * .27, w * .22, h * .45), (.05, .04, h * 1.15)], (0, y, 0), S['palace'], lift=.06, n=3)
        spire(m, (0, 3.35, 0), .09, .6, GOLD)
        for x in (-1.4, 1.4):
            block(m, (x, 0, 1.75), .3, .9, .3, S['city'], .6)
    elif s == 'tenggara':
        block(m, (0, 0, 0), 3.2, .4, 2.6, WHITE)
        block(m, (0, .4, 0), 2.4, .9, 1.7, WHITE)
        posts(m, (0, .4, .95), 2.3, 0, .9, GOLD, 5, 1, .06)
        door(m, (0, .4, .85), .4, .7)
        for w, y in ((3.0, 1.2), (2.4, 1.55), (1.7, 1.95)):
            gable(m, (0, y, 0), w, w * .85, .95, S['palace'], (.78, .60, .22), .12)
        sq(m, [(.42, .42, 0), (.36, .36, .5), (.2, .2, 1.0), (.06, .06, 1.6), (0, 0, 2.5)], (0, 2.3, 0), GOLD)
    elif s in ('tiongkok', 'korea'):
        for w, y in ((3.8, 0), (3.2, .22)):
            block(m, (0, y, 0), w, .24, w * .72, WHITE if s == 'tiongkok' else STONE)
        block(m, (0, .45, 0), 2.6, .85, 1.5, (.70, .20, .13) if s == 'tiongkok' else (.36, .47, .40))
        posts(m, (0, .45, .85), 2.6, 0, .85, S['post'], 7, 1, .06)
        door(m, (0, .45, .76), .5, .6)
        eaves(m, (0, 1.28, 0), 3.4, 2.3, .5, S['palace'], .2, ridge=1.6)
        block(m, (0, 1.5, 0), 2.1, .5, 1.1, (.62, .18, .12) if s == 'tiongkok' else (.36, .47, .40))
        eaves(m, (0, 1.95, 0), 2.9, 1.9, .85, S['palace'], .22)
        for x in (-.7, .7):
            block(m, (x, 2.78, 0), .1, .18, .1, GOLD if s == 'tiongkok' else DARK)
    elif s == 'jepang':
        sq(m, [(1.75, 1.5, 0), (1.45, 1.22, .55), (1.32, 1.1, 1.0)], color=(.50, .48, .45), n=2)
        y = 1.0
        for w, h in ((2.4, .62), (1.8, .56), (1.2, .52)):
            block(m, (0, y, 0), w, h, w * .82, WHITE)
            block(m, (0, y + h * .30, 0), w * 1.01, h * .16, w * .83, DARK)
            eaves(m, (0, y + h - .03, 0), w * 1.34, w * 1.14, .42 if w > 1.3 else .62, S['palace'], .13)
            y += h + .2
        gable(m, (0, 1.72, 1.0), .8, .9, .42, S['palace'], WHITE, 0, np.pi / 2)
        for x in (-.32, .32):
            block(m, (x, y + .36, 0), .08, .2, .08, GOLD)
    elif s == 'india':
        block(m, (0, 0, 0), 3.4, .3, 2.8, S['city'])
        block(m, (0, .3, 0), 2.6, 1.0, 2.0, S['palace'])
        for x in np.linspace(-.95, .95, 4):
            door(m, (x, .35, 1.0), .34, .7, color=(.30, .15, .10))
        block(m, (0, 1.3, 0), 2.8, .12, 2.2, S['roof'])
        block(m, (0, 1.42, 0), 1.3, .6, 1.1, S['palace'])
        dome(m, (0, 2.02, 0), .52, .55, WHITE, 12, .12)
        spire(m, (0, 2.55, 0), .06, .4, GOLD)
        for x in (-1.2, 1.2):
            for z in (-.9, .9):
                posts(m, (x, 1.42, z), .3, .3, .34, S['roof'])
                dome(m, (x, 1.76, z), .26, .26, WHITE, 8, .1)
    elif s == 'persia':
        block(m, (0, 0, 0), 3.2, 1.0, 2.4, S['wall'])
        block(m, (0, 0, 1.25), 1.5, 1.7, .4, S['palace'])
        door(m, (0, 0, 1.46), .8, 1.25, color=(.09, .16, .24))
        m.lathe([(.72, 0), (.72, .45)], 12, (0, 1.0, -.1), 'chest', 0, color=(.16, .38, .52))
        dome(m, (0, 1.45, -.1), .76, 1.05, S['palace'], 14, .16)
        spire(m, (0, 2.45, -.1), .06, .4, GOLD)
        for x in (-1.45, 1.45):
            m.lathe([(.2, 0), (.15, 2.4), (.22, 2.45), (.2, 2.62)], 8, (x, 0, 1.2), 'chest', 0, color=S['wall'])
            dome(m, (x, 2.6, 1.2), .17, .26, S['palace'], 8, .1)
    elif s == 'portugal':  # menara benteng batu bertingkat empat dan gereja kecil di sampingnya
        block(m, (0, 0, 0), 3.3, .4, 2.6, S['city'], .97)
        block(m, (-.62, .4, 0), 1.5, 2.5, 1.5, S['city'], .95)
        for y in (.9, 1.6, 2.3):
            for x in (-.92, -.36):
                door(m, (x, y, .74 - .015 * y), .15, .26)
        for x in (-1.2, -.81, -.43, -.04):
            for z in (-.6, .6):
                block(m, (x, 2.9, z), .2, .26, .16, S['city'])
        for z in (-.2, .2):
            for x in (-1.22, -.02):
                block(m, (x, 2.9, z), .16, .26, .2, S['city'])
        eaves(m, (-.62, 2.95, 0), 1.05, 1.05, .55, S['roof'], .0, ridge=.1)
        block(m, (.85, .4, 0), 1.0, .85, 2.0, S['wall'])
        gable(m, (.85, 1.25, 0), 1.16, 2.1, .52, S['roof'], S['wall'], 0, np.pi / 2)
        door(m, (.85, .4, 1.01), .34, .56, color=(.36, .20, .12))
        block(m, (.85, 1.72, .98), .05, .34, .05, DARK)
        block(m, (.85, 1.90, .98), .2, .05, .05, DARK)
    else:
        block(m, (0, 0, 0), 3.4, .16, 3.0, WOOD)
        m.lathe([(1.15, .1), (1.18, .85)], 16, (0, 0, 0), 'chest', 0, color=S['palace'])
        m.lathe([(1.26, .80), (.72, 1.35), (.22, 1.65), (.14, 1.85), (0, 1.95)], 16, (0, 0, 0), 'chest', 0, color=(.80, .60, .26))
        m.lathe([(1.2, .45), (1.2, .6)], 16, (0, 0, 0), 'chest', 0, team=1., color=(1, 1, 1))
        door(m, (0, .1, 1.16), .5, .6, color=(.62, .18, .10))
        for x in (-1.45, 1.45):
            block(m, (x, 0, 1.2), .07, 2.4, .07, DARK)
            m.lathe([(.16, 0), (.05, .3)], 6, (x, 2.1, 1.2), 'chest', 0, color=(.12, .10, .09))
    block(m, (0, 0, -1.2), .06, 4.3, .06, DARK)
    flag(m, (0, 3.5, -1.2), 1.2, .7)
    return m


# ---------- tembok kota: ruas sepanjang 1 satuan membujur x, tinggi 1 ----------
def dinding(s):
    m, S = Mesh(), STYLE[s]
    c = S['city']
    if s == 'stepa':
        for i in range(5):
            x = -.4 + i * .2
            m.lathe([(.1, 0), (.1, .85), (0, 1.05)], 5, (x, 0, 0), 'chest', 0, color=tuple(v * (.85 + .1 * (i % 3)) for v in c))
        return m
    if s == 'jepang':
        sq(m, [(.5, .30, 0), (.5, .2, .45)], color=(.50, .48, .45))
        block(m, (0, .45, 0), 1, .38, .18, c)
        gable(m, (0, .82, 0), 1.0, .42, .16, S['palace'], c)
        return m
    sq(m, [(.5, .24, 0), (.5, .17, .82)], color=c)
    if s == 'korea':
        gable(m, (0, .80, 0), 1.0, .44, .14, S['palace'], c)
        return m
    for x in (-.36, 0, .36):
        block(m, (x, .82, .1), .18, .2 if s == 'india' else .18, .1, c, .3 if s == 'india' else 1.)
    return m


def menara(s):
    m, S = Mesh(), STYLE[s]
    c = S['city']
    if s in ('persia', 'india'):
        m.lathe([(.48, 0), (.38, 1.25), (.46, 1.3), (.46, 1.48)], 10, (0, 0, 0), 'chest', 0, color=c)
        dome(m, (0, 1.42, 0), .34, .4, S['palace'] if s == 'persia' else WHITE, 10, .1)
    elif s == 'stepa':
        posts(m, (0, 0, 0), .6, .6, 1.3, DARK)
        block(m, (0, 1.25, 0), .85, .35, .85, c)
        sq(m, [(.55, .55, 0), (0, 0, .5)], (0, 1.6, 0), THATCH)
    else:
        sq(m, [(.44, .44, 0), (.36, .36, 1.05)], color=(.50, .48, .45) if s == 'jepang' else c)
        if s == 'portugal':
            block(m, (0, 1.05, 0), .86, .14, .86, c)
            for x in (-.34, 0, .34):
                for z in (-.34, 0, .34):
                    if x or z:
                        block(m, (x, 1.19, z), .17, .22, .17, c)
        elif s in ('nusantara', 'tenggara'):
            posts(m, (0, 1.05, 0), .5, .5, .4, S['post'])
            sq(m, [(.5, .5, 0), (.2, .2, .28), (0, 0, .75)], (0, 1.42, 0), S['palace'], lift=.05, n=3)
        else:
            block(m, (0, 1.05, 0), .72, .42, .72, WHITE if s == 'jepang' else S['post'])
            eaves(m, (0, 1.45, 0), 1.15, 1.1, .45, S['palace'], .12)
    return m


def gerbang(s):
    m, S = Mesh(), STYLE[s]
    c = S['city']
    if s == 'nusantara':  # candi bentar: satu candi terbelah dua
        for k in (1, -1):
            for w, y, h in ((.8, 0, .5), (.62, .5, .45), (.44, .95, .4), (.28, 1.35, .4), (.14, 1.75, .35)):
                block(m, (k * (.32 + w / 2), y, 0), w, h, .7 * w + .2, c if y != .5 else tuple(v * .88 for v in c))
    elif s == 'stepa':
        for x in (-.5, .5):
            block(m, (x, 0, 0), .16, 1.7, .16, DARK)
        block(m, (0, 1.4, 0), 1.6, .14, .2, S['post'])
        block(m, (0, 1.65, 0), 1.3, .1, .16, DARK)
    else:
        for k in (1, -1):
            block(m, (k * .56, 0, 0), .5, 1.2, .8, c if s != 'jepang' else (.50, .48, .45))
        block(m, (0, .78, 0), .7, .42, .8, c if s != 'jepang' else DARK)
        block(m, (0, 0, 0), .62, .8, .3, (.12, .08, .06))
        if s in ('persia', 'india'):
            for k in (1, -1):
                dome(m, (k * .56, 1.2, 0), .24, .34, S['palace'] if s == 'persia' else WHITE, 8, .1)
        elif s == 'portugal':
            block(m, (0, 1.2, 0), 1.7, .1, .9, S['post'])
            for x in np.linspace(-.72, .72, 5):
                block(m, (x, 1.3, .32), .18, .22, .16, c)
            block(m, (0, .84, .41), .2, .24, .05, (1, 1, 1), team=1.)
        elif s == 'tenggara':
            sq(m, [(.5, .4, 0), (.3, .3, .3), (.1, .1, .8), (0, 0, 1.3)], (0, 1.2, 0), GOLD)
        else:
            block(m, (0, 1.2, 0), 1.1, .42, .6, S['wall'] if s != 'jepang' else WHITE)
            eaves(m, (0, 1.6, 0), 1.75, 1.1, .5, S['palace'], .14)
    return m


# ---------- tempat ibadah ----------
def suci(kind):
    m = Mesh()
    if kind == 'hindubuddha':  # candi batu bertingkat
        g = (.44, .43, .41)
        block(m, (0, 0, 0), 2.4, .3, 2.4, g)
        block(m, (0, .3, 0), 1.8, .3, 1.8, g)
        sq(m, [(.62, .62, 0), (.62, .62, .8), (.72, .72, .86), (.72, .72, .95)], (0, .6, 0), g)
        door(m, (0, .6, .63), .34, .6)
        for w, y in ((.52, 1.55), (.4, 1.95), (.28, 2.3), (.17, 2.6)):
            sq(m, [(w, w, 0), (w * .96, w * .96, .26), (w * 1.12, w * 1.12, .30), (w * 1.12, w * 1.12, .36)], (0, y, 0), g)
            for x in (-1, 1):
                for z in (-1, 1):
                    spire(m, (x * w, y + .3, z * w), .1, .3, g, 4)
        spire(m, (0, 2.9, 0), .16, .6, g)
        for x in (-1, 1):
            for z in (-1, 1):
                sq(m, [(.2, .2, 0), (.2, .2, .4), (.1, .1, .7), (0, 0, 1.0)], (x * 1.45, 0, z * 1.45), g)
    elif kind == 'islam':
        c = (.88, .83, .72)
        block(m, (0, 0, 0), 2.2, .9, 2.0, c)
        block(m, (0, 0, 1.0), .9, 1.25, .25, (.20, .50, .56))
        door(m, (0, 0, 1.13), .46, .85, color=(.08, .14, .20))
        m.lathe([(.68, 0), (.68, .3)], 12, (0, .9, 0), 'chest', 0, color=c)
        dome(m, (0, 1.2, 0), .72, .92, (.18, .56, .55), 14, .15)
        spire(m, (0, 2.08, 0), .05, .4, GOLD)
        for x in (-1.25, 1.25):
            m.lathe([(.17, 0), (.13, 2.0), (.21, 2.05), (.21, 2.18), (.12, 2.2), (.11, 2.5)], 8, (x, 0, 1.0), 'chest', 0, color=c)
            dome(m, (x, 2.5, 1.0), .15, .28, (.18, .56, .55), 8, .15)
    elif kind == 'masjid_nusantara':  # atap tajug bertingkat tiga
        block(m, (0, 0, 0), 2.6, .22, 2.6, STONE)
        block(m, (0, .22, 0), 1.7, .75, 1.7, WHITE)
        posts(m, (0, .22, 0), 2.2, 2.2, .7, DARK, 4, 4, .05)
        for w, y, h in ((2.7, .9, .6), (1.8, 1.4, .6), (1.0, 1.9, .85)):
            sq(m, [(w / 2, w / 2, 0), (w * .22, w * .22, h * .6), (.03, .03, h)], (0, y, 0), (.42, .22, .16), lift=.03, n=3)
        spire(m, (0, 2.72, 0), .08, .4, GOLD)
    elif kind == 'theravada':
        block(m, (0, 0, 0), 2.6, .3, 2.6, WHITE)
        block(m, (0, .3, 0), 2.0, .25, 2.0, WHITE)
        m.lathe([(.9, 0), (.9, .15), (.78, .2), (.74, .6), (.5, .95), (.3, 1.05), (.32, 1.2), (.2, 1.3), (.1, 1.9), (0, 2.6)], 16, (0, .55, 0), 'chest', 0, color=GOLD)
        for x in (-1, 1):
            for z in (-1, 1):
                m.lathe([(.2, 0), (.17, .25), (.08, .4), (0, .9)], 8, (x * 1.05, .3, z * 1.05), 'chest', 0, color=GOLD)
    elif kind == 'mahayana':
        block(m, (0, 0, 0), 1.9, .25, 1.9, STONE)
        y = .25
        for w in (1.25, 1.1, .95, .8, .65):
            block(m, (0, y, 0), w * .72, .42, w * .72, (.72, .24, .16))
            eaves(m, (0, y + .4, 0), w * 1.35, w * 1.35, .24, (.31, .35, .37), .1)
            y += .55
        spire(m, (0, y + .1, 0), .1, .7, GOLD)
    elif kind == 'shinto':
        r = (.78, .22, .12)
        for x in (-.8, .8):
            m.lathe([(.1, 0), (.08, 1.7)], 8, (x, 0, 1.3), 'chest', 0, color=r)
        block(m, (0, 1.25, 1.3), 1.7, .12, .12, r)
        sq(m, [(1.05, .1, 0), (1.18, .13, .16)], (0, 1.66, 1.3), r, lift=.0)
        block(m, (0, 1.82, 1.3), 2.45, .07, .3, DARK)
        posts(m, (0, 0, -.4), 1.3, .9, .4, r, 3, 2, .06)
        block(m, (0, .35, -.4), 1.6, .1, 1.2, WOOD)
        block(m, (0, .45, -.4), 1.1, .6, .75, WHITE)
        gable(m, (0, 1.0, -.4), 1.9, 1.6, .75, (.36, .25, .18), WOOD, .08)
    elif kind == 'kristen':  # gereja kecil berkapur dengan dinding lonceng
        w = (.92, .88, .79)
        block(m, (0, 0, -.2), 1.5, 1.0, 2.3, w)
        gable(m, (0, 1.0, -.2), 2.45, 1.75, .72, (.72, .36, .20), w, 0, np.pi / 2)
        block(m, (0, 0, 1.0), 1.7, 1.75, .28, w)
        block(m, (0, 1.75, 1.0), .72, .62, .26, w)
        door(m, (0, 0, 1.15), .42, .8, color=(.36, .20, .12))
        door(m, (0, 1.85, 1.14), .26, .36, color=(.12, .10, .09))
        m.lathe([(.10, 0), (.07, .12), (0, .16)], 7, (0, 1.90, 1.16), 'chest', 0, color=GOLD)
        for x in (-.72, .72):
            spire(m, (x, 1.75, 1.0), .09, .34, (.60, .54, .46), 4)
        block(m, (0, 2.37, 1.0), .06, .48, .06, DARK)
        block(m, (0, 2.62, 1.0), .28, .06, .06, DARK)
    else:  # ovoo: gundukan batu dengan tiang dan kain doa
        m.lathe([(1.1, 0), (.85, .35), (.5, .8), (.18, 1.1), (0, 1.15)], 9, (0, 0, 0), 'chest', 0, color=STONE)
        block(m, (0, 1.0, 0), .08, 1.6, .08, DARK)
        for k, c in enumerate(((.20, .40, .75), (.90, .88, .82), (.80, .24, .16), (.86, .70, .22), (.25, .55, .30))):
            a = k * 2 * np.pi / 5
            q = np.array([np.sin(a), 0, np.cos(a)])
            for f in (.35, .7):
                flag(m, np.array([0, 2.5, 0]) * (1 - f) + (q * 1.5 + [0, .25, 0]) * f, .34, .3, a, 0., c, 3)
    return m


# ---------- bangunan ekonomi ----------
def sawah():
    m = Mesh()
    for k in range(4):  # teras berair
        a, r = .25, 2.5 - k * .5
        sq(m, [(r, r * .7, 0), (r - .05, r * .68, .13)], (0, k * .13, -k * .25), (.50, .40, .25), turn=a, cap=False)
        q = np.array([[-r + .1, .11, -r * .66], [-r + .1, .11, r * .66], [r - .1, .11, r * .66], [r - .1, .11, -r * .66]]) @ rot('y', a).T + [0, k * .13, -k * .25]
        m.add(q, [[0, 1, 2], [0, 2, 3]], np.zeros((4, 2)), layer=3, color=(.44, .56, .50) if k % 2 else (.50, .60, .28))
    posts(m, (1.9, 0, 1.7), .7, .6, .35, WOOD)  # lumbung
    block(m, (1.9, .35, 1.7), .8, .45, .7, WOOD, 1.15)
    gable(m, (1.9, .78, 1.7), 1.2, 1.2, .7, THATCH, WOOD, .3)
    for k in range(10):  # kincir air
        a = k * np.pi / 5
        block(m, (-2.2 + np.cos(a) * .62, .7 + np.sin(a) * .62, 1.6), .2, .1, .34, DARK)
        m.tube([(-2.2, .7, 1.6), (-2.2 + np.cos(a) * .6, .7 + np.sin(a) * .6, 1.6)], [.03, .03], 3, color=WOOD)
    return m


def pelabuhan():
    m = Mesh()  # dermaga menjorok ke +z
    for z in np.linspace(-.4, 3.4, 9):
        block(m, (0, .22, z), 1.0, .08, .44, tuple(v * (.9 + .15 * (int(z * 5) % 2)) for v in WOOD))
    for z in np.linspace(0, 3.4, 4):
        for x in (-.5, .5):
            block(m, (x, -.8, z), .12, 1.3, .12, DARK)
    block(m, (0, .22, 3.2), 2.6, .08, .6, WOOD)
    for x in (-1.5, .1):
        block(m, (x, 0, -1.3), 1.3, .62, 1.0, (.74, .64, .50))
        gable(m, (x, .6, -1.3), 1.6, 1.35, .55, (.52, .30, .20), WOOD, .05)
    block(m, (1.55, 0, -.5), .14, 1.9, .14, DARK)  # derek
    m.tube([(1.55, 1.1, -.5), (1.35, 2.2, .9)], [.06, .04], 4, color=WOOD)
    m.tube([(1.35, 2.2, .9), (1.35, .8, .9)], [.015, .015], 3, color=THATCH)
    for x, z, c in ((1.35, .9, WOOD), (.9, -.45, THATCH), (1.15, -.8, (.60, .22, .16))):
        block(m, (x, .5 if z > 0 else 0, z), .36, .34, .36, c)
    return m


def tambang():
    m = Mesh()
    r = (.42, .37, .33)
    m.lathe([(2.0, 0), (1.5, .7), (.9, 1.3), (.3, 1.6), (0, 1.65)], 8, (0, 0, -1.0), 'chest', 0, color=r, squash=(1, .8))
    block(m, (0, 0, .35), .95, .95, .5, (.06, .05, .05))
    for x in (-.5, .5):
        block(m, (x, 0, .62), .14, 1.05, .14, WOOD)
    block(m, (0, 1.0, .62), 1.3, .14, .18, WOOD)
    posts(m, (1.6, 0, .6), .6, .6, 1.7, DARK)  # menara timba
    gable(m, (1.6, 1.7, .6), 1.0, 1.0, .4, THATCH, WOOD)
    m.tube([(1.3, 1.45, .6), (1.9, 1.45, .6)], [.12, .12], 6, color=WOOD)
    for x, z, h, c in ((-1.4, 1.1, .5, (.30, .26, .25)), (-1.9, .5, .36, (.55, .40, .20)), (-.8, 1.6, .3, (.30, .26, .25))):
        m.lathe([(h * 1.1, 0), (h * .6, h * .6), (0, h)], 7, (x, 0, z), 'chest', 0, color=c)
    block(m, (.1, .1, 1.5), .5, .3, .7, WOOD, 1.15)
    m.lathe([(.32, 0), (.26, .7), (.2, 1.1)], 7, (-1.7, 0, -.6), 'chest', 0, color=(.50, .34, .26))  # tungku
    m.lathe([(.16, 0), (0, .02)], 7, (-1.7, 1.09, -.6), 'chest', 2, color=(1, .5, .15))
    return m


def dagang():
    m = Mesh()
    cs = ((.76, .26, .18), (.88, .82, .66), (.22, .46, .56), (.82, .60, .20), (.34, .52, .30))
    for k, c in enumerate(cs):
        a = k * 2 * np.pi / 5 + .3
        at = np.array([np.sin(a) * 1.65, 0, np.cos(a) * 1.65])
        posts(m, at, .8, .6, .62, WOOD, r=.03)
        sq(m, [(.55, .45, 0), (.03, .03, .32)], at + [0, .6, 0], c, lift=.03, n=3)
        block(m, at + [0, 0, 0], .7, .26, .4, WOOD)
        for j in range(3):
            m.lathe([(.09, 0), (.1, .1), (0, .16)], 5, at + [-.2 + j * .2, .26, 0], 'chest', 0, color=cs[(k + j + 1) % 5])
    m.lathe([(.4, 0), (.4, .3), (.32, .32)], 8, (0, 0, 0), 'chest', 0, color=STONE)
    m.lathe([(.32, .0), (0, .01)], 8, (0, .27, 0), 'chest', 3, color=(.3, .5, .55))
    block(m, (.7, 0, -.5), .06, 2.4, .06, DARK)
    flag(m, (.7, 1.75, -.5), .8, .55)
    return m


def puing():
    m, rng = Mesh(), np.random.default_rng(7)
    c = (.13, .11, .10)
    m.lathe([(1.9, 0), (1.2, .08), (0, .1)], 9, (0, 0, 0), 'chest', 0, color=(.20, .17, .15))
    for k in range(12):
        a, r = rng.uniform(0, 6.3), rng.uniform(.2, 1.5)
        p = np.array([np.sin(a) * r, 0, np.cos(a) * r])
        if k % 3:
            m.tube([p, p + [rng.uniform(-.7, .7), rng.uniform(.3, 1.2), rng.uniform(-.7, .7)]], [.06, .04], 4, color=c)
        else:
            block(m, p, .6, rng.uniform(.2, .5), .12, (.28, .23, .20), turn=a)
    for k in range(5):
        a = k * 1.3
        m.lathe([(.14, 0), (0, .05)], 5, (np.sin(a) * .8, .1, np.cos(a) * .8), 'chest', 2, color=(1, .35, .08))
    return m


# ---------- pengepungan ----------
def tenda():
    m = Mesh()
    gable(m, (0, 0, 0), 1.3, 1.1, .8, (.82, .77, .66), (.60, .55, .46))
    block(m, (.75, 0, 0), .05, 1.5, .05, DARK)
    flag(m, (.75, 1.05, 0), .5, .36, cols=4)
    return m


def pagar():
    m = Mesh()
    for i in range(6):
        x = -.45 + i * .18
        m.tube([(x, 0, -.1), (x, .55, .22)], [.045, .015], 4, color=WOOD if i % 2 else DARK)
    m.tube([(-.5, .22, .02), (.5, .22, .02)], [.03, .03], 4, color=WOOD)
    return m


def menara_kepung():
    m = Mesh()
    sq(m, [(.55, .55, 0), (.42, .42, 2.5)], (0, .2, 0), WOOD)
    for y in (.6, 1.2, 1.8):
        block(m, (0, y, 0), 1.16 - y * .1, .08, 1.16 - y * .1, DARK)
    block(m, (0, 2.7, 0), 1.0, .3, 1.0, (.42, .24, .16))
    block(m, (0, 2.2, .75), .6, .06, .8, DARK)
    for x in (-.55, .55):
        for z in (-.35, .35):
            m.lathe([(.2, -.05), (.2, .05), (0, .06)], 8, (x, .2, z), 'chest', 0, R=rot('z', np.pi / 2), color=DARK)
    flag(m, (0, 3.0, 0), .7, .45)
    return m


def pelontar():
    m = Mesh()
    for x in (-.35, .35):
        m.tube([(x, 0, -.5), (x * .5, 1.2, 0)], [.06, .05], 4, color=WOOD)
        m.tube([(x, 0, .5), (x * .5, 1.2, 0)], [.06, .05], 4, color=WOOD)
        m.tube([(x, .05, -.6), (x, .05, .6)], [.06, .06], 4, color=DARK)
    m.tube([(0, .75, -.7), (0, 1.2, 0), (0, 2.1, 1.3)], [.08, .07, .03], 5, color=WOOD)
    block(m, (0, .45, -.7), .42, .42, .42, STONE)
    return m


def jembatan():
    """Panjang 1 satuan membujur z; diskalakan sepanjang sungai."""
    m = Mesh()
    z = np.linspace(-.5, .5, 9)
    y = .16 * np.cos(z * np.pi)
    for a, b, up in ((-.5, .5, True),):
        m.grid(np.stack([np.stack([np.full(9, s), y + .1, z], 1) for s in (a, b)]), color=(.62, .56, .48), flip=True)
    for s in (-.5, .5):
        lo, hi = np.stack([np.full(9, s), y - .02, z], 1), np.stack([np.full(9, s), y + .32, z], 1)
        m.grid(np.stack([lo, hi]), color=(.55, .50, .44), flip=s < 0)
        m.grid(np.stack([lo - [np.sign(s) * .1, 0, 0], hi - [np.sign(s) * .1, 0, 0]]), color=(.66, .60, .52), flip=s > 0)
    for q in (-.22, .22):
        block(m, (0, -.6, q), .9, .75, .09, (.50, .46, .41))
    return m


# ---------- kapal ----------
def hull(m, L, W, H, color, rake=.5, deck=WOOD, stern=.5):
    t = np.linspace(-1, 1, 11)
    w = W * np.clip(1 - np.abs(t) ** 2.6, .02, 1) * np.where(t < 0, 1, 1)
    w = np.where(t < -.7, np.maximum(w, W * .55), w)
    top = H * (1 + stern * np.clip(-t, 0, 1) ** 2 + rake * np.clip(t, 0, 1) ** 2.4)
    for s in (1, -1):
        rows = [np.stack([s * w * f, y0 + (top - y0) * g, t * L * (.86 + .14 * g)], 1) for f, g, y0 in ((.05, 0, -.25), (.72, .3, -.2), (.95, .65, 0), (1, 1, 0))]
        m.grid(np.array(rows), flip=s < 0, color=color)
        m.grid(np.array([rows[2] * [1.03, 1, 1], rows[2] * [1.03, 1, 1] + [0, .07, 0]]), flip=s < 0, color=tuple(c * .55 for c in color))
    y = top * .82
    m.grid(np.array([np.stack([-w * .95, y, t * L], 1), np.stack([w * .95, y, t * L], 1)]), flip=True, color=deck)
    m.add([[-w[0], top[0], -L], [w[0], top[0], -L], [0, -.2, -L * .86]], [[0, 1, 2]], np.zeros((3, 2)), color=color)
    return y


def kapal(kind):
    m = Mesh()
    if kind == 'jung':
        y = hull(m, 3.0, .85, .75, (.44, .27, .17), .5, stern=1.1)[5]
        block(m, (0, y + .1, -2.0), 1.1, .6, 1.2, (.66, .22, .14))
        eaves(m, (0, y + .7, -2.0), 1.5, 1.6, .3, (.34, .37, .39), .08)
        for z, h, w in ((-1.0, 2.9, 1.0), (.6, 3.4, 1.3), (2.1, 2.4, .8)):
            block(m, (0, y, z), .1, h, .1, DARK)
            a = np.linspace(0, 1, 7)
            rows = np.array([np.stack([np.full(4, .06 + .22 * np.sin(q * np.pi)), np.full(4, y + .5 + q * (h - .6)), z + np.array([-.35, .1, .6, 1.0]) * w * (1 - .35 * q)], 1) for q in a])
            for k in range(6):
                for f in (False, True):
                    m.grid(rows[k:k + 2], flip=f, team=.75 if k in (2, 3) else 0., color=(.80, .62, .42) if k % 2 else (.74, .55, .36))
            for k in range(7):
                m.tube([rows[k][0], rows[k][-1]], [.03, .03], 3, color=DARK)
    elif kind == 'jong':  # jong Jawa: lambung tinggi, layar tanja persegi miring
        y = hull(m, 3.2, .95, .85, (.38, .25, .16), .7, stern=.8)[5]
        block(m, (0, y + .05, -2.1), 1.2, .5, 1.1, WOOD)
        gable(m, (0, y + .52, -2.1), 1.5, 1.5, .5, THATCH, WOOD, .4, np.pi / 2)
        for z, h, w in ((-.8, 3.0, 1.5), (1.2, 2.7, 1.3)):
            for x in (-.22, .22):
                m.tube([(x, y, z), (0, y + h, z)], [.05, .04], 4, color=WOOD)
            R = rot('x', -.32)
            u, v = np.meshgrid(np.linspace(-1, 1, 6), np.linspace(-.5, .5, 5))
            P = np.stack([.3 + .3 * np.cos(u * 1.5) * np.cos(v * 2.5), v * 1.7, u * w], -1) @ R.T + [0, y + h * .62, z]
            for f in (False, True):
                m.grid(P, flip=f, color=np.array([(.84, .74, .55), (.80, .70, .50), (1, 1, 1), (.84, .74, .55), (.80, .70, .50)]), team=[0, 0, .8, 0, 0])
        for s in (1, -1):  # kemudi ganda
            m.tube([(s * .85, y + .4, -2.4), (s * .95, -.25, -2.7)], [.05, .1], 4, color=DARK)
    elif kind == 'karavel':  # karavel Portugis: layar persegi bersalib di depan, layar segitiga di belakang, haluan dan buritan bertingkat
        y = hull(m, 3.0, .92, .80, (.36, .23, .15), .8, stern=1.2)[5]
        block(m, (0, y + .1, -1.95), 1.15, .62, 1.3, (.52, .34, .20))
        block(m, (0, y + .72, -2.15), 1.0, .3, .8, (.60, .40, .24))
        block(m, (0, y + .1, 2.05), .8, .42, .7, (.52, .34, .20))
        m.tube([(0, y + .3, 2.3), (0, y + .95, 3.5)], [.06, .03], 4, color=DARK)
        for z, h, w in ((1.25, 2.7, 1.0), (-.1, 3.5, 1.3)):
            block(m, (0, y, z), .11, h, .11, DARK)
            block(m, (0, y + h * .56, z), .22, .14, .22, DARK)
            u, v = np.meshgrid(np.linspace(-1, 1, 5), np.linspace(0, 1, 5))
            P = np.stack([u * w * (.92 + .08 * v), y + h * (.24 + .66 * v), z + .12 + .34 * np.sin(v * np.pi) * np.cos(u * 1.1)], -1)
            for f in (False, True):
                m.grid(P, flip=f, color=(.93, .90, .82))
            for a, b in (((-.12, .12), (.16, .84)), ((-.42, .42), (.42, .60))):  # salib Ordo Kristus
                u, v = np.meshgrid(np.linspace(*a, 3), np.linspace(*b, 3))
                P = np.stack([u * w, y + h * (.24 + .66 * v), z + .15 + .34 * np.sin(v * np.pi) * np.cos(u * 1.1)], -1)
                m.grid(P, flip=False, color=(.72, .10, .10))
            block(m, (0, y + h * .90, z), w * 2.1, .07, .07, DARK)
        h, z = 2.2, -1.75
        m.tube([(0, y, z), (0, y + h, z)], [.05, .04], 5, color=DARK)
        a, b, c = np.array([0, y + 1.0, z + .9]), np.array([0, y + h + .7, z - .8]), np.array([0, y + 1.1, z - 1.0])
        for f in (False, True):
            m.grid(np.array([[a * (1 - q) + b * q, c * (1 - q) + b * q] for q in np.linspace(0, 1, 4)]), flip=f, color=(.93, .90, .82))
    else:  # dau: layar segitiga
        y = hull(m, 2.8, .75, .62, (.50, .34, .21), .9, stern=.6)[5]
        block(m, (0, y + .1, -1.9), .95, .4, .9, WOOD)
        for z, h, w in ((-.9, 2.3, 1.1), (.7, 3.0, 1.6)):
            m.tube([(0, y, z), (0, y + h, z + .25)], [.06, .04], 5, color=WOOD)
            a, b, c = np.array([0, y + .5, z + w * 1.05]), np.array([0, y + h + 1.0, z - w * .75]), np.array([0, y + .6, z - w * .9])
            m.tube([a, b], [.04, .03], 4, color=DARK)
            for f in (False, True):
                rows = np.array([[a * (1 - q) + b * q, (a * (1 - q) + b * q) * .5 + (c * (1 - q) + b * q) * .5 + [.32 * (1 - q), 0, 0], c * (1 - q) + b * q] for q in np.linspace(0, 1, 6)])
                m.grid(rows, flip=f, color=np.array([(.90, .86, .76)] * 6), team=[0, .8, .8, 0, 0, 0])
    block(m, (0, .9, -2.6), .05, 1.9, .05, DARK)
    flag(m, (0, 2.3, -2.6), .8, .45, np.pi / 2)
    return m


# ---------- pohon ----------
def pohon(kind, far):
    m, rng = Mesh(), np.random.default_rng(3 + kind)
    if kind == 0:  # tajuk lebar
        if not far:
            m.tube([(0, 0, 0), (.02, .5, 0)], [.07, .045], 4, color=(.34, .25, .18))
        for k in range(1 if far else 3):
            r = .46 if far else (.40, .30, .27)[k]
            at = (0, .78, 0) if far else [(0, .80, 0), (.25, .60, .10), (-.22, .64, -.12)][k]
            m.lathe([(0, -r * .7), (r * .9, -r * .25), (r, r * .15), (r * .6, r * .65), (0, r * .85)] if not far else [(0, -r * .8), (r, 0), (0, r)], 6 if not far else 5, at, 'chest', 0, R=rot('y', k), color=np.array([(.46, .46, .46), (.62, .62, .62), (.86, .86, .86), (1, 1, 1), (1, 1, 1)]) if not far else np.array([(.5, .5, .5), (.8, .8, .8), (1, 1, 1)]), team=1.)
    elif kind == 1:  # palem
        m.tube([(0, 0, 0), (.06, .5, 0), (.16, 1.0, 0)], [.045, .035, .03], 3 if far else 4, color=(.46, .38, .28))
        for k in range(4 if far else 7):
            a = k * 2 * np.pi / (4 if far else 7)
            d = np.array([np.sin(a), 0, np.cos(a)])
            s = np.array([d[2], 0, -d[0]]) * .09
            c = np.array([.16, 1.0, 0])
            P = np.array([[c - s * .3, c + s * .3], [c + d * .28 + [0, .12, 0] - s, c + d * .28 + [0, .12, 0] + s], [c + d * .55 - [0, .10, 0] - s * .4, c + d * .55 - [0, .10, 0] + s * .4]])
            m.grid(P, color=np.array([(.7, .7, .7), (1, 1, 1), (.85, .85, .85)]), team=1.)
            m.grid(P, flip=True, color=(.55, .55, .55), team=1.)
    elif kind == 2:  # cemara
        if not far:
            m.tube([(0, 0, 0), (0, .3, 0)], [.05, .05], 4, color=(.30, .22, .16))
        for r, y, h in ([(.34, .12, 1.15)] if far else [(.36, .18, .52), (.28, .48, .48), (.19, .78, .5)]):
            m.lathe([(r, 0), (0, h)], 5 if far else 6, (0, y, 0), 'chest', 0, color=np.array([(.55, .55, .55), (1, 1, 1)]), team=1.)
    else:  # bambu
        for k in range(3 if far else 6):
            a, r = k * 2.4, .05 + .05 * k
            b = np.array([np.sin(a) * r, 0, np.cos(a) * r])
            t = b * 3.4 + [0, 1.0 + .1 * (k % 3), 0]
            if not far:
                m.tube([b, b * 1.6 + [0, .7, 0], t], [.022, .018, .01], 3, color=(.60, .66, .34))
            m.lathe([(0, -.34), (.17, -.05), (0, .30)], 4, t - [0, .12, 0], 'chest', 0, R=rot('y', a), color=np.array([(.6, .6, .6), (.95, .95, .95), (1, 1, 1)]), team=1.)
    return m


def pieces():
    """Semua potongan: nama -> Mesh."""
    out = {}
    for s in STYLE:
        out |= {f'rumah_{s}': rumah(s, False), f'rumah2_{s}': rumah(s, True), f'istana_{s}': istana(s), f'dinding_{s}': dinding(s), f'menara_{s}': menara(s), f'gerbang_{s}': gerbang(s)}
    for k in ('hindubuddha', 'islam', 'masjid_nusantara', 'theravada', 'mahayana', 'shinto', 'stepa', 'kristen'):
        out[f'suci_{k}'] = suci(k)
    for f in (sawah, pelabuhan, tambang, dagang, puing, tenda, pagar, menara_kepung, pelontar, jembatan):
        out[f.__name__] = f()
    for k in ('jung', 'jong', 'dau', 'karavel'):
        out[f'kapal_{k}'] = kapal(k)
    for k in range(4):
        out |= {f'pohon_{k}': pohon(k, False), f'pohon_{k}_jauh': pohon(k, True)}
    return out
