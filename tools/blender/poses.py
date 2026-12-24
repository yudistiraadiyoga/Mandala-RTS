"""Gerak untuk semua jenis pasukan: pedang, pedang ganda, busur, senapan, sumpit, lembing, awak meriam, penunggang kuda, dan gajah.

Hanya numpy. Tiap himpunan gerak (SETS) punya 12 klip dengan nomor yang sama seperti rig.CLIPS, tetapi beberapa klip berarti lain:
- pasukan jarak jauh: `attack` = menembak (lepas di RELEASE), `finish` = memukul jarak dekat, `parry` = mengisi ulang (berulang);
- penunggang: `parry` = menerjang dengan tombak turun atau memanah sambil berlari (berulang), `dodge` = kuda berdiri di kaki belakang;
- gajah: `attack` = menyeruduk, `finish` = menginjak lalu melempar dengan belalai, `parry` = mengamuk (berulang).
"""
import numpy as np

import rig
from meshkit import rot, smooth
from rig import CLIPS, CONTACT, J, _dodge, _fall, _hurt, _run_feet, _stance, _walk_feet, keys, mat, turn, two_bone, unit

wave = lambda t: (np.sin(2 * np.pi * t), np.cos(2 * np.pi * t))
FWD, UP = np.array([0, 0, 1.]), np.array([0, 1., 0])
REST_L = dict(fist_L=(.29, .93, .10), elbow_L=(.8, -.2, -.8))  # tangan kiri kosong di samping badan
GUARD_L = dict(fist_L=(.24, 1.12, .30), elbow_L=(.8, -.6, -.1))


def feet(clip, t):
    w, c = wave(t)
    if clip == 'idle':
        b = .004 * w
        return b, dict(foot_L=(.13, .085, .05), foot_R=(-.13, .085, -.05), hips=(0, -.014 + b, 0), chest_pitch=.02 + .012 * w, head_yaw=.10 * w)
    if clip == 'walk':
        b = -.030 + .018 * np.cos(4 * np.pi * t)
        return b, dict(**_walk_feet(t), hips=(0, b, 0), hips_yaw=-.10 * c, chest_yaw=.16 * c, chest_pitch=.07, head_yaw=-.05 * c)
    b = -.045 + .035 * np.cos(4 * np.pi * t)
    return b, dict(**_run_feet(t), hips=(0, b, .02), hips_pitch=.10, hips_yaw=-.14 * c, chest_yaw=.20 * c, chest_pitch=.14, head_pitch=.02)


def swing_L(t, amount=.18):
    """Tangan kiri kosong mengayun berlawanan dengan kaki kiri."""
    c = np.cos(2 * np.pi * t)
    return dict(fist_L=(.29, .95 + .05 * abs(c), .05 - amount * c), elbow_L=(.7, -.2, -.9))


def blade(shield):
    """Satu pedang di tangan kanan; tangan kiri memegang perisai atau bebas."""
    def pose(clip, t):
        w, c = wave(t)
        left = dict(face_L=(.30, .06, .95), axis_L=(-.95, 0, .30), elbow_L=(.8, -.6, 0)) if shield else {}
        if clip in ('idle', 'walk', 'run'):
            b, p = feet(clip, t)
            z = 0 if clip == 'idle' else .10 * c
            p.update(grip=(-.30, .96 + b, .16 + z), shaft=(-.06, .55 if clip == 'run' else .30, 1), edge=(0, -1, .3), hold_R=0, elbow_R=(-.8, -.2, -.8), **left)
            p.update(dict(fist_L=(.24, 1.12 + b, .24 + z * .15)) if shield else REST_L if clip == 'idle' else swing_L(t))
            return p
        g = dict(**_stance(.22), hips_yaw=-.10 if not shield else -.38, hips_pitch=0, chest_yaw=-.10, chest_pitch=.08, chest_roll=0, head_yaw=0, head_pitch=.02, grip=(-.27, 1.10, .26), shaft=(.08, .80, .60), edge=(0, -.60, .80), hold_R=0, elbow_R=(-.9, -.4, -.4), fist_L=(.17, 1.17, .32), **(left or dict(elbow_L=(.8, -.7, -.2))))
        g['hips'] = (0, -.09, -.02)
        if not shield:
            g['fist_L'] = (.24, 1.16, .26)
        if clip == 'guard':
            g.update(hips=(0, -.09 + .008 * w, -.02 + .012 * w), grip=(-.27, 1.10 + .014 * w, .26 + .02 * w), shaft=(.08 + .05 * w, .80, .60))
            return g
        if clip == 'attack':
            return keys(t, (0, g),
                        (.20, dict(hips=(0, -.08, -.10), hips_yaw=-.45, chest_yaw=-.40, chest_pitch=-.05, grip=(-.34, 1.62, -.04), shaft=(-.25, .75, -.60), edge=(.1, .6, .8), foot_L=(.15, .13, .30))),
                        (.33, dict(foot_L=(.15, .085, .46), hips=(0, -.13, .16), grip=(-.24, 1.60, .34), shaft=(-.10, .85, .50), edge=(.1, -.5, .85), chest_yaw=-.05)),
                        (CONTACT, dict(hips=(0, -.16, .26), hips_yaw=-.10, chest_yaw=.22, chest_pitch=.20, grip=(-.08, 1.36, .64), shaft=(.10, .10, 1), edge=(.1, -1, .1))),
                        (.54, dict(hips=(0, -.18, .27), chest_yaw=.40, chest_pitch=.30, grip=(.14, .98, .50), shaft=(.55, -.50, .65), edge=(.5, -.7, -.5))),
                        (.80, dict(hips=(0, -.12, .06), hips_yaw=-.10, chest_yaw=.02, chest_pitch=.12, grip=(-.16, 1.02, .32), shaft=(.20, .55, .80), edge=(0, -.8, .6), foot_L=(.15, .11, .34))), (1, g))
        if clip == 'finish':  # tebasan mendatar setinggi leher
            return keys(t, (0, g),
                        (.24, dict(hips=(0, -.07, -.06), hips_yaw=-.70, chest_yaw=-.55, grip=(-.48, 1.42, .02), shaft=(-.75, .15, -.55), edge=(-.6, 0, .8), foot_L=(.15, .12, .34))),
                        (.34, dict(foot_L=(.15, .085, .52), hips=(0, -.12, .20), grip=(-.42, 1.44, .40), shaft=(-.75, .06, .65), edge=(.65, 0, .75), chest_yaw=-.15)),
                        (CONTACT, dict(hips=(0, -.13, .30), hips_yaw=.0, chest_yaw=.18, chest_pitch=.10, grip=(-.10, 1.44, .66), shaft=(-.02, .04, 1), edge=(1, 0, 0))),
                        (.55, dict(hips=(0, -.15, .30), chest_yaw=.62, grip=(.30, 1.38, .46), shaft=(.90, .06, .20), edge=(.3, 0, -1))),
                        (.72, dict(grip=(.28, 1.30, .42))),
                        (.88, dict(hips=(0, -.11, .06), chest_yaw=.05, grip=(-.12, 1.12, .32), shaft=(.25, .60, .75), edge=(0, -.8, .6), foot_L=(.15, .11, .36))), (1, g))
        if clip == 'parry':
            return keys(t, (0, g), (.30, dict(hips=(0, -.10, -.05), grip=(-.20, 1.10, .32), shaft=(-.20, .95, .20))),
                        (CONTACT, dict(hips_yaw=-.05, chest_yaw=.15, hips=(0, -.12, .0), grip=(-.02, 1.16, .42), shaft=(.45, .88, .15), edge=(.5, -.2, .85))),
                        (.56, dict(grip=(.06, 1.14, .38), shaft=(.62, .76, .15), chest_yaw=.26)), (1, g))
        if clip == 'block' and shield:
            return keys(t, (0, g), (.32, dict(hips=(0, -.13, .02), hips_yaw=-.28, fist_L=(.05, 1.26, .47), face_L=(.06, .10, 1), axis_L=(-1, 0, .06), grip=(-.36, 1.04, .02))),
                        (CONTACT, dict(hips=(0, -.15, .05), chest_pitch=.16, fist_L=(.03, 1.27, .52))), (.52, dict(hips=(0, -.17, -.07), chest_pitch=.02, fist_L=(.06, 1.25, .38))), (1, g))
        if clip == 'block':
            return pose('parry', t)
        if clip == 'dodge':
            return _dodge(t, g)
        if clip == 'hurt':
            return _hurt(t, g, dict(fist_L=(.34, 1.02, .28)))
        return _fall(clip, t, g, .025)
    return pose


