"""Bangun benteng dan alat kepung skala medan laga menjadi benteng.glb serta tekstur bahannya.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_siege.py -- benteng game/assets/models        (atau benteng-bahan untuk teksturnya)
"""
import os
import re
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common as bs
import glb
import siege_gen
import textures

# Segitiga paling banyak: (dekat, jauh). Dipakai juga oleh tests/sim3d/test_models.mjs.
BATAS = {'dinding': (1000, 210), 'dinding3': (1700, 370), 'menara': (1500, 530), 'menara3': (750, 170), 'gerbang': (2000, 1000), 'gerbang3': (1200, 390), 'daun': (400, 140), 'pendobrak': (1900, 520), 'menara_kepung': (1500, 380), 'tangga': (350, 90)}
JANGKAU = 2.2  # meter; seberapa jauh bagian lain masih menggelapkan sebuah titik


def arah(n):
    """n arah merata di belahan atas, lebih rapat ke tengah."""
    k = np.arange(n) + .5
    r, a = np.sqrt(k / n), k * 2.39996
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)


def bayangan(m, sinar, tetangga):
    """Gelapkan lekuk: ao tiap titik = bagian langit yang terlihat. `tetangga` = pergeseran salinan ruas di sebelahnya."""
    pos, n = m['pos'], m['nor']
    bumi = np.array([[-40, -.02, -40], [-40, -.02, 40], [40, -.02, 40], [40, -.02, -40]])
    P, F = [pos, *(pos + [x, 0, 0] for x in tetangga), bumi], [m['faces'] + i * len(pos) for i in range(1 + len(tetangga))]
    F.append(np.array([[0, 1, 2], [0, 2, 3]]) + len(pos) * (1 + len(tetangga)))
    pohon = BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(F).tolist())
    # titik ditarik sedikit ke tengah segitiganya, supaya sudut dalam tidak langsung hitam
    pusat, banyak = np.zeros_like(pos), np.zeros(len(pos))
    for k in range(3):
        np.add.at(pusat, m['faces'][:, k], pos[m['faces']].mean(1))
        np.add.at(banyak, m['faces'][:, k], 1)
    awal = (pusat / np.maximum(banyak, 1)[:, None] - pos) * .22
    awal = pos + awal + n * (.02 - np.minimum((awal * n).sum(1, keepdims=True), 0))  # di kubah, tarikan itu tidak boleh masuk ke balik kulitnya
    sisi = np.where(np.abs(n[:, :1]) < .8, np.array([[1., 0, 0]]), np.array([[0, 1., 0]]))
    t = np.cross(sisi, n)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    b, arah_, lihat, simpan = np.cross(n, t), arah(sinar), np.zeros(len(pos)), {}
    for i in range(len(pos)):
        if awal[i, 1] < 0:
            lihat[i] = .35
            continue
        kunci = (*np.round(awal[i], 2), *np.round(n[i], 1))
        if kunci not in simpan:
            o, jumlah = Vector(awal[i]), 0.
            for d in arah_ @ np.stack([t[i], b[i], n[i]]):
                h = pohon.ray_cast(o, Vector(d), JANGKAU)[3]
                jumlah += 1 if h is None else (h / JANGKAU) ** .6
            simpan[kunci] = jumlah / sinar
        lihat[i] = simpan[kunci]
    m['ao'] = m['ao'] * (.36 + .64 * np.clip(lihat * 1.12, 0, 1))
    return m


def benteng(out):
    isi, total = {}, [0, 0]
    for nama, b in siege_gen.bentuk():
        m, jauh = b.merged(), nama.endswith('_jauh')
        n, jenis = len(m['faces']), nama.split('_')[0]
        batas = BATAS['menara_kepung' if nama.startswith('menara_kepung') else jenis if jenis in BATAS else re.sub(r'\d', '', jenis)][jauh]
        if n > batas:
            raise SystemExit(f'{nama}: {n} segitiga, batas {batas}')
        total[jauh] += n
        bayangan(m, 6 if jauh else 14, (-4, 4) if re.match('dinding[012]', nama) else ())
        isi[nama] = {**glb.arrays(m, ['chest']), 'scale': float(np.abs(m['pos']).max() / 32760)}
    ukuran = glb.write(os.path.join(out, 'benteng.glb'), isi)
    bs.log('benteng.glb', len(isi), 'bentuk,', total, 'segitiga,', round(ukuran / 1024), 'KB')


def bahan(out):
    warna, rinci = textures.build_fort()
    bs.save_strip(os.path.join(out, 'benteng-warna.webp'), list(warna), 84)
    bs.save_strip(os.path.join(out, 'benteng-detail.webp'), list(rinci), 86)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    os.makedirs(args[1], exist_ok=True)
    bs.reset()
    {'benteng': benteng, 'benteng-bahan': bahan}[args[0]](args[1])
    bs.log('selesai')
