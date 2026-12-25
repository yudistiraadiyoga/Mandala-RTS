"""Bangun potret 3D: kepala semua tokoh, topi istana, busana dari dada ke atas, janggut, dan lukisan wajah 512 px.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_faces.py -- potret|lukisan game/assets/models daftar.json
Daftar orangnya datang dari game/src/data/portraits.js lewat scripts/build-models.mjs, jadi hanya ada satu sumber.
"""
import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np

import armor_gen as ag
import face_gen as fg
import glb
import kit_gen as kit
import poses
import rig
from armor_gen import rope
from build_kit import bake
from common import check_open_face, head_at, log, mean_face, reset, save_strip
from kit_gen import GOLDC, WHITE, cap, disc, rings, turban
from meshkit import Mesh, smooth
from textures import BATIK, CLOTH, GOLD, HAIR, PLAIN, SILK

E = rig.EYE
PX = 512
KEEP = 1.10  # yang di bawah dada tidak terlihat di potret

# Busana istana: resepnya sama bentuknya dengan BODY di kit_gen.py. `kalung`, `naga`, dan `mutiara` hanya ada di sini.
COMMON = dict(hem=.6, sabuk=1., kaki='celana', celana=(CLOTH, WHITE, 0), alas='polos')
COURT = {
    'istana_melayu': dict(COMMON, baju=(SILK, (1, .90, .66), .75), lengan=2, kalung=1),
    'istana_tenggara': dict(COMMON, baju=(SILK, (.96, .84, .58), .50), lengan=2, kelat=True, kalung=2),
    'istana_tiongkok': dict(COMMON, baju=(SILK, (.98, .76, .30), .30), lengan=2, lebar=True, naga=True),
    'istana_korea': dict(COMMON, baju=(SILK, (.74, .13, .11), .35), lengan=2, lebar=True, naga=True),
    'istana_india': dict(COMMON, baju=(SILK, (1, .94, .84), .55), lengan=2, silang=True, selempang=(SILK, (.94, .78, .42), .10), mutiara=True),
    'istana_persia': dict(COMMON, baju=(SILK, (.90, .84, .72), .70), lengan=2, silang=True, mutiara=True),
    'istana_stepa': dict(COMMON, baju=(SILK, (.94, .82, .62), .65), lengan=2, silang=True, bulu=True),
    'istana_portugal': dict(COMMON, baju=(SILK, (.34, .10, .12), .30), lengan=2, lebar=True, bulu=True, salib=True),
    'ratu_portugal': dict(COMMON, baju=(SILK, (.42, .12, .16), .30), lengan=2, lebar=True, mutiara=True),
    'ratu_tenggara': dict(COMMON, baju=(SILK, (1, .92, .80), .60), lengan=1, selempang=(SILK, (.96, .80, .46), .25), kelat=True, kalung=2),
    'ratu_timur': dict(COMMON, baju=(SILK, (.96, .90, .86), .55), lengan=2, silang=True, lebar=True),
    'ratu_india': dict(COMMON, baju=(SILK, (.98, .88, .78), .70), lengan=1, selempang=(SILK, (.98, .86, .60), .35), mutiara=True, kalung=1),
    'ratu_stepa': dict(COMMON, baju=(SILK, (.96, .84, .72), .70), lengan=2, silang=True, bulu=True, mutiara=True),
}
for c in ('nusantara', 'tenggara', 'tiongkok', 'korea', 'jepang', 'india', 'persia', 'stepa', 'portugal'):
    COURT[f'rakyat_{c}'] = {k: v for k, v in kit.BODY[f'{c}_1'].items() if k not in ('zirah', 'rok', 'bilah')}
COURT['rahib'] = dict(kit.BODY['biksu_tibet'])
COURT['rahib_fransiskan'] = dict(COMMON, baju=(CLOTH, (.40, .30, .21), 0), lengan=2, lebar=True)
for S in COURT.values():
    if S.pop('silang', False):
        S['kerah'] = True


def chain(m, r, drop, thick, n=33, **kw):
    """Kalung yang jatuh mengikuti dada."""
    t = np.linspace(0, 2 * np.pi, n)
    f = np.maximum(np.cos(t), 0)
    rope(m, np.stack([r * np.sin(t), 1.470 - drop * f ** .7 - .012 * np.sin(t) ** 2, -.012 + np.where(np.cos(t) > 0, .094 + drop * .30, .080) * np.cos(t)], 1), thick, 'chest', 6, **kw)