def katana(clip, t):
    """Pedang dua tangan: tangan kiri di pangkal gagang."""
    w, c = wave(t)
    if clip in ('idle', 'walk'):
        b, p = feet(clip, t)
        z = 0 if clip == 'idle' else .08 * c
        return dict(**p, grip=(-.30, .92 + b, .14 + z), shaft=(-.10, -.45, 1), edge=(0, -1, -.4), hold_R=0, elbow_R=(-.8, -.2, -.8), **(dict(fist_L=(.25, .98 + b, .14), elbow_L=(.9, -.3, -.5)) if clip == 'idle' else swing_L(t)))
    two = dict(hold_R=0, hold_L=-.17, elbow_R=(-.9, -.5, -.3), elbow_L=(.9, -.5, -.2))
    if clip == 'run':  # hassō: pedang tegak di bahu kanan
        b, p = feet(clip, t)
        return dict(**p, grip=(-.20, 1.32 + b, .20), shaft=(-.05, 1, -.15), edge=(0, .15, 1), **two)
    g = dict(**_stance(.22, .13), hips_yaw=.12, hips_pitch=0, chest_yaw=.02, chest_pitch=.07, chest_roll=0, head_yaw=0, head_pitch=.02, grip=(-.03, 1.04, .38), shaft=(.02, .62, .80), edge=(0, -.8, .62), **two)
    g['foot_L'], g['foot_R'] = (.13, .085, -.18), (-.13, .085, .22)
    g['hips'] = (0, -.09, .0)
    if clip == 'guard':
        g.update(hips=(0, -.09 + .008 * w, .012 * w), grip=(-.03, 1.04 + .012 * w, .38 + .015 * w), shaft=(.02, .62 + .04 * w, .80))
        return g
    if clip in ('attack', 'finish'):
        big = clip == 'finish'
        side = -.75 if big else 0.
        return keys(t, (0, g),
                    (.20, dict(hips=(0, -.06, -.06), hips_yaw=.0, chest_yaw=-.10 + .4 * side, chest_pitch=-.10, grip=(-.06 + .22 * side, 1.66 - .10 * big, .10), shaft=(side, .60, -.75), edge=(0, .75, .60), foot_R=(-.13, .13, .34))),
                    (.33, dict(foot_R=(-.13, .085, .52), hips=(0, -.12, .20), grip=(-.05 + .12 * side, 1.62 - .10 * big, .40), shaft=(side * .6, .85, .45), edge=(.2, -.45, .85), chest_yaw=0.)),
                    (CONTACT, dict(hips=(0, -.16, .30), hips_yaw=.22, chest_yaw=.10, chest_pitch=.20, grip=(-.03, 1.34, .66), shaft=(.04, .12, 1), edge=(.25 * big, -1, .1))),
                    (.55, dict(hips=(0, -.19, .30), chest_pitch=.30, chest_yaw=.10 + .35 * big, grip=(.03 + .14 * big, 1.00, .54), shaft=(.10 + .5 * big, -.35, .92), edge=(.3 * big, -.9, -.35))),
                    (.70, dict(grip=(.03 + .10 * big, 1.00, .52))),
                    (.86, dict(hips=(0, -.12, .06), hips_yaw=.12, chest_yaw=.02, chest_pitch=.10, grip=(-.02, 1.02, .40), shaft=(.03, .45, .90), edge=(0, -.9, .45), foot_R=(-.13, .11, .34))), (1, g))
    if clip in ('parry', 'block'):
        return keys(t, (0, g), (.30, dict(grip=(-.10, 1.16, .40), shaft=(.10, .95, .20), hips=(0, -.10, -.04))),
                    (CONTACT, dict(chest_yaw=.14, hips=(0, -.12, .02), grip=(.05, 1.20, .42), shaft=(-.35, .92, .20), edge=(.3, -.1, .95))), (.56, dict(grip=(.10, 1.16, .38), shaft=(-.50, .84, .20))), (1, g))
    if clip == 'dodge':
        return _dodge(t, {**g, 'foot_L': (.15, .085, .22), 'foot_R': (-.15, .085, -.22)})
    if clip == 'hurt':
        return _hurt(t, {**g, 'foot_L': (.15, .085, .22), 'foot_R': (-.15, .085, -.22)}, dict(shaft=(.05, .60, .80)))
    return _fall(clip, t, g, .03)


def twin(clip, t):
    """Pedang ganda (krabi): tangan kiri memegang bilah kedua; arahnya mengikuti axis_L."""
    w, c = wave(t)
    p = blade(False)(clip, t)
    if clip in ('idle', 'walk', 'run'):
        z = 0 if clip == 'idle' else -.10 * c
        return {**p, 'fist_L': (.30, .96, .16 + z), 'elbow_L': (.8, -.2, -.8), 'axis_L': (.06, .35, 1), 'face_L': (1, 0, -.06)}
    g = dict(fist_L=(.24, 1.14, .30), axis_L=(-.15, .80, .60), face_L=(1, 0, .2), elbow_L=(.9, -.4, -.4))
    if clip in ('attack', 'finish'):  # bilah kiri menyusul bilah kanan
        k = keys(t, (0, g), (.30, dict(fist_L=(.34, 1.50, .02), axis_L=(.35, .75, -.55))), (.48, dict(fist_L=(.24, 1.50, .38), axis_L=(.15, .85, .50))),
                 (.60, dict(fist_L=(.06, 1.30, .60), axis_L=(-.15, .10, 1))), (.74, dict(fist_L=(-.08, .98, .46), axis_L=(-.6, -.35, .7))), (1, g))
    elif clip in ('parry', 'block'):
        k = keys(t, (0, g), (CONTACT, dict(fist_L=(.06, 1.24, .42), axis_L=(-.70, .70, .15))), (1, g))
    elif clip.startswith('die'):
        k = dict(axis_L=(-.4, 0, 1), face_L=(1, 0, .4))
    else:
        k = g
        if 'fist_L' in p and clip == 'dodge':
            k = {**g, 'fist_L': tuple(np.add(g['fist_L'], (0, 0, -.30 * np.sin(np.pi * t))))}
    return {**p, **k}


