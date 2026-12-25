"""Perlengkapan modular delapan budaya: 26 badan berzirah, penutup kepala, perisai, senjata, kuda, gajah, dan meriam.

Tiap potongan dibuat untuk tiga tingkat detail dan disatukan per unit oleh game/src/render3d/kit.js menurut game/src/data/look3d.js.
Bhayangkara dan samurai tetap dari armor_gen.py; badan lain disusun `body()` dari tabel BODY di bawah.
"""
import numpy as np

import armor_gen as ag
import hias_gen as hias
import poses
import rig
from armor_gen import AX, DARK, GOLDC, IRONC, LEATHERC, STEEL, WOODC, X, Z, by, dome, fist, foot, hang, legs_skin, limb, neck, rings, rope, skin, tassel, two
from meshkit import Mesh, rot, smooth
from textures import BATIK, CLOTH, FUR, GOLD, HAIR, HIDE, IRON, LAMELLAR, LEATHER, MAIL, PLAIN, SHELL, SILK, STUD, WOOD

E = rig.EYE
WHITE, CREAM, RED, BRASS = (.92, .90, .84), (.84, .78, .64), (.62, .12, .09), (.74, .52, .24)
Y = np.array([0, 1., 0])
hipchest = lambda y: two('hips', 'chest', smooth((y - 1.0) / .14))

# ---------- badan ----------
# baju: bahan torso (None = dada terbuka). lengan: 0 terbuka, 1 pendek, 2 panjang. hem: tinggi ujung baju atau kain. kaki: polos, celana, longgar.
# zirah: bahan pelat badan. bahu: panel di bahu. rok: tinggi ujung rok zirah. alas: polos, sepatu, bot. t = bobot warna faksi.
BODY = {
    'nusantara_1': dict(baju=None, lengan=0, hem=.60, kain=(CLOTH, (.70, .57, .40), .06), lis=True, sabuk=1., kaki='polos', alas='polos'),
    'nusantara_2': dict(baju=None, lengan=0, hem=.60, kain=(CLOTH, (.86, .74, .54), .05), lis=True, sabuk=1., kaki='polos', alas='polos', zirah=(SHELL, (1, .96, .90), 0), penuh=True, keris=True),
    'dayak': dict(baju=None, lengan=0, hem=.72, kain=(CLOTH, (.30, .16, .11), .15), sabuk=1., kaki='polos', alas='polos', zirah=(FUR, (.36, .25, .16), 0), kelat=True, sampur=True),
    'pesisir': dict(baju=(CLOTH, (.92, .88, .80), .55), lengan=1, hem=.66, kain=(BATIK, (.92, .74, .56), .30), sabuk=1., kaki='celana', celana=(CLOTH, (.30, .22, .18), 0), alas='polos', keris=True),
    'tenggara_1': dict(baju=(CLOTH, (.92, .88, .82), .45), lengan=0, hem=.84, sabuk=1., kaki='chong', alas='polos', celana=(CLOTH, (.48, .34, .24), .10)),
    'tenggara_2': dict(baju=(CLOTH, (1, .96, .92), .85), lengan=1, hem=.60, kain=(SILK, (.70, .54, .32), .20), sabuk=1., kaki='polos', alas='polos', zirah=(LEATHER, (.42, .24, .13), 0), kelat=True),
    'tenggara_3': dict(baju=(SILK, (1, .96, .90), .85), lengan=1, hem=.56, kain=(SILK, (.78, .58, .30), .25), sabuk=1., kaki='polos', alas='polos', zirah=(LAMELLAR, (.86, .64, .34), 0), bahu=(GOLD, GOLDC, 0), rok=.76, kelat=True),
    'tiongkok_1': dict(balut=True, baju=(CLOTH, (1, .95, .90), .80), lengan=2, hem=.62, silang=True, sabuk=0., kaki='celana', celana=(CLOTH, (.34, .33, .36), 0), alas='sepatu'),
    'tiongkok_2': dict(baju=(CLOTH, (.80, .76, .70), .45), lengan=2, hem=.52, sabuk=0., kaki='celana', celana=(CLOTH, (.32, .30, .32), 0), alas='bot', zirah=(STUD, (1, .95, .90), .85), bahu=(STUD, (1, .95, .90), .85), rok=.62, kembang=.066, pelat_lengan=.72),
    'tiongkok_3': dict(baju=(SILK, (.92, .80, .62), .55), lengan=2, hem=.44, sabuk=0., kaki='celana', celana=(CLOTH, (.26, .24, .27), 0), alas='bot', zirah=(LAMELLAR, (1.0, .96, .92), .25), bahu=(LAMELLAR, (1.0, .96, .92), .25), rok=.52, bilah='kaki', kembang=.060, pelat_lengan=.76),
    'korea_1': dict(baju=(CLOTH, WHITE, .0), lengan=2, hem=.72, silang=True, sabuk=1., kaki='longgar', celana=(CLOTH, WHITE, 0), alas='sepatu', rompi=.9, balut=True),
    'korea_2': dict(baju=(CLOTH, (.90, .88, .84), .10), lengan=2, hem=.46, sabuk=1., kaki='longgar', celana=(CLOTH, WHITE, 0), alas='sepatu', rompi=.95, balut=True),
    'korea_3': dict(baju=(CLOTH, (.60, .56, .56), .5), lengan=2, hem=.40, sabuk=0., kaki='longgar', celana=(CLOTH, WHITE, 0), alas='bot', zirah=(STUD, (.98, .94, .92), .9), bahu=(GOLD, BRASS, 0), rok=.42, bulu=True, kembang=.060),
    'jepang_1': dict(baju=(CLOTH, (.30, .44, .62), .22), lengan=1, hem=.67, silang=True, sabuk=0., tali=(.78, .66, .46), kaki='polos', kyahan=True, alas='sandal', zirah=(LAMELLAR, (.56, .62, .80), .45), rok=.74, pedang=True),
    'biksu': dict(baju=(CLOTH, (.92, .88, .80), .0), lengan=2, hem=.42, silang=True, sabuk=.9, kaki='longgar', celana=(CLOTH, WHITE, 0), alas='waraji', zirah=(LAMELLAR, (1, 1, 1), .8), lebar=True),
    'biksu_tibet': dict(baju=(CLOTH, (.52, .14, .10), .10), lengan=1, hem=.30, silang=True, sabuk=.9, kaki='celana', celana=(CLOTH, (.40, .12, .10), 0), alas='bot', selempang=(CLOTH, (.72, .42, .12), .15)),
    'india_1': dict(baju=None, lengan=0, hem=.50, kain=(CLOTH, WHITE, .0), sabuk=1., kaki='polos', alas='polos', selempang=(CLOTH, (1, .96, .9), .85)),
    'india_2': dict(baju=(CLOTH, (.98, .94, .86), .45), lengan=2, hem=.50, silang=True, sabuk=1., kaki='celana', celana=(CLOTH, WHITE, 0), alas='lancip', selempang=(LEATHER, LEATHERC, 0)),
    'india_3': dict(baju=(SILK, (1, .94, .84), .70), lengan=2, hem=.44, sabuk=1., kaki='celana', celana=(CLOTH, WHITE, 0), alas='lancip', zirah=(MAIL, (.80, .78, .74), 0), rok=.62, bilah=True, kembang=.066),
    'persia_1': dict(baju=(CLOTH, (.80, .74, .62), .45), lengan=2, hem=.46, silang=True, sabuk=1., kaki='celana', celana=(CLOTH, (.36, .28, .22), 0), alas='bot'),
    'persia_2': dict(baju=(CLOTH, (.92, .90, .84), .70), lengan=2, hem=.42, sabuk=1., kaki='celana', celana=(CLOTH, (.34, .26, .22), 0), alas='bot', zirah=(MAIL, (.62, .63, .66), 0), rok=.60, kembang=.066),
    'persia_3': dict(baju=(SILK, (.95, .90, .80), .70), lengan=2, hem=.40, sabuk=1., kaki='celana', celana=(CLOTH, (.30, .22, .20), 0), alas='bot', zirah=(MAIL, (.70, .71, .74), 0), bahu=(IRON, STEEL, 0), rok=.52, bilah=True, kembang=.062),
    'portugal_1': dict(baju=(CLOTH, (.88, .84, .74), .0), lengan=2, hem=.80, sabuk=0., kaki='celana', celana=(CLOTH, (.46, .40, .34), 0), alas='sepatu', rompi=.85),
    'portugal_2': dict(baju=(CLOTH, (.96, .88, .78), .75), lengan=2, hem=.80, sabuk=0., kaki='celana', celana=(CLOTH, (.30, .27, .30), 0), alas='sepatu', zirah=(IRON, (.62, .63, .66), 0)),
    'portugal_3': dict(baju=(SILK, (.96, .86, .76), .75), lengan=2, hem=.78, sabuk=0., kaki='celana', celana=(CLOTH, (.62, .16, .13), 0), alas='bot', zirah=(IRON, STEEL, 0), bahu=(IRON, STEEL, 0), rok=.76, bilah=True),
    'stepa_1': dict(baju=(CLOTH, (.92, .82, .68), .60), lengan=2, hem=.40, silang=True, sabuk=0., kaki='celana', celana=(CLOTH, (.38, .28, .20), 0), alas='bot', bulu=True),
    'stepa_2': dict(baju=(CLOTH, (.86, .76, .62), .60), lengan=2, hem=.42, silang=True, sabuk=0., kaki='celana', celana=(LEATHER, (.36, .24, .16), 0), alas='bot', zirah=(LAMELLAR, (.86, .56, .36), .12), rok=.66, bulu=True, kembang=.070),
    'stepa_3': dict(baju=(CLOTH, (.80, .68, .54), .55), lengan=2, hem=.40, sabuk=0., kaki='celana', celana=(LEATHER, (.34, .22, .15), 0), alas='bot', zirah=(LAMELLAR, (.96, .94, .96), .22), bahu=(LAMELLAR, (.96, .94, .96), .22), rok=.50, bilah=True, kembang=.062),
}

TORSO = [(.98, .142, .110), (1.06, .139, .108), (1.14, .144, .110), (1.22, .156, .117, .002), (1.31, .174, .124, .004), (1.375, .188, .114, .001), (1.425, .184, .084, -.004), (1.455, .128, .078, -.010), (1.485, .068, .065, -.012)]
SLEEVE = [(-.12, .034, .044), (-.02, .060, .066), (.20, .063, .067), (.60, .056, .060), (.95, .050, .054), (1.10, .051, .054), (1.45, .046, .048), (1.80, .039, .042), (1.97, .036, .040)]


def kw_of(mat, n=None):
    layer, color, team = mat
    return dict(layer=layer, color=color, team=team)


def skirt(m, lod, mat, top, hem, r0, flare, seg, fold=.045, waves=9, rows=6):
    """Kain atau ujung baju dari pinggang ke bawah, berlipat, mengikuti paha."""
    u = np.linspace(0, 1, by(lod, rows, 3, 2))
    rows = [(top + (hem - top) * k, r0[0] + flare * k ** .8, r0[1] + (flare + .012) * k ** .8) for k in u][::-1]
    n = by(lod, 20, 9, 5)
    p = rings(m, rows, n, hang(top, min(hem, .55), .85 if hem < .7 else .6), uv_scale=(5, 2.4) if mat[0] == BATIK else (8, 5), ao=by(lod, np.linspace(.82, .92, len(rows)), .92, .92), **kw_of(mat))
    if lod == 0:
        q = p['pos']
        a, d = np.arctan2(q[:, 0], q[:, 2]), smooth((top - q[:, 1]) / .4)
        q[:, [0, 2]] *= (1 + fold * d * np.sin(a * waves))[:, None]
    return p


def shoe(m, k, lod, kind):
    if kind == 'polos':
        return foot(m, k, lod, True)
    if kind in ('waraji', 'sandal'):  # sandal jerami, dengan atau tanpa tabi
        return foot(m, k, lod, kind == 'sandal', True)
    if lod == 2:
        return
    s = 1 if k == 'L' else -1
    x, b = rig.J[f'foot_{k}'][0], f'foot_{k}'
    rows = [(-.072, .026, .034, .036), (-.045, .038, .048, .046), (.000, .038, .055, .058), (.055, .043, .041, .041), (.110, .047, .029, .029), (.158, .038, .021, .022), (.186, .016, .012, .018)]
    if kind == 'lancip':  # ujung melengkung ke atas
        rows[-2:] = [(.160, .032, .020, .026), (.200, .012, .012, .046)]
    rows = rows if lod == 0 else [rows[i] for i in (1, 3, 5)]
    color = {'bot': (.26, .17, .12), 'sepatu': (.17, .16, .18), 'lancip': (.52, .24, .13)}[kind]
    m.tube([(x + s * .010 * max(z, 0) / .15, y, z) for z, _, _, y in rows], [r[1:3] for r in rows], by(lod, 8, 4), axes=(X, Y), bones=b, cap=(lod == 0, lod == 0), layer=LEATHER, color=color)
    if lod == 0:
        m.box((x, .006, .055), (.086, .012, .250), b, LEATHER, color=(.55, .46, .34) if kind != 'lancip' else (.30, .18, .10))
    if kind == 'bot':
        prof = [(1.10, .062, .070), (1.16, .060, .069), (1.35, .058, .070), (1.65, .046, .054), (1.92, .040, .048), (2.02, .038, .046)]
        limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (0, 2, 5)]), by(lod, 10, 5), layer=LEATHER, color=color, uv_scale=(2, 3))


def panel(m, lod, k, mat, y0=1.458, drop=.26, width=.112, out=.074, layers=5):
    """Panel bahu melengkung, digantung di tulang sode."""
    s, x0 = 1 if k == 'L' else -1, abs(rig.J[f'arm_{k}'][0])
    c = np.linspace(-1, 1, by(lod, 7, 3, 2))
    rows = [np.stack([np.full(c.size, s * (x0 + out + .040 * u - .016 * u * u)) - s * .040 * c ** 2 - s * .046 * (1 - u) ** 4, y0 + .010 * (1 - u) ** 3 - drop * u - .022 * c ** 2 * (1 - u), width * c - .005], 1) for u in np.linspace(0, 1, by(lod, 6, 2, 2))]
    m.grid(rows, (3, layers), flip=s > 0, bones=f'sode_{k}', **kw_of(mat))
    if lod == 0:
        m.grid(np.array(rows)[[0, 2, 5]][:, ::2] - [s * .010, 0, 0], (3, layers), flip=s < 0, layer=LEATHER, color=LEATHERC, bones=f'sode_{k}')
        rope(m, rows[-1], .006, f'sode_{k}', 3, layer=CLOTH, color=(.66, .16, .11))


def disc(m, lod, c, r, bone='chest', back=False, color=STEEL, layer=IRON):
    """Pelat cermin bundar di dada atau punggung."""
    prof = [(r, 0), (r * .92, .008), (r * .80, .006), (r * .76, .012), (r * .3, .018), (0, .019)]
    m.lathe(prof if lod == 0 else [prof[0], prof[5]], by(lod, 18, 6), c, bone, layer, R=rot('x', -np.pi / 2 if back else np.pi / 2), color=color)