def shoulders(m):
    """Otot dari leher ke bahu, menyambung lengan dan dada yang terbuka."""
    n0 = len(m.parts)
    for s in (1, -1):
        m.tube([(s * .040, 1.476, -.026), (s * .090, 1.436, -.020), (s * .145, 1.408, -.012), (s * .192, 1.380, -.008), (s * .216, 1.330, -.004)], [(.028, .038), (.034, .056), (.044, .064), (.050, .066), (.040, .054)], 14, bones='chest', cap=(True, True))
    ag.skin(m, n0)


def dress(name):
    if name in ('istana_nusantara', 'ratu_nusantara', 'istana_jepang'):
        m = ag.robe(name.split('_')[1], None, name.startswith('ratu'))
        if name == 'istana_nusantara':
            shoulders(m)
            rings(m, [(1.418, .176, .124, .002), (1.446, .134, .108, -.004), (1.478, .080, .078, -.011)], 28, 'chest', layer=GOLD, color=GOLDC, uv_scale=(14, 2))
            m.tube([(.150, 1.440, .030), (.090, 1.360, .128), (-.020, 1.230, .140), (-.130, 1.110, .110)], [(.026, .007)] * 4, 7, bones='chest', layer=SILK, color=(1, .90, .62), team=.6, uv_scale=(2, 9))
        return m.merged()
    if name.startswith('zirah_'):
        c = name[6:]
        if c in ('nusantara', 'jepang'):
            full = Mesh()
            full.parts = {'nusantara': ag.bhayangkara, 'jepang': ag.samurai}[c](0, None, head=False, hat=None, weapons=False).parts
            if c == 'nusantara':
                shoulders(full)
            return full.merged()
        return kit.body(f'{c}_3', 0).merged()
    S = COURT[name]
    kit.BODY[name] = S
    m = kit.body(name, 0)
    for p in m.parts:  # kerah tegak: gading, bukan cokelat kain prajurit
        if np.allclose(p['color'][0], (.34, .24, .16)):
            p['color'][:] = (.90, .84, .70) if not name.startswith('rakyat') else (.62, .52, .40)
    if S.get('kalung'):
        rows = [(1.405, .150, .126, .004), (1.440, .124, .108, -.004), (1.476, .080, .078, -.011)]
        rings(m, rows, 26, 'chest', layer=GOLD, color=GOLDC, uv_scale=(12, 2))
        for i in range(S['kalung']):
            chain(m, .118 + .018 * i, .085 + .05 * i, .0055, layer=GOLD, color=GOLDC, uv_scale=(1, 14))
    if S.get('naga'):  # bundaran sulam benang emas di dada dan bahu
        gold = (.98, .78, .34)
        disc(m, 0, (0, 1.300, .128), .080, color=gold, layer=SILK)
        rope(m, [(.078 * np.sin(t), 1.300 + .078 * np.cos(t), .136) for t in np.linspace(0, 2 * np.pi, 25)], .005, 'chest', 5, layer=GOLD, color=GOLDC)
        for q in range(5):  # tubuh naga yang melingkar
            t = np.linspace(q * 1.2566, q * 1.2566 + 1.05, 6)
            rope(m, [(r * np.sin(a), 1.300 + r * np.cos(a), .150 - .10 * r) for a, r in zip(t, np.linspace(.022, .062, 6))], .0050, 'chest', 5, layer=GOLD, color=GOLDC)
        rings(m, [(1.468, .101, .084, -.011), (1.488, .080, .074, -.011), (1.506, .069, .067, -.010)], 26, 'chest', layer=CLOTH, color=WHITE)
    if S.get('kerah'):  # kerah berlapis yang menyilang dan menempel di dada
        for s, r, col in ((-1, .0, (.36, .26, .18)), (1, .004, (.95, .92, .86))):
            m.tube([(s * .070, 1.500, -.046), (s * .076, 1.484, .010), (s * .062, 1.452, .066 + r), (s * .026, 1.400, .112 + r), (-s * .022, 1.330, .134 + r), (-s * .070, 1.220, .128 + r)], [(.021, .007)] * 6, 8, bones='chest', layer=CLOTH, color=col)
    if S.get('salib'):  # rantai emas dan salib merah Ordo Kristus
        chain(m, .122, .130, .0060, layer=GOLD, color=GOLDC, uv_scale=(1, 14))
        for w, h in ((.018, .070), (.056, .018)):
            m.box((0, 1.318, .156), (w, h, .008), 'chest', PLAIN, color=(.62, .05, .06))
    if S.get('mutiara'):
        for i in range(3):
            chain(m, .100 + .016 * i, .060 + .055 * i, .0042, layer=PLAIN, color=(.94, .92, .86), uv_scale=(1, 30))
        m.lathe([(.017, 0), (.013, .008), (0, .012)], 10, (0, 1.318, .150), 'chest', PLAIN, R=rig.rot('x', np.pi / 2), color=(.55, .04, .06))
    return m.merged()