# ---------- senjata jarak jauh ----------
RELEASE = {'busur': .56, 'senapan': .30, 'sumpit': .40, 'lembing': .50, 'awak': .42, 'panahkuda': .56}  # sama dengan RELEASE di crates/mandala-sim/src/theatre.rs


def draw(p, fist, aim, pull, arrow):
    """Pasang busur di tangan kiri ke arah `aim`; `pull` 0..1 menarik tali ke pipi, `arrow` 0/1 anak panah terpasang."""
    aim = unit(aim)
    up = unit(UP - aim * aim[1])
    side = np.cross(up, aim)
    fist = np.asarray(fist, float)
    rest = fist - aim * .16
    nock = rest * (1 - pull) + (fist - aim * .66 + up * .02) * pull
    return {**p, 'fist_L': fist, 'axis_L': up, 'face_L': side, 'aux': nock, 'grip': nock, 'shaft': aim, 'edge': up, 'weapon_size': max(arrow, .001)}


def bow(clip, t, seat=0., turned=-.95):
    w, c = wave(t)
    low = np.array([.14, .30, 1.])  # busur diturunkan
    if clip in ('idle', 'walk', 'run'):
        b, p = feet(clip, t)
        z = 0 if clip == 'idle' else -.08 * c
        return draw({**p, 'elbow_L': (.9, -.3, -.4), 'elbow_R': (-.8, -.2, -.8), 'fist_R': (-.29, .94 + b, .06 - z * 1.6)}, (.27, 1.02 + b, .24 + z), low, 0, 0)
    f = np.array([.03, 1.45, .74])
    g = dict(foot_L=(.10, .085, .24), foot_R=(-.12, .085, -.24), splay=.6, hips=(0, -.03, 0), hips_yaw=turned, hips_pitch=0, chest_yaw=-.40, chest_pitch=0, chest_roll=0, head_yaw=0, head_pitch=-.04, elbow_L=(.6, -.6, 0), elbow_R=(-.9, .25, -.6))
    aim = np.array([0, .16, 1.])
    at_cheek = lambda k, fist: tuple(fist - unit(aim) * (.16 + .50 * k) + [-.012, .0, -.03])
    full = draw({**g, 'fist_R': at_cheek(1, f)}, f, aim, 1, 1)
    if clip == 'guard':  # membidik
        return draw({**g, 'fist_R': at_cheek(1, f + [0, .006 * w, 0])}, f + [0, .006 * w, 0], aim, 1, 1)
    if clip == 'attack':
        lowf = np.array([.12, 1.22, .52])
        return keys(t, (0, draw({**g, 'chest_yaw': -.30, 'fist_R': (-.22, 1.30, -.20)}, lowf, low, 0, 0)),
                    (.10, draw({**g, 'chest_yaw': -.30, 'fist_R': (-.10, 1.46, -.17)}, lowf, low, 0, 0)),  # mengambil anak panah dari punggung
                    (.24, draw({**g, 'chest_yaw': -.30, 'fist_R': lowf - unit(low) * .17}, lowf, low, 0, 1)),
                    (.44, full), (RELEASE['busur'], full),
                    (RELEASE['busur'] + .03, draw({**g, 'fist_R': (-.20, 1.47, -.10)}, f + [0, 0, .02], aim, 0, 0)),
                    (.74, draw({**g, 'fist_R': (-.30, 1.42, -.16)}, f + [0, -.02, 0], aim, 0, 0)),
                    (1, draw({**g, 'chest_yaw': -.30, 'fist_R': (-.22, 1.30, -.20)}, lowf, low, 0, 0)))
    if clip == 'parry':  # mengambil anak panah
        return bow('attack', .12 + .06 * w, seat, turned)
    h = dict(**_stance(.2), hips_yaw=-.2, chest_yaw=-.1, chest_pitch=.06, elbow_L=(.8, -.5, -.2), elbow_R=(-.9, -.4, -.4), fist_R=(-.26, 1.08, .24))
    h['hips'] = (0, -.08, 0)
    base = draw(h, (.20, 1.14, .34), (.1, .2, 1), 0, 0)
    if clip == 'finish':  # memukul dengan batang busur
        return keys(t, (0, base), (.24, draw({**h, 'chest_yaw': .30, 'fist_R': (-.24, 1.10, .10)}, (.36, 1.52, .06), (.5, .8, .2), 0, 0)), (CONTACT, draw({**h, 'hips': (0, -.14, .24), 'chest_yaw': -.35, 'foot_L': (.15, .085, .42)}, (.06, 1.34, .62), (-.2, -.1, 1), 0, 0)),
                    (.60, draw({**h, 'hips': (0, -.14, .22), 'chest_yaw': -.45, 'foot_L': (.15, .085, .42)}, (-.10, 1.08, .52), (-.6, -.4, .8), 0, 0)), (1, base))
    if clip == 'block':
        return keys(t, (0, base), (CONTACT, draw({**h, 'hips': (0, -.14, -.06)}, (.08, 1.36, .42), (0, .5, 1), 0, 0)), (1, base))
    g2 = {**base}
    if clip == 'dodge':
        z = -.34 * np.sin(np.pi * t)
        return {**g2, 'hips': (0, -.12, z), 'foot_R': (-.15, .085, -.2 + z * .8), 'aux': np.add(g2['aux'], (0, 0, z)), 'grip': np.add(g2['grip'], (0, 0, z)), 'fist_L': np.add(g2['fist_L'], (0, 0, z)), 'fist_R': np.add(g2['fist_R'], (0, 0, z))}
    if clip == 'hurt':
        k = np.sin(np.pi * smooth((t - .3) / .7))
        return {**g2, 'chest_pitch': -.25 * k, 'chest_roll': -.12 * k, 'head_pitch': -.25 * k, 'hips': (0, -.08 - .06 * k, -.16 * k)}
    p = _fall(clip, t, dict(h, grip=(-.30, 1.0, .2), shaft=(0, .3, 1), fist_L=(.20, 1.14, .34)), .03)
    return {**p, 'weapon_size': .001, 'axis_L': (-.3, .02, 1), 'face_L': (1, 0, .3)}


