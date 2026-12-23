"""Kerangka dan gerak. Hanya numpy: hasilnya matriks per tulang yang dipasang ke Armature oleh build_soldiers.py.

Sikap ditulis sebagai sasaran (telapak kaki, tangan, senjata), lalu lengan dan tungkai dihitung dengan IK dua tulang.
Prajurit menghadap +z, tangan kirinya di +x. Klip dan urutannya sama dengan enum Clip di Rust.
"""
import numpy as np

from meshkit import rot, smooth

FRAMES = 16  # sama dengan FRAMES di game/src/render3d/vat.js; frame ke-16 sama dengan frame 0
CLIPS = ('idle', 'walk', 'fight')
EYE = np.array([0, 1.63, .022])  # titik asal kepala


def _sides(name, parent, x, y, z):
    return {f'{name}_L': (parent.replace('*', 'L'), (x, y, z)), f'{name}_R': (parent.replace('*', 'R'), (-x, y, z))}


# nama: (induk, sendi pada sikap diam)
JOINTS = {'hips': (None, (0, .96, 0)), 'chest': ('hips', (0, 1.10, 0)), 'head': ('chest', (0, 1.50, .0)),
          **_sides('arm', 'chest', .182, 1.415, -.005), **_sides('fore', 'arm_*', .222, 1.145, -.010), **_sides('hand', 'fore_*', .245, .895, .010),
          **_sides('leg', 'hips', .092, .93, 0), **_sides('shin', 'leg_*', .102, .50, .012), **_sides('foot', 'shin_*', .106, .085, -.015),
          **_sides('sode', 'chest', .182, 1.415, -.005),  # pelat bahu: menggantung dari bahu, hanya sebagian ikut lengan
          'weapon': ('hips', (-.32, 1.0, .10))}
J = {k: np.array(v[1], float) for k, v in JOINTS.items()}
FIST = np.array([0, -.078, .004])  # pusat genggaman dari pergelangan


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-12)


def basis(a, b):
    """Matriks dengan sumbu pertama searah a, sumbu kedua sedekat mungkin ke b."""
    a = unit(a)
    b = unit(np.asarray(b, float) - a * (a @ b))
    return np.stack([a, b, np.cross(a, b)], 1)


def turn(a0, b0, a1, b1):
    return basis(a1, b1) @ basis(a0, b0).T


