"""Kerangka dan gerak. Hanya numpy: hasilnya matriks per tulang yang dipasang ke Armature oleh build_soldiers.py.

Sikap ditulis sebagai sasaran (telapak kaki, tangan, senjata), lalu lengan dan tungkai dihitung dengan IK dua tulang.
Prajurit menghadap +z, tangan kirinya di +x. Klip dan urutannya sama dengan enum Clip di Rust.
"""
import numpy as np

from meshkit import rot, smooth

FRAMES = 16  # sama dengan FRAMES di game/src/render3d/vat.js; frame ke-16 sama dengan frame 0
CLIPS = ('idle', 'walk', 'run', 'guard', 'attack', 'parry', 'block', 'dodge', 'hurt', 'finish', 'die_back', 'die_front')
GAP = 2.1  # jarak duel, sama dengan GAP di crates/mandala-sim/src/combat/duel.rs
CONTACT = .41  # fase saat senjata menyentuh sasaran; gerak sinkron memuncak di sini
EYE = np.array([0, 1.63, .022])  # titik asal kepala


def _sides(name, parent, x, y, z):
    return {f'{name}_L': (parent.replace('*', 'L'), (x, y, z)), f'{name}_R': (parent.replace('*', 'R'), (-x, y, z))}


# nama: (induk, sendi pada sikap diam)
JOINTS = {'hips': (None, (0, .96, 0)), 'chest': ('hips', (0, 1.10, 0)), 'head': ('chest', (0, 1.50, .0)),
          **_sides('arm', 'chest', .182, 1.415, -.005), **_sides('fore', 'arm_*', .222, 1.145, -.010), **_sides('hand', 'fore_*', .245, .895, .010),
          **_sides('leg', 'hips', .092, .93, 0), **_sides('shin', 'leg_*', .102, .50, .012), **_sides('foot', 'shin_*', .106, .085, -.015),
          **_sides('sode', 'chest', .182, 1.415, -.005),  # pelat bahu: menggantung dari bahu, hanya sebagian ikut lengan
          'weapon': ('hips', (-.32, 1.0, .10)),
          'aux': ('hand_L', (.245, .977, .014))}  # tali busur; bawaan: ikut tangan kiri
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
    out['weapon'] = mat(J['weapon'], p['grip'], Rw * p.get('weapon_size', 1))  # 0 = sudah dilepas, misalnya anak panah
    front = np.asarray(p.get('leg_front', (0, 0, 1)), float)
    for s, k in ((1, 'L'), (-1, 'R')):
        leg, shin, foot = J[f'leg_{k}'], J[f'shin_{k}'], J[f'foot_{k}']
        h = at('hips', leg)
        pitch = p.get(f'pitch_{k}', 0)
        knee, ank = two_bone(h, np.asarray(p[f'foot_{k}'], float), np.linalg.norm(shin - leg), np.linalg.norm(foot - shin), front + [s * .22, 0, 0])
        toe = rot('y', s * p.get('splay', .22))
        out[f'leg_{k}'] = mat(leg, h, turn(shin - leg, [0, 0, 1], knee - h, front + [s * .2, 0, 0]))
        out[f'shin_{k}'] = mat(shin, knee, turn(foot - shin, [0, 0, 1], ank - knee, front + [s * .2, 0, 0]))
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
    out['aux'] = mat(J['aux'], p['aux'], out['hand_L'][:3, :3]) if p.get('aux') is not None else out['hand_L']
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


def _run_feet(t):
    """Lari: kaki terangkat tinggi ke belakang dan badan melayang sebentar di antara dua tapak."""
    p = _walk_feet(t, .55, .20)
    for k, off in (('L', 0), ('R', .5)):
        w = max(((t + off) % 1 - .5) * 2, 0)
        x, y, z = p[f'foot_{k}']
        p[f'foot_{k}'] = (x * .8, y + .24 * np.sin(np.pi * min(w * 1.7, 1)) + .02, z)
        p[f'pitch_{k}'] += .9 * np.sin(np.pi * min(w * 1.5, 1))
    return p