def body(name, lod):
    S = BODY[name]
    m, seg = Mesh(), by(lod, 16, 8, 5)
    neck(m, lod, by(lod, 14, 6, 4))
    rows = by(lod, TORSO, [TORSO[i] for i in (0, 3, 5, 8)], [TORSO[i] for i in (0, 5, 8)])
    ao = by(lod, [.6, .75, .85, .92, 1, 1, .95, .82, .62], .95, .95)
    # torso
    if S['baju']:
        if lod == 0 and S.get('zirah') and name in hias.HIAS:  # yang tertutup zirah tidak dibuat
            rows, ao = rows[4:], ao[4:]
        rings(m, rows, seg, [hipchest(r[0]) for r in rows], ao=ao, uv_scale=(6, 4), **kw_of(S['baju']))
        if S.get('silang') and lod == 0 and name in hias.HIAS:
            if name not in ('stepa_1', 'tiongkok_1', 'korea_1'):  # ketiganya punya belahan sendiri
                hias.kerah_silang(m, S)
        elif S.get('silang') and lod == 0:  # kerah menyilang
            for s in (1, -1):
                path = [(s * .064, 1.492, -.040), (s * .070, 1.478, .016), (s * .046, 1.425, .092), (-s * .012, 1.300, .131), (-s * .075, 1.140, .110)]
                if S.get('zirah'):  # selebihnya tertutup zirah
                    path[3:] = [(s * .030, 1.392, .098)]
                m.tube(path, [(.006, .017)] * len(path), 6, bones='chest', layer=S['baju'][0], color=(.95, .92, .86) if s > 0 else (.30, .24, .22))
        elif lod == 0 and not name.startswith('tenggara'):
            rings(m, [(1.462, .100, .078, -.011), (1.488, .076, .071, -.011), (1.506, .066, .064, -.009)], 14, 'chest', layer=CLOTH, color=(.34, .24, .16) if not name.startswith('korea') else WHITE)
    else:
        n0 = len(m.parts)
        p = rings(m, [(r[0], r[1] * .97, r[2] * .96, *r[3:]) for r in rows], seg, [hipchest(r[0]) for r in rows], ao=ao)
        if lod == 0:
            q, f = p['pos'], smooth(p['pos'][:, 2] / .06)
            q[:, 2] += f * (.012 * np.exp(-((np.abs(q[:, 0]) - .075) / .05) ** 2 - ((q[:, 1] - 1.325) / .045) ** 2) - .006 * np.exp(-(q[:, 0] / .012) ** 2) * (q[:, 1] > 1.05))
        skin(m, n0)
    # lengan
    for k in 'LR':
        n0 = len(m.parts)
        bare = [(-.12, .030, .040), (-.03, .054, .060), (.14, .058, .062), (.40, .048, .050), (.72, .042, .045), (.95, .038, .041), (1.08, .040, .043), (1.30, .041, .042), (1.65, .031, .033), (1.98, .025, .029)]
        if S['lengan'] < 2:
            limb(m, k, ('arm', 'fore', 'hand'), by(lod, bare if not S['lengan'] else bare[3:], [bare[i] for i in ((0, 2, 5, 7, 9) if not S['lengan'] else (3, 5, 7, 9))], [bare[i] for i in (1, 9)]), by(lod, 10, 6, 3))
            skin(m, n0)
        if lod < 2:
            fist(m, k, lod)
        if S['lengan']:
            wide = S.get('lebar')
            prof = SLEEVE if S['lengan'] == 2 else [SLEEVE[0], SLEEVE[1], SLEEVE[2], (.62, .066, .070), (.70, .066, .070)]
            if wide:
                prof = [(t, a * (1 + .55 * max(t - .6, 0)), b * (1 + .9 * max(t - .6, 0))) for t, a, b in prof[:-1]]
            if lod == 0 and S.get('pelat_lengan'):  # selebihnya di dalam gelang pelat
                prof = [q for q in prof if q[0] < S['pelat_lengan']] + [(S['pelat_lengan'] + .06, .040, .044)]
            sleeve = kw_of(S['baju'])
            limb(m, k, ('arm', 'fore', 'hand'), by(lod, prof, [prof[min(i, len(prof) - 1)] for i in ((0, 2, 4, 6, len(prof) - 1) if S['lengan'] == 2 else (0, 2, 4))], [prof[1], prof[-1]]), by(lod, 10, 6, 3), uv_scale=(3, 5), ao=by(lod, .95, .95, .95), **sleeve)
        if S.get('kelat') and lod < 2:
            limb(m, k, ('arm', 'fore', 'hand'), [(.42, .053, .055), (.50, .058, .060), (.58, .052, .054)], by(lod, 10, 6), layer=GOLD, color=GOLDC, uv_scale=(4, .5))
        if S.get('bilah') and S['bilah'] != 'kaki' and lod < 2:  # pelindung lengan bawah
            prof = [(1.16, .056, .060), (1.22, .058, .062), (1.55, .049, .052), (1.86, .042, .045), (1.92, .038, .041)]
            limb(m, k, ('arm', 'fore', 'hand'), by(lod, prof, [prof[1], prof[4]]), by(lod, 10, 5), layer=IRON, color=(.52, .52, .55) if name != 'jepang_1' else (.18, .17, .18), uv_scale=(2, 2))
        if S.get('bahu') and (lod < 2 or S['bahu'][0] != GOLD):
            gold = S['bahu'][0] in (GOLD, IRON)
            panel(m, lod, k, S['bahu'], drop=.13 if gold else .25, width=.085 if gold else .108, out=.070)
        # kaki
        style = S['kaki']
        if style == 'polos':
            pass
        elif style == 'chong':  # kain panjang yang dibelit di antara kaki menjadi celana longgar sampai lutut
            prof = [(.05, .094, .102), (.35, .108, .114), (.70, .106, .112), (.95, .092, .098), (1.06, .078, .084), (1.10, .058, .064)]
            p = limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 3, 5)], [prof[1], prof[4]]), by(lod, 14, 6, 3), uv_scale=(4, 4), ao=by(lod, [.55, .75, .9, .95, .9, .7], .88, .88), **kw_of(S['celana']))
            if lod == 0:  # lipatan yang ditarik ke belakang
                q, c = p['pos'], rig.J[f'leg_{k}']
                a = np.arctan2(q[:, 0] - c[0], q[:, 2] - c[2])
                q[:, [0, 2]] += (q[:, [0, 2]] - c[[0, 2]]) * (.055 * np.sin(a * 7 + q[:, 1] * 9))[:, None]
        elif style == 'celana':
            prof = [(.05, .086, .094), (.40, .088, .094), (.75, .076, .082), (.98, .068, .074), (1.20, .062, .068), (1.55, .056, .062), (1.90, .046, .054)]
            if S.get('balut'):  # betisnya dililit
                prof[4:] = [(1.12, .070, .076), (1.20, .052, .058), (1.90, .036, .042)]
            if S['alas'] == 'bot':  # ujungnya masuk ke pucuk bot
                prof[3:] = [(.98, .074, .080), (1.08, .080, .086), (1.13, .074, .082), (1.17, .052, .060)]
            p = limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 3, 6)], [prof[1], prof[6]]), by(lod, 10, 6, 3), uv_scale=(4, 6), ao=by(lod, [.5, .7, .88, .95, .95, .9, .8], .85, .85), **kw_of(S['celana']))
        else:
            prof = [(.05, .092, .100), (.40, .104, .110), (.80, .106, .112), (1.15, .100, .106), (1.55, .092, .098), (1.78, .076, .082), (1.88, .046, .054)]
            if S.get('balut'):
                prof[3:] = [(1.05, .106, .112), (1.28, .100, .106), (1.42, .082, .088), (1.48, .050, .056)]
            p = limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 3, 6)], [prof[1], prof[5]]), by(lod, 12, 6, 3), uv_scale=(4, 6), ao=by(lod, [.5, .7, .88, .95, .95, .9, .75], .85, .85), **kw_of(S['celana']))
        if style != 'polos':  # celana di balik rok ditekan ke dalam, supaya pinggulnya tidak menembus kain
            q, dalam = p['pos'], dict(S, rok=None, zirah=None, rompi=None)
            for v in (q[i] for i in np.flatnonzero(q[:, 1] > S['hem'] + .01)):
                rx, rz, _ = hias.luar(dalam, min(v[1], .99), -.020 - .030 * float(smooth((v[1] - S['hem']) / .12)))
                v[[0, 2]] /= max(1., np.hypot(v[0] / rx, v[2] / rz))
        shoe(m, k, lod, S['alas'])
    if S['kaki'] in ('polos', 'chong') or S['alas'] == 'polos' and lod < 2:  # yang bercelana panjang hanya mata kakinya
        legs_skin(m, lod, by(lod, 10, 6, 3), {'polos': .5, 'chong': .95}.get(S['kaki'], 1.7))
    if S.get('kyahan') and lod < 2:  # pembalut betis dari kain hitam
        for k in 'LR':
            prof = [(1.12, .052, .060), (1.16, .057, .067), (1.35, .055, .068), (1.65, .045, .053), (1.90, .038, .045), (1.94, .035, .041)]
            limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[i] for i in (1, 2, 4)]), by(lod, 10, 5), layer=CLOTH, color=(.13, .13, .15), uv_scale=(3, 6))
            if lod == 0:
                limb(m, k, ('leg', 'shin', 'foot'), [(1.175, .058, .068), (1.19, .061, .071), (1.205, .058, .068)], 10, layer=CLOTH, color=(.62, .54, .40))
    # rompi warna faksi di atas baju (Joseon)
    if S.get('rompi'):
        r = [(q[0], q[1] + .010, q[2] + .012, *q[3:]) for q in TORSO[:7]]
        rings(m, by(lod, r, [r[0], r[3], r[6]], [r[0], r[6]]), seg, [hipchest(q[0]) for q in by(lod, r, [r[0], r[3], r[6]], [r[0], r[6]])], layer=CLOTH, color=(1, .97, .94), team=S['rompi'], uv_scale=(6, 4))
        skirt(m, lod, (CLOTH, (1, .97, .94), S['rompi']), 1.01, S['hem'] - .02, (.154, .124), .090, seg)
    # kain bawah atau ujung baju
    elif S.get('kain'):
        p = skirt(m, lod, S['kain'], 1.03, S['hem'], (.146, .114), .062, seg)
        if S.get('lis') and lod == 0:  # garis cokelat di dekat ujung kain
            n = 21
            low, up = p['pos'][:n], p['pos'][n:2 * n]
            for u in (.10, .30, .42):
                rope(m, (low * (1 - u) + up * u) * [1.004, 1, 1.004], .0045 if u > .1 else .007, hang(1.03, .55, .85), 3, layer=CLOTH, color=(.32, .18, .11))
    else:
        skirt(m, lod, S['baju'], 1.00, S['hem'], (.146, .114), S.get('kembang', .11 if S.get('lebar') else .060 if S.get('kyahan') else .085), seg, rows=4 if S.get('rok') and name in hias.HIAS else 6)
    if S.get('kain') and lod < 2:  # wiron atau ujung sampur di depan
        n, u = by(lod, 6, 3), np.linspace(0, 1, by(lod, 6, 3))[:, None]
        c = np.linspace(-1, 1, by(lod, 5, 2))[None, :]
        for x, w, l in ((0, .058, 1.03 - S['hem'] + .04),) + (((.105, .038, .30), (-.105, .038, .30)) if S.get('sampur') and lod == 0 else ()):
            pts = np.stack([x + w * c * (.75 + .35 * u), np.broadcast_to(1.03 - l * u, (n, c.size)), .140 + .070 * u ** .8 + .006 * np.sin(c * 5 + u * 3) * (lod == 0)], -1)
            m.grid(pts, (1, 3), layer=CLOTH, team=.95, color=(1, .97, .92), bones=hang(1.03, .5, .85))
    # zirah badan
    if S.get('zirah'):
        fat = .016 if S['zirah'][0] != IRON else .024
        r = [(1.005, .152 + fat, .122 + fat), (1.06, .146 + fat, .116 + fat), (1.14, .150 + fat, .117 + fat), (1.24, .163 + fat, .124 + fat, .002), (1.33, .176 + fat, .128 + fat, .003), (1.385, .170 + fat * .6, .114 + fat * .6), (1.415, .150, .098, -.004)]
        full = S.get('penuh') or S['zirah'][0] == STUD  # rompi atau mantel utuh sampai pangkal leher
        if full:
            r = r[:5] + [(1.395, .176 + fat * .6, .114 + fat * .6), (1.440, .150, .098, -.007), (1.468, .104, .088, -.010)]
        susun = lod == 0 and S['zirah'][0] == LAMELLAR and name in hias.HIAS  # lajur pelat yang benar-benar menonjol
        lajur = hias.bertingkat(r, 7) if susun else r
        rows = by(lod, lajur, [(q[0], q[1] * 1.05, q[2] * 1.05, *q[3:]) for q in (r[0], r[4], r[-2])] + [r[-1]] if full else [r[0], r[3], r[6]], [r[0], r[5]])  # LOD1: lingkar dada terlebar ikut, supaya kulit tidak tembus
        rings(m, rows, by(lod, 16 if susun else 20, 9, 5), [hipchest(q[0]) for q in rows], uv_scale=(9, 4), ao=by(lod, [.80, 1.] * 7 if susun else [.72, .82, .95, 1, 1, 1] + [.92, .85][-(len(r) - 6):], .95, .95), **kw_of(S['zirah']))
        if lod == 0:
            for q in (r[0], r[-1]) if name not in hias.HIAS else (r[-1],):
                rope(m, [((q[1] + .003) * np.sin(t), q[0], (q[2] + .003) * np.cos(t) + (q[3] if len(q) > 3 else 0)) for t in np.linspace(0, 2 * np.pi, 16)], .0062, 'chest' if q[0] > 1.2 else 'hips', layer=LEATHER, color=(.22, .13, .09))
        if S.get('penuh') and lod == 0:  # belahan depan berlis kulit dengan simpul pengikat
            front = lambda y: np.interp(y, [q[0] for q in r], [q[2] + (q[3] if len(q) > 3 else 0) for q in r]) + .004
            m.tube([(0, y, front(y)) for y in (1.01, 1.12, 1.24, 1.33, 1.395, 1.445)], [(.013, .004)] * 6, 6, bones='chest', layer=LEATHER, color=(.30, .17, .10))
            for y in (1.10, 1.20, 1.30, 1.39):
                for s in (1, -1):
                    m.tube([(0, y, front(y) + .006), (s * .022, y + .008, front(y) + .008), (s * .040, y - .010, front(y) + .003)], [(.005, .005), (.006, .006), (.003, .003)], 5, bones='chest', layer=LEATHER, color=(.42, .20, .12))
        if lod < 2 and not full:
            for s in (1, -1):  # tali bahu
                m.tube([(s * .090, 1.375, .124), (s * .100, 1.452, .056), (s * .104, 1.464, -.012), (s * .098, 1.445, -.070), (s * .090, 1.372, -.118)][:: by(lod, 1, 2)], [(.024, .008)] * by(lod, 5, 3), by(lod, 6, 4), bones='chest', layer=LEATHER, color=(.28, .16, .10))
        if S.get('rok') and S['rok'] > .7 and lod == 0:  # rok zirah berpanel
            for i in range(7):
                a, o = (i + np.linspace(-.03, 1.03, 4)) * 2 * np.pi / 7 + np.pi / 7, .004 * np.linspace(1, -1, 4)  # saling menindih sedikit
                pts = [np.stack([(rx + o) * np.sin(a), np.full(4, y), (rz + o) * np.cos(a)], 1) for y, rx, rz in ((1.01, .158, .128), (.92, .182, .154), (.83, .205, .180), (S['rok'], .222, .198))]
                m.grid(pts, (1.6, 4), bones=hang(1.0, .7, .55), ao=[.7, .9, 1, .95], **kw_of(S['zirah']))
        elif S.get('rok'):  # rok panjang terbelah untuk menunggang kuda
            for i in range(by(lod, 4, 2, 2)):
                n = by(lod, 4, 2, 2)
                a = (i + np.linspace(.03, .97, by(lod, 5 if susun else 7, 4, 3))) * 2 * np.pi / n + (0 if lod else 0)
                rr = [(1.01, .160, .130), (.90, .186, .158), (.76, .208, .184), (S['rok'], .226, .206)]
                rr = [q[:3] for q in hias.bertingkat(rr, 6)[::-1]] if susun else rr
                pts = [np.stack([rx * np.sin(a), np.full(a.size, y), rz * np.cos(a)], 1) for y, rx, rz in by(lod, rr, (rr[0], rr[-1]), (rr[0], rr[-1]))]
                m.grid(pts, (2.6, 5), bones=hang(1.0, .6, .8), ao=.95, **kw_of(S['zirah']))
                if lod == 0 and name not in ('tiongkok_2', 'tiongkok_3', 'korea_3', 'stepa_3'):  # yang ini punya lis sendiri
                    rope(m, pts[-1], .006, hang(1.0, .6, .8), 3, layer=CLOTH, color=(.66, .20, .12))
        if S.get('cermin') and lod < 2:
            disc(m, lod, (0, 1.285, .134 + fat), .082)
            disc(m, lod, (0, 1.285, -.124 - fat), .082, back=True)
        if S.get('bilah') and lod < 2 and S['alas'] != 'polos':
            for k in 'LR':  # pelindung tulang kering
                prof = [(1.08, .070, .078), (1.14, .066, .076), (1.40, .062, .074), (1.84, .047, .055)]
                limb(m, k, ('leg', 'shin', 'foot'), by(lod, prof, [prof[0], prof[3]]), by(lod, 10, 5), layer=IRON, color=(.50, .50, .53) if name != 'jepang_1' else (.17, .16, .17), uv_scale=(2, 3))
    if S.get('bulu') and lod < 2:  # kerah atau tepi bulu
        rings(m, [(1.440, .150, .094, -.010), (1.470, .128, .098, -.012), (1.505, .088, .080, -.012)][:: by(lod, 1, 2)], by(lod, 16, 7), 'chest', layer=FUR, color=(.46, .32, .20), uv_scale=(6, 1))
        if lod == 0:
            for k in 'LR':
                limb(m, k, ('arm', 'fore', 'hand'), [(1.74, .050, .054), (1.82, .058, .062), (1.93, .054, .058), (1.98, .040, .044)], 10, layer=FUR, color=(.46, .32, .20), uv_scale=(4, 1))
    if S.get('selempang') and lod < 2:
        t = np.linspace(0, 2 * np.pi, by(lod, 19, 9))
        path = np.stack([.168 * np.sin(t), 1.235 + .185 * np.sin(t + .15), .134 * np.cos(t)], 1)
        m.tube(path, [(.010, .036)] * t.size, by(lod, 6, 3), bones='chest', uv_scale=(1, 9), **kw_of(S['selempang']))
    # sabuk atau sampur
    if lod < 2:
        team = S['sabuk']
        r = [(.962, .164, .133), (.985, .172, .141), (1.036, .164, .133), (1.054, .154, .122)]
        off = .020 if S.get('zirah') else 0
        rings(m, [(q[0], q[1] + off, q[2] + off) for q in r][:: by(lod, 1, 3)], seg, 'hips', layer=CLOTH if team or S.get('tali') else LEATHER, color=S.get('tali') or ((1, 1, 1) if team else (.24, .14, .09)), team=team, uv_scale=(6, 1))
        if S.get('pedang'):
            ag.sword(m, lod)
        if lod == 0 and S.get('tali'):  # ujung tali yang disimpul
            for s in (1, -1):
                m.tube([(0, 1.010, .150 + off), (s * .026, .975, .160 + off), (s * .034, .900, .172 + off)], [(.009, .009), (.007, .007), (.010, .010)], 6, bones='hips', layer=CLOTH, color=S['tali'], cap=(True, True))
        elif lod == 0:
            m.lathe([(.036, 0), (.032, .008), (.020, .011), (.014, .018), (0, .020)], 12, (0, 1.008, .134 + off), 'hips', GOLD, R=rot('x', np.pi / 2), color=GOLDC)
    if S.get('keris') and lod < 2:
        R, c = rot('z', -.95), np.array([.02, 1.04, -.152])
        m.tube([c + R @ [0, y, 0] for y in (-.24, -.16, 0, .075)], [(.007, .006), (.014, .008), (.020, .010), (.024, .011)], by(lod, 7, 4), axes=(R @ X, Z), bones='hips', layer=WOOD, color=(.46, .25, .12), cap=(True, True))
        m.box(c + R @ [.004, .085, 0], (.105, .026, .022), 'hips', WOOD, R=R, color=(.36, .19, .10))
    if name in hias.HIAS and lod < 2:
        hias.HIAS[name](m, lod, S)
    return m


