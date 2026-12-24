"""Alat bentuk dasar tanpa bpy. Koordinat sama dengan game: meter, y ke atas, prajurit menghadap +z, tangan kirinya di +x."""
import numpy as np


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def rot(axis, angle):
    """Matriks putar 3x3 mengelilingi sumbu 'x', 'y', atau 'z' (radian)."""
    c, s = np.cos(angle), np.sin(angle)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis], float)


class Mesh:
    """Kumpulan bagian. Tiap titik punya uv, lapis bahan, warna, bobot warna faksi, ao, dan paling banyak dua tulang."""

    def __init__(self):
        self.parts = []

    def add(self, pos, faces, uv, layer=0.0, color=(1, 1, 1), team=0.0, ao=1.0, bones='chest', normals=None):
        pos = np.asarray(pos, float).reshape(-1, 3)
        n = len(pos)
        full = lambda v, w: np.broadcast_to(np.asarray(v, float), (n, w) if w > 1 else (n,)).copy()
        if isinstance(bones, str):
            bones = [((bones, 1.0),)] * n
        elif callable(bones):
            bones = [bones(p) for p in pos]
        self.parts.append(dict(pos=pos, faces=np.asarray(faces, int).reshape(-1, 3), uv=np.asarray(uv, float).reshape(-1, 2), layer=full(layer, 1), color=full(color, 3), team=full(team, 1), ao=full(ao, 1), bones=list(bones), normals=normals))
        return self.parts[-1]

    def grid(self, pts, uv_scale=(1, 1), flip=False, uv=None, **kw):
        """pts [baris, kolom, 3] menjadi permukaan. Kolom yang menutup (awal = akhir) tetap halus karena normalnya dirata-rata."""
        pts = np.asarray(pts, float)
        r, c = pts.shape[:2]
        if uv is None:
            u, v = np.meshgrid(np.linspace(0, uv_scale[0], c), np.linspace(0, uv_scale[1], r))
            uv = np.stack([u, v], -1)
        q = (np.arange(r - 1)[:, None] * c + np.arange(c - 1)).ravel()
        f = np.concatenate([np.stack([q, q + c, q + 1], 1), np.stack([q + 1, q + c, q + c + 1], 1)])
        if flip:
            f = f[:, ::-1]
        for k in ('color', 'team', 'ao', 'layer'):  # nilai per baris: [baris], atau [baris, 3] untuk warna
            if np.ndim(kw.get(k)) == (2 if k == 'color' else 1):
                kw[k] = np.repeat(np.asarray(kw[k], float), c, axis=0)
        b = kw.get('bones')
        if isinstance(b, list) and len(b) == r:
            kw['bones'] = [x for x in b for _ in range(c)]
        return self.add(pts, f, uv, **kw)

    def tube(self, path, radii, seg, axes=None, cap=(False, False), uv_scale=(1, 1), arc=(0, 2 * np.pi), **kw):
        """Pipa mengikuti `path` [n, 3] dengan jari-jari (rx, rz) per titik. `axes` = (kanan, depan) tetap; bawaan dihitung dari arah."""
        path = np.asarray(path, float)
        radii = np.asarray(radii, float)
        if radii.ndim == 1:
            radii = np.stack([radii, radii], 1)
        d = np.gradient(path, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        a = np.linspace(arc[0], arc[1], seg + 1)
        rows = []
        for p, t, (rx, rz) in zip(path, d, radii):
            if axes is None:
                front = np.array([0, 0, 1.0]) if abs(t[2]) < 0.8 else np.array([0, 1.0, 0])
                right = np.cross(front, t) * -1
                right /= np.linalg.norm(right)
                fwd = np.cross(right, t)
                if fwd @ front < 0:
                    fwd = -fwd
            else:
                right, fwd = axes
            rows.append(p + np.outer(np.sin(a), right) * rx + np.outer(np.cos(a), fwd) * rz)
        rows = np.array(rows)
        up = np.cross(rows[0][1] - rows[0][0], rows[1][0] - rows[0][0]) @ (rows[0][0] - path[0])
        part = self.grid(rows, uv_scale, flip=up > 0, **kw)
        for end, on in ((0, cap[0]), (-1, cap[1])):
            if on:
                self.fan(rows[end], path[end], np.sign(end + 0.5) * d[end] * -1, kw, end)
        return part

    def fan(self, ring, center, outward, kw, end):
        """Tutup datar di ujung pipa. `end` 0 atau -1: baris mana yang memberi warna dan tulangnya."""
        n = len(ring)
        f = np.stack([np.arange(n - 1), np.arange(1, n), np.full(n - 1, n)], 1)
        if sum(np.cross(ring[k + 1] - ring[k], center - ring[k]) @ outward for k in range(n - 1)) < 0:
            f = f[:, ::-1]
        row = lambda k, d, single: kw.get(k, d) if np.ndim(kw.get(k, d)) == single else np.asarray(kw[k], float)[end]
        b = kw.get('bones', 'chest')
        pos = np.vstack([ring, center])
        self.add(pos, f, (pos - center)[:, [0, 2]] * 4 + 0.5, kw.get('layer', 0), row('color', (1, 1, 1), 1), row('team', 0.0, 0), row('ao', 1.0, 0), [b[end]] * (n + 1) if isinstance(b, list) else b)

    def box(self, center, size, bone, layer=0.0, R=np.eye(3), taper=1.0, **kw):
        """Kotak dengan sisi rata. `taper` mengecilkan ujung atasnya."""
        for ax in range(3):
            for s in (-1, 1):
                u, v = (ax + 1) % 3, (ax + 2) % 3
                q = np.zeros((4, 3))
                q[:, ax] = s
                q[:, u] = [-1, 1, 1, -1]
                q[:, v] = [-1, -1, 1, 1]
                q[q[:, 1] > 0] *= [taper, 1, taper]
                p = (q * np.asarray(size) / 2) @ np.asarray(R).T + center
                self.add(p, [[0, 1, 2], [0, 2, 3]] if s > 0 else [[2, 1, 0], [3, 2, 0]], [[0, 0], [1, 0], [1, 1], [0, 1]], layer, bones=bone, **kw)

    def lathe(self, profile, seg, center, bone, layer, R=np.eye(3), squash=(1, 1), **kw):
        """Putar profil [(jari-jari, tinggi), ...] dari bawah ke atas mengelilingi sumbu y setempat."""
        prof = np.asarray(profile, float)
        a = np.linspace(0, 2 * np.pi, seg + 1)
        pts = np.stack([np.outer(prof[:, 0], np.sin(a)) * squash[0], np.repeat(prof[:, 1:2], seg + 1, 1), np.outer(prof[:, 0], np.cos(a)) * squash[1]], -1)
        return self.grid(pts @ np.asarray(R).T + np.asarray(center), flip=True, layer=layer, bones=bone, **kw)

    def merged(self):
        """Satukan semua bagian dan hitung normal halus di dalam tiap bagian (titik di tempat yang sama dianggap satu)."""
        out = {k: [] for k in ('pos', 'nor', 'uv', 'layer', 'color', 'team', 'ao')}
        faces, bones, base = [], [], 0
        for p in self.parts:
            pos, f = p['pos'], p['faces']
            a, b, c = pos[f[:, 0]], pos[f[:, 1]], pos[f[:, 2]]
            fn = np.cross(b - a, c - a)
            keep = np.linalg.norm(fn, axis=1) > 1e-10
            f, fn = f[keep], fn[keep]
            if p['normals'] is None:
                _, key = np.unique(np.round(pos * 1e5).astype(int), axis=0, return_inverse=True)
                key = key.ravel()
                acc = np.zeros((key.max() + 1, 3))
                for k in range(3):
                    np.add.at(acc, key[f[:, k]], fn)
                n = acc[key]
            else:
                n = p['normals']
            n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
            for k, v in (('pos', pos), ('nor', n), ('uv', p['uv']), ('layer', p['layer']), ('color', p['color']), ('team', p['team']), ('ao', p['ao'])):
                out[k].append(v)
            faces.append(f + base)
            bones += p['bones']
            base += len(pos)
        m = {k: np.concatenate(v) for k, v in out.items()}
        m['faces'], m['bones'] = np.concatenate(faces), bones
        return m
