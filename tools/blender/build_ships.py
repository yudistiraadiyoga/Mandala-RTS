"""Bangun kapal perang untuk pertempuran laut menjadi kapal.glb. Bahannya memakai tekstur benteng (benteng-warna.webp).

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_ships.py -- kapal game/assets/models
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np

import common as bs
import glb
import ship_gen
from build_siege import bayangan

# Segitiga paling banyak: (dekat, jauh). Dipakai juga oleh tests/sim3d/test_models.mjs.
BATAS = {'kapal': (5200, 1500), 'layar': (700, 190), 'dayung': (24, 24), 'panji': (40, 40), 'awak': (70, 70)}


def kapal(out):
    isi, info, total = {}, {}, [0, 0]
    for nama, b, i in ship_gen.bentuk():
        m, jauh, jenis = b.merged(), nama.endswith('_jauh'), nama.split('_')[0].rstrip('012')
        n = len(m['faces'])
        if n > BATAS[jenis][jauh]:
            raise SystemExit(f'{nama}: {n} segitiga, batas {BATAS[jenis][jauh]}')
        total[jauh] += n
        if jenis == 'kapal':
            m['pos'][:, 1] += 40  # permukaan laut tidak menggelapkan lambung
            bayangan(m, 6 if jauh else 12, ())
            m['pos'][:, 1] -= 40
        isi[nama] = {**glb.arrays(m, ['chest']), 'scale': float(np.abs(m['pos']).max() / 32760)}
        if i:
            info[nama[6:]] = i
    ukuran = glb.write(os.path.join(out, 'kapal.glb'), isi, extras=dict(kapal=info))
    bs.log('kapal.glb', len(isi), 'bentuk,', total, 'segitiga,', round(ukuran / 1024), 'KB')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    os.makedirs(args[1], exist_ok=True)
    bs.reset()
    {'kapal': kapal}[args[0]](args[1])
    bs.log('selesai')
