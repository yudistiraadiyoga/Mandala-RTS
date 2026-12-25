"""Bangun semua bentuk peta kampanye menjadi peta.glb dan atlas wajah miniatur.

blender --background --factory-startup --python-exit-code 1 --python tools/blender/build_map.py -- game/assets/models
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np

import common as bs
import face_gen as fg
import map_gen
import mini_gen as mg

FACES, PX = 4, 112 * bs.MUTU  # 9 budaya x 4 wajah x 224 px = 8.064, di bawah batas tekstur 8.192 kartu lama; wajah per budaya di atlas; urutan budaya = mg.LOOK
BUDGET = {'jenderal': 3600, 'pasukan': 850, 'agen': 2600, 'pohon': 120, 'rumah': 200, 'istana': 900, 'kapal': 900}

out = sys.argv[sys.argv.index('--') + 1]
os.makedirs(out, exist_ok=True)
bs.reset()
parts = dict(map_gen.pieces())
for c in mg.LOOK:
    parts[f'jenderal_{c}'], parts[f'jenderal_{c}_jauh'] = mg.jenderal(c, 0), mg.jenderal(c, 1)
    parts[f'pasukan_{c}'] = mg.prajurit(c)
    for k in ('telik', 'duta', 'pemuka', 'saudagar'):
        parts[f'agen_{k}_{c}'] = mg.agen(k, c)
total = 0
for name, mesh in parts.items():
    m = mesh.merged()
    n = len(m['faces'])
    total += n
    limit = BUDGET.get(name.split('_')[0], BUDGET['rumah'] if name.startswith('rumah2') else 1500)
    if n > limit:
        raise SystemExit(f'{name}: {n} segitiga, batas {limit}')
    if name.startswith(('jenderal', 'pasukan', 'agen')) and (m['layer'] < -.5).sum() < 60:
        raise SystemExit(f'{name}: tidak punya wajah')
    bs.make_object(name, m)
bs.log(len(parts), 'bentuk,', total, 'segitiga')
path = os.path.join(out, 'peta.glb')
bs.export(path)
if len(bs.read_glb(path)['meshes']) != len(parts):
    raise SystemExit('peta.glb: jumlah bentuk salah')
strip = []
for i, (c, region) in enumerate(mg.REGION.items()):
    rng = np.random.default_rng([1405, 4, i])
    for k in range(FACES):
        strip.append(fg.paint_face(fg.random_face(region, rng), region, 900 + i * 10 + k, PX))
bs.save_strip(os.path.join(out, 'peta-wajah.webp'), strip)
bs.log('selesai')