def clip(m):
    """Buang segitiga yang seluruhnya di bawah dada."""
    m['color'][m['layer'] == fg.SKIN_LAYER] *= .84  # kulit badan sedikit lebih gelap daripada petak dahi yang dipakainya
    m['faces'] = m['faces'][m['pos'][m['faces']][:, :, 1].max(1) > KEEP]
    used = np.unique(m['faces'])
    back = np.full(len(m['pos']), -1)
    back[used] = np.arange(len(used))
    m['faces'] = back[m['faces']]
    for k in ('pos', 'nor', 'uv', 'layer', 'color', 'team', 'ao'):
        m[k] = m[k][used]
    m['bones'] = [m['bones'][i] for i in used]
    return m


def hat(kind):
    m = Mesh()
    if kind == 'tengkolok':  # ikat kepala songket Melayu dengan ujung tegak
        turban(m, 0, (SILK, (1, .88, .60), .55), .92)
        m.tube([E + v for v in ([.050, .080, .070], [.074, .150, .040], [.104, .215, -.004], [.120, .250, -.040])], [(.030, .010), (.040, .008), (.030, .006), (.004, .002)], 9, bones='head', layer=SILK, color=(1, .88, .60), team=.45, cap=(True, True))
        m.lathe([(.016, 0), (.012, .007), (0, .011)], 10, E + [0, .078, .128], 'head', GOLD, R=rig.rot('x', np.pi / 2), color=GOLDC)
    elif kind == 'kulla':  # topi brokat tinggi istana Vijayanagara
        cap(m, 0, [(.030, .093, .101, .109), (.050, .098, .106, .113), (.058, .092, .100, .107), (.120, .084, .090, .097), (.180, .070, .074, .080), (.225, .050, .052, .057), (.246, .024, .025, .028), (.250, 0, 0, 0)], (SILK, (1, .86, .52), .30), uv_scale=(9, 5))
        for y, r in ((.044, .102), (.150, .082)):
            rope(m, [E + [r * np.sin(t), y, (r + .008) * np.cos(t) - .002] for t in np.linspace(0, 2 * np.pi, 29)], .005, 'head', 5, layer=GOLD, color=GOLDC)
        m.lathe([(.018, 0), (.014, .008), (0, .012)], 10, E + [0, .078, .100], 'head', GOLD, R=rig.rot('x', np.pi / 2 - .15), color=GOLDC)
    else:
        kit.headgear(m, kind, 0)
    return m.merged()


def beard(kind, face):
    """Janggut berhelai yang tumbuh dari rahang; game menggesernya mengikuti dagu tiap tokoh."""
    m, rng = Mesh(), np.random.default_rng(7)
    side, drop, puff, thin = {'pendek': (1.02, .030, .012, .75), 'penuh': (1.25, .075, .020, .80), 'panjang': (.56, .120, .010, .42)}[kind]
    for k, col in ((1., (1, 1, 1)), (.86, (.72, .72, .72))):
        a = np.linspace(-side, side, 61)
        u = np.linspace(0, 1, 9)[:, None]
        e = np.abs(a) / side
        y0 = -.0925 + (.060 * e ** 2.2 if kind != 'panjang' else .004 * e ** 2)  # garis tumbuh, dari bawah bibir ke cambang
        root = fg.head_surface(a, y0, face)
        out = root * [1, 0, 1]
        out /= np.linalg.norm(out, axis=-1, keepdims=True)
        strand = np.convolve(rng.random(75), [.25, .5, .25], 'same')[7:68]
        length = drop * k * (1 - .75 * e ** 2) * (.72 + .5 * strand) + .016
        P = root[None] + out[None] * (puff * np.sin(np.pi * np.clip(u * .85 + .08, 0, 1)) * (1 - .6 * e ** 2) + .0015)[..., None] + np.stack([0 * a, -length, 0 * a], -1)[None] * u[..., None]
        P[..., 0] *= 1 - (1 - thin) * smooth(u) * (1 - .3 * e)
        P[..., 2] -= .020 * u ** 2 * (drop / .075)
        P += (strand[None, :, None] - .5) * out[None] * .010 * np.sin(np.pi * u)[..., None]
        m.grid(P + E, (14, 3), layer=HAIR, color=col, team=1., bones='head', ao=np.linspace(1, .82, 9), flip=False)
    return m.merged()