def gun(clip, t):
    """Senapan dan busur silang: popor di bahu kanan, tangan kiri menopang laras."""
    w, c = wave(t)
    hands = dict(hold_R=0, hold_L=.36, flip_L=-1, elbow_R=(-.9, -.3, -.4), elbow_L=(.5, -1, 0))
    if clip in ('idle', 'walk', 'run'):
        b, p = feet(clip, t)
        z = 0 if clip == 'idle' else .03 * c
        if clip == 'run':
            return dict(**p, grip=(-.22, 1.02 + b, .16 + z), shaft=(.40, .55, .60), edge=(0, -.7, .6), **hands)
        return dict(**p, grip=(-.21, 1.10 + b, .20 + z), shaft=(-.05, .95, -.42), edge=(0, .4, 1), hold_R=0, elbow_R=(-.8, -.6, -.2), **(REST_L if clip == 'idle' else swing_L(t)))
    g = dict(foot_L=(.12, .085, .24), foot_R=(-.13, .085, -.22), splay=.5, hips=(0, -.05, 0), hips_yaw=-.55, hips_pitch=0, chest_yaw=-.30, chest_pitch=.05, chest_roll=0, head_yaw=-.04, head_pitch=.05, grip=(-.09, 1.46, .20), shaft=(.05, .03, 1), edge=(0, -1, 0), **hands)
    if clip == 'guard':
        return {**g, 'grip': (-.09, 1.46 + .004 * w, .20), 'shaft': (.05, .03 + .008 * w, 1)}
    if clip == 'attack':
        r = RELEASE['senapan']
        return keys(t, (0, g), (r, g), (r + .05, dict(grip=(-.09, 1.49, .12), shaft=(.05, .16, 1), chest_pitch=-.06, hips=(0, -.05, -.05), head_pitch=-.03)), (.60, dict(grip=(-.09, 1.46, .18), shaft=(.05, .05, 1), chest_pitch=.03, hips=(0, -.05, 0))), (1, dict(grip=(-.18, 1.12, .24), shaft=(.25, .50, .8), edge=(0, -.8, .5))))
    if clip in ('parry', 'block'):  # mengisi ulang: tongkat pelantak naik turun di laras
        return dict(foot_L=(.13, .085, .12), foot_R=(-.13, .085, -.12), splay=.4, hips=(0, -.05, 0), hips_yaw=-.10, chest_yaw=0, chest_pitch=.14, head_yaw=0, head_pitch=.32, grip=(-.02, .52, .32), shaft=(.02, 1, -.04), edge=(0, 0, 1), hold_L=.52, flip_L=1, elbow_L=(.9, -.4, -.2), elbow_R=(-.9, -.1, -.4), fist_R=(-.03, 1.50 + .13 * w, .28))
    m = dict(**_stance(.22), hips_yaw=-.40, hips_pitch=0, chest_yaw=-.15, chest_pitch=.08, chest_roll=0, head_yaw=0, head_pitch=.03, grip=(-.20, 1.06, .16), shaft=(.15, .35, .92), edge=(0, -1, .3), **{**hands, 'elbow_L': (.8, -.7, .1)})
    m['hips'] = (0, -.09, 0)
    if clip == 'finish':  # menghantam dengan popor dan laras
        return keys(t, (0, m), (.22, dict(hips=(0, -.07, -.08), chest_yaw=-.35, grip=(-.24, 1.14, -.02), shaft=(.20, .30, .95))), (CONTACT, dict(hips=(0, -.15, .26), chest_yaw=.15, chest_pitch=.16, foot_L=(.15, .085, .46), grip=(-.14, 1.24, .46), shaft=(.10, .06, 1))), (.60, dict(grip=(-.14, 1.20, .42))), (1, m))
    if clip == 'dodge':
        return _dodge(t, m)
    if clip == 'hurt':
        return _hurt(t, m, dict(shaft=(.05, .60, .80)))
    return _fall(clip, t, m, .04)


def blowpipe(clip, t):
    """Sumpit: pangkal di mulut, kedua tangan rapat di dekatnya."""
    w, c = wave(t)
    if clip in ('idle', 'walk', 'run'):
        p = rig.polearm('walk' if clip == 'walk' else 'idle' if clip == 'idle' else 'run', t)
        g = np.asarray(p['grip'], float) - unit(p['shaft']) * .80
        return {**p, 'grip': g, 'hold_R': .80, **({'hold_L': 1.18} if 'hold_L' in p else {})}
    g = dict(foot_L=(.12, .085, .20), foot_R=(-.12, .085, -.20), splay=.4, hips=(0, -.04, 0), hips_yaw=-.25, hips_pitch=0, chest_yaw=-.10, chest_pitch=.0, chest_roll=0, head_yaw=0, head_pitch=-.05, grip=(0, 1.556, .135), shaft=(0, .10, 1), edge=(0, -1, 0), hold_R=.07, hold_L=.20, flip_L=-1, elbow_R=(-.9, -.6, 0), elbow_L=(.9, -.6, 0))
    if clip in ('guard', 'attack'):
        puff = np.exp(-((t - RELEASE['sumpit']) / .05) ** 2) if clip == 'attack' else 0
        return {**g, 'chest_pitch': -.05 * np.sin(np.pi * min(t / .4, 1)) * (clip == 'attack') + .05 * puff, 'grip': (0, 1.556 + .004 * w, .135 + .02 * puff), 'head_pitch': -.05 + .05 * puff}
    if clip == 'parry':  # memasang anak sumpit
        return dict(foot_L=(.13, .085, .10), foot_R=(-.13, .085, -.10), hips=(0, -.03, 0), chest_pitch=.10, head_pitch=.30, grip=(-.05, 1.28, .22), shaft=(.12, -.35, .9), edge=(0, -1, 0), hold_L=.25, flip_L=-1, elbow_L=(.9, -.4, 0), elbow_R=(-.9, -.4, -.3), fist_R=(-.09, 1.30 + .03 * w, .17))
    p = rig.polearm(clip, t)  # jarak dekat: ujungnya bermata tombak
    if 'hold_R' not in p:
        return p
    return {**p, 'grip': np.asarray(p['grip'], float) - unit(p['shaft']) * .55, 'hold_R': .55, 'hold_L': .95}


def javelin(clip, t):
    """Lembing: dilempar di atas bahu; sisanya digenggam tangan kiri."""
    w, c = wave(t)
    left = dict(axis_L=(-.10, .35, 1), face_L=(1, 0, .1), elbow_L=(.8, -.5, -.3))
    if clip in ('idle', 'walk', 'run'):
        p = rig.spear_shield(clip, t)
        return {**p, **left, 'fist_L': (.28, .98, .12)}
    g = dict(foot_L=(.13, .085, .26), foot_R=(-.13, .085, -.26), splay=.4, hips=(0, -.07, -.05), hips_yaw=-.55, hips_pitch=0, chest_yaw=-.30, chest_pitch=-.04, chest_roll=0, head_yaw=0, head_pitch=-.03, grip=(-.34, 1.66, -.08), shaft=(.05, .14, 1), edge=(0, 1, 0), hold_R=0, elbow_R=(-1, .1, -.3), fist_L=(.18, 1.30, .40), weapon_size=1, **left)
    if clip == 'guard':
        return {**g, 'grip': (-.34, 1.66 + .008 * w, -.08 + .02 * w)}
    if clip == 'attack':
        r = RELEASE['lembing']
        return keys(t, (0, g), (.26, dict(hips=(0, -.09, -.14), hips_yaw=-.80, chest_yaw=-.45, chest_pitch=-.14, grip=(-.42, 1.62, -.30), shaft=(.08, .24, 1), foot_L=(.13, .15, .34))),
                    (.38, dict(foot_L=(.13, .085, .52), hips=(0, -.12, .14), grip=(-.32, 1.76, .10))),
                    (r, dict(hips=(0, -.14, .26), hips_yaw=-.05, chest_yaw=.25, chest_pitch=.18, grip=(-.16, 1.70, .52), shaft=(.02, .10, 1))),
                    (r + .02, dict(weapon_size=.001)), (.66, dict(chest_pitch=.30, chest_yaw=.40, grip=(.02, 1.22, .56), shaft=(.1, -.6, .8))),
                    (.80, dict(hips=(0, -.09, .04), hips_yaw=-.30, chest_yaw=0, chest_pitch=.06, grip=(.10, 1.16, .34), shaft=(-.1, .35, 1), foot_L=(.13, .12, .36))), (.82, dict(weapon_size=1)), (1, g))
    if clip == 'parry':
        return {**g, 'grip': (-.10 + .06 * w, 1.20, .32), 'shaft': (-.05, .30, 1)}
    p = rig.spear_shield({'block': 'parry'}.get(clip, clip), t)
    return {**p, **({**left} if 'axis_L' in p or clip != 'x' else {})}