def least_turn(a, b):
    """Putaran terpendek dari arah a ke arah b, tanpa puntiran."""
    a, b = unit(a), unit(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / max(1 + c, 1e-6)


def mat(joint, pos, R):
    M = np.eye(4)
    M[:3, :3] = R
    M[:3, 3] = np.asarray(pos) - R @ joint
    return M


def two_bone(a, target, l1, l2, hint):
    """Letak sendi tengah dan ujung. Sasaran yang terlalu jauh ditarik ke jangkauan."""
    d = np.asarray(target, float) - a
    n = np.linalg.norm(d)
    reach = np.clip(n, abs(l1 - l2) + .01, (l1 + l2) * .995)
    u = d / (n + 1e-9)
    c = (l1 * l1 + reach * reach - l2 * l2) / (2 * l1 * reach)
    side = unit(np.asarray(hint, float) - u * (u @ hint))
    return a + u * l1 * c + side * l1 * np.sqrt(max(1 - c * c, 0)), a + u * reach


def solve(p):
    """Sikap -> matriks 4x4 per tulang (dikalikan ke titik pada sikap diam)."""
    out = {}
    hips = J['hips'] + p.get('hips', (0, 0, 0))
    Rh = rot('y', p.get('hips_yaw', 0)) @ rot('x', p.get('hips_pitch', 0))
    Rc = Rh @ rot('y', p.get('chest_yaw', 0)) @ rot('x', p.get('chest_pitch', 0)) @ rot('z', p.get('chest_roll', 0))
    out['hips'] = mat(J['hips'], hips, Rh)
    at = lambda b, v: (out[b] @ np.append(v, 1))[:3]
    out['chest'] = mat(J['chest'], at('hips', J['chest']), Rc)
    out['head'] = mat(J['head'], at('chest', J['head']), rot('y', p.get('head_yaw', 0)) @ rot('x', p.get('head_pitch', 0)))
    Rw = turn([0, 1, 0], [0, 0, 1], p['shaft'], p.get('edge', (0, 0, 1)))
    out['weapon'] = mat(J['weapon'], p['grip'], Rw)
    for s, k in ((1, 'L'), (-1, 'R')):
        leg, shin, foot = J[f'leg_{k}'], J[f'shin_{k}'], J[f'foot_{k}']
        h = at('hips', leg)
        pitch = p.get(f'pitch_{k}', 0)
        knee, ank = two_bone(h, np.asarray(p[f'foot_{k}'], float), np.linalg.norm(shin - leg), np.linalg.norm(foot - shin), (s * .22, 0, 1))
        toe = rot('y', s * p.get('splay', .22))
        out[f'leg_{k}'] = mat(leg, h, turn(shin - leg, [0, 0, 1], knee - h, [s * .2, 0, 1]))
        out[f'shin_{k}'] = mat(shin, knee, turn(foot - shin, [0, 0, 1], ank - knee, [s * .2, 0, 1]))
        out[f'foot_{k}'] = mat(foot, ank, toe @ rot('x', pitch))
        arm, fore, hand = J[f'arm_{k}'], J[f'fore_{k}'], J[f'hand_{k}']
        a = at('chest', arm)
        hold = p.get(f'hold_{k}')  # jarak genggaman di sepanjang gagang senjata, atau None
        l1, l2 = np.linalg.norm(fore - arm), np.linalg.norm(hand - fore)
        hint = p.get(f'elbow_{k}', (s * .7, -.6, -.5))
        fist = np.asarray(p['grip'], float) + unit(p['shaft']) * hold if hold is not None else np.asarray(p[f'fist_{k}'], float)
        wrist, R = fist, np.eye(3)
        for _ in range(4):  # arah tangan bergantung pada lengan bawah, dan sebaliknya
            elbow, end = two_bone(a, wrist, l1, l2, hint)
            along = unit(end - elbow)
            if hold is not None:
                axis = unit(p['shaft']) * p.get(f'flip_{k}', 1)
                R = turn([0, 0, 1], [0, -1, 0], axis, along)
            elif f'face_{k}' in p:  # tangan perisai: arah gagang dan arah muka perisai ditentukan
                R = turn([1, 0, 0], [0, 0, 1], p[f'face_{k}'], p.get(f'axis_{k}', (0, 0, 1)))
            else:
                R = turn([0, -1, 0], [0, 0, 1], along, [0, .2, 1])
            wrist = fist - R @ FIST
        out[f'arm_{k}'] = mat(arm, a, Rc @ least_turn(fore - arm, Rc.T @ (elbow - a)))
        out[f'sode_{k}'] = mat(arm, a, Rc @ least_turn([0, -1, 0], unit([0, -.12, 0] + .88 * unit(Rc.T @ (elbow - a)))))
        out[f'fore_{k}'] = mat(fore, elbow, turn(hand - fore, [0, 0, 1], end - elbow, R @ [0, 0, 1] if abs((R @ [0, 0, 1.]) @ along) < .8 else [0, 1, 0]))
        out[f'hand_{k}'] = mat(hand, end, R)
    return out


def _walk_feet(t, half=.36, lift=.13):
    """Kaki yang menapak bergeser mundur dengan laju tetap, supaya tidak tampak meluncur di tanah."""
    p = {}
    for k, off in (('L', 0), ('R', .5)):
        u = (t + off) % 1
        if u < .5:
            z, y, pitch = half - 4 * half * u, 0, -.30 * smooth(1 - u / .08) + .45 * smooth((u - .38) / .12)
        else:
            w = (u - .5) * 2
            z, y, pitch = -half + 2 * half * smooth(w), lift * np.sin(np.pi * w), .45 * (1 - smooth(w / .55)) - .30 * smooth((w - .6) / .4)
        p[f'foot_{k}'] = ((1 if k == 'L' else -1) * .10, .085 + y + .05 * max(pitch, 0), z - .015)
        p[f'pitch_{k}'] = pitch
    return p


def _stance(z=.20, x=.15, drop=.07):
    return dict(foot_L=(x, .085, z), foot_R=(-x, .085, -z), hips=(0, -drop, 0), splay=.35)


def spear_shield(clip, t):
    """Tombak di tangan kanan, tameng di tangan kiri."""
    w, c = np.sin(2 * np.pi * t), np.cos(2 * np.pi * t)
    guard = dict(face_L=(.30, .06, .95), axis_L=(-.95, 0, .30), elbow_L=(.8, -.6, .0))
    if clip == 'idle':
        b = .004 * w
        return dict(foot_L=(.12, .085, .05), foot_R=(-.12, .085, -.05), hips=(0, -.012 + b, 0), chest_pitch=.02 + .012 * w, head_yaw=.10 * np.sin(2 * np.pi * t), grip=(-.32, 1.06 + b, .17), shaft=(-.03, 1, .03), hold_R=0, fist_L=(.25, 1.10 + b, .21), **guard)
    if clip == 'walk':
        bob = -.030 + .018 * np.cos(4 * np.pi * t)
        return dict(**_walk_feet(t), hips=(0, bob, 0), hips_yaw=-.10 * c, chest_yaw=.16 * c, chest_pitch=.07, head_yaw=-.05 * c, grip=(-.32, 1.02 + bob, .13 + .05 * c), shaft=(-.05, 1, .16), hold_R=0, fist_L=(.22, 1.12 + bob, .24 + .015 * c), **guard)
    k = smooth(t / .22) * (1 - smooth((t - .34) / .40))  # tusuk cepat, tarik pelan
    s = _stance(.24)
    s['hips'] = (0, -.085 - .02 * k, -.03 + .13 * k)
    return dict(**s, hips_yaw=-.45 + .35 * k, chest_yaw=-.20 + .40 * k, chest_pitch=.06 + .14 * k, head_yaw=.0, head_pitch=.02, grip=(-.27 + .10 * k, 1.27 + .05 * k, .02 + .46 * k), shaft=(.10 - .06 * k, .03 - .05 * k, 1), edge=(0, 1, 0), hold_R=0, elbow_R=(-.8, -.1, -.8), fist_L=(.17, 1.17 + .02 * w, .30 - .05 * k), **guard)


def polearm(clip, t):
    """Naginata. Diam dan jalan: satu tangan, tangan kiri di hulu tachi. Bertempur: dua tangan."""
    w, c = np.sin(2 * np.pi * t), np.cos(2 * np.pi * t)
    if clip == 'idle':
        b = .004 * w
        return dict(foot_L=(.14, .085, .06), foot_R=(-.14, .085, -.04), splay=.32, hips=(0, -.018 + b, 0), chest_pitch=.01 + .012 * w, head_yaw=-.10 * w, grip=(-.36, 1.08 + b, .17), shaft=(-.04, 1, .02), hold_R=0, fist_L=(.27, .985 + b, .13), elbow_L=(.9, -.3, -.5))
    if clip == 'walk':
        bob = -.030 + .018 * np.cos(4 * np.pi * t)
        return dict(**_walk_feet(t), hips=(0, bob, 0), hips_yaw=-.10 * c, chest_yaw=.16 * c, chest_pitch=.08, head_yaw=-.05 * c, grip=(-.36, 1.02 + bob, .13 + .05 * c), shaft=(-.06, 1, -.18), hold_R=0, fist_L=(.29, .94 + bob, .04 - .20 * c), elbow_L=(.7, -.2, -.9))
    up = 1 - smooth(t / .20) + smooth((t - .42) / .50)  # tebas dari atas, lalu angkat lagi
    s = _stance(.25, .17)
    s['hips'] = (0, -.09 - .03 * (1 - up), .05 * (1 - up))
    angle = -.05 + 1.15 * up
    shaft = np.array([.30 - .34 * up, np.sin(angle), np.cos(angle)])
    return dict(**s, hips_yaw=-.40 + .25 * (1 - up), chest_yaw=-.18 + .30 * (1 - up), chest_pitch=.16 - .14 * up, head_pitch=.04, grip=(-.17 + .02 * up, 1.06 + .22 * up, .16 + .02 * up), shaft=shaft, edge=(0, -1, .2), hold_R=0, hold_L=.40, flip_L=-1, elbow_R=(-.9, -.4, -.4), elbow_L=(.8, -.7, .1))