def keys(t, *rows):
    """Sikap di waktu t dari beberapa sikap kunci (waktu, sikap). Sikap berikutnya cukup menulis yang berubah."""
    full, p = [], {}
    for at, change in rows:
        p = {**p, **change}
        full.append((at, p))
    for (t0, a), (t1, b) in zip(full, full[1:]):
        if t <= t1:
            k = smooth((t - t0) / (t1 - t0))
            return {n: a.get(n, v) if v is None or isinstance(v, bool) else np.asarray(a.get(n, v), float) * (1 - k) + np.asarray(v, float) * k for n, v in b.items()}
    return full[-1][1]


def _fall(clip, t, start, weapon_y):
    """Gugur. Senjata dilepas dan jatuh di samping badan; frame terakhir adalah sikap mayat."""
    t = min(t * FRAMES / (FRAMES - 1), 1)
    g = {k: v for k, v in start.items() if not k.startswith(('hold', 'flip', 'elbow'))}
    g.update(fist_R=start['grip'], fist_L=start.get('fist_L', (.10, 1.10, .45)), leg_front=(0, 0, 1), pitch_L=0, pitch_R=0, head_yaw=0, head_pitch=0, elbow_R=(-.8, -.3, -.5), elbow_L=(.8, -.3, -.5))
    shield = lambda y: dict(face_L=(.12, y, .1), axis_L=(-1, 0, .1)) if 'face_L' in g else {}  # perisai rebah rata di tanah
    if clip == 'die_back':
        return keys(t, (0, g),
                    (.20, dict(hips=(0, -.12, -.16), hips_pitch=-.25, chest_pitch=-.35, head_pitch=-.45, fist_R=(-.42, 1.15, .22), fist_L=(.42, 1.22, .18), grip=(-.45, 1.05, .20), shaft=(-.35, .45, .8))),
                    (.45, dict(hips=(.02, -.50, -.42), hips_pitch=-.85, chest_pitch=-.15, head_pitch=-.9, foot_L=(.17, .10, .22), foot_R=(-.20, .10, .02), fist_R=(-.60, .80, -.35), fist_L=(.58, .85, -.40), grip=(-.66, .50, .10), shaft=(-.42, .12, .9), leg_front=(0, .6, .7))),
                    (.70, dict(hips=(.02, -.845, -.55), hips_pitch=-1.52, chest_pitch=-.02, chest_yaw=.10, hips_yaw=-.08, head_pitch=-1.62, foot_L=(.20, .16, .26), foot_R=(-.24, .30, .02), pitch_L=-.9, pitch_R=-.5, fist_R=(-.62, .10, -.95), fist_L=(.60, .14, -.86), grip=(-.74, weapon_y, .05), shaft=(-.30, 0, .95), leg_front=(0, 1, .15))),
                    (.80, dict(**shield(1), hips=(.02, -.825, -.55), foot_R=(-.24, .18, .14), pitch_L=-1.1, pitch_R=-1.0)),
                    (1, dict(**shield(1), hips=(.02, -.845, -.55), head_yaw=.35, head_pitch=-1.50, foot_L=(.22, .11, .29), foot_R=(-.26, .11, .24), pitch_L=-1.15, pitch_R=-1.2, splay=.7, fist_R=(-.64, .07, -.98), fist_L=(.62, .10, -.88))))
    return keys(t, (0, g),
                (.18, dict(hips=(0, -.16, -.05), chest_pitch=.35, head_pitch=.35, fist_R=(-.22, 1.05, .22), fist_L=(.16, 1.05, .24), grip=(-.42, 1.0, .25), shaft=(-.25, .5, .8))),
                (.42, dict(hips=(0, -.46, .02), hips_pitch=.15, hips_yaw=-.1, chest_yaw=0, chest_pitch=.45, head_pitch=.6, foot_L=(.16, .10, -.38), foot_R=(-.16, .10, -.42), pitch_L=1.0, pitch_R=1.0, fist_R=(-.25, .70, .40), fist_L=(.20, .75, .38), grip=(-.62, .40, .40), shaft=(-.35, .10, .9), leg_front=(0, -.25, 1))),
                (.70, dict(hips=(0, -.83, .30), hips_pitch=1.50, chest_pitch=.06, chest_yaw=.08, head_pitch=1.30, head_yaw=.3, foot_L=(.17, .13, -.52), foot_R=(-.18, .13, -.50), pitch_L=1.35, pitch_R=1.35, fist_R=(-.44, .10, .98), fist_L=(.46, .12, .80), grip=(-.72, weapon_y, .55), shaft=(-.28, 0, .95), leg_front=(0, -1, .1))),
                (.80, dict(**shield(-1), hips=(0, -.815, .30), foot_L=(.17, .20, -.50))),
                (1, dict(**shield(-1), hips=(0, -.835, .30), head_yaw=.55, head_pitch=1.25, foot_L=(.19, .12, -.53), foot_R=(-.20, .12, -.51), pitch_L=1.4, pitch_R=1.4)))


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
    if clip == 'run':
        bob = -.045 + .035 * np.cos(4 * np.pi * t)
        return dict(**_run_feet(t), hips=(0, bob, .02), hips_pitch=.10, hips_yaw=-.14 * c, chest_yaw=.20 * c, chest_pitch=.14, head_pitch=.02, grip=(-.32, 1.04 + bob, .10 + .08 * c), shaft=(.02, .22, 1), edge=(0, 1, 0), hold_R=0, elbow_R=(-.7, -.1, -.9), fist_L=(.20, 1.14 + bob, .28 + .03 * c), **guard)
    g = dict(**_stance(.24), hips_yaw=-.45, hips_pitch=0, chest_yaw=-.20, chest_pitch=.06, chest_roll=0, head_yaw=0, head_pitch=.02, grip=(-.27, 1.23, .05), shaft=(.10, .07, 1), edge=(0, 1, 0), hold_R=0, elbow_R=(-.8, -.1, -.8), fist_L=(.17, 1.17, .30), **guard)
    g['hips'] = (0, -.085, -.03)
    if clip == 'guard':
        g.update(hips=(0, -.085 + .008 * w, -.03 + .012 * w), chest_yaw=-.20 + .03 * w, grip=(-.27, 1.23 + .012 * w, .05 + .03 * w), fist_L=(.17, 1.17 + .014 * w, .30))
        return g
    if clip in ('attack', 'finish'):
        far = .10 if clip == 'finish' else 0
        return keys(t, (0, g),
                    (.22, dict(hips=(0, -.10, -.12), hips_yaw=-.62, chest_yaw=-.32, grip=(-.33, 1.22, -.08), shaft=(.14, .04, 1), foot_L=(.15, .12, .30))),
                    (.36, dict(foot_L=(.15, .085, .52 + far))),
                    (CONTACT, dict(hips=(0, -.15, .24 + far), hips_yaw=-.12, chest_yaw=.26, chest_pitch=.18 + far, grip=(-.15, 1.28, .46), shaft=(.075, -.02, 1), fist_L=(.24, 1.14, .30))),
                    (.52, dict(hips=(0, -.17, .30 + far), grip=(-.14, 1.25, .54 + 1.4 * far))),
                    (.60 + far, dict(grip=(-.14, 1.24, .50 + 1.4 * far))),
                    (.80, dict(hips=(0, -.11, .06), hips_yaw=-.40, chest_yaw=-.18, chest_pitch=.08, grip=(-.27, 1.27, .06), shaft=(.10, .05, 1), foot_L=(.15, .11, .38), fist_L=(.17, 1.17, .34))),
                    (1, g))
    if clip == 'parry':
        return keys(t, (0, g), (.30, dict(hips=(0, -.09, -.06), grip=(-.30, 1.02, .22), shaft=(.20, .80, .60))),
                    (CONTACT, dict(hips_yaw=-.25, chest_yaw=.10, hips=(0, -.12, .02), grip=(-.12, .98, .38), shaft=(.42, .80, .50))),
                    (.55, dict(grip=(-.05, 1.00, .36), shaft=(.62, .70, .45), chest_yaw=.24)), (1, g))
    if clip == 'block':
        return keys(t, (0, g), (.32, dict(hips=(0, -.13, .02), hips_yaw=-.30, fist_L=(.05, 1.26, .47), face_L=(.06, .10, 1), axis_L=(-1, 0, .06), grip=(-.33, 1.12, -.06), shaft=(.14, .30, 1))),
                    (CONTACT, dict(hips=(0, -.15, .05), chest_pitch=.16, fist_L=(.03, 1.27, .52))), (.52, dict(hips=(0, -.17, -.07), chest_pitch=.02, fist_L=(.06, 1.25, .38))), (1, g))
    if clip == 'dodge':
        return _dodge(t, g)
    if clip == 'hurt':
        return _hurt(t, g, dict(fist_L=(.34, 1.02, .28)))
    return _fall(clip, t, g, .035)