def crew(clip, t):
    """Awak meriam: sulut api di `attack`, melantak laras di `parry`."""
    w, c = wave(t)
    if clip == 'attack':
        g = rig.polearm('guard', 0)
        return keys(t, (0, g), (.30, dict(grip=(-.24, 1.05, .10), shaft=(.15, .10, 1), chest_pitch=.12)), (RELEASE['awak'], dict(grip=(-.20, .98, .34), shaft=(.15, -.10, 1), chest_pitch=.25, hips=(0, -.12, .08))),
                    (.50, dict(grip=(-.24, 1.08, .0), shaft=(.10, .35, 1), chest_pitch=-.05, hips=(0, -.10, -.12))), (1, g))
    if clip == 'parry':
        g = rig.polearm('guard', 0)
        return {**g, 'grip': (-.20, 1.10, .16 + .14 * w), 'shaft': (.10, -.04, 1), 'edge': (0, -1, 0), 'hips': (0, -.12, .05 * w), 'chest_pitch': .16 + .06 * w}
    return rig.polearm(clip, t)


# ---------- kuda ----------
def _pair(name, parent, x, y, z):
    return {f'{name}_L': (parent.replace('*', 'L'), (x, y, z)), f'{name}_R': (parent.replace('*', 'R'), (-x, y, z))}


HORSE = {'k_badan': (None, (0, 1.06, 0)), 'k_leher': ('k_badan', (0, 1.20, .52)), 'k_kepala': ('k_leher', (0, 1.74, .94)), 'k_ekor': ('k_badan', (0, 1.18, -.80)),
         **_pair('kd1', 'k_badan', .135, .96, .46), **_pair('kd2', 'kd1_*', .135, .54, .48), **_pair('kd3', 'kd2_*', .135, .13, .455),
         **_pair('kb1', 'k_badan', .140, .98, -.56), **_pair('kb2', 'kb1_*', .140, .56, -.74), **_pair('kb3', 'kb2_*', .140, .13, -.69)}
J.update({k: np.array(v[1], float) for k, v in HORSE.items()})
SEAT = .43  # tinggi pinggul penunggang di atas sikap berdiri


def solve_horse(p):
    out = {}
    R = rot('y', p.get('yaw', 0)) @ rot('z', p.get('roll', 0)) @ rot('x', p.get('pitch', 0))
    out['k_badan'] = mat(J['k_badan'], J['k_badan'] + p.get('at', (0, 0, 0)), R)
    at = lambda b, v: (out[b] @ np.append(v, 1))[:3]
    Rn = R @ rot('x', p.get('neck', 0)) @ rot('y', p.get('look', 0))
    out['k_leher'] = mat(J['k_leher'], at('k_badan', J['k_leher']), Rn)
    out['k_kepala'] = mat(J['k_kepala'], at('k_leher', J['k_kepala']), Rn @ rot('x', p.get('nod', 0)))
    out['k_ekor'] = mat(J['k_ekor'], at('k_badan', J['k_ekor']), R @ rot('x', p.get('tail', 0)) @ rot('z', p.get('swish', 0)))
    for leg, bend in (('kd', 1), ('kb', -1)):
        for k in 'LR':
            a, b, c = (J[f'{leg}{i}_{k}'] for i in (1, 2, 3))
            z, y, fold = p['legs'][f'{leg}_{k}']
            h = at('k_badan', a)
            goal = c + [0, y, z] if not p.get('loose') else h + R @ (c - a + [0, y, z])
            hint = R @ np.array([0, 0, 1. * bend])
            knee, end = two_bone(h, goal, np.linalg.norm(b - a), np.linalg.norm(c - b), hint)
            fr = R @ FWD
            out[f'{leg}1_{k}'] = mat(a, h, turn(b - a, FWD, knee - h, fr))
            out[f'{leg}2_{k}'] = mat(b, knee, turn(c - b, FWD, end - knee, fr))
            out[f'{leg}3_{k}'] = mat(c, end, R @ rot('x', fold))
    return out


def _hoof(u, stance, half, lift):
    """Satu kuku: (z, y, lipatan). Selama `stance` bagian putaran ia menapak dan bergeser mundur dengan laju tetap."""
    u %= 1
    if u < stance:
        return half * (1 - 2 * u / stance), 0, 0
    s = (u - stance) / (1 - stance)
    return half * (-1 + 2 * smooth(s)), lift * np.sin(np.pi * s) ** .8, 1.1 * np.sin(np.pi * min(s * 1.4, 1))


LEGS = ('kb_L', 'kd_L', 'kb_R', 'kd_R')