def person(p):
    """Wajah satu orang: acak di dalam kawasannya, lalu ditimpa ciri yang ditulis di portraits.js."""
    o = p['face']
    f = fg.random_face(p['region'], np.random.default_rng([1405, 7, *p['key'].encode()]))
    f.scar = 0.
    for k, v in o.items():
        if hasattr(f, k):
            setattr(f, k, v)
    if o.get('female'):
        f.jaw, f.brow, f.lip, f.eye_open, f.width, f.stubble = .84, 0, 1.28, max(f.eye_open, 1.0) * 1.08, min(f.width, .99), 0
        f.nose_w, f.chin, f.brow_thick, f.length, f.mouth_w = f.nose_w * .84, -.3, .72, min(f.length, .97), min(f.mouth_w, .94)
    f.skin = .35 + .65 * f.skin  # orang istana lebih jarang terbakar matahari
    return f


def shapes(people):
    """Ringkas semua kepala menjadi rata-rata, sejumlah arah perubahan, dan beberapa angka untuk tiap orang (SVD)."""
    base = head_at('P', mean_face('asia_timur'))
    P = np.stack([head_at('P', person(p))['pos'] for p in people])
    mid = P.mean(0)
    U, s, V = np.linalg.svd((P - mid).reshape(len(P), -1), full_matrices=False)
    for k in range(12, len(s)):
        err = np.abs((U[:, :k] * s[:k]) @ V[:k] - (P - mid).reshape(len(P), -1)).max()
        if err < .0005:
            break
    log('bentuk', len(P), 'kepala', k, 'arah, galat terbesar', round(err * 1000, 3), 'mm')
    top = np.abs(V[:k]).max(1)
    morphs = {f'arah{i}': mid + (V[i] / top[i] * 1.5).reshape(-1, 3) for i in range(k)}
    coef = np.round(U[:, :k] * s[:k] * top[:k] / 1.5, 7)
    for e in (*fg.EXPRESSIONS[1:], 'blink'):
        morphs[f'ekspresi_{e}'] = mid + head_at('P', mean_face('asia_timur'), e)['pos'] - base['pos']
    base['pos'] = mid
    return base, morphs, {p['key']: c.tolist() for p, c in zip(people, coef)}


def build(out, people):
    head, morphs, coef = shapes(people)
    arr = lambda m, part=0: glb.arrays(m, poses.BONES, None, part)
    meshes = {'kepala': dict(arr(head, 1), morphs=morphs, scale=1 / 16384)}
    mean = mean_face('asia_timur')
    near = head_at(0, mean)
    for n in sorted({*(p['body'] for p in people if p.get('body')), *(f'{k}_{c}' for k in ('rakyat', 'zirah') for c in kit_cultures()), *(k for k in COURT if k.startswith(('ratu', 'rahib')))}):
        meshes[f'badan_{n}'] = dict(arr(bake(clip(dress(n)), [near], .25)), scale=1 / 8192)
    for n in sorted({*(p['hat'] for p in people if p.get('hat')), *HATS}):
        m = hat(n)
        for r in ('asia_timur', 'nusantara', 'persia_turkik'):
            check_open_face(n, m, mean_face(r))
        meshes[f'topi_{n}'] = dict(arr(bake(m, [near], .12, .5), 3), scale=1 / 8192)
    for n in ('pendek', 'penuh', 'panjang'):
        meshes[f'janggut_{n}'] = dict(arr(bake(beard(n, mean), [near], .08, .5)), scale=1 / 8192)
    for k, m in meshes.items():
        print(f'[segitiga] {k:26}', len(m['index']) // 3)
    log('potret.glb', round(glb.write(os.path.join(out, 'potret.glb'), meshes, dict(orang=coef)) / 1024), 'KB')


HATS = ('tonsur', 'gorro', 'gorro_bulu', 'celada', 'ikat', 'topi_bambu', 'jeonrip', 'serban_putih', 'serban', 'bulu', 'gelung', 'gache', 'bhre', 'kerudung_ratu', 'eboshi', 'ikat_putih', 'gundul', 'serban_faksi', 'wushamao', 'boqta')
kit_cultures = lambda: ('nusantara', 'tenggara', 'tiongkok', 'korea', 'jepang', 'india', 'persia', 'stepa', 'portugal')


def paint(out, people):
    strips = {}
    for p in people:
        strips.setdefault(p['strip'], []).append(p)
    for name, who in strips.items():
        save_strip(os.path.join(out, f'{name}.webp'), [fg.paint_face(person(p), p['region'], [500, *p['key'].encode()], PX, p['face'].get('female', False)) for p in who], 84)


if __name__ == '__main__':
    what, out, listing = sys.argv[sys.argv.index('--') + 1:][:3]
    with open(listing, encoding='utf-8') as f:
        people = json.load(f)
    reset()
    {'potret': build, 'lukisan': paint}[what](out, people)
    log('selesai')
