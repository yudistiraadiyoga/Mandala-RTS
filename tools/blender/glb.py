"""Penulis .glb ringkas (KHR_mesh_quantization): 28 byte per titik, tanpa rig dan klip karena gerak ada di gerak.bin.

Atribut: POSITION int16 (dikali `scale` milik node), NORMAL int8, TEXCOORD_0 int16 / 1024, COLOR_0 sRGB × ao (alfa = bobot warna faksi),
_RUPA = (lapis bahan + 1, bagian yang bisa terlepas, pilihan khusus, 0), _TULANG = (tulang a, tulang b, bobot a × 255, 0).
"""
import json
import struct

import numpy as np

SCALE = 1 / 4096


def arrays(m, bones, special=None, part=None):
    """Hasil Mesh.merged() menjadi larik siap tulis. `bones` = daftar nama tulang; `part`, `special` = angka per titik."""
    n = len(m['pos'])
    idx = {b: i for i, b in enumerate(bones)}
    T = np.zeros((n, 4), np.uint8)
    for i, w in enumerate(m['bones']):
        w = sorted(w, key=lambda q: -q[1])[:2]
        a, b = w[0], w[-1]
        T[i] = idx[a[0]], idx[b[0]], round(255 * a[1] / (a[1] + b[1])) if len(w) > 1 else 255, 0
    color = np.concatenate([np.clip(m['color'] * m['ao'][:, None], 0, 1), np.clip(m['team'], 0, 1)[:, None]], 1)
    R = np.zeros((n, 4), np.uint8)
    R[:, 0] = np.round(m['layer']) + 1
    if part is not None:
        R[:, 1] = part
    if special is not None:
        R[:, 2] = special
    uv = m['uv'] - np.floor(m['uv'].min(0)) if np.abs(m['uv']).max() > 31 else m['uv']
    return dict(pos=m['pos'], nor=m['nor'], uv=uv, color=color, rupa=R, tulang=T, index=m['faces'].ravel(), layer=m['layer'])


def write(path, meshes, extras=None):
    """meshes: {nama: dict arrays(), boleh berisi `morphs` {nama: posisi} dan `scale`}. Mengembalikan jumlah byte."""
    blob, views, accs, gmesh, nodes = bytearray(), [], [], [], []

    def acc(a, comp, kind, target=None, norm=False, bounds=False, stride=None):
        while len(blob) % 4:
            blob.append(0)
        raw = a.tobytes()
        views.append({k: v for k, v in dict(buffer=0, byteOffset=len(blob), byteLength=len(raw), byteStride=stride, target=target).items() if v is not None})
        blob.extend(raw)
        d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=kind)
        if norm:
            d['normalized'] = True
        if bounds:
            d['min'], d['max'] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
        accs.append(d)
        return len(accs) - 1

    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)
    for name, m in meshes.items():
        s = m.get('scale', SCALE)
        q = lambda p: pad(np.round(p / s).astype(np.int16))
        if np.abs(m['pos']).max() / s > 32767:
            raise SystemExit(f'{name}: terlalu besar untuk int16')
        n = len(m['pos'])
        if n > 65535:
            raise SystemExit(f'{name}: {n} titik')
        a = dict(POSITION=acc(q(m['pos']), 5122, 'VEC3', 34962, bounds=True, stride=8), NORMAL=acc(pad(np.round(np.clip(m['nor'], -1, 1) * 127).astype(np.int8)), 5120, 'VEC3', 34962, True, stride=4),
                 TEXCOORD_0=acc(np.round(m['uv'] * 1024).clip(-32767, 32767).astype(np.int16), 5122, 'VEC2', 34962, stride=4), COLOR_0=acc(np.round(m['color'] * 255).astype(np.uint8), 5121, 'VEC4', 34962, True, stride=4),
                 _RUPA=acc(m['rupa'], 5121, 'VEC4', 34962, stride=4), _TULANG=acc(m['tulang'], 5121, 'VEC4', 34962, stride=4))
        prim = dict(attributes=a, indices=acc(np.asarray(m['index'], np.uint16), 5123, 'SCALAR', 34963))
        g = dict(name=name, primitives=[prim])
        if m.get('morphs'):
            base = np.round(m['pos'] / s)
            prim['targets'] = [dict(POSITION=acc(pad((np.round(p / s) - base).astype(np.int16)), 5122, 'VEC3', 34962, bounds=True, stride=8)) for p in m['morphs'].values()]
            g['extras'] = dict(targetNames=list(m['morphs']))
        gmesh.append(g)
        nodes.append(dict(name=name, mesh=len(gmesh) - 1, scale=[s, s, s]))
    while len(blob) % 4:
        blob.append(0)
    doc = dict(asset=dict(version='2.0', generator='tools/blender/glb.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))), **({'extras': extras} if extras else {}))], nodes=nodes, meshes=gmesh, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    return 28 + len(j) + len(blob)