def horse(clip, t):
    w, c = wave(t)
    stand = {k: (0., 0., 0.) for k in LEGS}
    if clip == 'walk':
        return dict(at=(0, .012 * np.cos(4 * np.pi * t), 0), roll=.012 * w, neck=.05 + .05 * np.cos(4 * np.pi * t), nod=-.03, tail=.05, swish=.10 * w, legs={k: _hoof(t + o, .62, .30, .10) for k, o in zip(LEGS, (0, .25, .5, .75))})
    if clip in ('run', 'parry', 'block'):  # derap: dua kaki belakang, lalu dua kaki depan, lalu melayang
        return dict(at=(0, .045 * np.sin(2 * np.pi * (t + .08)) + .03, 0), pitch=.075 * np.sin(2 * np.pi * (t - .12)), neck=.32 + .10 * np.sin(2 * np.pi * (t - .05)), nod=-.10, tail=-.75 + .12 * w, swish=.06 * c, legs={k: _hoof(t + o, .30, .52, .30) for k, o in zip(LEGS, (.0, .50, .09, .60))})
    if clip == 'dodge':  # berdiri di kaki belakang
        k = np.sin(np.pi * smooth(t)) ** 1.0
        legs = {'kb_L': (.05 * k, 0, 0), 'kb_R': (-.05 * k, 0, 0), 'kd_L': (.10 * k, .62 * k, 1.0 * k), 'kd_R': (.22 * k, .52 * k, 1.2 * k)}
        return dict(at=(0, .16 * k, -.26 * k), pitch=-.52 * k, neck=.18 * k, nod=.10 * k, tail=.2 * k, legs=legs)
    if clip in ('attack', 'finish', 'hurt'):
        k = np.sin(np.pi * smooth(t))
        s = -1 if clip == 'hurt' else 1
        return dict(at=(0, -.02 * k, .06 * k * s), pitch=-.05 * k * s, neck=-.10 * k * s, nod=.12 * k * s, look=.16 * k, tail=.1 * k, swish=.2 * w, legs={**stand, 'kd_L': (.16 * k * s, .10 * k, .5 * k)})
    if clip.startswith('die'):  # rebah ke sisi kiri
        s = min(t * rig.FRAMES / (rig.FRAMES - 1), 1)
        front = clip == 'die_front'
        a, r = smooth(s / .35), smooth((s - .22) / .48)
        bounce = .05 * np.exp(-((s - .78) / .06) ** 2)
        legs = {k: (z * r + (.10 * a * (1 - r)), .02 + y * r, f * r) for k, z, y, f in (('kd_L', .10, .10, .5), ('kd_R', .34, .05, .9), ('kb_L', -.05, .12, .3), ('kb_R', -.28, .06, .6))}
        return dict(at=(.10 * r, -.22 * a * (1 - r) - .80 * r + bounce, (.55 if front else .10) * a), pitch=(.42 if front else .18) * a * (1 - r), roll=-1.50 * r, neck=.30 * a + .25 * r, nod=-.2 * r, tail=.3 * r, swish=.2 * r, loose=True, legs=legs)
    return dict(at=(0, .004 * w, 0), neck=.04 * w + .02, nod=.03 * c, look=.05 * np.sin(2 * np.pi * t), tail=.04 * w, swish=.16 * w, legs={**stand, 'kb_R': (.06, .03, .5)} if clip == 'idle' else stand)


def mounted(style):
    """Penunggang: tombak (`lance`), pedang (`saber`), atau busur (`bow`)."""
    def pose(clip, t):
        w, c = wave(t)
        H = horse(clip, t)
        up = np.array([0, SEAT, -.05])
        bob = H['at'][1] * (.7 if clip in ('run', 'parry', 'block') else 1)
        sit = dict(foot_L=(.335, .60, .10), foot_R=(-.335, .60, .10), pitch_L=-.10, pitch_R=-.10, splay=.35, leg_front=(0, .35, 1), hips=(0, SEAT + bob, -.05), hips_pitch=0, hips_yaw=0, chest_yaw=0, chest_pitch=.04, chest_roll=0, head_yaw=0, head_pitch=0)
        if clip in ('run', 'parry', 'block'):
            sit.update(hips_pitch=.14, chest_pitch=.16, head_pitch=.04)
        elif clip == 'dodge':
            k = np.sin(np.pi * smooth(t))
            sit.update(hips=(0, SEAT + .20 * k, -.05 - .20 * k), hips_pitch=-.20 * k, chest_pitch=.25 * k, foot_L=(.335, .60 + .16 * k, .10), foot_R=(-.335, .60 + .16 * k, .10))
        elif clip == 'hurt':
            k = np.sin(np.pi * smooth(t))
            sit.update(chest_pitch=-.28 * k, chest_roll=-.16 * k, head_pitch=-.2 * k)
        S = lambda x, y, z: (x, y + SEAT + bob, z)
        rein = dict(fist_L=S(.10, 1.03, .34), elbow_L=(.7, -.7, -.3))
        if clip.startswith('die'):
            g = {**sit, 'grip': S(-.30, 1.05, .2), 'shaft': (0, .5, 1), 'fist_L': S(.10, 1.03, .34), 'hips': (0, SEAT, -.05)}
            p = _fall(clip, t, g, .04)
            p['shift'] = np.array([-.95 * smooth(t / .7), .30 * (1 - smooth((t - .10) / .45)) * smooth(t / .2), 0])
            return p, H
        if style == 'bow':
            f = np.array([.30, 1.45, .66]) + [0, SEAT + bob, -.05]
            aim = np.array([.30, .14, 1.])
            shoot = lambda k, a: draw({**sit, 'hips_yaw': -.25, 'chest_yaw': -.62, 'elbow_L': (.6, -.6, 0), 'elbow_R': (-.9, .25, -.6), 'fist_R': f - unit(aim) * (.16 + .50 * k) + [-.012, 0, -.03]}, f, aim, k, a)
            rest = draw({**sit, 'elbow_L': (.9, -.3, -.4), 'elbow_R': (-.8, -.3, -.6), 'fist_R': S(-.14, 1.05, .30)}, S(.30, 1.10, .26), (.2, .3, 1), 0, 0)
            if clip in ('guard',):
                return shoot(1, 1), H
            if clip in ('attack', 'parry', 'block'):
                r = RELEASE['panahkuda']
                back = {**rest, 'fist_R': S(-.10, 1.45, -.12), 'chest_yaw': -.30}
                return keys(t, (0, rest), (.12, back), (.26, shoot(0, 1)), (.44, shoot(1, 1)), (r, shoot(1, 1)), (r + .03, {**shoot(0, 0), 'fist_R': S(-.24, 1.45, -.10)}), (.78, {**shoot(0, 0), 'fist_R': S(-.30, 1.36, -.10)}), (1, rest)), H
            if clip == 'finish':
                hit = draw({**sit, 'chest_yaw': -.45, 'chest_pitch': .25, 'elbow_L': (.8, -.3, 0), 'elbow_R': (-.8, -.3, -.6), 'fist_R': S(-.14, 1.05, .30)}, S(.34, 1.12, .62), (.1, -.5, 1), 0, 0)
                high = draw({**sit, 'chest_yaw': .20, 'elbow_L': (.8, .1, 0), 'elbow_R': (-.8, -.3, -.6), 'fist_R': S(-.14, 1.05, .30)}, S(.46, 1.62, .10), (.3, .9, .1), 0, 0)
                return keys(t, (0, rest), (.24, high), (CONTACT, hit), (.6, hit), (1, rest)), H
            return rest, H
        if style == 'lance':
            carry = dict(grip=S(-.30, 1.06, .14), shaft=(-.05, 1, .14), edge=(0, 0, 1), hold_R=0, elbow_R=(-.9, -.4, -.4), **rein)
            couch = dict(grip=S(-.27, 1.12, .10), shaft=(.07, -.10, 1), edge=(0, 1, 0), hold_R=0, elbow_R=(-.9, 0, -.9), **rein)
            if clip == 'parry':
                return {**sit, **couch, 'hips_pitch': .22, 'chest_pitch': .22}, H
            if clip in ('attack', 'finish'):
                over = clip == 'finish'
                g = {**sit, **couch}
                return keys(t, (0, g), (.24, dict(chest_yaw=-.35, chest_pitch=-.04, grip=S(-.40, 1.52 if over else 1.22, -.16), shaft=(.08, -.18 if over else -.08, 1))),
                            (CONTACT, dict(chest_yaw=.30, chest_pitch=.26, grip=S(-.16, 1.30 if over else 1.10, .54), shaft=(.10, -.34 if over else -.22, 1))), (.56, dict(grip=S(-.16, 1.26 if over else 1.08, .56))), (1, g)), H
            if clip == 'guard':
                return {**sit, **couch}, H
            return {**sit, **carry}, H
        ready = dict(grip=S(-.32, 1.10, .22), shaft=(-.05, .85, .45), edge=(0, -.45, .85), hold_R=0, elbow_R=(-.9, -.4, -.4), **rein)
        g = {**sit, **ready}
        if clip == 'parry':  # pedang teracung ke depan
            return {**g, 'grip': S(-.26, 1.52, .34), 'shaft': (-.02, .35, 1), 'edge': (0, -1, .35)}, H
        if clip in ('attack', 'finish'):
            low = clip == 'finish'
            return keys(t, (0, g), (.22, dict(chest_yaw=-.35, grip=S(-.42, 1.66, -.06), shaft=(-.35, .75, -.55), edge=(0, .6, .8))),
                        (CONTACT, dict(chest_yaw=.20, chest_pitch=.30, chest_roll=.14, grip=S(-.40, 1.02 - .10 * low, .48), shaft=(-.15, -.35 - .2 * low, 1), edge=(0, -1, -.4))),
                        (.58, dict(chest_pitch=.32, grip=S(-.48, .84, .10), shaft=(-.35, -.75, .10), edge=(0, -.2, -1))), (.82, dict(chest_pitch=.08, chest_roll=0, grip=S(-.38, 1.0, .16), shaft=(-.1, .3, 1), edge=(0, -1, .3))), (1, g)), H
        return g, H
    return pose


