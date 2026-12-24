"""Bangun prajurit dan potret satu faksi: rig, klip gerak, tiga LOD, blendshape wajah, lalu ekspor .glb dan tekstur.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_soldiers.py -- majapahit game/assets/models
Argumen `bahan` sebagai nama faksi membuat tekstur bahan bersama.
"""
import json
import os
import struct
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np
from mathutils import Matrix

import armor_gen as ag
import face_gen as fg
import rig
import textures
from figures3d import FIGURES, GENERIC

FACES = 16          # wajah prajurit per faksi
FACE_PX, PORTRAIT_PX = 256, 512
BUDGET = {0: 7000, 1: 1000, 2: 140}
C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])  # game (y ke atas) ke Blender (z ke atas)
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)
swap = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def make_object(name, m, arm=None, shapes=()):
    """Mesh Blender dari hasil Mesh.merged(). shapes: [(nama, posisi)] menjadi blendshape."""
    me = bpy.data.meshes.new(name)
    n = len(m['pos'])
    me.from_pydata(swap(m['pos']).tolist(), [], m['faces'].tolist())
    if len(me.polygons) != len(m['faces']):
        raise SystemExit(f'{name}: {len(m["faces"]) - len(me.polygons)} segitiga hilang')
    loops = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', loops)
    uv = m['uv'][loops].copy()
    uv[:, 1] = 1 - uv[:, 1]
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.ravel().astype(np.float32))
    col = me.color_attributes.new('warna', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.concatenate([np.clip(m['color'] * m['ao'][:, None], 0, 1), np.ones((n, 1))], 1).ravel().astype(np.float32))
    me.color_attributes.active_color = col
    me.color_attributes.render_color_index = 0
    # lapis bahan + bobot warna faksi dalam satu angka: bagian bulat = lapis, pecahan = bobot × 0,9
    me.attributes.new('_BAHAN', 'FLOAT', 'POINT').data.foreach_set('value', (m['layer'] + np.clip(m['team'], 0, 1) * .9).astype(np.float32))
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.normals_split_custom_set_from_vertices(swap(m['nor']).tolist())
    mat = bpy.data.materials.get('prajurit') or bpy.data.materials.new('prajurit')
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if shapes:
        ob.shape_key_add(name='dasar')
        for key, pos in shapes:
            ob.shape_key_add(name=key).data.foreach_set('co', swap(pos).ravel().astype(np.float32))
    if arm:
        groups = {b: ob.vertex_groups.new(name=b) for b in rig.JOINTS}
        for i, w in enumerate(m['bones']):
            for b, k in w:
                groups[b].add([i], float(k), 'REPLACE')
        ob.parent = arm
        ob.modifiers.new('rig', 'ARMATURE').object = arm
    return ob


def make_armature():
    arm = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    v = lambda p: (p[0], -p[2], p[1])
    for name, (parent, _) in rig.JOINTS.items():
        b = arm.data.edit_bones.new(name)
        kids = [k for k, (q, _) in rig.JOINTS.items() if q == name and k != 'weapon' and not k.startswith('sode')]
        head = rig.J[name]
        b.head, b.tail = v(head), v(rig.J[kids[0]] if len(kids) == 1 else head + np.array([0, .12, 0]))
        if parent:
            b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def animate(arm, pose):
    """Satu Action per klip, 17 kunci pada 16 frame per detik; kunci terakhir sama dengan yang pertama."""
    arm.animation_data_create()
    rest = {b.name: np.array(b.matrix_local) for b in arm.data.bones}
    for clip in rig.CLIPS:
        act = bpy.data.actions.new(clip)
        arm.animation_data.action = act
        last = {}
        for f in range(rig.FRAMES + 1):
            D = rig.solve(pose(clip, (f % rig.FRAMES) / rig.FRAMES))
            world = {b: C @ D[b] @ C.T @ rest[b] for b in rest}
            for b, (parent, _) in rig.JOINTS.items():
                local = np.linalg.inv(rest[b]) @ world[b] if not parent else np.linalg.inv(rest[b]) @ rest[parent] @ np.linalg.inv(world[parent]) @ world[b]
                loc, q, _ = Matrix(local.tolist()).decompose()
                if b in last and last[b].dot(q) < 0:
                    q.negate()
                last[b] = q.copy()
                pb = arm.pose.bones[b]
                pb.location, pb.rotation_quaternion = loc, q
                pb.keyframe_insert('location', frame=f)
                pb.keyframe_insert('rotation_quaternion', frame=f)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 0, act)
        arm.animation_data.action = None