def check_reach(name, pose, points):
    """Senjata harus menyentuh permukaan badan lawan pada CONTACT, dan belum menyentuhnya sebelum ayunan maju."""
    front = GAP - .14
    def reach(clip, t):
        M, g = solve(pose(clip, t))['weapon'], J['weapon']
        return min((abs(p[2] - front) + max(.95 - p[1], 0, p[1] - 1.55) + max(abs(p[0]) - .18, 0), *p) for p in ((M @ np.append(g + [0, y, 0], 1))[:3] for y in np.linspace(*points, 9)))
    for clip in ('attack', 'finish'):
        off = reach(clip, CONTACT)
        if off[0] > .07:
            raise SystemExit(f'{name} {clip}: ujung senjata meleset {off[0]:.2f} m dari badan lawan, titik {np.round(off[1:], 2)}')


def _dodge(t, g):
    back = lambda k, z: tuple(np.add(g[k], (0, 0, z)))
    return keys(t, (0, g), (.26, dict(foot_R=(-.18, .16, -.55), hips=(0, -.10, -.18))), (CONTACT, dict(foot_R=(-.18, .085, -.66), foot_L=(.15, .085, .02), hips=(0, -.16, -.40), hips_pitch=.10, chest_pitch=.22, chest_roll=.10, grip=back('grip', -.30), **({'fist_L': back('fist_L', -.30)} if 'fist_L' in g else {}))),
                (.62, dict(hips=(0, -.14, -.36))), (.82, dict(foot_R=(-.16, .13, -.42), foot_L=(.15, .085, .14), hips=(0, -.10, -.18))), (1, g))