# ---------- gajah ----------
ELE = {'g_badan': (None, (0, 1.75, 0)), 'g_kepala': ('g_badan', (0, 2.02, .92)), 'g_b1': ('g_kepala', (0, 1.92, 1.60)), 'g_b2': ('g_b1', (0, 1.48, 1.74)), 'g_b3': ('g_b2', (0, 1.02, 1.76)), 'g_b4': ('g_b3', (0, .58, 1.74)),
       **_pair('g_kuping', 'g_kepala', .36, 2.16, 1.06), 'g_ekor': ('g_badan', (0, 1.98, -1.30)),
       **_pair('gd1', 'g_badan', .36, 1.52, .66), **_pair('gd2', 'gd1_*', .36, .76, .70), **_pair('gb1', 'g_badan', .36, 1.46, -.92), **_pair('gb2', 'gb1_*', .36, .74, -.86),
       'm1': ('g_badan', (0, 2.42, .72)), 'm1_arm': ('m1', (-.18, 2.86, .72)), 'm2': ('g_badan', (0, 2.70, -.25)), 'm2_arm': ('m2', (-.18, 3.15, -.25))}
J.update({k: np.array(v[1], float) for k, v in ELE.items()})
SOLE = .10  # tinggi pergelangan telapak gajah


def solve_ele(p):
    out = {}
    R = rot('y', p.get('yaw', 0)) @ rot('z', p.get('roll', 0)) @ rot('x', p.get('pitch', 0))
    out['g_badan'] = mat(J['g_badan'], J['g_badan'] + p.get('at', (0, 0, 0)), R)
    at = lambda b, v: (out[b] @ np.append(v, 1))[:3]
    child = lambda name, parent, Rl: out.__setitem__(name, mat(J[name], at(parent, J[name]), out[parent][:3, :3] @ Rl))
    child('g_kepala', 'g_badan', rot('y', p.get('look', 0)) @ rot('x', p.get('nod', 0)))
    parent = 'g_kepala'
    for i, a in enumerate(p.get('trunk', (0, 0, 0, 0))):
        child(f'g_b{i + 1}', parent, rot('x', a) @ rot('z', p.get('sway', 0)))
        parent = f'g_b{i + 1}'
    for k, s in (('L', 1), ('R', -1)):
        child(f'g_kuping_{k}', 'g_kepala', rot('y', -s * p.get('ears', 0)))
        for leg, bend in (('gd', 1), ('gb', 1)):
            a, b = J[f'{leg}1_{k}'], J[f'{leg}2_{k}']
            c = np.array([b[0], SOLE, b[2] - .04])
            z, y = p['legs'][f'{leg}_{k}']
            h = at('g_badan', a)
            goal = c + [0, y, z] if not p.get('loose') else h + R @ (c - a + [0, y, z])
            fr = R @ FWD
            knee, end = two_bone(h, goal, np.linalg.norm(b - a), np.linalg.norm(c - b), fr * bend)
            out[f'{leg}1_{k}'] = mat(a, h, turn(b - a, FWD, knee - h, fr))
            out[f'{leg}2_{k}'] = mat(b, knee, turn(c - b, FWD, end - knee, fr))
    child('g_ekor', 'g_badan', rot('z', p.get('swish', 0)))
    for m in ('m1', 'm2'):
        child(m, 'g_badan', rot('x', p.get('lean', 0)) @ rot('z', p.get('tilt', 0)))
        out[m][:3, 3] += p.get(f'{m}_fly', (0, 0, 0))
        child(f'{m}_arm', m, rot('x', p.get(f'{m}_arm', 0)))
    return out