# ---------- penutup kepala ----------
def ring_rows(lod, rows, mid, far):
    return rows if lod == 0 else [rows[i] for i in (mid if lod == 1 else far)]


def aventail(m, lod, mat, open_=1.18, rows=((.034, .096, .108), (-.03, .110, .124), (-.09, .130, .142), (-.13, .150, .158)), lis=None):
    """Tirai pelindung leher dan pipi, terbuka lebar di depan wajah."""
    a = np.linspace(open_, 2 * np.pi - open_, by(lod, 17, 7, 4))
    rows = by(lod, rows, (rows[0], rows[2], rows[3]), (rows[0], rows[3]))
    pts = np.array([np.stack([rx * np.sin(a), np.full(a.size, y), rz * np.cos(a) - .004], 1) + E for y, rx, rz in rows])
    m.grid(pts, (9, 3), bones='head', **kw_of(mat))
    if lod == 0:
        m.grid(pts - [0, .004, 0], (9, 3), flip=True, layer=LEATHER, color=(.34, .16, .11), bones='head')
        if lis:  # lis di tepi depan dan bawah
            rope(m, [*pts[:, 0], *pts[-1, 2:-2:2], *pts[::-1, -1]], .0050, 'head', 3, **kw_of(lis))


def rusuk(m, P, n, r, mat):
    """Rusuk logam tegak di tempurung helm, dari hasil `cap`."""
    for i in range(0, P.shape[1] - 1, n):
        rope(m, P[:, i] + (P[:, i] - E) * .012, r, 'head', 3, **kw_of(mat))


def cap(m, lod, rows, mat, mid=(0, 2, -1), far=(0, -1), **kw):
    rows = ring_rows(lod, rows, mid, far)
    return dome(m, lod, rows, uv_scale=kw.pop('uv_scale', (6, 2)), **kw_of(mat), **kw)


def spike(m, lod, y, h, r, mat, plume=None):
    """Batang di puncak helm, dengan jumbai bila `plume` diisi (warna, bobot faksi, panjang)."""
    if lod == 2 and not plume:
        return
    c = E + [0, y, -.004]
    if lod < 2:
        m.lathe([(r * 2.2, 0), (r * 1.6, .010), (r, .016), (r * .8, h), (0, h + .012)][:: by(lod, 1, 2)], by(lod, 8, 4), c, 'head', mat[0], color=mat[1])
    if plume:
        color, team, long = plume
        path = [c + v for v in ([0, h * .9, 0], [0, h + .025, -.020], [0, h + .012, -.056], [0, h - .05, -.082], [0, h - long, -.090])]
        m.tube(path[:: by(lod, 1, 2, 4)], [(.010, .010), (.024, .018), (.032, .022), (.030, .020), (.006, .006)][:: by(lod, 1, 2, 4)], by(lod, 7, 4, 3), bones='head', layer=HAIR, color=color, team=team, cap=(True, True))


def turban(m, lod, mat, tall=1.0, wrap=True):
    n, rows = by(lod, 20, 9, 5), [(.026, .092, .100, .108), (.040, .112, .120, .126), (.066, .124, .132, .138), (.096 * tall, .116, .122, .130), (.122 * tall, .086, .090, .100), (.138 * tall, .046, .048, .054), (.142 * tall, 0, 0, 0)]
    p, _ = cap(m, lod, rows, mat, mid=(0, 2, 4, 6), far=(0, 2, 6), uv_scale=(5, 3))
    if lod == 0:  # lilitan kain
        q = p['pos'] - E
        a = np.arctan2(q[:, 0], q[:, 2])
        k = 1 + .050 * np.sin(q[:, 1] * 150 + 1.6 * np.sin(a)) * smooth((q[:, 1] - .03) / .02) * smooth((.128 * tall - q[:, 1]) / .03)
        p['pos'][:, [0, 2]] = q[:, [0, 2]] * k[:, None] + E[[0, 2]]
        m.tube([E + v for v in ([.05, .030, -.115], [.065, -.03, -.130], [.060, -.12, -.135], [.055, -.20, -.140])], [(.018, .008), (.026, .007), (.030, .006), (.026, .005)], 6, bones='head', **kw_of(mat))


GOLDM, STEELM = (GOLD, GOLDC, 0), (IRON, STEEL, 0)