def _hurt(t, g, arm):
    return keys(t, (0, g), (CONTACT - .03, dict(hips=(0, -.09, -.02))), (.50, {**dict(hips=(0, -.13, -.20), hips_yaw=-.70, chest_yaw=-.35, chest_pitch=-.20, chest_roll=-.14, head_pitch=-.28, foot_R=(-.18, .085, -.42), grip=(-.32, 1.12, -.10), shaft=(.05, .35, 1)), **arm}),
                (.68, dict(hips=(0, -.20, -.16), hips_yaw=-.50, chest_yaw=-.10, chest_pitch=.34, chest_roll=0, head_pitch=.30)), (1, g))


def polearm(clip, t):
    """Naginata. Diam dan jalan: satu tangan, tangan kiri di hulu tachi. Bertempur: dua tangan."""
    w, c = np.sin(2 * np.pi * t), np.cos(2 * np.pi * t)
    if clip == 'idle':
        b = .004 * w
        return dict(foot_L=(.14, .085, .06), foot_R=(-.14, .085, -.04), splay=.32, hips=(0, -.018 + b, 0), chest_pitch=.01 + .012 * w, head_yaw=-.10 * w, grip=(-.36, 1.08 + b, .17), shaft=(-.04, 1, .02), hold_R=0, fist_L=(.27, .985 + b, .13), elbow_L=(.9, -.3, -.5))
    if clip == 'walk':
        bob = -.030 + .018 * np.cos(4 * np.pi * t)
        return dict(**_walk_feet(t), hips=(0, bob, 0), hips_yaw=-.10 * c, chest_yaw=.16 * c, chest_pitch=.08, head_yaw=-.05 * c, grip=(-.36, 1.02 + bob, .13 + .05 * c), shaft=(-.06, 1, -.18), hold_R=0, fist_L=(.29, .94 + bob, .04 - .20 * c), elbow_L=(.7, -.2, -.9))
    g = dict(**_stance(.25, .17), hips_yaw=-.40, hips_pitch=0, chest_yaw=-.18, chest_pitch=.08, chest_roll=0, head_yaw=0, head_pitch=.04, grip=(-.20, 1.00, .12), shaft=(.12, .42, .90), edge=(0, -1, .4), hold_R=0, hold_L=.40, flip_L=-1, elbow_R=(-.9, -.4, -.4), elbow_L=(.8, -.7, .1))
    g['hips'] = (0, -.10, 0)
    if clip == 'run':
        bob = -.050 + .035 * np.cos(4 * np.pi * t)
        return dict(**_run_feet(t), hips=(0, bob, .02), hips_pitch=.10, hips_yaw=-.12 * c, chest_yaw=-.10 + .10 * c, chest_pitch=.14, head_pitch=.02, grip=(-.24, .98 + bob, .12 + .03 * c), shaft=(.24, .55, .80), edge=(0, -1, .5), hold_R=0, hold_L=.38, flip_L=-1, elbow_R=(-.9, -.4, -.4), elbow_L=(.8, -.7, .1))
    if clip == 'guard':
        g.update(hips=(0, -.10 + .008 * w, .012 * w), chest_yaw=-.18 + .03 * w, grip=(-.20, 1.00 + .012 * w, .12 + .02 * w), shaft=(.12, .42 + .03 * w, .90))
        return g
    if clip in ('attack', 'finish'):
        big = 1. if clip == 'finish' else 0.
        return keys(t, (0, g),
                    (.22, dict(hips=(0, -.07, -.05), hips_yaw=-.62, chest_yaw=-.30, chest_pitch=-.06 - .06 * big, grip=(-.20, 1.30, .10), shaft=(-.30, 1, .10 - .35 * big), edge=(.2, -.2, 1), foot_L=(.17, .13, .38))),
                    (.34, dict(foot_L=(.17, .085, .60), hips=(0, -.13, .22), shaft=(-.05, .60, .80), edge=(.2, -.8, .6), grip=(-.18, 1.26, .42))),
                    (CONTACT, dict(hips=(0, -.17, .32), hips_yaw=-.16, chest_yaw=.14, chest_pitch=.20 + .06 * big, grip=(-.14, 1.20, .58), shaft=(.10, .06, 1), edge=(.1, -1, .1))),
                    (.54, dict(hips=(0, -.20 - .05 * big, .34), chest_yaw=.30, chest_pitch=.30 + .10 * big, grip=(-.08, 1.02 - .10 * big, .54), shaft=(.42, -.42 - .12 * big, .86), edge=(.4, -.9, -.2))),
                    (.66, dict(hips=(0, -.18 - .05 * big, .28))),
                    (.84, dict(hips=(0, -.12, .08), hips_yaw=-.34, chest_yaw=-.08, chest_pitch=.10, grip=(-.18, .98, .20), shaft=(.18, .25, .95), edge=(0, -1, .3), foot_L=(.17, .11, .38))), (1, g))
    if clip in ('parry', 'block'):
        return keys(t, (0, g), (.30, dict(grip=(-.22, .92, .26), shaft=(.10, .86, .50), hips=(0, -.12, -.04))),
                    (CONTACT, dict(hips_yaw=-.20, chest_yaw=.06, hips=(0, -.14, .03), grip=(-.10, .92, .38), shaft=(.26, .90, .34))),
                    (.55, dict(grip=(-.02, .94, .36), shaft=(.48, .82, .30), chest_yaw=.20)), (1, g))
    if clip == 'dodge':
        return _dodge(t, g)
    if clip == 'hurt':
        return _hurt(t, g, dict(shaft=(.05, .60, .80)))
    return _fall(clip, t, g, .045)