def elephant(clip, t):
    w, c = wave(t)
    G = ('gb_L', 'gd_L', 'gb_R', 'gd_R')
    stand = {k: (0., 0.) for k in G}
    if clip in ('walk', 'run', 'parry'):
        fast = clip != 'walk'
        half, lift, st = (.46, .22, .52) if fast else (.36, .13, .64)
        mad = clip == 'parry'  # mengamuk: belalai terangkat, telinga terbuka
        return dict(at=(0, (.035 if fast else .018) * np.cos(4 * np.pi * t), 0), roll=(.045 if fast else .03) * w, pitch=.02 * c, nod=(-.25 if mad else .05) + .05 * np.cos(4 * np.pi * t), look=.22 * w if mad else 0, sway=.07 * w, trunk=(-1.1, -.7, -.4, .5 + .2 * w) if mad else (-.35 if fast else 0, .05 * c, .10 * c, .20), ears=1.0 + .15 * w if mad else .25 + .22 * abs(w), swish=.25 * w, tilt=-.04 * w, m1_arm=.10 * w, m2_arm=.08 * c,
                    legs={k: _hoof(t + o, st, half, lift)[:2] for k, o in zip(G, (0, .25, .5, .75))})
    if clip == 'attack':  # gading menyeruduk dari bawah ke atas
        g = dict(at=(0, 0, 0), pitch=0, nod=0, look=0, trunk=(0, 0, 0, .2), ears=.3, lean=0, m1_arm=0, m2_arm=0, f=0)
        p = keys(t, (0, g), (.24, dict(at=(0, -.05, -.18), pitch=.05, nod=.55, trunk=(-.25, .55, .9, .9), ears=.9, m2_arm=-.7)), (CONTACT, dict(at=(0, -.03, .32), pitch=.02, nod=.20, look=.10, trunk=(-.65, .25, .9, .9), f=1, m2_arm=.55)), (.55, dict(nod=-.42, look=-.22, at=(0, .02, .26), pitch=-.05, m2_arm=.60)), (1, g))
        return {**p, 'legs': {**stand, 'gd_L': (.38 * p['f'] * (t < .8) + .38 * p['f'] * (t >= .8), 0), 'gb_R': (.22 * p['f'], 0)}}
    if clip == 'finish':  # berdiri setengah, menghentak, lalu belalai menyapu ke samping dan melempar
        g = dict(at=(0, 0, 0), pitch=0, nod=0, look=0, trunk=(0, 0, 0, .2), ears=.3, f=0, h=0, m1_arm=0, m2_arm=0)
        p = keys(t, (0, g), (.26, dict(at=(0, .22, -.20), pitch=-.30, nod=-.20, trunk=(-1.2, -.8, -.4, .2), ears=1.1, h=1, f=.3)), (CONTACT, dict(at=(0, -.06, .12), pitch=.06, nod=.30, trunk=(-.1, .2, .6, .6), h=0, f=1)), (.55, dict(nod=.35, look=.40, trunk=(-.2, .3, .9, 1.2))), (.72, dict(nod=-.30, look=-.45, trunk=(-1.3, -.9, -.5, 0))), (1, g))
        return {**p, 'legs': {**stand, 'gd_L': (.30 * p['f'], .75 * p['h']), 'gd_R': (.22 * p['f'], .60 * p['h'])}}
    if clip == 'hurt':
        k = np.sin(np.pi * smooth(t))
        return dict(at=(0, 0, -.12 * k), pitch=-.05 * k, nod=-.35 * k, look=.3 * k, trunk=(-.9 * k, -.6 * k, -.2, .4), ears=.3 + .7 * k, legs=stand)
    if clip.startswith('die'):
        s = min(t * rig.FRAMES / (rig.FRAMES - 1), 1)
        side = 1 if clip == 'die_back' else -1
        a, r = smooth(s / .42), smooth((s - .30) / .48)
        q = .06 * np.exp(-((s - .84) / .05) ** 2)
        legs = {'gd_L': (.18 * r, .18 * a), 'gd_R': (.45 * r, .24 * a), 'gb_L': (-.12 * r, .12 * a), 'gb_R': (-.38 * r, .2 * a)}
        fly = lambda x, z: (side * x * r, -.35 * r - .2 * a * r, z * r)
        return dict(at=(-side * .35 * r, -.42 * a * (1 - r) - 1.08 * r + q, .20 * a), pitch=.12 * a * (1 - r), roll=-side * 1.42 * r, nod=-.35 * a + .25 * r, trunk=(-.8 * a + .5 * r, .3 * r, .3 * r, .3 * r), ears=.5 * a, loose=True, legs=legs, m1_fly=fly(.0, .9), m2_fly=fly(.0, -.5), m1_arm=-.8 * r, m2_arm=.9 * r)
    k = .10 if clip == 'guard' else 0
    return dict(at=(0, .008 * w, 0), nod=.04 * w - k, look=.05 * c, sway=.06 * w, trunk=(-2 * k, .06 * w, .10 * w, .25 + .15 * w), ears=.22 + .22 * max(w, 0) + 3 * k, swish=.3 * w, m2_arm=.04 * w, legs=stand)


# ---------- meriam ----------
GUN = {'laras': (None, (0, .72, 0)), 'dudukan': (None, (0, 0, 0))}
J.update({k: np.array(v[1], float) for k, v in GUN.items()})


def cannon(clip, t):
    """attack = tolak balik saat menembak; walk = didorong; lainnya diam. Lengan manjanik juga memakai tulang `laras`."""
    kick = np.exp(-max(t - .06, 0) * 7) * smooth(t / .06) if clip == 'attack' else 0
    return dict(kick=kick, swing=0)


def manjanik(clip, t):
    """Lengan pelontar terayun ke atas dalam seperlima detik, lalu diturunkan pelan."""
    k = smooth(t / .16) * (1 - smooth((t - .45) / .55)) if clip == 'attack' else 0
    return dict(kick=0, swing=k)


def solve_gun(p):
    back = np.array([0, 0, -.38 * p['kick']])
    return {'laras': mat(J['laras'], J['laras'] + back + [0, .04 * p['kick'], 0], rot('x', -.10 * p['kick'] - 1.75 * p['swing'])), 'dudukan': mat(J['dudukan'], back, np.eye(3))}


# ---------- semua himpunan ----------
BONES = [*rig.JOINTS, *HORSE, *ELE, *GUN]  # nomor tulang di berkas .glb dan di gerak.bin
FOOT, RIDE, BEAST, STATIC = (0, len(rig.JOINTS)), (0, len(rig.JOINTS) + len(HORSE)), (len(rig.JOINTS) + len(HORSE), len(ELE)), (len(rig.JOINTS) + len(HORSE) + len(ELE), len(GUN))


def _ride(style):
    pose = mounted(style)

    def solve(clip, t):
        man, beast = pose(clip, t)
        shift = man.pop('shift', None)
        out = rig.solve(man)
        if shift is not None:
            for m in out.values():
                m[:3, 3] += shift
        return {**out, **solve_horse(beast)}
    return solve


foot = lambda pose: lambda clip, t: rig.solve(pose(clip, t))
# nama: (fungsi, (tulang pertama, jumlah), jarak pukul meter). Urutannya sama dengan SETS di game/src/data/look3d.js.
SETS = {
    'tombak': (foot(rig.spear_shield), FOOT, 2.1), 'galah': (foot(rig.polearm), FOOT, 2.1), 'pedangperisai': (foot(blade(True)), FOOT, 1.55), 'pedang': (foot(blade(False)), FOOT, 1.55),
    'katana': (foot(katana), FOOT, 1.6), 'ganda': (foot(twin), FOOT, 1.55), 'busur': (foot(bow), FOOT, 1.5), 'senapan': (foot(gun), FOOT, 1.7), 'sumpit': (foot(blowpipe), FOOT, 2.0), 'lembing': (foot(javelin), FOOT, 1.9), 'awak': (foot(crew), FOOT, 2.1),
    'kudatombak': (_ride('lance'), RIDE, 3.0), 'kudapedang': (_ride('saber'), RIDE, 1.9), 'kudapanah': (_ride('bow'), RIDE, 1.9), 'gajah': (lambda c, t: solve_ele(elephant(c, t)), BEAST, 3.0),
    'meriam': (lambda c, t: solve_gun(cannon(c, t)), STATIC, 0), 'manjanik': (lambda c, t: solve_gun(manjanik(c, t)), STATIC, 0),
}


def bake():
    """Semua gerak sebagai matriks 3x4 (baris demi baris): {nama: [klip × frame, tulang, 3, 4]}."""
    out = {}
    for name, (solve, (first, count), _) in SETS.items():
        rows = []
        for clip in CLIPS:
            for f in range(rig.FRAMES):
                M = solve(clip, f / rig.FRAMES)
                rows.append([M[b][:3] for b in BONES[first:first + count]])
        out[name] = np.array(rows, np.float32)
        if not np.isfinite(out[name]).all():
            raise SystemExit(f'gerak {name}: ada angka yang bukan bilangan')
    return out


if __name__ == '__main__':
    for n, a in bake().items():
        print(n, a.shape, round(float(np.abs(a).max()), 2))
