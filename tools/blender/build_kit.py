"""Bangun perlengkapan pasukan delapan budaya: potongan badan, topi, perisai, senjata, kuda, gajah, meriam, kepala, wajah, dan gerak.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_kit.py -- prajurit|kepala|gerak|wajah game/assets/models
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import armor_gen as ag
import face_gen as fg
import glb
import kit_gen as kit
import poses
import rig
from common import FACE_PX, FACES, check_open_face, head_at, log, mean_face, reset, save_strip
from meshkit import Mesh
from textures import PLAIN

REGIONS = tuple(fg.REGIONS)  # urutan ini = nomor kawasan di game/src/data/look3d.js
RIDERS = ('nusantara', 'tenggara', 'india')  # gaya awak gajah
PANGLIMA = {'rajatenggara': 'tenggara', 'rajaindia': 'india'}  # panglima di atas gajah, pengganti penombak
B = {b: i for i, b in enumerate(poses.BONES)}

# ---------- bayangan lekuk (ambient occlusion) ----------
_i = np.arange(24) + .5
_up = np.sqrt(1 - _i / 24)
RAYS = np.stack([np.sqrt(1 - _up ** 2) * np.cos(_i * 2.39996), np.sqrt(1 - _up ** 2) * np.sin(_i * 2.39996), _up], 1)  # condong ke arah normal


def kelompok(m):
    """Bagian tubuh kaku tiap titik: 0 badan dan rok, 1 tungkai, 2 dan 3 lengan kiri dan kanan. Dipakai supaya segitiga tidak dibuang hanya karena tangan sedang menempel."""
    out = np.zeros(len(m['bones']), int)
    for i, w in enumerate(m['bones']):
        n = [b for b, _ in w]
        if 'hips' in n or 'chest' in n:
            continue
        b = max(w, key=lambda q: q[1])[0]
        out[i] = 1 if b[:-2] in ('leg', 'shin', 'foot') else 2 if b in ('arm_L', 'fore_L', 'hand_L', 'sode_L') else 3 if b in ('arm_R', 'fore_R', 'hand_R', 'sode_R', 'weapon') else 0
    return out


def bake(m, around=(), reach=.30, strength=.62, cull=0.):
    """Kalikan ao tiap titik dengan bagian langit yang terlihat. `cull` > 0 membuang segitiga yang tertutup rapat dalam jarak itu."""
    pos, faces, base = [m['pos']], [m['faces']], len(m['pos'])
    for o in around:
        pos.append(o['pos'])
        faces.append(o['faces'] + base)
        base += len(o['pos'])
    tree = BVHTree.FromPolygons(np.concatenate(pos).tolist(), np.concatenate(faces).tolist())
    n = m['nor']
    side = np.where(np.abs(n[:, :1]) < .8, np.array([[1., 0, 0]]), np.array([[0, 1., 0]]))
    t = np.cross(side, n)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    b = np.cross(n, t)
    vis, near = np.zeros(len(n)), np.zeros(len(n))
    cast = tree.ray_cast
    group = kelompok(m) if cull else None
    face_group = np.concatenate([group[m['faces'][:, 0]], np.zeros(sum(len(o['faces']) for o in around), int)]) if cull else None
    for k, (p, tt, bb, nn) in enumerate(zip(m['pos'], t, b, n)):
        o = Vector(p + nn * .0025)
        open_, close = 0., 0
        for d in RAYS @ np.stack([tt, bb, nn]):
            _, _, f, h = cast(o, Vector(d), reach)
            lewat = h is None or cull and face_group[f] > 1 and face_group[f] != group[k]  # tangan yang sedang menempel tidak meninggalkan bayangan di rok
            open_ += 1 if lewat else (h / reach) ** .7
            close += h is not None and h < cull and (face_group[f] == group[k] or group[k] == 1 and face_group[f] == 0)
        vis[k], near[k] = open_ / len(RAYS), close / len(RAYS)
    m['ao'] = m['ao'] * (1 - strength + strength * np.clip(vis * 1.15, 0, 1))
    if cull:
        hidden = near[m['faces']].min(1) > .97
        m['faces'] = m['faces'][~hidden]
        used = np.unique(m['faces'])
        back = np.full(len(near), -1)
        back[used] = np.arange(len(used))
        m['faces'] = back[m['faces']]
        for key in ('pos', 'nor', 'uv', 'layer', 'color', 'team', 'ao'):
            m[key] = m[key][used]
        m['bones'] = [m['bones'][i] for i in used]
    return m


def made(fn, *a):
    m = Mesh()
    fn(m, *a)
    return m.merged() if any(len(p['faces']) for p in m.parts) else None  # potongan kecil boleh hilang dari jauh


# Nomor bagian yang bisa terlepas: 1 kepala, 2 lengan bawah kanan dan senjatanya, 3 penutup kepala, 4 perisai, 8.. anak panah tertancap.
def part_of(m, kind):
    if kind == 'topi':
        return 3
    if kind == 'perisai':
        return 4
    if kind in ('badan', 'senjata'):
        return np.array([2 if max(w, key=lambda q: q[1])[0] in ('fore_R', 'hand_R', 'weapon') else 0 for w in m['bones']], np.uint8)
    return 0


def soldiers(out):
    meshes, count = {}, {}
    mean = mean_face('asia_timur')
    head = head_at(0, mean)

    def put(kind, name, lod, m, special=None):
        meshes[f'{kind}_{name}_{lod}'] = glb.arrays(m, poses.BONES, special, part_of(m, kind))
        count.setdefault(f'{kind}_{name}', []).append(len(m['faces']))

    for lod in range(3):
        soft = lod < 2
        for n in (*kit.BODY, 'nusantara_3', 'jepang_2', 'jepang_3'):
            if n in kit.BODY:
                m = kit.body(n, lod).merged()
            else:
                full = Mesh()
                full.parts = {'nusantara_3': ag.bhayangkara, 'jepang_2': ag.samurai, 'jepang_3': ag.samurai}[n](lod, None, head=False, hat=None, weapons=False).parts
                m = full.merged()
                if n == 'jepang_3':  # panglima dan samurai kelas atas: tali sutra emas di atas warna faksi
                    gold = m['layer'] == 3
                    m['color'][gold] = m['color'][gold] * [1.0, .86, .62]
                    m['team'][gold] *= .7
            put('badan', n, lod, bake(m, [head] if lod == 0 else (), cull=.045 if lod == 0 else 0) if soft else m)
        for n in kit.HATS:
            m = made(kit.headgear, n, lod)
            if m is None:
                continue
            if lod == 0:
                for r in ('asia_timur', 'nusantara', 'persia_turkik'):
                    check_open_face(n, m, mean_face(r))
            put('topi', n, lod, bake(m, [head], .12, .5) if soft else m)
        for kind, names, fn, reach in (('perisai', kit.SHIELDS, kit.shield, .15), ('senjata', kit.WEAPONS, kit.weapon, .10), ('tambahan', kit.EXTRAS, kit.extra, .20)):
            for n in names:
                m = made(fn, n, lod)
                if m is None:
                    continue
                put(kind, n, lod, bake(m, (), reach, .5) if soft else m)
        horse = kit.horse_mesh(lod).merged()
        coat = ((horse['layer'] == PLAIN) & (horse['color'].min(1) > .99)).astype(np.uint8)
        put('hewan', 'kuda', lod, bake(horse, (), .45) if soft else horse, coat)
        for n in ('ringan', 'berat'):
            m = kit.tack(lod, n).merged()
            put('pelana', n, lod, bake(m, [horse], .25, .5) if soft else m)
        ele = kit.elephant_mesh(lod).merged()
        put('hewan', 'gajah', lod, bake(ele, (), .9) if soft else ele)
        for n in (*RIDERS, *PANGLIMA):
            raja, n = n, PANGLIMA.get(n, n)
            for a in (0, 1) if raja == n else ():
                m = kit.howdah(n, lod, a).merged()
                put('pelana', f'gajah{a}{n}', lod, bake(m, [ele], .5, .5) if soft else m)
            face = mean_face({'nusantara': 'nusantara', 'tenggara': 'tenggara', 'india': 'asia_selatan'}[n])
            m = kit.riders(n, lod, face, raja != n).merged()
            second = np.array([w[0][0].startswith('m2') for w in m['bones']], np.uint8) * 5  # wajah pawang dan penombak berbeda
            put('awak', raja, lod, bake(m, (), .25) if soft else m, second)
        for n in kit.MACHINES:
            m = kit.machine(n, lod).merged()
            put('mesin', n, lod, bake(m, (), .5) if soft else m)
        for shielded, n in ((False, 'badan'), (True, 'perisai')):
            for bit, mesh in kit.stuck(lod, shielded):
                m = mesh.merged()
                meshes[f'panah_{n}{bit}_{lod}'] = glb.arrays(m, poses.BONES, None, 8 + bit)
        log(f'LOD{lod} selesai', len(meshes), 'mesh')
    for k, v in count.items():
        print(f'[segitiga] {k:24}', v)
    sets, base = {}, 0
    for n, (_, (first, size), reach) in poses.SETS.items():
        sets[n] = dict(mulai=base, tulang=first, jumlah=size, jangkauan=reach)
        base += len(rig.CLIPS) * rig.FRAMES * size * 3
    info = dict(tulang=poses.BONES, sendi={b: np.round(rig.J[b], 4).tolist() for b in poses.BONES}, gerak=sets)
    log('prajurit.glb', round(glb.write(os.path.join(out, 'prajurit.glb'), meshes, info) / 1024), 'KB')


def heads(out):
    """Satu kepala dasar dengan 6 × 16 wajah dan empat ekspresi untuk jarak dekat; kepala rata-rata per kawasan untuk jarak jauh."""
    mean = mean_face('asia_timur')
    base = head_at(0, mean)
    morphs = {f'{r}_{i:02d}': head_at(0, f)['pos'] for r in REGIONS for i, f in enumerate(faces_of(r))}
    morphs.update({f'ekspresi_{e}': head_at(0, mean, e)['pos'] for e in fg.EXPRESSIONS[1:]})
    a = glb.arrays(base, poses.BONES, None, 1)
    meshes = {'kepala_0': dict(a, morphs=morphs, scale=1 / 16384)}
    for r in REGIONS:
        for lod in (1, 2):
            meshes[f'kepala_{r}_{lod}'] = glb.arrays(head_at(lod, mean_face(r)), poses.BONES, None, 1)
    log('kepala.glb', round(glb.write(os.path.join(out, 'kepala.glb'), meshes, dict(kawasan=REGIONS, wajah=FACES)) / 1024), 'KB', 'segitiga', len(base['faces']))


def faces_of(region):
    rng = np.random.default_rng([1405, REGIONS.index(region)])
    return [fg.random_face(region, rng) for _ in range(FACES)]


def motion(out):
    data = np.concatenate([a.reshape(-1, 4) for a in poses.bake().values()]).astype(np.float16)
    with open(os.path.join(out, 'gerak.bin'), 'wb') as f:
        f.write(data.tobytes())
    log('gerak.bin', data.nbytes // 1024, 'KB', len(poses.SETS), 'himpunan')


def paint(out):
    for r in REGIONS:
        save_strip(os.path.join(out, f'wajah-{r}.webp'), [fg.paint_face(f, r, 100 + i, FACE_PX) for i, f in enumerate(faces_of(r))], 86)


if __name__ == '__main__':
    what, out = sys.argv[sys.argv.index('--') + 1:][:2]
    os.makedirs(out, exist_ok=True)
    reset()
    {'prajurit': soldiers, 'kepala': heads, 'gerak': motion, 'wajah': paint}[what](out)
    log('selesai')