def headgear(m, kind, lod):
    if kind in ('jamang', 'ikat', 'destar', 'hachimaki', 'makuta', 'kabuto', 'eboshi', 'gelung'):
        return ag.headgear(m, kind, lod)
    band = lambda y0, y1, r, mat, n=(20, 9, 5): dome(m, lod, [(y0, r, r + .008, r + .016), ((y0 + y1) / 2, r + .004, r + .012, r + .020), (y1, r - .002, r + .006, r + .014)][:: by(lod, 1, 2, 2)], uv_scale=(9, 1), **kw_of(mat))
    if kind in ('enggang', 'burung'):  # ikat rotan berbulu enggang atau cendrawasih
        ag.headgear(m, 'ikat', lod)
        if lod < 2:
            band(.036, .062, .092, (LEATHER, (.56, .36, .16), 0) if kind == 'enggang' else (CLOTH, (.70, .14, .08), 0))
        col = (.94, .92, .86) if kind == 'enggang' else (.92, .62, .12)
        for i, a in enumerate(np.linspace(-.6, .6, by(lod, 5, 3, 1))):
            c = E + [np.sin(a) * .06, .085, -.070]
            tip = c + [np.sin(a) * .20, .27 - .10 * abs(a), -.09]
            m.tube([c, (c + tip) / 2 + [0, .02, .02], tip], [(.008, .003), (.024, .003), (.004, .002)], by(lod, 5, 3, 3), axes=(X, Z), bones='head', layer=HAIR, color=col, cap=(False, True))
            if lod == 0:
                m.tube([tip - (tip - c) * .30, tip - (tip - c) * .16], [(.021, .0035), (.015, .0035)], 5, axes=(X, Z), bones='head', layer=HAIR, color=DARK)
    elif kind in ('caping', 'caping_besi'):
        mat = (LEATHER, (.92, .76, .46), 0) if kind == 'caping' else (IRON, (.20, .18, .17), .12)
        r = .215 if kind == 'caping' else .190
        a = np.linspace(-np.pi, np.pi, by(lod, 22, 10, 6))
        prof = [(r, .030), (r * .62, .078), (r * .30, .122), (.0, .150)]
        prof = by(lod, prof, [prof[0], prof[3]], [prof[0], prof[3]])
        for f, dy in ((True, 0), (False, -.004)) if lod < 2 else ((True, 0),):
            m.grid(np.array([np.stack([q * np.sin(a), np.full(a.size, y + dy), q * np.cos(a) - .008], 1) + E for q, y in prof]), (9, 3), flip=f, bones='head', ao=1. if f else .55, **kw_of(mat))
        if lod == 0:
            rope(m, [E + v for v in ([.086, .050, .010], [.076, -.050, .030], [.048, -.104, .052], [.016, -.126, .070], [-.016, -.126, .070], [-.048, -.104, .052], [-.076, -.050, .030], [-.086, .050, .010])], .004, 'head', 4, layer=CLOTH, color=(.66, .16, .11))
            if kind == 'caping_besi':
                m.lathe([(.024, 0), (.020, .006), (0, .008)], 10, E + [0, .083, .118], 'head', GOLD, R=rot('x', np.pi / 2 - .55), color=GOLDC)
    elif kind in ('chada', 'chada_raja'):  # mahkota runcing Siam dan Khmer
        k = 1.0 if kind == 'chada' else 1.28
        rows = [(.036, .090, .098, .106), (.052, .096, .104, .112), (.060, .090, .096, .104), (.088, .084, .088, .098), (.094, .090, .094, .104), (.104, .072, .074, .084), (.126 * k, .058, .060, .068), (.132 * k, .063, .065, .073), (.144 * k, .044, .045, .050), (.180 * k, .026, .026, .029), (.186 * k, .030, .030, .033), (.232 * k, .011, .011, .012), (.290 * k, .0, .0, .0)]
        cap(m, lod, rows, GOLDM, mid=(0, 4, 8, 12), far=(0, 4, 12), uv_scale=(9, 6))
        if lod < 2:
            for s in (1, -1):
                m.tube([E + [s * .094, .000, -.010], E + [s * .108, .048, -.030], E + [s * .100, .112, -.064]], [(.006, .012), (.007, .028), (.002, .004)], by(lod, 7, 4), axes=AX, bones='head', layer=GOLD, color=GOLDC)
    elif kind == 'topi_tembaga':  # topi logam prajurit daratan Asia Tenggara
        _, P = cap(m, lod, [(.034, .092, .100, .108), (.050, .096, .104, .112), (.058, .090, .098, .106), (.092, .082, .088, .098), (.122, .050, .052, .060), (.150, .016, .016, .018), (.196, .007, .007, .008), (.208, 0, 0, 0)], (IRON, BRASS, 0), mid=(0, 3, 5, 7), far=(0, 3, 7))
        if lod < 2:
            band(.030, .054, .095, (CLOTH, (1, 1, 1), 1.))
        if lod == 0:  # bilah penutup telinga dan rusuk tempaan
            rusuk(m, P[2:7], 4, .0030, GOLDM)
            for s in (1, -1):
                m.tube([E + [s * .098, .034, -.016], E + [s * .108, -.004, -.018], E + [s * .104, -.050, -.018]], [(.004, .030), (.005, .030), (.003, .012)], 6, axes=AX, bones='head', layer=IRON, color=BRASS, cap=(True, True))
    elif kind in ('helm_ming', 'helm_istana', 'helm_joseon', 'helm_raja_timur'):
        gold = kind == 'helm_raja_timur'
        shell = (GOLD, GOLDC, 0) if gold else (IRON, (.58, .60, .63), 0) if kind in ('helm_ming', 'helm_istana') else (IRON, (.26, .26, .30), 0)
        rows = [(.036, .096, .104, .112), (.046, .104, .112, .120), (.054, .096, .104, .112), (.086, .091, .098, .107), (.116, .066, .070, .080), (.136, .034, .035, .040), (.142, .014, .014, .015), (.142, 0, 0, 0)]
        _, P = cap(m, lod, rows, shell, mid=(0, 1, 3, 5, 7), far=(0, 3, 7), uv_scale=(8, 2))
        if kind == 'helm_istana' and lod < 2:  # sepasang sayap burung hong di pelipis
            for s in (1, -1):
                for h, z, w in ((.115, -.050, .021), (.075, -.085, .018)) if lod == 0 else ((.115, -.050, .034),):
                    m.tube([E + [s * .098, .034, .020], E + [s * .122, .034 + h * .45, z * .45], E + [s * .126, .034 + h, z]], [(.006, .010), (.005, w), (.002, .003)], by(lod, 5, 4), axes=AX, bones='head', layer=GOLD, color=GOLDC)
        if lod == 0:
            rusuk(m, P[2:7], 5 if kind == 'helm_ming' else 4, .0034, STEELM if gold else GOLDM if kind != 'helm_ming' else (IRON, IRONC, 0))
            if kind != 'helm_ming':
                band(.047, .058, .101, GOLDM if not gold else STEELM)
            a = np.linspace(-1.0, 1.0, 9)  # lidah topi pendek
            o = np.stack([.100 * np.sin(a), np.full(9, .046), .110 * np.cos(a) - .004], 1) + E
            m.grid([o, o + np.stack([.010 * np.sin(a), -.008 + 0 * a, .028 * np.cos(a)], 1)], (3, 1), bones='head', **kw_of(shell))
            m.lathe([(.018, 0), (.014, .006), (0, .009)], 8, E + [0, .076, .098], 'head', GOLD, R=rot('x', np.pi / 2 - .2), color=GOLDC)
        aventail(m, lod, (STUD, (1, .96, .92), .85), lis=(CLOTH, (.66, .12, .09), 0) if kind in ('helm_ming', 'helm_istana') else (FUR, (.34, .23, .15), 0))
        spike(m, lod, .138, .10 if not gold else .13, .006, GOLDM, ((.66, .08, .05), 0, .12))
    elif kind == 'topi_bambu':  # topi bundar prajurit garnisun Ming
        cap(m, lod, [(.030, .094, .102, .110), (.042, .150, .158, .166), (.052, .148, .156, .164), (.066, .090, .096, .104), (.104, .070, .072, .080), (.126, .030, .030, .034), (.130, 0, 0, 0)], (LEATHER, (.80, .62, .34), 0), mid=(0, 1, 3, 4, 6), far=(1, 3, 6))
        if lod < 2:
            spike(m, lod, .124, .022, .005, GOLDM, ((.66, .08, .05), 0, .05) if lod == 0 else None)
    elif kind == 'jeonrip':  # topi kempa bertepi lebar
        a = np.linspace(-np.pi, np.pi, by(lod, 24, 10, 6))
        disk = [(.090, .046), (.150, .040), (.198, .048)]
        disk = by(lod, disk, [disk[0], disk[2]], [disk[0], disk[2]])
        for f, dy in ((False, 0), (True, -.005)) if lod < 2 else ((False, 0),):
            m.grid(np.array([np.stack([q * np.sin(a), np.full(a.size, y + dy), q * 1.06 * np.cos(a) - .008], 1) + E for q, y in disk]), (9, 1), flip=f, bones='head', layer=CLOTH, color=(.10, .10, .12), ao=1. if not f else .7)
        cap(m, lod, [(.044, .092, .100, .108), (.070, .090, .097, .105), (.110, .078, .082, .090), (.134, .044, .045, .050), (.140, 0, 0, 0)], (CLOTH, (.10, .10, .12), 0), mid=(0, 2, 4), far=(0, 2, 4))
        if lod < 2:
            band(.046, .060, .093, (CLOTH, (1, 1, 1), 1.))
            m.tube([E + v for v in ([0, .136, 0], [.02, .150, -.04], [.05, .120, -.10], [.07, .060, -.14])][:: by(lod, 1, 3)], [(.006, .006), (.018, .012), (.020, .012), (.004, .004)][:: by(lod, 1, 3)], by(lod, 6, 3), bones='head', layer=HAIR, color=(.66, .08, .05), cap=(True, True))
    elif kind == 'ikat_putih':  # kain putih petani Joseon
        ag.headgear(m, 'ikat', lod)
        for p in m.parts[-6:]:
            if p['layer'][0] == CLOTH:
                p['team'][:], p['color'][:] = 0, WHITE
    elif kind == 'kerudung':  # kerudung putih sōhei, wajah terbuka
        a = np.linspace(.74, 2 * np.pi - .74, by(lod, 19, 8, 5))
        rows = [(-.170, .175, .150), (-.125, .118, .120), (-.060, .104, .112), (.010, .100, .112), (.060, .102, .114)]
        rows = by(lod, rows, (rows[0], rows[2], rows[4]), (rows[0], rows[4]))
        pts = np.array([np.stack([rx * np.sin(a), np.full(a.size, y), rz * np.cos(a) - .004], 1) + E for y, rx, rz in rows])
        for f, d in ((True, 0), (False, .004)) if lod == 0 else ((True, 0),):
            m.grid(pts * 1 - (pts - E) * d, (6, 4), flip=f, layer=CLOTH, color=WHITE, bones='head')
        cap(m, lod, [(.040, .101, .110, .116), (.080, .098, .104, .112), (.115, .074, .078, .088), (.136, .036, .036, .042), (.140, 0, 0, 0)], (CLOTH, WHITE, 0), mid=(0, 2, 4), far=(0, 2, 4))
    elif kind == 'gundul':  # biksu: rambut cukur, ikat di dahi
        if lod < 2:
            band(.036, .052, .090, (CLOTH, (.72, .42, .12), .2))
    elif kind in ('serban', 'serban_putih', 'serban_faksi', 'serban_raja'):
        mat = {'serban': (CLOTH, (.93, .88, .78), .0), 'serban_putih': (CLOTH, WHITE, 0), 'serban_faksi': (CLOTH, (1, .96, .92), .9), 'serban_raja': (SILK, (1, .95, .84), .55)}[kind]
        turban(m, lod, mat, 1.0 if kind != 'serban_raja' else 1.22)
        if kind == 'serban_raja' and lod < 2:  # jigha: permata dan bulu
            m.lathe([(.020, 0), (.016, .007), (0, .012)], by(lod, 10, 5), E + [0, .080, .128], 'head', GOLD, R=rot('x', np.pi / 2), color=GOLDC)
            m.tube([E + v for v in ([0, .092, .130], [.004, .150, .132], [.010, .215, .112], [.020, .245, .080])], [(.006, .004), (.012, .005), (.014, .005), (.003, .002)], by(lod, 6, 3), bones='head', layer=HAIR, color=(.92, .90, .86), cap=(True, True))
            for s in (1, -1) if lod == 0 else ():
                rope(m, [E + v for v in ([s * .020, .080, .130], [s * .070, .070, .108], [s * .112, .062, .050])], .004, 'head', 5, layer=PLAIN, color=(.95, .93, .88))
    elif kind in ('khud', 'khud_emas'):  # helm Persia dan India, ujung runcing, tirai rantai
        gold = kind == 'khud_emas'
        _, P = cap(m, lod, [(.034, .093, .101, .109), (.050, .096, .104, .112), (.058, .092, .100, .108), (.092, .085, .090, .100), (.122, .060, .062, .072), (.146, .030, .030, .034), (.160, .010, .010, .011), (.160, 0, 0, 0)], (GOLD, GOLDC, 0) if gold else STEELM, mid=(0, 3, 5, 7), far=(0, 3, 7), uv_scale=(8, 2))
        aventail(m, lod, (MAIL, (.62, .62, .65), 0), 1.12, lis=GOLDM)
        spike(m, lod, .156, .075, .006, GOLDM)
        if lod == 0:
            rusuk(m, P[2:7], 4, .0030, GOLDM if not gold else STEELM)
            m.tube([E + v for v in ([0, .064, .112], [0, .020, .124], [0, -.012, .128])], [(.006, .003), (.005, .003), (.010, .004)], 5, axes=AX, bones='head', layer=GOLD, color=GOLDC, cap=(True, True))  # batang hidung yang digeser naik
            for s in (1, -1):  # dua jambul bulu
                m.tube([E + v for v in ([s * .040, .070, .096], [s * .052, .120, .100], [s * .066, .180, .080])], [(.006, .006), (.014, .008), (.003, .003)], 6, bones='head', layer=HAIR, color=WHITE if s > 0 else (.66, .08, .05), cap=(True, True))
            band(.036, .052, .097, GOLDM)
    elif kind == 'khud_serban':  # helm berlilit serban
        _, P = cap(m, lod, [(.070, .090, .098, .106), (.105, .078, .082, .092), (.140, .044, .045, .052), (.185, .014, .014, .016), (.220, 0, 0, 0)], STEELM, mid=(0, 2, 4), far=(0, 2, 4))
        cap(m, lod, [(.026, .092, .100, .108), (.038, .112, .120, .128), (.060, .120, .128, .136), (.082, .108, .114, .122), (.094, .084, .090, .098)], (CLOTH, (1, .97, .92), .6), mid=(0, 2, 4), far=(0, 2, 4))
        aventail(m, lod, (MAIL, (.55, .55, .58), 0), 1.18, lis=(LEATHER, (.36, .18, .11), 0))
        if lod == 0:  # lilitan kain dan ujungnya di tengkuk
            rusuk(m, P[:4], 4, .0030, (IRON, IRONC, 0))
            for y, r, t in ((.044, .118, .012), (.062, .121, -.012), (.078, .113, .010)):
                a = np.linspace(0, 2 * np.pi, 16)
                rope(m, np.stack([r * np.sin(a), y + t * np.sin(a), np.where(np.cos(a) > 0, r + .008, r + .016) * np.cos(a) - .004], 1) + E, .0090, 'head', 3, layer=CLOTH, color=(1, .97, .92), team=.6)
    elif kind in ('bulu', 'bulu_raja'):  # topi bulu stepa
        fur = (.40, .27, .17) if kind == 'bulu' else (.52, .36, .20)
        cap(m, lod, [(.022, .092, .100, .108), (.030, .120, .126, .134), (.052, .130, .136, .144), (.074, .118, .122, .130), (.082, .092, .098, .106)], (FUR, fur, 0), mid=(0, 2, 4), far=(0, 2, 4), uv_scale=(9, 1))
        cap(m, lod, [(.074, .092, .098, .106), (.110, .070, .072, .082), (.140, .042, .042, .048), (.168, .014, .014, .015), (.172, 0, 0, 0)], (SILK if kind != 'bulu' else CLOTH, (1, .96, .92), .85), mid=(0, 2, 4), far=(0, 2, 4))
        spike(m, lod, .164, .03, .006, GOLDM, ((.66, .08, .05), 0, .10) if kind == 'bulu_raja' else None)
        if lod < 2:  # penutup telinga
            for s in (1, -1):
                m.tube([E + [s * .096, .030, -.026], E + [s * .108, -.020, -.034], E + [s * .104, -.070, -.036]], [(.012, .034), (.014, .038), (.006, .018)], by(lod, 7, 4), axes=AX, bones='head', layer=FUR, color=fur, cap=(True, True))
    elif kind in ('helm_mongol', 'helm_kulit'):
        kulit = kind == 'helm_kulit'
        _, P = cap(m, lod, [(.034, .095, .103, .111), (.048, .100, .108, .116), (.056, .094, .102, .110), (.090, .086, .092, .102), (.124, .056, .058, .066), (.150, .022, .022, .025), (.170, .008, .008, .009), (.172, 0, 0, 0)], (IRON, (.55, .55, .58), 0) if not kulit else (LEATHER, (.46, .27, .16), 0), mid=(0, 3, 5, 7), far=(0, 3, 7), uv_scale=(8, 2))
        if lod < 2:
            band(.026, .052, .101, (FUR, (.40, .27, .17), 0))
        if lod == 0:
            rusuk(m, P[2:7], 4, .0036, GOLDM if not kulit else (IRON, IRONC, 0))
        aventail(m, lod, (LAMELLAR, (.90, .70, .52), .25) if not kulit else (LEATHER, (.52, .32, .19), 0), 1.15, lis=(LEATHER, (.52, .16, .10), 0) if not kulit else (FUR, (.40, .27, .17), 0))
        spike(m, lod, .164, .05, .006, STEELM, ((.12, .09, .08), 0, .15))
    elif kind == 'tonsur':  # rahib Fransiskan dan Dominikan: lingkar rambut, ubun-ubun dicukur
        cap(m, lod, [(.010, .094, .096, .112), (.040, .099, .101, .116), (.068, .096, .096, .112), (.090, .080, .080, .094), (.094, .070, .070, .084)], (HAIR, (.20, .13, .09), 0), mid=(0, 1, 3, 4), far=(0, 2, 4), uv_scale=(7, 1))
    elif kind in ('gorro', 'gorro_bulu'):  # topi beledu bundar Portugis; milik bangsawan berbulu dan bermedali
        kaya = kind == 'gorro_bulu'
        mat = (SILK, (.16, .12, .15), 0) if kaya else (CLOTH, (.92, .80, .72), .80)
        cap(m, lod, [(.034, .092, .100, .108), (.050, .097, .105, .113), (.056, .108, .116, .124), (.082, .124, .128, .138), (.104, .112, .112, .126), (.118, .066, .066, .076), (.120, 0, 0, 0)], mat, mid=(0, 1, 3, 4, 6), far=(0, 3, 6), uv_scale=(6, 2))
        if lod < 2:
            band(.036, .054, .097, (CLOTH, (.12, .10, .11), 0))
        if kaya:
            m.lathe([(.017, 0), (.013, .006), (0, .010)][:: by(lod, 1, 2, 2)], by(lod, 10, 5, 4), E + [.052, .062, .100], 'head', GOLD, R=rot('y', .5) @ rot('x', np.pi / 2), color=GOLDC)
            m.tube([E + v for v in ([.060, .074, .098], [.098, .128, .050], [.118, .150, -.030], [.112, .120, -.105])], [(.006, .004), (.024, .008), (.028, .008), (.004, .003)], by(lod, 7, 4, 3), bones='head', layer=HAIR, color=WHITE)
    elif kind == 'capacete':  # helm bertepi turun, tempurung meruncing: umum di Iberia sekitar 1500
        _, P = cap(m, lod, [(.020, .150, .166, .170), (.034, .124, .136, .142), (.046, .096, .105, .113), (.056, .094, .102, .110), (.090, .084, .094, .102), (.122, .058, .068, .074), (.146, .024, .032, .034), (.156, 0, .006, 0)], STEELM, mid=(0, 2, 4, 6, 7), far=(0, 2, 5, 7), uv_scale=(7, 3))
        if lod == 0:
            dome(m, 0, [(.017, .150, .166, .170), (.034, .096, .105, .113)][::-1], uv_scale=(7, 1), layer=IRON, color=(.30, .30, .32))
            a = np.linspace(0, 2 * np.pi, 25)
            rope(m, np.stack([.150 * np.sin(a), 0 * a + .020, np.where(np.cos(a) > 0, .166, .170) * np.cos(a) - .004], 1) + E, .0035, 'head', 4, layer=IRON, color=IRONC)
            rope(m, [E + [0, y, z] for y, z in ((.056, .100), (.090, .094), (.122, .068), (.150, .030), (.158, 0), (.146, -.036), (.122, -.076), (.090, -.104))], .0040, 'head', 4, layer=IRON, color=STEEL)
            band(.050, .058, .096, (LEATHER, (.30, .17, .10), 0))
            for s in (1, -1):  # tali dagu
                m.tube([E + v for v in ([s * .090, .030, .010], [s * .086, -.040, .024], [s * .056, -.108, .046], [0, -.128, .058])], [(.003, .008)] * 4, 4, axes=AX, bones='head', layer=LEATHER, color=(.30, .17, .10))
    elif kind in ('celada', 'celada_emas'):  # helm salada terbuka berekor di tengkuk
        gold = kind == 'celada_emas'
        cap(m, lod, [(.038, .097, .105, .113), (.052, .098, .106, .114), (.090, .090, .097, .106), (.120, .066, .072, .082), (.138, .034, .038, .044), (.143, 0, 0, 0)], STEELM, mid=(0, 2, 3, 5), far=(0, 2, 5), uv_scale=(7, 3))
        aventail(m, lod, STEELM, 1.10, rows=((.044, .098, .114), (-.010, .102, .120), (-.052, .110, .140), (-.074, .120, .172)), lis=GOLDM if gold else (IRON, IRONC, 0))
        if lod == 0:
            rope(m, [E + [0, y, z] for y, z in ((.052, .107), (.100, .094), (.140, .034), (.147, -.004), (.140, -.044), (.100, -.102), (.052, -.116))], .0055, 'head', 3, **kw_of(GOLDM if gold else STEELM))
            band(.040, .050, .099, GOLDM if gold else (LEATHER, (.30, .17, .10), 0))
            for s in (1, -1):
                m.lathe([(.012, 0), (.008, .005), (0, .007)], 8, E + [s * .101, .046, .010], 'head', GOLD, R=rot('y', s * np.pi / 2) @ rot('x', np.pi / 2), color=GOLDC)
        if gold:
            spike(m, lod, .140, .030, .005, GOLDM, ((.92, .90, .84), .75, .13))
    # topi istana untuk potret
    elif kind == 'wushamao':  # topi kasa hitam pejabat dan kaisar Ming
        cap(m, 0, [(.034, .091, .099, .107), (.064, .092, .100, .108), (.092, .084, .090, .106), (.100, .070, .060, .108), (.150, .062, .040, .104), (.172, .034, .016, .082), (.176, 0, 0, -.03)], (CLOTH, (.06, .055, .065), 0))
        for s in (1, -1):
            m.tube([E + [s * .070, .066, -.080], E + [s * .150, .074, -.086], E + [s * .245, .066, -.080]], [(.010, .004), (.026, .004), (.010, .003)], 8, axes=(Y, Z), bones='head', layer=CLOTH, color=(.07, .065, .075), cap=(True, True))
    elif kind == 'yishan':  # mahkota emas berlubang kaisar dengan dua naga di belakang
        cap(m, 0, [(.034, .092, .100, .108), (.052, .096, .104, .112), (.060, .091, .099, .107), (.094, .084, .089, .100), (.124, .062, .064, .080), (.146, .030, .030, .044), (.150, 0, 0, 0)], (CLOTH, (.07, .06, .07), 0))
        band(.034, .052, .095, GOLDM)
        for s in (1, -1):
            m.tube([E + v for v in ([s * .030, .100, -.080], [s * .044, .170, -.092], [s * .034, .225, -.070], [s * .014, .238, -.040])], [(.012, .008), (.022, .006), (.018, .006), (.004, .003)], 7, bones='head', layer=GOLD, color=GOLDC, cap=(True, True))
        m.lathe([(.016, 0), (.012, .008), (0, .012)], 10, E + [0, .078, .098], 'head', PLAIN, R=rot('x', np.pi / 2), color=(.55, .03, .04))
    elif kind == 'ikseon':  # topi raja Joseon dengan sayap tegak
        cap(m, 0, [(.034, .091, .099, .107), (.070, .092, .100, .108), (.098, .082, .086, .102), (.112, .062, .054, .096), (.146, .052, .034, .090), (.160, .024, .010, .070), (.162, 0, 0, -.03)], (SILK, (.10, .085, .10), 0))
        for s in (1, -1):
            m.tube([E + v for v in ([s * .036, .110, -.086], [s * .052, .180, -.090], [s * .046, .225, -.076])], [(.010, .004), (.022, .004), (.006, .003)], 7, bones='head', layer=CLOTH, color=(.10, .085, .10), cap=(True, True))
    elif kind == 'taj':  # mahkota berlilit serban sutra
        turban(m, 0, (SILK, (.96, .92, .84), .25), 1.05)
        cap(m, 0, [(.098, .086, .090, .098), (.120, .080, .084, .092), (.128, .086, .090, .098), (.150, .060, .062, .070), (.186, .030, .030, .034), (.204, 0, 0, 0)], GOLDM, uv_scale=(8, 3))
        m.lathe([(.017, 0), (.013, .008), (0, .012)], 10, E + [0, .074, .136], 'head', PLAIN, R=rot('x', np.pi / 2), color=(.04, .30, .18))
    elif kind == 'boqta':  # mahkota tinggi permaisuri Mongol
        cap(m, 0, [(.030, .094, .102, .110), (.052, .104, .112, .120), (.070, .094, .100, .108), (.090, .060, .062, .068), (.170, .040, .040, .044), (.250, .048, .048, .052), (.262, .050, .050, .054), (.266, 0, 0, 0)], (SILK, (1, .92, .86), .55), uv_scale=(6, 4))
        band(.034, .056, .100, GOLDM)
        for s in (1, -1):
            rope(m, [E + v for v in ([s * .098, .034, .010], [s * .104, -.050, .012], [s * .098, -.130, .020])], .006, 'head', 6, layer=PLAIN, color=(.95, .93, .88), uv_scale=(1, 6))
    elif kind == 'bhre':  # sanggul bermahkota kecil, untuk ratu dan putri Asia Tenggara
        ag.headgear(m, 'gelung', 0)
        a = np.linspace(-1.6, 1.6, 21)
        lo = np.stack([.092 * np.sin(a), .046 + .012 * np.cos(2 * a), .100 * np.cos(a) - .004], 1) + E
        m.grid([lo, lo + np.stack([0 * a, .014 + .034 * np.exp(-(a / .34) ** 2), 0 * a], 1)], (8, 1), flip=True, layer=GOLD, color=GOLDC, bones='head')
    elif kind == 'gache':  # sanggul kepang besar perempuan Joseon dan Ming
        dome(m, 0, [(.040, .086, .082, .104), (.074, .088, .088, .108), (.104, .072, .072, .092), (.126, .044, .044, .058), (.132, 0, 0, 0)], layer=HAIR, color=(.07, .055, .05), uv_scale=(6, 2))
        t = np.linspace(0, 2 * np.pi, 21)
        m.tube([E + [.066 * np.sin(q), .128 + .010 * np.sin(3 * q), .058 * np.cos(q) - .026] for q in t], [.026] * 21, 9, bones='head', layer=HAIR, color=(.08, .06, .055), uv_scale=(2, 9))
        for s in (1, -1):
            m.tube([E + [s * .030, .148, .030], E + [s * .150, .160, .000]], [(.004, .004), (.007, .007)], 6, bones='head', layer=GOLD, color=GOLDC, cap=(True, True))
            m.lathe([(0, -.012), (.013, 0), (0, .012)], 8, E + [s * .152, .160, .000], 'head', PLAIN, color=(.10, .45, .32))
    elif kind == 'kerudung_ratu':  # selendang sutra di atas rambut, untuk India dan Persia
        dome(m, 0, [(.044, .084, .080, .100), (.080, .084, .084, .102), (.110, .062, .062, .080), (.126, 0, 0, 0)], layer=HAIR, color=(.07, .055, .05), uv_scale=(6, 2))
        a = np.linspace(1.12, 2 * np.pi - 1.12, 21)
        pts = [np.stack([rx * np.sin(a), np.full(21, y), rz * np.cos(a) - .004], 1) + E for y, rx, rz in ((-.170, .190, .170), (-.110, .130, .140), (-.040, .106, .122), (.030, .100, .118), (.080, .092, .108), (.116, .066, .078), (.134, .024, .028))]
        m.grid(pts, (6, 5), flip=True, layer=SILK, color=(1, .95, .86), team=.6, bones='head')
        m.lathe([(.014, 0), (.011, .006), (0, .010)], 10, E + [0, .066, .094], 'head', GOLD, R=rot('x', np.pi / 2), color=GOLDC)
        rope(m, [E + [0, y, z] for y, z in ((.066, .096), (.100, .074), (.124, .030))], .004, 'head', 5, layer=GOLD, color=GOLDC)
    else:
        raise SystemExit(f'penutup kepala tidak dikenal: {kind}')


