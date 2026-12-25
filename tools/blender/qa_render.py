"""Memotret adegan dari scripts/qa-scene.mjs dengan Cycles, satu PNG per foto, untuk diperiksa mata (Job B di tools/colab/).

blender --background --factory-startup --python-exit-code 1 --python tools/blender/qa_render.py -- <folder adegan> [sampel] [bagian/jumlah]
"""
import json
import math
import os
import sys
import time

sys.dont_write_bytecode = True

import bpy
import numpy as np

LOGAM = [0, 0, 0, .25, .85, 0, 0, .95, 0, .7, .15, 0, 0, .1, .05]  # sama dengan METAL di game/src/render3d/surface.js

args = sys.argv[sys.argv.index('--') + 1:]
folder, sampel = args[0], int(args[1]) if len(args) > 1 else 24
bagian, jumlah = (int(v) for v in args[2].split('/')) if len(args) > 2 else (0, 1)
with open(os.path.join(folder, 'adegan.json'), encoding='utf-8') as f:
    A = json.load(f)
with open(os.path.join(folder, 'adegan.bin'), 'rb') as f:
    DATA = f.read()
T0 = time.time()
log = lambda *a: print(f'[{time.time() - T0:5.1f} s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


# ---------- bahan ----------
def gambar(nama, warna=True):
    im = bpy.data.images.load(os.path.join(A['tekstur'], nama))
    if not warna:
        im.colorspace_settings.name = 'Non-Color'
    return im


class Simpul:
    """Pembuat simpul shader yang ringkas."""

    def __init__(self, nama):
        self.mat = bpy.data.materials.new(nama)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.bsdf = next(n for n in self.t.nodes if n.type == 'BSDF_PRINCIPLED')

    def baru(self, jenis, **isi):
        n = self.t.nodes.new(jenis)
        for k, v in isi.items():
            setattr(n, k, v)
        return n

    def ke(self, a, b):
        if isinstance(a, (int, float)):
            b.default_value = a
        else:
            self.t.links.new(a, b)

    def hitung(self, op, a, b=0., c=None):
        n = self.baru('ShaderNodeMath', operation=op)
        for v, s in zip((a, b, c), n.inputs):
            if v is not None:
                self.ke(v, s)
        return n.outputs[0]

    def ciri(self, nama, jenis='Fac'):
        return self.baru('ShaderNodeAttribute', attribute_name=nama).outputs[jenis]

    def lajur(self, im, nomor, banyak):
        """Baca lapis ke-`nomor` dari gambar bertumpuk. Lapis 0 di atas, dan v = 0 adalah tepi atas lapisnya."""
        uv = self.baru('ShaderNodeSeparateXYZ')
        self.ke(self.baru('ShaderNodeUVMap', uv_map='uv').outputs[0], uv.inputs[0])
        tepi = .5 / im.size[0]  # setengah piksel, supaya lapis tetangga tidak merembes
        v = self.hitung('MINIMUM', self.hitung('MAXIMUM', self.hitung('FRACT', self.hitung('SUBTRACT', 0., uv.outputs[1])), tepi), 1 - tepi)
        letak = self.baru('ShaderNodeCombineXYZ')
        self.ke(uv.outputs[0], letak.inputs[0])
        self.ke(self.hitung('SUBTRACT', 1., self.hitung('DIVIDE', self.hitung('ADD', nomor, v), float(banyak))), letak.inputs[1])
        t = self.baru('ShaderNodeTexImage', image=im, extension='REPEAT')
        self.ke(letak.outputs[0], t.inputs[0])
        return t.outputs[0]

    def kali(self, a, b):
        n = self.baru('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
        n.inputs[0].default_value = 1
        self.ke(a, n.inputs[6])
        self.ke(b, n.inputs[7])
        return n.outputs[2]


def bahan_kain(nama='bahan'):
    s, w, d = Simpul(nama), gambar(nama + '-warna.webp'), gambar(nama + '-detail.webp', False)
    n = w.size[1] // w.size[0]
    lapis = s.hitung('ROUND', s.ciri('lapis'))
    s.ke(s.kali(s.ciri('warna', 'Color'), s.lajur(w, lapis, n)), s.bsdf.inputs['Base Color'])
    rinci = s.baru('ShaderNodeSeparateColor')
    s.ke(s.lajur(d, lapis, n), rinci.inputs[0])
    s.ke(rinci.outputs[2], s.bsdf.inputs['Roughness'])
    arah = s.baru('ShaderNodeCombineColor')
    s.ke(rinci.outputs[0], arah.inputs[0])
    s.ke(s.hitung('SUBTRACT', 1., rinci.outputs[1]), arah.inputs[1])
    arah.inputs[2].default_value = 1
    peta = s.baru('ShaderNodeNormalMap', uv_map='uv')
    peta.inputs['Strength'].default_value = .7
    s.ke(arah.outputs[0], peta.inputs['Color'])
    s.ke(peta.outputs[0], s.bsdf.inputs['Normal'])
    if nama == 'bahan':
        s.ke(s.ciri('logam'), s.bsdf.inputs['Metallic'])
    return s.mat


def bahan_wajah(kawasan):
    s, im = Simpul('wajah-' + kawasan), gambar(f'wajah-{kawasan}.webp')
    nomor = s.hitung('ROUND', s.hitung('SUBTRACT', s.hitung('MULTIPLY', s.ciri('lapis'), -1.), 1.))  # -1 - wajah
    s.ke(s.kali(s.ciri('warna', 'Color'), s.lajur(im, nomor, im.size[1] // im.size[0])), s.bsdf.inputs['Base Color'])
    s.bsdf.inputs['Roughness'].default_value = .52
    s.bsdf.inputs['Subsurface Weight'].default_value = .08
    s.bsdf.inputs['Subsurface Radius'].default_value = (.012, .004, .002)
    return s.mat


def bahan_kota():
    s = Simpul('kota')
    derau = s.baru('ShaderNodeTexNoise')
    derau.inputs['Scale'].default_value = 9
    derau.inputs['Detail'].default_value = 5
    terang = s.baru('ShaderNodeMapRange')
    terang.inputs['To Min'].default_value, terang.inputs['To Max'].default_value = .72, 1.12
    s.ke(s.baru('ShaderNodeNewGeometry').outputs['Position'], derau.inputs['Vector'])
    s.ke(derau.outputs[0], terang.inputs[0])
    s.ke(s.kali(s.ciri('warna', 'Color'), terang.outputs[0]), s.bsdf.inputs['Base Color'])
    s.bsdf.inputs['Roughness'].default_value = .82
    return s.mat


# ---------- benda ----------
def larik(m, k, jenis, lebar=1):
    at, n = m[k]
    a = np.frombuffer(DATA, jenis, n, at)
    return a.reshape(-1, lebar) if lebar > 1 else a


def benda(m, kain, rata, wajah):
    pos, nor, uv = larik(m, 'pos', np.float32, 3), larik(m, 'nor', np.float32, 3), larik(m, 'uv', np.float32, 2)
    warna, lapis, segi = larik(m, 'warna', np.float32, 3), larik(m, 'lapis', np.float32), larik(m, 'index', np.uint32, 3).astype(np.int32)
    putar = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    me = bpy.data.meshes.new(m['name'])
    me.vertices.add(len(pos))
    me.vertices.foreach_set('co', putar(pos).ravel())
    me.loops.add(segi.size)
    me.loops.foreach_set('vertex_index', segi.ravel())
    me.polygons.add(len(segi))
    me.polygons.foreach_set('loop_start', np.arange(0, segi.size, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(segi), bool))
    peta = uv[segi.ravel()].copy()
    peta[:, 1] = -peta[:, 1]
    me.uv_layers.new(name='uv').data.foreach_set('uv', peta.ravel())
    me.color_attributes.new('warna', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([warna, np.ones((len(pos), 1), np.float32)], 1).ravel())
    me.attributes.new('lapis', 'FLOAT', 'POINT').data.foreach_set('value', lapis)
    if m['region'] in rata:
        me.materials.append(rata[m['region']])
    else:
        me.attributes.new('logam', 'FLOAT', 'POINT').data.foreach_set('value', np.array(LOGAM, np.float32)[np.clip(lapis, 0, len(LOGAM) - 1).astype(int)])
        me.materials.append(kain)
        me.materials.append(wajah(m['region']))
        me.polygons.foreach_set('material_index', (lapis[segi[:, 0]] < -.5).astype(np.int32))
    me.update(calc_edges=True)
    me.validate()
    me.normals_split_custom_set_from_vertices(putar(nor).tolist())
    ob = bpy.data.objects.new(m['name'], me)
    ob.hide_render = True
    sc.collection.objects.link(ob)
    return ob


# ---------- panggung ----------
def panggung():
    sc.render.engine = 'CYCLES'
    cy, alat = sc.cycles, 'CPU'
    pilihan = bpy.context.preferences.addons['cycles'].preferences if 'cycles' in bpy.context.preferences.addons else None
    for jenis in ('OPTIX', 'CUDA') if pilihan else ():
        try:
            pilihan.compute_device_type = jenis
            pilihan.get_devices()
        except TypeError:
            continue
        kartu = [d for d in pilihan.devices if d.type == jenis]
        if kartu:
            for d in pilihan.devices:
                d.use = d.type == jenis
            cy.device, alat = 'GPU', f'{jenis} {kartu[0].name}'
            break
    cy.samples, cy.use_adaptive_sampling, cy.max_bounces = sampel, True, 4
    cy.use_denoising = True
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'
    dunia = bpy.data.worlds.new('langit')
    sc.world = dunia
    dunia.use_nodes = True
    dunia.node_tree.nodes['Background'].inputs[0].default_value = (.42, .50, .60, 1)
    dunia.node_tree.nodes['Background'].inputs[1].default_value = .75
    for nama, kuat, besar, arah, warna in (('matahari', 3.4, .05, (math.radians(48), 0, math.radians(-38)), (1, .94, .84)), ('isi', .7, .6, (math.radians(62), 0, math.radians(60)), (.8, .88, 1))):
        cahaya = bpy.data.lights.new(nama, 'SUN')
        cahaya.energy, cahaya.angle, cahaya.color = kuat, besar, warna
        o = bpy.data.objects.new(nama, cahaya)
        o.rotation_euler = arah
        sc.collection.objects.link(o)
    tanah = bpy.data.meshes.new('tanah')
    tanah.from_pydata([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [], [(0, 1, 2, 3)])
    s = Simpul('tanah')
    s.bsdf.inputs['Base Color'].default_value = (.20, .19, .165, 1)
    s.bsdf.inputs['Roughness'].default_value = .95
    tanah.materials.append(s.mat)
    lantai = bpy.data.objects.new('tanah', tanah)
    sc.collection.objects.link(lantai)
    lensa = bpy.data.cameras.new('kamera')
    lensa.angle, lensa.sensor_fit = math.radians(16), 'HORIZONTAL'
    lensa.clip_start, lensa.clip_end = .05, 2000
    kamera = bpy.data.objects.new('kamera', lensa)
    sc.collection.objects.link(kamera)
    sc.camera = kamera
    log('alat render:', alat)
    return kamera, lantai


kamera, lantai = panggung()
kain, rata, pakai = bahan_kain(), {'kota': bahan_kota(), 'benteng': bahan_kain('benteng')}, {}
wajah = lambda k: pakai.get(k) or pakai.setdefault(k, bahan_wajah(k))
semua = {}
foto = A['foto'][bagian::jumlah]
perlu = {n for p in foto for n, *_ in p['benda']}
for m in A['benda']:
    if m['name'] in perlu:
        semua[m['name']] = benda(m, kain, rata, wajah)
log(len(semua), 'benda siap,', len(foto), 'foto')
for k, p in enumerate(foto):
    for o in semua.values():
        o.hide_render = True
    alas = 0.
    for nama, x, turn, *lain in p['benda']:  # lain = maju ke +z, skala
        o = semua[nama]
        if not o.hide_render:  # benda yang sama dipakai lagi di foto ini
            o = semua.setdefault((nama, x), None) or bpy.data.objects.new(nama, o.data)
            if o.name not in sc.collection.objects:
                sc.collection.objects.link(o)
            semua[nama, x] = o
        o.hide_render = False
        o.location = (x, -lain[0] if lain else 0, 0)
        o.scale = (lain[1] if len(lain) > 1 else 1,) * 3
        o.rotation_euler = (0, 0, math.radians(turn))
        alas = min(alas, min(c[2] for c in o.bound_box)) if not nama.startswith('laga_') else alas
    lantai.location.z = alas
    jauh = p['lebar'] / 2 / math.tan(kamera.data.angle / 2)
    a, e = math.radians(p['arah']), math.radians(p['naik'])
    x, y, z = p['tengah']
    kamera.location = (x + jauh * math.sin(a) * math.cos(e), -z - jauh * math.cos(a) * math.cos(e), y + jauh * math.sin(e))
    kamera.rotation_euler = (math.pi / 2 - e, 0, a)
    sc.render.resolution_x, sc.render.resolution_y = p['ukuran']
    sc.render.filepath = os.path.join(folder, 'foto', p['id'] + '.png')
    bpy.ops.render.render(write_still=True)
    if k % 20 == 19:
        log(f'{k + 1}/{len(foto)} foto')
log('selesai')