def export(path, animations):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=True, export_skins=animations, export_morph=True, export_morph_normal=False, export_animations=animations, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=False, export_extras=False)
    log(os.path.basename(path), round(os.path.getsize(path) / 1024), 'KB')


def read_glb(path):
    """Isi JSON berkas .glb, untuk memeriksa hasil ekspor."""
    with open(path, 'rb') as f:
        f.read(12)
        n = struct.unpack('<I', f.read(4))[0]
        f.read(4)
        return json.loads(f.read(n))


def save_strip(path, images, quality=88):
    """Tumpuk gambar persegi dari atas ke bawah menjadi satu berkas WebP."""
    img = np.concatenate(images, 0)
    h, w = img.shape[:2]
    im = bpy.data.images.new('strip', w, h, alpha=False)
    im.pixels.foreach_set(np.concatenate([img[::-1], np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    im.file_format = 'WEBP'
    im.save(filepath=path, quality=quality)
    bpy.data.images.remove(im)
    log(os.path.basename(path), f'{w}x{h}', round(os.path.getsize(path) / 1024), 'KB')


def check_open_face(name, body, face):
    """Penutup kepala dan zirah tidak boleh menutup mata, hidung, dan mulut dari depan dan dari 45 derajat."""
    tri = body['pos'][body['faces']]
    lo, hi = tri.min(1), tri.max(1)
    tri = tri[(hi[:, 1] > 1.45) & (lo[:, 1] < 1.80)]
    e = fg.eye_shape(face)
    points = {'mata kiri': (e['cx'], 0, .088), 'mata kanan': (-e['cx'], 0, .088), 'hidung': (0, -.038, .112), 'mulut': (0, -.0705, .098)}
    for deg in (-45, 0, 45):
        d = rig.rot('y', np.radians(deg)) @ [0, 0, 1.]
        for what, p in points.items():
            if deg * p[0] < 0:
                continue  # mata di sisi jauh memang terhalang hidung
            o = np.array(p) + rig.EYE
            e1, e2 = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
            h = np.cross(d, e2)
            det = (e1 * h).sum(1)
            det = np.where(np.abs(det) < 1e-12, 1e-12, det)
            s = o - tri[:, 0]
            u = (s * h).sum(1) / det
            q = np.cross(s, e1)
            v, t = (q @ d) / det, (e2 * q).sum(1) / det
            if ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > .002)).any():
                raise SystemExit(f'{name}: {what} tertutup dari {deg} derajat')
    log(name, 'wajah terbuka dari -45, 0, dan 45 derajat')


def mean_face(region):
    f = fg.Face()
    for k, r in fg.REGIONS[region].items():
        if k not in ('tones', 'moustache', 'beard'):
            setattr(f, k, sum(r) / 2)
    return f


def head_at(lod, face, expr='focus'):
    m = fg.head_mesh(face, lod, expr)
    for p in m.parts:
        p['pos'] = p['pos'] + rig.EYE
    return m.merged()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = rig.FRAMES
    sc.frame_start, sc.frame_end = 0, rig.FRAMES


def soldiers(name, out):
    M = ag.MODELS[name]
    region, mean = M['region'], mean_face(M['region'])
    rng = np.random.default_rng([1405, len(name)])
    faces = [fg.random_face(region, rng) for _ in range(FACES)]
    reset()
    arm = make_armature()
    base = head_at(0, mean)
    shapes = [(f'wajah_{i:02d}', head_at(0, f)['pos']) for i, f in enumerate(faces)] + [(f'ekspresi_{e}', head_at(0, mean, e)['pos']) for e in fg.EXPRESSIONS[1:]]
    make_object('LOD0_kepala', base, arm, shapes)
    body = M['body'](0, mean, head=False).merged()
    make_object('LOD0_badan', body, arm)
    check_open_face(name, body, mean)
    count = {0: len(base['faces']) + len(body['faces'])}
    for lod in (1, 2):
        m = M['body'](lod, mean).merged()
        count[lod] = len(m['faces'])
        make_object(f'LOD{lod}', m, arm)
    log(name, 'segitiga per LOD', count, 'kepala', len(base['faces']))
    over = [k for k in count if count[k] > BUDGET[k]]
    if over:
        raise SystemExit(f'{name}: LOD {over} melebihi anggaran {BUDGET}')
    rig.check_reach(name, M['pose'], M['blade'])
    animate(arm, M['pose'])
    path = os.path.join(out, f'{name}.glb')
    export(path, True)
    g = read_glb(path)
    clips = [a['name'] for a in g['animations']]
    if sorted(clips) != sorted(rig.CLIPS) or len(g['meshes']) != 4:
        raise SystemExit(f'{name}: isi .glb salah: klip {clips}, {len(g["meshes"])} mesh')
    save_strip(os.path.join(out, f'{name}-wajah.webp'), [fg.paint_face(f, region, 100 + i, FACE_PX) for i, f in enumerate(faces)])


def portraits(name, out):
    M = ag.MODELS[name]
    region, mean = M['region'], mean_face(M['region'])
    usual, extra = GENERIC[name]
    people = dict(FIGURES[name], **{f'umum_{i}': dict(hat=usual, body='zirah') for i in range(extra)})
    faces, info = {}, {}
    for i, (key, o) in enumerate(people.items()):
        f = fg.random_face(region, np.random.default_rng([1405, 7, i, len(name)]))
        for k, v in o.items():
            if hasattr(f, k):
                setattr(f, k, v)
        if o.get('female'):
            f.jaw, f.brow, f.lip, f.eye_open, f.moustache, f.beard, f.stubble, f.scar = .90, 0, 1.15, 1.08, 0, 0, 0, 0
        faces[key] = f
        f.skin = .45 + .55 * f.skin if o.get('body') != 'zirah' else f.skin  # orang istana lebih jarang terbakar matahari
        info[key] = dict(topi=o['hat'], badan='ratu' if o.get('female') else o.get('body', 'jubah'))
    reset()
    make_object('kepala', head_at('P', mean), None, [(k, head_at('P', f)['pos']) for k, f in faces.items()] + [(f'ekspresi_{e}', head_at('P', mean, e)['pos']) for e in (*fg.EXPRESSIONS[1:], 'blink')])
    make_object('badan_jubah', ag.robe(M['culture'], None).merged())
    if any(o.get('female') for o in people.values()):
        make_object('badan_ratu', ag.robe(M['culture'], None, True).merged())
    make_object('badan_zirah', M['body'](0, mean, head=False, hat=None, weapons=False).merged())
    for h in sorted({v['topi'] for v in info.values()} - {''}):
        m = ag.Mesh()
        ag.headgear(m, h, 0)
        hat = m.merged()
        check_open_face(h, hat, mean)
        make_object(f'topi_{h}', hat)
    export(os.path.join(out, f'{name}-potret.glb'), False)
    save_strip(os.path.join(out, f'{name}-potret.webp'), [fg.paint_face(f, region, 500 + i, PORTRAIT_PX, people[k].get('female', False)) for i, (k, f) in enumerate(faces.items())])
    with open(os.path.join(out, f'{name}-potret.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump(info, f, indent=1)
        f.write('\n')


if __name__ == '__main__':
    name, out = sys.argv[sys.argv.index('--') + 1:][:2]
    parts = sys.argv[sys.argv.index('--') + 3:] or ['prajurit', 'potret']
    os.makedirs(out, exist_ok=True)
    if name == 'bahan':
        reset()
        color, detail = textures.build()
        save_strip(os.path.join(out, 'bahan-warna.webp'), list(color))
        save_strip(os.path.join(out, 'bahan-detail.webp'), list(detail), 92)
    else:
        if 'prajurit' in parts:
            soldiers(name, out)
        if 'potret' in parts:
            portraits(name, out)
    log('selesai')