HATS = ('tonsur', 'gorro', 'gorro_bulu', 'capacete', 'celada', 'celada_emas', 'jamang', 'ikat', 'destar', 'hachimaki', 'kabuto', 'enggang', 'burung', 'caping', 'caping_besi', 'chada', 'topi_tembaga', 'helm_ming', 'helm_istana', 'helm_joseon', 'helm_raja_timur', 'topi_bambu', 'jeonrip', 'ikat_putih', 'kerudung', 'gundul', 'serban', 'serban_putih', 'serban_faksi', 'khud', 'khud_emas', 'khud_serban', 'bulu', 'bulu_raja', 'helm_mongol', 'helm_kulit', 'makuta', 'serban_raja')
COURT = ('makuta', 'eboshi', 'gelung', 'chada_raja', 'wushamao', 'yishan', 'ikseon', 'taj', 'boqta', 'bhre', 'gache', 'kerudung_ratu')


# ---------- perisai, di tangan kiri; mukanya ke +x pada sikap diam ----------
def plate_shield(m, lod, outline, bulge, mat, rim, boss=None, marks=(), thick=.014):
    """Perisai dari garis tepi [(z, y)] yang simetris; `bulge` melengkungkannya ke luar."""
    c = rig.J['hand_L'] + rig.FIST + [.050, .02, 0]
    o = np.asarray(outline, float)
    steps = by(lod, (1, .62, .3, 0), (1, .5, 0), (1, 0))
    lift = lambda k: bulge * (1 - k * k)
    front = [np.stack([np.full(len(o), lift(k) + thick), o[:, 1] * k, o[:, 0] * k], 1) + c for k in steps]
    uv = [o[:, [0, 1]] * k * 2.2 + .5 for k in steps]
    m.grid(front, uv=np.array(uv), flip=True, bones='hand_L', **kw_of(mat))
    if lod < 2:
        m.grid([front[0], front[0] - [thick, 0, 0]], (9, 1), bones='hand_L', **kw_of(rim))
        m.grid([p - [thick, 0, 0] for p in front], uv=np.array(uv), layer=WOOD, color=(.40, .28, .18), bones='hand_L', ao=.8)
    if lod == 0:
        rope(m, front[0] - [thick * .5, 0, 0], .009, 'hand_L', 4, **kw_of(rim))
        m.tube([c + [.0, 0, z] if abs(z) > .07 else c + [-.050, -.02, z] for z in (-.10, -.05, .05, .10)], [.011] * 4, 6, bones='hand_L', layer=LEATHER, color=LEATHERC)
        for (z, y, r) in marks:
            m.lathe([(r, 0), (r * .7, r * .35), (0, r * .5)], 7, c + [thick + bulge * (1 - min(1, np.hypot(z / max(o[:, 0]), y / max(o[:, 1]))) ** 2) - .001, y, z], 'hand_L', rim[0], R=rot('z', -np.pi / 2), color=rim[1])
    if boss and lod < 2:
        m.lathe([(boss, 0), (boss * .8, boss * .35), (boss * .3, boss * .6), (0, boss * .66)][:: by(lod, 1, 3)], by(lod, 12, 5), c + [thick + bulge - .004, 0, 0], 'hand_L', GOLD, R=rot('z', -np.pi / 2), color=GOLDC)


def round_line(lod, rz, ry, n=(24, 10, 6)):
    a = np.linspace(0, 2 * np.pi, by(lod, *n) + 1)
    return np.stack([rz * np.sin(a), ry * np.cos(a)], 1)


def closed(pts):
    p = [*pts, *[(-z, y) for z, y in pts[::-1] if z > 1e-6]]
    return [*p, p[0]]


def shield(m, kind, lod):
    if kind == 'bundar':
        return ag.shield(m, lod)
    if kind == 'tameng':  # perisai tinggi Jawa
        line = closed([(.02, .56), (.15, .52), (.22, .36), (.235, .0), (.20, -.38), (.15, -.50), (.02, -.53)] if lod == 0 else [(.02, .56), (.22, .36), (.20, -.38), (.02, -.53)])
        plate_shield(m, lod, line, .055, (LEATHER, (.60, .48, .42), .70), (GOLD, GOLDC, 0), .070, [(0, .30, .030), (0, -.30, .030), (.11, .15, .02), (-.11, .15, .02), (.11, -.15, .02), (-.11, -.15, .02)])
    elif kind == 'dang':  # perisai lonjong daratan dan stepa
        plate_shield(m, lod, round_line(lod, .235, .46), .070, (LEATHER, (.62, .50, .44), .80), (IRON, IRONC, 0), .060, [(.12 * np.sin(a), .27 * np.cos(a), .016) for a in np.arange(6) * np.pi / 3])
        if lod == 0:  # gelang lonjong bercat di sekeliling tombol
            c, a = rig.J['hand_L'] + rig.FIST + [.050 + .014, .02, 0], np.linspace(0, 2 * np.pi, 23)
            for k, w in ((.80, (.92, .88, .78)), (.40, (.86, .60, .24))):
                rope(m, np.stack([np.full(23, .070 * (1 - k * k) + .001), .46 * k * np.cos(a), .235 * k * np.sin(a)], 1) + c, .0065, 'hand_L', 4, layer=PLAIN, color=w)
    elif kind == 'rotan':  # perisai rotan besar
        plate_shield(m, lod, round_line(lod, .40, .40), .095, (CLOTH, (.80, .60, .32), .08), (WOOD, (.62, .42, .20), 0), None)
        if lod < 2:
            c = rig.J['hand_L'] + rig.FIST + [.050 + .014, .02, 0]
            m.lathe([(.215, .070), (.15, .086), (.06, .098), (0, .100)][:: by(lod, 1, 3)], by(lod, 18, 7), c, 'hand_L', CLOTH, R=rot('z', -np.pi / 2), color=(1, 1, 1), team=1.)
    elif kind == 'anyaman':  # perisai anyaman rotan Jawa
        plate_shield(m, lod, round_line(lod, .36, .36), .080, (CLOTH, (.86, .64, .34), .0), (LEATHER, (.44, .24, .13), 0), None)
        if lod < 2:
            c = rig.J['hand_L'] + rig.FIST + [.050 + .010, .02, 0]
            m.lathe([(.265, .056), (.235, .066), (.205, .074)][:: by(lod, 1, 2)], by(lod, 22, 9), c, 'hand_L', CLOTH, R=rot('z', -np.pi / 2), color=(1, 1, 1), team=1.)  # gelang warna faksi
            m.lathe([(.075, .092), (.070, .100), (.045, .120), (0, .128)][:: by(lod, 1, 3)], by(lod, 14, 6), c, 'hand_L', IRON, R=rot('z', -np.pi / 2), color=IRONC)  # tombol besi
    elif kind == 'dhal':  # perisai baja bundar berbenjol empat
        plate_shield(m, lod, round_line(lod, .29, .29), .085, (LEATHER, (.66, .56, .52), .60), (GOLD, GOLDC, 0), None, [(.10, .10, .026), (-.10, .10, .026), (.10, -.10, .026), (-.10, -.10, .026)])
        if lod < 2:  # kulit berpernis dengan gelang dan bunga tengah dari kuningan
            c = rig.J['hand_L'] + rig.FIST + [.050 + .014, .02, 0]
            kubah = lambda r: .085 * (1 - (r / .29) ** 2)
            for r0, r1 in ((.232, .250), (.058, .0)) if lod == 0 else ((.075, .0),):
                m.lathe([(r0, kubah(r0) + .001), ((r0 + r1) / 2, kubah((r0 + r1) / 2) + .008), (r1, kubah(r1) + .002)][:: 1 if r1 < r0 else -1], by(lod, 18 if r1 else 10, 6), c, 'hand_L', GOLD, R=rot('z', -np.pi / 2), color=GOLDC)
    elif kind == 'rodela':  # perisai baja bundar Iberia, polos dengan lis dan duri tengah
        plate_shield(m, lod, round_line(lod, .30, .30), .060, (IRON, (.66, .67, .70), 0), (IRON, IRONC, 0), .045, [(.262 * np.sin(a), .262 * np.cos(a), .012) for a in np.arange(6) * np.pi / 3])
        if lod < 2:  # gelang cat warna kerajaan
            c, kubah = rig.J['hand_L'] + rig.FIST + [.050 + .014, .02, 0], lambda r: .060 * (1 - (r / .30) ** 2)
            m.lathe([(.225, kubah(.225) + .002), (.190, kubah(.190) + .006), (.155, kubah(.155) + .002)][:: by(lod, 1, 2)], by(lod, 16, 7), c, 'hand_L', PLAIN, R=rot('z', -np.pi / 2), color=(1, 1, 1), team=1.)
    elif kind == 'salawaku':  # perisai Maluku berpinggang ramping, bertatah kerang
        plate_shield(m, lod, closed([(.02, .42), (.115, .43), (.085, .22), (.048, 0), (.085, -.22), (.115, -.42), (.02, -.41)] if lod == 0 else [(.115, .43), (.048, 0), (.115, -.42)]), .030, (WOOD, (.12, .08, .07), 0), (WOOD, (.92, .90, .84), 0), None, [(0, y, .024) for y in (-.33, -.22, -.11, 0, .11, .22, .33)])
    elif kind == 'talawang':  # perisai Dayak segi enam panjang
        plate_shield(m, lod, closed([(.0, .62), (.19, .38), (.20, 0), (.19, -.38), (.0, -.60)] if lod == 0 else [(.0, .62), (.19, .38), (.19, -.38), (.0, -.60)]), .045, (WOOD, (.88, .78, .58), .18), (WOOD, (.22, .13, .09), 0), .045, [(.07, .22, .026), (-.07, .22, .026), (.07, -.22, .026), (-.07, -.22, .026), (0, .38, .020), (0, -.38, .020)])


SHIELDS = ('bundar', 'tameng', 'anyaman', 'dang', 'rotan', 'dhal', 'rodela', 'salawaku', 'talawang')


