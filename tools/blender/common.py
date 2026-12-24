"""Alat bersama para pembangun (objek Blender, ekspor, gambar WebP, kepala), dan pembangun tekstur bahan.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/common.py -- bahan game/assets/models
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

import face_gen as fg
import rig
import textures

MUTU = int(os.environ.get('MANDALA_MUTU', 1))  # 1 = baku, 2 = tekstur prajurit, bahan, dan miniatur peta dua kali lebih tajam (untuk Colab, lihat tools/colab/). Potret tetap 512, karena paling besar tampil 132 px
if MUTU not in (1, 2):
    raise SystemExit('MANDALA_MUTU harus 1 atau 2')
FACES, FACE_PX = 16, 256 * MUTU  # wajah prajurit per kawasan
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)
swap = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def make_object(name, m):
    """Mesh Blender dari hasil Mesh.merged()."""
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
    return ob


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_vertex_color='ACTIVE', export_attributes=True, export_skins=False, export_morph=False, export_animations=False, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=False, export_extras=False)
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


if __name__ == '__main__':  # tekstur bahan bersama
    out = sys.argv[sys.argv.index('--') + 1:][1]
    os.makedirs(out, exist_ok=True)
    reset()
    color, detail = textures.build()
    save_strip(os.path.join(out, 'bahan-warna.webp'), list(color))
    save_strip(os.path.join(out, 'bahan-detail.webp'), list(detail), 92)
    log('selesai')