# ---------- senjata ----------
def edge_blade(m, lod, spine, width, bone, thick=.005, color=STEEL, R=np.eye(3), o=np.zeros(3)):
    """Bilah bermata satu. spine: [(y, z)] punggung; width: lebar ke arah mata (+z)."""
    s = np.array([[0, y, z] for y, z in spine], float)
    e = s + np.stack([0 * s[:, 0], 0 * s[:, 0], np.asarray(width, float)], 1)
    if lod:
        pick = [0, len(s) // 2, len(s) - 1] if lod == 1 else [0, len(s) - 1]
        s, e = s[pick], e[pick]
        if lod == 2:
            e[-1] = s[-1] + [0, 0, .012]
    r = s * .5 + e * .5
    for f in (1, -1):
        rows = np.stack([s, r + [f * thick, 0, 0], e], 1) @ R.T + o
        m.grid(rows, (1, 3), flip=f < 0, layer=IRON, color=color, bones=bone)


def grip(m, lod, y0, y1, r, bone, color=DARK, layer=LEATHER, R=np.eye(3), o=np.zeros(3), pommel=GOLD):
    if lod == 2:
        return
    m.tube([o + R @ [0, y0, 0], o + R @ [0, (y0 + y1) / 2, 0], o + R @ [0, y1, 0]], [(r, r * 1.2)] * 3, by(lod, 7, 4), axes=(R @ X, R @ Z), bones=bone, layer=layer, color=color, cap=(True, True), uv_scale=(1, 3))
    if lod == 0 and pommel is not None:
        m.lathe([(r * 1.3, -.012), (r * 1.6, 0), (0, .010)][::-1], 7, o + R @ [0, y0, 0], bone, pommel, R=R @ rot('x', np.pi), color=GOLDC)


def guard_disc(m, lod, y, rx, rz, bone, R=np.eye(3), o=np.zeros(3), mat=(GOLD, GOLDC)):
    if lod == 0:
        m.lathe([(1, -.004), (1, .004), (0, .005)], 12, o + R @ [0, y, 0], bone, mat[0], R=R, squash=(rx, rz), color=mat[1])


def sword(m, kind, lod, bone='weapon', R=np.eye(3), o=None):
    o = rig.J['weapon'] if o is None else o
    B = dict(bone=bone, R=R, o=o)
    u = np.linspace(0, 1, 8)
    if kind == 'katana':
        edge_blade(m, lod, [(.09 + .72 * t, -.012 - .055 * t ** 1.8) for t in u], [.030 * (1 - .18 * t) * (1 - t ** 14) + .001 for t in u], **B)
        grip(m, lod, -.21, .075, .013, bone, (.12, .10, .13), LAMELLAR, R, o, None)
        guard_disc(m, lod, .080, .036, .040, bone, R, o, (IRON, (.22, .19, .17)))
    elif kind == 'keris':
        n = np.linspace(0, 1, 15 if lod == 0 else 5)
        wavy = .014 * np.sin(n * np.pi * 5.5) * (1 - n * .3) * (lod == 0)
        w = .052 * np.maximum(1 - n, 0) ** .75 * (1 + .7 * np.exp(-(n / .07) ** 2)) + .002
        rows = np.stack([np.stack([0 * n, .06 + .50 * n, wavy + d * w / 2], 1) for d in (-1, 0, 1)], 1)
        for f in (1, -1):
            rr = rows.copy()
            rr[:, 1, 0] = f * .004
            m.grid(rr @ R.T + o, (1, 3), flip=f < 0, layer=IRON, color=(.52, .50, .48), bones=bone)
        grip(m, lod, -.055, .055, .014, bone, (.40, .22, .11), WOOD, R, o)
        guard_disc(m, lod, .058, .020, .036, bone, R, o)
    elif kind in ('parang', 'mandau'):  # bilah melebar ke ujung
        edge_blade(m, lod, [(.07 + .52 * t, -.012 + .020 * t - .050 * max(t - .75, 0)) for t in u], [.028 + .030 * t ** 1.4 - .055 * max(t - .8, 0) for t in u], thick=.006, **B)
        grip(m, lod, -.075, .065, .015, bone, (.78, .68, .50) if kind == 'mandau' else (.36, .20, .11), WOOD, R, o, None)
        if kind == 'mandau' and lod < 2:
            tassel(m, o + R @ [0, -.075, 0], .11, .024, bone, (.60, .10, .06), 0, by(lod, 6, 4), R=R)
    elif kind == 'kampilan':  # pedang besar Visayas, ujung bercabang
        edge_blade(m, lod, [(.09 + .80 * t, -.014) for t in u], [.026 + .040 * t for t in u], thick=.006, **B)
        grip(m, lod, -.14, .08, .015, bone, (.34, .18, .10), WOOD, R, o)
        if lod < 2:
            m.box(o + R @ [0, .082, .004], (.020, .018, .110), bone, WOOD, R=R, color=(.30, .16, .09))
            tassel(m, o + R @ [0, -.14, 0], .12, .028, bone, (.62, .10, .06), 0, by(lod, 6, 4), R=R)
    elif kind in ('krabi', 'dao'):
        c = .045 if kind == 'krabi' else .060
        edge_blade(m, lod, [(.08 + .66 * t, -.010 - c * t ** 2) for t in u], [.028 + .012 * np.sin(np.pi * t) - .034 * max(t - .86, 0) / .14 + .001 for t in u], **B)
        grip(m, lod, -.10 if kind == 'dao' else -.16, .070, .013, bone, (.50, .12, .08) if kind == 'dao' else (.36, .20, .11), CLOTH if kind == 'dao' else WOOD, R, o)
        guard_disc(m, lod, .074, .032, .040, bone, R, o)
        if kind == 'dao' and lod == 0:
            tassel(m, o + R @ [0, -.10, 0], .10, .018, bone, (.62, .10, .06), 0, 6, R=R)
    elif kind == 'espada':  # pedang lurus bermata dua dengan palang silang
        t = np.linspace(0, 1, by(lod, 7, 4, 2))
        w = .044 * (1 - .40 * t) * np.sqrt(np.maximum(1 - t ** 16, 0)) + .001
        for f in (1, -1):
            m.grid(np.stack([np.stack([0 * t + x * f, .07 + .80 * t, z * w / 2], 1) for x, z in ((0, -1), (.005, 0), (0, 1))], 1) @ R.T + o, (1, 3), flip=f < 0, layer=IRON, color=STEEL, bones=bone)
        grip(m, lod, -.105, .060, .013, bone, (.26, .14, .09), LEATHER, R, o, None)
        if lod < 2:
            m.box(o + R @ [0, .066, 0], (.016, .015, .200), bone, IRON, R=R, color=IRONC)
        if lod == 0:
            m.lathe([(0, -.022), (.020, -.014), (.026, 0), (.020, .014), (0, .022)], 10, o + R @ [0, -.120, 0], bone, IRON, R=R, color=STEEL)
            a = np.linspace(-np.pi / 2, np.pi / 2, 7)  # cincin pelindung jari di depan palang
            rope(m, np.stack([0 * a, .072 + .036 * np.cos(a), .036 * np.sin(a)], 1) @ R.T + o, .0045, bone, 4, layer=IRON, color=IRONC)
    else:  # talwar, kilij, dan pedang stepa
        edge_blade(m, lod, [(.07 + .68 * t - .03 * t ** 3, -.008 - .15 * t ** 2.1) for t in u], [.028 + .008 * t - .034 * max(t - .85, 0) / .15 + .001 for t in u], **B)
        grip(m, lod, -.085, .060, .012, bone, (.74, .56, .26), GOLD, R, o)
        if lod < 2:
            m.box(o + R @ [0, .064, .002], (.018, .014, .100), bone, GOLD, R=R, color=GOLDC)


LEFT = rig.turn([0, 1, 0], [0, 0, 1], [0, 0, 1], [0, -1, 0])  # bilah di tangan kiri: sepanjang +z, mata ke arah buku jari


def pole(m, lod, y0, y1, r, color=WOODC, seg=(7, 4, 3)):
    g = rig.J['weapon']
    m.tube([g + [0, y, 0] for y in ((y0, (y0 + y1) / 2, y1) if lod == 0 else (y0, y1))], [r] * by(lod, 3, 2, 2), by(lod, *seg), axes=AX, bones='weapon', layer=WOOD, color=color, uv_scale=(1, 6), cap=(lod == 0, False))


def spearhead(m, lod, y, long, wide, color=STEEL):
    g = rig.J['weapon']
    if lod == 2:
        m.box(g + [0, y + long / 2, 0], (.05, long, .012), 'weapon', IRON, taper=.1, color=color)
        return
    b = [(0, .011, .009), (.12, .012, .008), (.32, wide, .009), (.60, wide * .8, .007), (1, .002, .002)]
    m.tube([g + [0, y + long * k, 0] for k, *_ in b], [q[1:] for q in b], by(lod, 8, 4), axes=AX, bones='weapon', layer=IRON, color=color)
    m.lathe([(.017, y - .04), (.021, y - .01), (.013, y + .01)], by(lod, 8, 4), g, 'weapon', GOLD, color=GOLDC)


def bow_shape(m, lod, kind):
    """Busur digenggam di z = 0; ujungnya melengkung ke arah tali (+y pada sikap diam)."""
    c, b = rig.J['hand_L'] + rig.FIST, 'hand_L'
    if kind == 'yumi':  # busur panjang Jepang, genggaman di sepertiga bawah
        pts, color, layer, r = [(-.70, .16), (-.62, .10), (-.40, .010), (-.12, -.004), (.0, 0), (.30, -.040), (.70, -.045), (1.05, .030), (1.30, .130), (1.38, .16)], (.16, .07, .05), LEATHER, .012
    elif kind == 'busurpanjang':  # bambu lurus
        pts, color, layer, r = [(-.78, .16), (-.60, .090), (-.32, .020), (0, 0), (.32, .020), (.60, .090), (.78, .16)], (.62, .42, .20), WOOD, .012
    else:  # busur komposit melengkung balik
        pts, color, layer, r = [(-.58, .16), (-.53, .100), (-.46, .035), (-.30, -.018), (-.12, -.020), (0, 0), (.12, -.020), (.30, -.018), (.46, .035), (.53, .100), (.58, .16)], (.42, .16, .09), LEATHER, .013
    q = np.array([c + [0, y, z] for z, y in pts])
    if lod == 2:
        q = q[[0, len(q) // 2, -1]]
    elif lod == 1:
        q = q[[0, len(q) // 4, len(q) // 2, -1 - len(q) // 4, -1]]
    w = r * (1 - .55 * np.abs(np.linspace(-1, 1, len(q))) ** 2)
    m.tube(q, np.stack([w * 1.25, w * .75], 1), by(lod, 7, 4, 3), axes=None, bones=b, layer=layer, color=color, uv_scale=(1, 6), cap=(lod < 2, lod < 2))
    if lod == 0:
        m.tube([c + [0, 0, -.06], c + [0, 0, .06]], [(.017, .015)] * 2, 7, bones=b, layer=CLOTH, color=(1, 1, 1), team=.8, uv_scale=(1, 3))
    if lod < 2:  # tali: tengahnya mengikuti jari penarik
        for end in (q[0], q[-1]):
            m.tube([end, rig.J['aux']], [.0022] * 2 if lod == 0 else [.004] * 2, 3, bones=[(('hand_L', 1.),), (('aux', 1.),)], layer=PLAIN, color=(.92, .88, .78))


def arrow(m, lod, long=.82):
    if lod == 2:
        return
    g = rig.J['weapon']
    m.tube([g, g + [0, long, 0]], [.0042] * 2, by(lod, 5, 3), axes=AX, bones='weapon', layer=WOOD, color=(.80, .62, .36))
    m.lathe([(.0085, 0), (.007, .018), (0, .055)], 4, g + [0, long, 0], 'weapon', IRON, squash=(1, .4), color=STEEL)
    if lod == 0:
        for a in (0, 2.1, 4.2):
            d = np.array([np.sin(a), 0, np.cos(a)])
            p = [[g + [0, .03, 0], g + [0, .03, 0] + d * .016], [g + [0, .13, 0], g + [0, .115, 0] + d * .014]]
            for f in (False, True):
                m.grid(p, flip=f, layer=HAIR, color=WHITE, bones='weapon')


def quiver(m, lod, kind='punggung'):
    c, d = np.array([-.06, 1.20, -.165]), rig.unit([-.42, 1, -.06])
    if lod == 2:
        return
    m.tube([c - d * .26, c + d * .10, c + d * .20], [(.040, .034), (.050, .042), (.056, .046)], by(lod, 9, 4), bones='chest', layer=LEATHER, color=(.42, .22, .13), cap=(True, True))
    for i, (x, z) in enumerate([(0, 0), (.022, .012), (-.022, .010), (.010, -.018), (-.014, -.014)] if lod == 0 else [(0, 0)]):
        q = c + d * .18 + [x, 0, z]
        m.tube([q, q + d * .15, q + d * .20], [(.004, .004), (.013, .013), (.010, .010)] if lod == 0 else [.02, .03, .02], by(lod, 4, 3), bones='chest', layer=HAIR, color=WHITE if i % 2 == 0 else (.70, .20, .12), cap=(False, True))


def weapon(m, kind, lod):
    g = rig.J['weapon']
    if kind == 'tombak':
        return ag.spear(m, lod)
    if kind == 'naginata':
        return ag.naginata(m, lod)
    if kind == 'yari':  # tombak panjang ashigaru
        pole(m, lod, -1.3, 1.55, .0145, (.20, .10, .07))
        spearhead(m, lod, 1.55, .26, .020)
    elif kind == 'tombakpanjang':  # tombak infanteri daratan, berumbai
        pole(m, lod, -1.05, 1.26, .0145, (.46, .28, .15))
        spearhead(m, lod, 1.27, .28, .030)
        if lod < 2:
            tassel(m, g + [0, 1.22, 0], .15, .042, 'weapon', (.68, .09, .06), 0, by(lod, 9, 5))
    elif kind == 'glaif':  # guandao, ngao, dan tombak berbilah
        pole(m, lod, -1.02, 1.04, .0155, (.40, .13, .09))
        u = np.linspace(0, 1, 8)
        edge_blade(m, lod, [(1.05 + .46 * t, -.022 - .060 * t ** 2.4) for t in u], [.030 + .055 * np.sin(np.pi * min(t * 1.05, 1) ** .8) * (1 - .3 * t) for t in u], 'weapon', o=g, thick=.006)
        if lod < 2:
            m.lathe([(.022, 1.00), (.028, 1.02), (.020, 1.06)], by(lod, 9, 4), g, 'weapon', GOLD, color=GOLDC)
            tassel(m, g + [0, 1.0, 0], .12, .036, 'weapon', (.68, .09, .06), 0, by(lod, 8, 4))
    elif kind == 'tongkat':  # tongkat besi biksu
        pole(m, lod, -.95, 1.10, .017, (.34, .20, .12))
        if lod < 2:
            for y in (-.93, 1.0):
                m.lathe([(.020, y), (.023, y + .02), (.023, y + .10), (.020, y + .12)], by(lod, 8, 4), g, 'weapon', IRON, color=IRONC)
    elif kind == 'tombakkuda':  # tombak kavaleri berpanji
        pole(m, lod, -1.15, 2.05, .0165, (.44, .26, .14))
        spearhead(m, lod, 2.05, .30, .026)
        n = by(lod, 6, 3, 2)
        u = np.linspace(0, 1, n)
        for f in (False, True) if lod < 2 else (False,):
            m.grid([np.stack([.018 * np.sin(u * 7) * (lod == 0), np.full(n, 1.98) - .04 * u - (.17 * (1 - u) + .02) * k, -.42 * u], 1) + g for k in (0, 1)], (2, 1), flip=f, layer=CLOTH, team=.95, bones='weapon')
    elif kind == 'galahpelantak':  # tongkat pelantak dan sumbu api awak meriam
        pole(m, lod, -.90, .95, .015, (.52, .36, .20))
        if lod < 2:
            m.lathe([(.034, .94), (.040, 1.00), (.036, 1.10), (0, 1.11)], by(lod, 9, 4), g, 'weapon', FUR, color=(.62, .54, .42))
    elif kind == 'krabiganda':
        sword(m, 'krabi', lod)
        sword(m, 'krabi', lod, 'hand_L', LEFT, rig.J['hand_L'] + rig.FIST)
    elif kind in ('komposit', 'yumi', 'busurpanjang'):
        bow_shape(m, lod, kind)
        arrow(m, lod, .82 if kind != 'yumi' else .92)
        quiver(m, lod)
    elif kind == 'busursilang':
        m.tube([g + [0, y, 0] for y in (-.36, -.20, -.04, .30, .56)], [(.018, .034), (.018, .026), (.020, .024), (.018, .022), (.017, .020)][: 5], by(lod, 7, 4, 3), axes=AX, bones='weapon', layer=WOOD, color=(.40, .24, .13), cap=(True, True))
        x = np.linspace(-1, 1, by(lod, 9, 5, 3))
        q = np.stack([.36 * x, .55 - .16 * x ** 2, -.022 + 0 * x], 1) + g
        m.tube(q, [(.010, .014)] * len(x), by(lod, 6, 4, 3), axes=(Y, Z), bones='weapon', layer=LEATHER, color=(.22, .12, .09), cap=(True, True))
        if lod < 2:
            for e in (q[0], q[-1]):
                m.tube([e, g + [0, .10, -.026]], [.003] * 2, 3, bones='weapon', layer=PLAIN, color=(.90, .86, .76))
            m.tube([g + [0, .10, -.030], g + [0, .62, -.030]], [.005] * 2, 4, axes=AX, bones='weapon', layer=WOOD, color=(.80, .62, .36))
            m.box(g + [0, -.02, .045], (.010, .10, .012), 'weapon', IRON, color=IRONC)
    elif kind in ('istinggar', 'senapantangan'):
        short = kind == 'senapantangan'  # laras perunggu di ujung galah
        end = .72 if short else .92
        m.tube([g + [0, y, z] for y, z in ((-.34, .040), (-.24, .030), (-.08, .008), (.10, .004), (end - .16, .004))], [(.020, .042), (.019, .034), (.019, .024), (.018, .022), (.015, .016)], by(lod, 7, 4, 3), axes=AX, bones='weapon', layer=WOOD, color=(.42, .24, .13), cap=(True, True))
        m.tube([g + [0, y, -.018] for y in (.02 if not short else .30, end - .04, end)], [(.015, .015), (.013, .013), (.017, .017)] if not short else [(.024, .024), (.020, .020), (.026, .026)], by(lod, 8, 4, 3), axes=AX, bones='weapon', layer=IRON, color=(.30, .29, .30) if not short else BRASS, cap=(True, True))
        if lod == 0:
            for y in (.16, .36, .56):
                if y < end - .1:
                    m.lathe([(.024, y), (.026, y + .008), (.024, y + .016)], 8, g + [0, 0, -.006], 'weapon', GOLD, color=GOLDC)
            m.tube([g + [.020, .03, -.02], g + [.026, .07, -.045], g + [.020, .10, -.035]], [.004, .004, .003], 4, bones='weapon', layer=IRON, color=BRASS)
            m.tube([g + [-.004, -.03, .030], g + [-.004, .02, .062], g + [-.004, .06, .034]], [.004] * 3, 4, bones='weapon', layer=IRON, color=IRONC)
        if lod < 2:  # tabung mesiu di dada
            m.tube([(.12, 1.10, .150), (.02, 1.02, .165), (-.10, 1.08, .150)], [(.018, .018), (.022, .022), (.014, .014)], by(lod, 7, 4), bones='chest', layer=LEATHER, color=(.30, .17, .10), cap=(True, True))
    elif kind == 'sumpit':
        m.tube([g + [0, y, 0] for y in (0, .9, 1.75)], [.013, .012, .012], by(lod, 8, 4, 3), axes=AX, bones='weapon', layer=WOOD, color=(.34, .20, .11), uv_scale=(1, 6), cap=(True, True))
        if lod < 2:
            m.tube([g + [.016, y, 0] for y in (1.62, 1.72, 1.80, 1.93)], [(.004, .010), (.004, .022), (.004, .018), (.001, .002)], by(lod, 6, 4), axes=AX, bones='weapon', layer=IRON, color=STEEL)
            m.tube([(.150, .98, -.02), (.165, 1.12, -.03)], [.030, .032], by(lod, 9, 4), bones='hips', layer=WOOD, color=(.66, .48, .24), cap=(True, True))  # tabung anak sumpit
    elif kind == 'lembing':
        pole(m, lod, -.70, .72, .0105, (.62, .44, .24))
        spearhead(m, lod, .72, .20, .018)
        if lod < 2:  # cadangan di tangan kiri
            c = rig.J['hand_L'] + rig.FIST
            for dx, dy in ((-.008, 0), (.012, .010), (.002, -.016)) if lod == 0 else ((0, 0),):
                m.tube([c + [dx, dy, -.62], c + [dx, dy, .62], c + [dx, dy, .80]], [(.009, .009), (.009, .009), (.001, .001)], by(lod, 5, 3), bones='hand_L', layer=WOOD, color=(.60, .42, .24))
    else:
        sword(m, kind, lod)


WEAPONS = ('tombak', 'naginata', 'yari', 'tombakpanjang', 'glaif', 'tongkat', 'tombakkuda', 'galahpelantak', 'krabiganda', 'komposit', 'yumi', 'busurpanjang', 'busursilang', 'istinggar', 'senapantangan', 'sumpit', 'lembing', 'katana', 'keris', 'parang', 'mandau', 'kampilan', 'dao', 'talwar', 'espada')


# ---------- tambahan ----------
def extra(m, kind, lod):
    if kind == 'sashimono':  # panji punggung samurai
        m.tube([(0, 1.22, -.150), (0, 2.42, -.165)], [.008] * 2, by(lod, 5, 3, 3), bones='chest', layer=WOOD, color=(.12, .08, .06))
        n = by(lod, 5, 3, 2)
        u = np.linspace(0, 1, n)
        for f in (False, True):
            m.grid([np.stack([.30 * u, np.full(n, y), -.165 + .014 * np.sin(u * 5 + y * 3) * (lod == 0)], 1) for y in np.linspace(2.40, 1.72, by(lod, 5, 2, 2))], (2, 3), flip=f, layer=CLOTH, team=.95, bones='chest')
        if lod < 2:
            for f in (False, True):
                m.grid([[(.09, 2.24, -.168 - (.006 if f else -.012)), (.21, 2.24, -.168 - (.006 if f else -.012))], [(.09, 2.12, -.168 - (.006 if f else -.012)), (.21, 2.12, -.168 - (.006 if f else -.012))]], flip=f, layer=CLOTH, color=WHITE, bones='chest')
    elif kind == 'jubahpanglima':  # selubung bahu panglima
        n = by(lod, 11, 5, 3)
        a = np.linspace(-1.35, 1.35, n) + np.pi
        rows = [(1.455, .150, .105, 0), (1.36, .220, .160, 0), (1.10, .245, .215, .2), (.80, .275, .270, .5), (.48, .300, .320, .8)]
        rows = by(lod, rows, (rows[0], rows[2], rows[4]), (rows[0], rows[4]))
        pts = [np.stack([rx * np.sin(a) * (1 + .03 * np.sin(a * 9) * k * (lod == 0)), np.full(n, y), rz * np.cos(a) * (1 + .06 * np.sin(a * 9) * k * (lod == 0))], 1) for y, rx, rz, k in rows]
        w = lambda p: two('chest', 'hips', smooth((1.15 - p[1]) / .4))
        for f in (False, True) if lod < 2 else (False,):
            m.grid(pts, (5, 5), flip=f, layer=SILK, team=.8, color=(1, .95, .9), bones=w)
        if lod == 0:
            rope(m, pts[-1], .009, w, 4, layer=GOLD, color=GOLDC)
    elif kind == 'panji':  # panji kerajaan pembawa bendera, di punggung
        m.tube([(0, 1.1, -.17), (0, 3.4, -.20)], [.013] * 2, by(lod, 6, 4, 3), bones='chest', layer=WOOD, color=(.32, .16, .09))
        n = by(lod, 9, 4, 2)
        u = np.linspace(0, 1, n)
        for f in (False, True):
            m.grid([np.stack([.06 * np.sin(u * 6 + y) * u * (lod < 2), np.full(n, y) - .05 * u, -.20 - 1.05 * u], 1) for y in np.linspace(3.32, 2.58, by(lod, 5, 2, 2))], (3, 2), flip=f, layer=CLOTH, team=1., bones='chest')
        if lod < 2:
            m.lathe([(.022, 0), (.030, .04), (0, .16)], by(lod, 8, 4), (0, 3.4, -.20), 'chest', GOLD, color=GOLDC)


EXTRAS = ('sashimono', 'jubahpanglima', 'panji')

# Anak panah yang tertancap: selalu ada di badan dan perisai, tetapi baru tampak setelah simulasi menyalakan bit-nya.
STUCK = [('chest', (.055, 1.30, .125), (.20, .34, 1)), ('chest', (-.080, 1.17, .118), (-.35, .22, 1)), ('chest', (-.03, 1.33, -.118), (-.15, .30, -1)), ('leg_R', (-.10, .78, .080), (-.20, .30, 1))]
STUCK_SHIELD = [((.075, .13, .10), (1, .25, .15)), ((.075, -.10, -.09), (1, .12, -.25))]


def stuck(lod, shielded):
    """Pasangan (nomor bit, mesh) untuk badan, atau untuk perisai."""
    out = []
    if lod == 2:  # dari jauh tidak terlihat
        return out
    spots = [(b, np.array(p), d) for b, p, d in STUCK] if not shielded else [('hand_L', rig.J['hand_L'] + rig.FIST + p, d) for p, d in STUCK_SHIELD]
    for i, (bone, p, d) in enumerate(spots):
        m, d = Mesh(), rig.unit(d)
        m.tube([p - d * .05, p + d * .52], [.0055 if lod == 0 else .010] * 2, by(lod, 5, 3), bones=bone, layer=WOOD, color=(.78, .60, .34))
        side = rig.unit(np.cross(d, [0, 1, .3]))
        for s in (side, np.cross(d, side)):
            for f in (False, True):
                m.grid([[p + d * .40 - s * .022, p + d * .40 + s * .022], [p + d * .52 - s * .026, p + d * .52 + s * .026]], flip=f, layer=HAIR, color=WHITE, bones=bone)
        out.append((4 + i if shielded else i, m))
    return out


# ---------- kuda ----------
def horse_mesh(lod):
    m = Mesh()
    n = by(lod, 14, 7, 5)
    J = rig.J
    coat = dict(layer=PLAIN, color=(1, 1, 1), uv_scale=(3, 6))
    trunk = [(-.86, 1.06, .07, .09), (-.80, 1.10, .17, .20), (-.62, 1.10, .235, .265), (-.38, 1.07, .245, .265), (-.10, 1.04, .250, .275), (.18, 1.045, .245, .280), (.42, 1.09, .215, .270), (.58, 1.13, .160, .215), (.68, 1.16, .07, .11)]
    trunk = by(lod, trunk, [trunk[i] for i in (0, 2, 4, 6, 8)], [trunk[i] for i in (0, 2, 6, 8)])
    m.tube([(0, y, z) for z, y, *_ in trunk], [q[2:] for q in trunk], n, axes=(X, Y), bones='k_badan', cap=(True, True), **coat)
    neckp = [((0, 1.12, .42), .150, .235, 0), ((0, 1.28, .60), .115, .195, .5), ((0, 1.46, .76), .090, .155, 1), ((0, 1.64, .88), .076, .125, 1), ((0, 1.76, .95), .070, .105, 1)]
    neckp = by(lod, neckp, [neckp[0], neckp[2], neckp[4]], [neckp[0], neckp[4]])
    m.tube([q[0] for q in neckp], [q[1:3] for q in neckp], n, bones=[two('k_badan', 'k_leher', q[3]) for q in neckp], cap=(False, True), **coat)
    head = [((0, 1.80, .86), .052, .070), ((0, 1.785, .95), .076, .108), ((0, 1.735, 1.06), .072, .104), ((0, 1.655, 1.18), .054, .076), ((0, 1.575, 1.29), .046, .060), ((0, 1.525, 1.36), .048, .058), ((0, 1.500, 1.395), .030, .036)]
    head = by(lod, head, [head[i] for i in (0, 2, 4, 6)], [head[1], head[6]])
    m.tube([q[0] for q in head], [q[1:] for q in head], by(lod, 12, 6, 4), bones='k_kepala', cap=(True, True), **coat)
    dark = (.30, .26, .24)
    if lod < 2:
        for s in (1, -1):
            m.tube([(s * .042, 1.855, .915), (s * .052, 1.915, .915), (s * .046, 1.965, .930)], [(.020, .012), (.022, .012), (.003, .003)], by(lod, 6, 3), bones='k_kepala', cap=(False, True), **coat)
            if lod == 0:
                m.lathe([(0, -.017), (.015, -.006), (.016, .004), (0, .016)], 8, (s * .068, 1.765, 1.045), 'k_kepala', PLAIN, color=(.03, .02, .02))
                m.lathe([(.010, 0), (0, .004)], 6, (s * .034, 1.535, 1.385), 'k_kepala', PLAIN, R=rot('z', -s * 1.1) @ rot('x', .5), color=(.05, .03, .03))
    # surai, jambul, dan ekor
    u = np.linspace(0, 1, by(lod, 8, 4, 2))
    top = np.stack([0 * u, 1.36 + .54 * u - .03 * np.sin(u * np.pi), .40 + .50 * u], 1)
    for s in (1, -1):
        low = top + np.stack([s * (.105 - .035 * u), -.15 - .03 * np.sin(u * 23) * (lod == 0), .045 + 0 * u], 1)
        m.grid([top + [0, .03, -.02], top + [s * .05, -.02, .0], low] if lod == 0 else [top + [0, .03, -.02], low], (7, 1), flip=s < 0, layer=HAIR, color=dark, bones=lambda p: two('k_badan', 'k_leher', smooth((p[1] - 1.2) / .3)))
    tail = [((0, 1.22, -.82), .030), ((0, 1.18, -.92), .050), ((0, 1.00, -.99), .070), ((0, .76, -1.01), .062), ((0, .52, -1.00), .010)]
    m.tube([q[0] for q in tail][:: by(lod, 1, 2, 4)], [q[1] for q in tail][:: by(lod, 1, 2, 4)], by(lod, 7, 4, 3), bones='k_ekor', layer=HAIR, color=dark, cap=(False, True), uv_scale=(2, 2))
    for leg, prof in (('kd', [(-.25, .080, .120), (.10, .078, .100), (.45, .056, .066), (.80, .042, .050), (1.0, .046, .052), (1.15, .034, .040), (1.6, .027, .034), (1.9, .031, .040), (2.0, .033, .042)]), ('kb', [(-.30, .095, .165), (.10, .098, .150), (.45, .072, .098), (.80, .044, .058), (1.0, .043, .060), (1.15, .035, .044), (1.6, .028, .036), (1.9, .032, .040), (2.0, .034, .042)])):
        for k in 'LR':
            a, b, c = (J[f'{leg}{i}_{k}'] for i in (1, 2, 3))
            pr = by(lod, prof, [prof[i] for i in (1, 3, 5, 8)], [prof[1], prof[8]])
            pts = [a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1) for t, *_ in pr]
            bones = [two('k_badan', f'{leg}1_{k}', smooth((t + .35) / .45)) if t < .5 else two(f'{leg}1_{k}', f'{leg}2_{k}', smooth((t - .86) / .28)) for t, *_ in pr]
            m.tube(pts, [q[1:] for q in pr], by(lod, 9, 5, 3), axes=AX, bones=bones, **coat)
            if lod < 2:
                m.tube([c + [0, .02, -.004], c + [0, -.045, .022], c + [0, -.075, .030], c + [0, -.128, .040]][:: by(lod, 1, 3)], [(.033, .042), (.031, .038), (.040, .047), (.052, .062)][:: by(lod, 1, 3)], by(lod, 9, 4), axes=AX, bones=f'{leg}3_{k}', layer=PLAIN, color=(.13, .10, .09), cap=(False, True))
    return m


def tack(lod, kind):
    """Pelana, kain, dan tali kekang; `berat` menambah zirah kuda."""
    m = Mesh()
    b = np.linspace(-1.95, 1.95, by(lod, 13, 7, 4))
    sweep = lambda r, z0, z1, k, cy=1.045: np.array([[(np.sin(t) * .255 * r, cy + np.cos(t) * .285 * r - max(0, abs(t) - 1.45) * .42, z) for t in b] for z in np.linspace(z0, z1, k)])
    m.grid(sweep(1.045, -.58, .30, by(lod, 5, 2, 2)), (5, 5), layer=CLOTH if kind == 'ringan' else SILK, team=.95, color=(1, .96, .92), bones='k_badan')
    if lod < 2:
        m.grid(sweep(1.075, -.30, .16, by(lod, 4, 2)), (3, 3), layer=LEATHER, color=(.38, .20, .11), bones='k_badan')
        for z, h in ((.17, .10), (-.31, .12)):  # pelana depan dan belakang
            a = np.linspace(-1.0, 1.0, by(lod, 7, 4))
            m.tube([(np.sin(t) * .235, 1.055 + np.cos(t) * .305 + h * np.cos(t) ** 6, z) for t in a], [(.026, .034)] * a.size, by(lod, 6, 4), bones='k_badan', layer=LEATHER, color=(.30, .15, .09), cap=(True, True))
        for s in (1, -1):  # sanggurdi dan tali kekang
            m.tube([(s * .275, 1.12, -.03), (s * .315, .84, .06), (s * .330, .58, .09)], [(.004, .012)] * 3, by(lod, 4, 3), bones='k_badan', layer=LEATHER, color=(.22, .13, .09))
            if lod == 0:
                m.tube([(s * .330 + .055 * np.sin(t), .555 + .065 * np.cos(t), .10) for t in np.linspace(0, 2 * np.pi, 9)], [(.006, .014)] * 9, 4, bones='k_badan', layer=IRON, color=STEEL)
                rope(m, [(s * .056, 1.560, 1.300), (s * .080, 1.50, 1.02), (s * .110, 1.46, .66), (s * .085, 1.46, .36)], .006, lambda p: two('k_leher', 'k_kepala', smooth((p[2] - .8) / .3)), 4, layer=LEATHER, color=(.20, .11, .08))
                for y, z, r in ((1.600, 1.250, .058), (1.780, .960, .086)):
                    rope(m, [(r * np.sin(t), y + r * 1.15 * np.cos(t) * .80, z + r * 1.15 * np.cos(t) * .60) for t in np.linspace(0, 2 * np.pi, 13)], .007, 'k_kepala', 4, layer=LEATHER, color=(.20, .11, .08))
        if lod == 0:  # rumbai dada warna faksi
            for x in np.linspace(-.13, .13, 5):
                tassel(m, np.array([x, 1.02 - x * x * 2, .655 - abs(x) * .6]), .12, .020, 'k_badan', (1, 1, 1), 1., 6)
    if kind == 'berat':
        mat = dict(layer=LAMELLAR, color=(.95, .92, .92), team=.30)
        m.grid(sweep(1.09, .22, .56, by(lod, 4, 2, 2), 1.075), (6, 3), bones='k_badan', **mat)
        m.grid(sweep(1.10, -.84, -.42, by(lod, 4, 2, 2), 1.075), (6, 3), bones='k_badan', **mat)
        a = np.linspace(-1.5, 1.5, by(lod, 9, 5, 3))
        chest = [np.stack([(.20 + .05 * k) * np.sin(a), 1.22 - .42 * k + 0 * a, .50 + (.20 - .02 * k) * np.cos(a)], 1) for k in np.linspace(0, 1, by(lod, 4, 2, 2))]
        m.grid(chest, (5, 4), bones='k_badan', **mat)
        nk = [((0, 1.20, .52), .135, .225), ((0, 1.46, .76), .102, .172), ((0, 1.70, .92), .085, .128)]
        arc = (np.pi * .62, np.pi * 2.38)
        m.tube([q[0] for q in nk], [q[1:] for q in nk], by(lod, 10, 5, 4), arc=arc, bones=[two('k_badan', 'k_leher', k) for k in (.1, 1, 1)], uv_scale=(5, 4), **mat)
        if lod < 2:  # chanfron
            a = np.linspace(-1.2, 1.2, by(lod, 7, 3))
            rows = [((0, 1.845, .960), .070), ((0, 1.760, 1.120), .074), ((0, 1.640, 1.240), .056), ((0, 1.570, 1.320), .050)]
            up = rig.unit([0, .72, .69])
            m.grid([np.array(c) + np.outer(np.sin(a), X) * r * 1.08 + np.outer(np.cos(a) - .55, up) * r * 1.1 for c, r in rows[:: by(lod, 1, 3)]], (2, 2), flip=False, layer=IRON, color=STEEL, bones='k_kepala')
            m.lathe([(.012, 0), (.020, .03), (.026, .08), (0, .14)], by(lod, 7, 4), (0, 1.86, .965), 'k_kepala', HAIR, color=(.68, .09, .06))
    return m


# ---------- gajah ----------
def elephant_mesh(lod):
    m = Mesh()
    n, hide = by(lod, 20, 9, 6), dict(layer=HIDE, color=(.62, .57, .54))
    trunk = [(-1.36, 1.66, .16, .22), (-1.24, 1.72, .38, .46), (-1.00, 1.76, .56, .62), (-.60, 1.74, .66, .74), (-.10, 1.72, .69, .78), (.35, 1.75, .65, .74), (.72, 1.80, .54, .64), (.96, 1.84, .38, .48), (1.08, 1.86, .20, .28)]
    trunk = by(lod, trunk, [trunk[i] for i in (0, 2, 4, 6, 8)], [trunk[i] for i in (0, 3, 6, 8)])
    m.tube([(0, y, z) for z, y, *_ in trunk], [q[2:] for q in trunk], n, axes=(X, Y), bones='g_badan', cap=(True, True), uv_scale=(5, 5), **hide)
    # kepala: dahi berbenjol dua
    head = [(.92, 2.02, .30, .34), (1.06, 2.08, .40, .46), (1.24, 2.10, .42, .48), (1.42, 2.04, .37, .42), (1.56, 1.94, .28, .32), (1.66, 1.88, .19, .22)]
    head = by(lod, head, [head[i] for i in (0, 2, 5)], [head[0], head[2], head[5]])
    p = m.tube([(0, y, z) for z, y, *_ in head], [q[2:] for q in head], by(lod, 18, 9, 6), axes=(X, Y), bones='g_kepala', cap=(True, True), uv_scale=(4, 3), **hide)
    if lod == 0:
        q = p['pos']
        q[:, 1] += .055 * np.exp(-((np.abs(q[:, 0]) - .16) / .11) ** 2 - ((q[:, 2] - 1.22) / .16) ** 2) * (q[:, 1] > 2.2)
    m.tube([(0, 1.72, 1.20), (0, 1.62, 1.42), (0, 1.60, 1.54)], [(.20, .14), (.15, .11), (.06, .05)], by(lod, 9, 5, 3), axes=(X, Y), bones='g_kepala', cap=(True, True), **hide)  # rahang
    tr = [((0, 1.92, 1.58), .185, 0), ((0, 1.72, 1.69), .160, .6), ((0, 1.48, 1.74), .136, 1.5), ((0, 1.25, 1.76), .118, 1.95), ((0, 1.02, 1.76), .102, 2.5), ((0, .80, 1.75), .088, 2.95), ((0, .58, 1.74), .074, 3.5), ((0, .42, 1.76), .064, 4), ((0, .30, 1.82), .056, 4)]
    tr = by(lod, tr, tr[::2], tr[::4])

    def bone(k):
        names = ('g_kepala', 'g_b1', 'g_b2', 'g_b3', 'g_b4')
        i = min(int(k), 3)
        return two(names[i], names[i + 1], k - i)
    m.tube([q[0] for q in tr], [(q[1], q[1] * .92) for q in tr], by(lod, 12, 6, 4), axes=AX, bones=[bone(q[2]) for q in tr], cap=(False, True), uv_scale=(3, 9), **hide)
    for s in (1, -1):
        k = 'L' if s > 0 else 'R'
        tusk = [((s * .17, 1.72, 1.50), .050), ((s * .23, 1.52, 1.76), .048), ((s * .25, 1.46, 2.02), .038), ((s * .21, 1.54, 2.26), .008)]
        m.tube([q[0] for q in tusk][:: by(lod, 1, 1, 3)], [q[1] for q in tusk][:: by(lod, 1, 1, 3)], by(lod, 9, 5, 3), bones='g_kepala', layer=PLAIN, color=(.92, .87, .74), cap=(False, True))
        if lod == 0:
            for q, r in ((tusk[1], .052), (((s * .245, 1.475, 1.90)), .046)):
                c = np.array(q[0] if isinstance(q[0], tuple) else q)
                m.lathe([(r, -.02), (r + .008, 0), (r, .02)], 9, c, 'g_kepala', GOLD, R=rig.turn([0, 1, 0], [0, 0, 1], [0, -.2, 1], [0, 1, .2]), color=GOLDC)
            m.lathe([(0, -.028), (.026, -.010), (.027, .008), (0, .026)], 8, (s * .355, 2.09, 1.42), 'g_kepala', PLAIN, color=(.05, .03, .02))
        t = np.linspace(0, 2 * np.pi, by(lod, 15, 8, 6))
        shape = lambda r: np.stack([s * (.37 + r * .30 * (1 - np.cos(t)) * .5), 2.12 + r * (.42 * np.sin(t) - .10 * (1 - np.cos(t))), 1.06 - r * .34 * (1 - np.cos(t)) * .5 + .02 * np.sin(t * 3) * r], 1)
        for f in (1, -1) if lod < 2 else (1,):
            m.grid([shape(r) for r in by(lod, (1, .6, .2), (1, .1), (1, .1))], (3, 2), flip=(s * f) > 0, bones=f'g_kuping_{k}', layer=HIDE, color=(.60, .52, .49) if f * 1 > 0 else (.66, .52, .48))
        for leg, prof in (('gd', [(-.30, .22, .30), (.10, .215, .255), (.60, .175, .200), (1.0, .160, .175), (1.5, .158, .168), (1.94, .182, .192), (2.10, .188, .200)]), ('gb', [(-.32, .24, .36), (.10, .235, .300), (.60, .185, .215), (1.0, .158, .172), (1.5, .154, .164), (1.94, .178, .188), (2.10, .184, .196)])):
            a, b = rig.J[f'{leg}1_{k}'], rig.J[f'{leg}2_{k}']
            c = np.array([b[0], .10, b[2] - .04])
            pr = by(lod, prof, [prof[i] for i in (1, 3, 6)], [prof[1], prof[6]])
            m.tube([a + (b - a) * q if q <= 1 else b + (c - b) * (q - 1) for q, *_ in pr], [q[1:] for q in pr], by(lod, 12, 6, 4), axes=AX, bones=[two('g_badan', f'{leg}1_{k}', smooth((q + .35) / .5)) if q < .5 else two(f'{leg}1_{k}', f'{leg}2_{k}', smooth((q - .84) / .32)) for q, *_ in pr], cap=(False, True), uv_scale=(3, 5), **hide)
            if lod == 0:
                for i in range(4):
                    g = -.9 + .6 * i
                    m.lathe([(.036, 0), (.030, .035), (0, .05)], 6, c + [.165 * np.sin(g), -.10, .175 * np.cos(g)], f'{leg}2_{k}', PLAIN, color=(.72, .64, .54))
    if lod < 2:
        m.tube([(0, 1.96, -1.32), (0, 1.60, -1.46), (0, 1.15, -1.48), (0, 1.00, -1.47)], [.045, .028, .020, .040], by(lod, 6, 3), bones='g_ekor', cap=(False, True), **hide)
    return m


def bake_man(m, parts, pose, at, body, arm):
    """Tempelkan orang dalam sikap tetap ke punggung gajah: lengan kanan dan senjatanya ikut tulang `arm`, sisanya `body`."""
    D = rig.solve(pose)
    for p in parts:
        pos = np.zeros_like(p['pos'])
        names = []
        for i, (v, w) in enumerate(zip(p['pos'], p['bones'])):
            pos[i] = sum(k * (D[b] @ np.append(v, 1))[:3] for b, k in w)
            b = max(w, key=lambda q: q[1])[0]
            names.append(((arm if b in ('arm_R', 'fore_R', 'hand_R', 'weapon', 'sode_R') else body, 1.),))
        q = dict(p, pos=pos + at, bones=names, normals=None)
        m.parts.append(q)


def riders(culture, lod, face, panglima=False):
    """Pawang di tengkuk dan penombak, atau panglima, di atas pelana gajah."""
    m = Mesh()
    sit = dict(foot_L=(.42, .62, .16), foot_R=(-.42, .62, .16), leg_front=(0, .45, 1), splay=.4, hips=(0, 0, 0), chest_pitch=.06, hold_R=0, edge=(0, 0, 1), elbow_R=(-.8, -.4, -.3))
    crew = [('tenggara_1' if culture != 'india' else 'india_1', 'topi_tembaga' if culture != 'india' else 'serban_faksi', None, dict(sit, grip=(-.26, 1.24, .30), shaft=(.1, .5, 1), fist_L=(.16, 1.08, .34)), (0, 1.46, .72), 'm1', 'm1_arm'),
            ({'tenggara': 'tenggara_2', 'india': 'india_2', 'nusantara': 'nusantara_2'}[culture], {'tenggara': 'caping', 'india': 'khud', 'nusantara': 'jamang'}[culture], 'tombakpanjang', dict(foot_L=(.16, .085, .10), foot_R=(-.16, .085, -.10), hips=(0, -.06, 0), chest_pitch=.04, grip=(-.34, 1.22, .16), shaft=(-.12, .62, .78), edge=(0, 0, 1), hold_R=0, fist_L=(.30, .98, .26), elbow_L=(.8, -.3, -.3)), (0, 2.60, -.30), 'm2', 'm2_arm')]
    if panglima:
        crew[1] = (f'{culture}_{3 if lod < 2 else 2}', {'tenggara': 'chada', 'india': 'serban_raja'}[culture], *crew[1][2:])
        if lod == 2 and culture == 'tenggara':  # hemat segitiga di jarak jauh
            crew[0] = (crew[0][0], 'jamang', *crew[0][2:])
    for bodyname, hat, arms, pose, at, b, arm in crew:
        k = Mesh()
        ag.neck_and_head(k, max(lod, 1), face)  # dari jarak gajah, kepala LOD1 sudah cukup rinci
        one = body(bodyname, min(lod + 1, 2) if lod else 1)
        k.parts += one.parts
        headgear(k, hat, max(lod, 1))
        if arms:
            weapon(k, arms, max(lod, 1))
        elif lod < 2:
            pole(k, 1, -.25, .35, .012)
        bake_man(m, k.parts, pose, np.array(at), b, arm)
    return m


def howdah(culture, lod, armored):
    m = Mesh()
    b = np.linspace(-1.75, 1.75, by(lod, 13, 7, 4))
    sweep = lambda r, z0, z1, k, drop=.34: np.array([[(np.sin(t) * .69 * r, 1.73 + np.cos(t) * .78 * r - max(0, abs(t) - 1.45) * drop, z) for t in b] for z in np.linspace(z0, z1, k)])
    cloth = SILK
    m.grid(sweep(1.03, -.92, .50, by(lod, 6, 3, 2)), (8, 7), layer=cloth, team=.95, color=(1, .95, .90), bones='g_badan')
    if lod < 2:
        for z0, z1 in ((-.94, -.84), (.42, .52)):
            m.grid(sweep(1.045, z0, z1, 2), (14, 1), layer=GOLD, color=GOLDC, bones='g_badan')
        # pelana kayu berpagar
        m.box((0, 2.56, -.28), (.92, .10, .98), 'g_badan', WOOD, color=(.46, .15, .09))
        for x in (-.43, .43):
            m.box((x, 2.74, -.28), (.05, .28, .98), 'g_badan', GOLD if armored else WOOD, color=GOLDC if armored else (.50, .30, .15))
        for z in (-.75, .19):
            m.box((0, 2.70, z), (.90, .20, .05), 'g_badan', GOLD if armored else WOOD, color=GOLDC if armored else (.50, .30, .15))
        for s in (1, -1):
            rope(m, [(s * .48, 2.52, -.10), (s * .72, 1.80, -.08), (s * .60, 1.20, -.06), (0, .93, -.05)], .022, 'g_badan', by(lod, 6, 4), layer=LEATHER, color=(.36, .22, .13))
        # hiasan dahi
        a = np.linspace(-1.0, 1.0, by(lod, 9, 4))
        face = lambda k: np.stack([(.43 - .22 * k) * np.sin(a), 2.52 - .55 * k - .05 * a * a, 1.24 + .32 * k + .10 * np.cos(a) - .06], 1)
        m.grid([face(k) for k in np.linspace(0, 1, by(lod, 5, 2))], (4, 4), flip=False, layer=cloth, team=.9, color=(1, .95, .9), bones='g_kepala')
        m.lathe([(.075, 0), (.060, .02), (.030, .03), (0, .05)], by(lod, 12, 5), (0, 2.26, 1.555), 'g_kepala', GOLD, R=rot('x', 1.15), color=GOLDC)
    else:
        m.box((0, 2.62, -.28), (.92, .26, .98), 'g_badan', WOOD, color=(.50, .30, .15))
    if armored:
        mat = dict(layer=LAMELLAR if culture != 'india' else MAIL, color=(.92, .88, .84) if culture != 'india' else (.74, .73, .72), team=.10)
        m.grid(sweep(1.075, .30, .84, by(lod, 5, 2, 2), .20), (10, 4), bones='g_badan', **mat)
        m.grid(sweep(1.07, -1.14, -.74, by(lod, 4, 2, 2), .20) * [1, .985, 1], (10, 4), bones='g_badan', **mat)
        head = [(1.00, 2.08, .405, .465), (1.20, 2.12, .440, .500), (1.40, 2.07, .400, .455), (1.56, 1.96, .305, .350), (1.67, 1.90, .215, .245)]
        head = by(lod, head, head[::2], head[::2])
        m.tube([(0, y, z) for z, y, *_ in head], [q[2:] for q in head], by(lod, 14, 7, 5), axes=(X, Y), arc=(-1.75, 1.75), bones='g_kepala', uv_scale=(7, 4), **mat)
        tr = [((0, 1.92, 1.58), .205, 0), ((0, 1.72, 1.70), .178, .6), ((0, 1.48, 1.755), .154, 1.5), ((0, 1.25, 1.775), .134, 1.95)]
        names = ('g_kepala', 'g_b1', 'g_b2', 'g_b3')
        m.tube([q[0] for q in tr][:: by(lod, 1, 3, 3)], [q[1] for q in tr][:: by(lod, 1, 3, 3)], by(lod, 10, 5, 4), axes=AX, arc=(-1.7, 1.7), bones=[two(names[min(int(q[2]), 2)], names[min(int(q[2]), 2) + 1], q[2] - min(int(q[2]), 2)) for q in tr][:: by(lod, 1, 3, 3)], uv_scale=(4, 4), **mat)
        if lod < 2:
            for s in (1, -1):  # pisau di gading
                q = np.array([s * .215, 1.535, 2.22])
                m.tube([q, q + [-s * .02, .10, .22], q + [-s * .05, .22, .34]], [(.018, .030), (.010, .026), (.001, .002)], by(lod, 6, 3), bones='g_kepala', layer=IRON, color=STEEL)
    return m


# ---------- meriam, roket, dan pelontar ----------
def wheel(m, lod, c, r, seg=14, spokes=8):
    c = np.asarray(c, float)
    t = np.linspace(0, 2 * np.pi, by(lod, seg, 8, 6) + 1)
    m.tube([c + [0, r * np.cos(a), r * np.sin(a)] for a in t], [(.045, .05)] * t.size, by(lod, 6, 4, 3), axes=None, bones='dudukan', layer=WOOD, color=(.40, .25, .14))
    if lod < 2:
        for i in range(by(lod, spokes, 4)):
            a = i * 2 * np.pi / by(lod, spokes, 4)
            m.tube([c, c + [0, r * np.cos(a), r * np.sin(a)]], [(.022, .028)] * 2, by(lod, 5, 3), axes=None, bones='dudukan', layer=WOOD, color=(.46, .29, .16))
        m.lathe([(.075, -.09), (.085, 0), (.075, .09), (0, .10)], by(lod, 10, 5), c, 'dudukan', IRON, R=rot('z', np.pi / 2), color=IRONC)


def machine(kind, lod):
    m = Mesh()
    beam = lambda a, b, w, color=(.42, .27, .15), bone='dudukan': m.tube([a, b], [(w, w)] * 2, 4, axes=None, bones=bone, layer=WOOD, color=color, cap=(True, True))
    if kind in ('meriam', 'meriam_besar'):
        k = 1.0 if kind == 'meriam' else 1.28
        prof = [(-.62, .035), (-.58, .060), (-.52, .030), (-.48, .135), (-.42, .150), (-.36, .135), (-.10, .125), (.06, .130), (.10, .140), (.14, .122), (.60, .104), (.98, .094), (1.02, .115), (1.12, .120), (1.14, .062), (1.02, .058)]
        prof = by(lod, prof, [prof[i] for i in (0, 4, 8, 11, 13, 15)], [prof[0], prof[4], prof[13]])
        m.lathe([(r * k, y * k) for y, r in prof], by(lod, 18, 9, 6), (0, .78, 0), 'laras', IRON, R=rot('x', np.pi / 2 - .06), color=BRASS if kind == 'meriam' else (.36, .35, .36))
        for s in (1, -1):
            wheel(m, lod, (s * .46, .50, .05), .48)
            beam((s * .17, .74, .30), (s * .15, .16, -1.45), .070)
        m.box((0, .50, .05), (.92, .10, .12), 'dudukan', WOOD, color=(.36, .22, .12))
        if lod < 2:
            m.box((0, .30, -1.05), (.32, .08, .16), 'dudukan', WOOD, color=(.36, .22, .12))
    elif kind == 'cetbang':  # meriam putar perunggu di atas dudukan
        prof = [(-.42, .024), (-.38, .034), (-.20, .024), (-.16, .066), (-.06, .078), (.06, .078), (.10, .066), (.50, .052), (.86, .046), (.90, .062), (.98, .064), (.985, .030), (.88, .028)]
        prof = by(lod, prof, [prof[i] for i in (0, 4, 7, 10, 12)], [prof[0], prof[4], prof[10]])
        m.lathe([(r, y) for y, r in prof], by(lod, 16, 8, 5), (0, .86, 0), 'laras', GOLD, R=rot('x', np.pi / 2 - .05), color=BRASS)
        for a in np.arange(3) * 2 * np.pi / 3 + np.pi / 3:
            beam((0, .70, 0), (.52 * np.sin(a), .03, .52 * np.cos(a)), .045)
        if lod < 2:
            m.lathe([(.075, .60), (.095, .66), (.060, .74), (.045, .82)], by(lod, 10, 5), (0, 0, 0), 'dudukan', IRON, color=IRONC)
            for s in (1, -1):
                m.tube([(s * .045, .72, 0), (s * .105, .80, 0), (s * .095, .90, 0)], [(.014, .022)] * 3, by(lod, 6, 3), bones='dudukan', layer=IRON, color=IRONC)
            m.box((0, .13, -.62), (.38, .26, .28), 'dudukan', WOOD, color=(.44, .28, .15))  # peti isian
    elif kind in ('hwacha', 'roket'):  # rak roket di atas gerobak
        w, h, cols, rows = (1.02, .62, 8, 5) if kind == 'hwacha' else (.80, .50, 6, 4)
        R = rot('x', -.38)
        c = np.array([0, 1.12, .05])
        m.box(c, (w, h, .52), 'laras', WOOD, R=R, color=(.52, .30, .16))
        if lod < 2:
            m.box(c + R @ [0, 0, .27], (w * .97, h * .94, .02), 'laras', WOOD, R=R, color=(.16, .10, .07))
            for i in range(by(lod, cols, 4)):
                for j in range(by(lod, rows, 3)):
                    q = c + R @ [(-.5 + (i + .5) / by(lod, cols, 4)) * w * .90, (-.5 + (j + .5) / by(lod, rows, 3)) * h * .86, .26]
                    d = R @ [0, 0, 1.]
                    m.tube([q, q + d * .16, q + d * .24], [(.016, .016), (.013, .013), (.001, .001)], by(lod, 4, 3), bones='laras', layer=IRON, color=STEEL if (i + j) % 2 else (.66, .12, .08))
        for s in (1, -1):
            wheel(m, lod, (s * (w / 2 + .10), .46, 0), .45)
            beam((s * .28, .66, .20), (s * .24, .58, -1.35), .045)
        m.box((0, .62, 0), (w + .10, .08, .60), 'dudukan', WOOD, color=(.40, .25, .14))
    elif kind == 'manjanik':  # pelontar pemberat
        for s in (1, -1):
            for z in (-.95, .95):
                beam((s * .62, .06, z), (s * .40, 2.15, 0), .075)
            beam((s * .62, .08, -1.15), (s * .62, .08, 1.15), .085)
        beam((-.46, 2.15, 0), (.46, 2.15, 0), .070)
        o = np.array([0, .72, 0])  # lengan berputar pada tulang `laras`; bentuknya digeser di pivot()
        up = np.array([0, 1.43, 0])
        m.tube([o + up + [0, -.62, 1.02], o + up, o + up + [0, 1.10 - 2.2, -2.05]], [(.085, .10), (.080, .09), (.040, .045)], by(lod, 7, 5, 4), axes=(X, Y), bones='laras', layer=WOOD, color=(.46, .30, .17), cap=(True, True))
        m.box(o + up + [0, -1.05, 1.10], (.72, .66, .60), 'laras', WOOD, color=(.36, .22, .13))
        if lod < 2:
            m.lathe([(.0, -.13), (.11, -.06), (.12, .04), (0, .13)], by(lod, 9, 5), o + up + [0, -1.25, -2.10], 'laras', PLAIN, color=(.50, .48, .45))
            for y, z in ((.75, .62), (1.45, .31)):
                for s in (1, -1):
                    beam((s * (.62 - .11 * y), y, -z), (s * (.62 - .11 * y), y, z), .045)
    return m


MACHINES = ('meriam', 'meriam_besar', 'cetbang', 'hwacha', 'roket', 'manjanik')
