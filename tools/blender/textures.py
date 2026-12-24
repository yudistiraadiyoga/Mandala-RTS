"""Tekstur bahan. Satu lapis per bahan, warnanya abu-abu terang supaya bisa diwarnai per titik dan per faksi."""
import os

import numpy as np

SKIN = -1.0  # kulit: warnanya dari tekstur wajah
PLAIN, CLOTH, BATIK, LAMELLAR, IRON, LEATHER, WOOD, GOLD, HAIR, MAIL, STUD, FUR, HIDE, SILK, SHELL = range(15)
SIZE = 256 * int(os.environ.get('MANDALA_MUTU', 1))  # mutu 2 = tekstur dua kali lebih tajam, dibaca permainan apa adanya
METAL = [0, 0, 0, .25, .85, 0, 0, .95, 0, .7, .15, 0, 0, .1, .05]  # sama dengan METAL di game/src/render3d/surface.js


def tile_noise(n, cells, rng, stretch=(1, 1)):
    """Derau yang menyambung di tepi."""
    cy, cx = max(cells * stretch[0], 1), max(cells * stretch[1], 1)
    g = rng.random((cy, cx))
    y, x = np.arange(n) * cy / n, np.arange(n) * cx / n
    iy, ix = y.astype(int), x.astype(int)
    f = lambda t: t * t * (3 - 2 * t)
    fy, fx = f(y - iy)[:, None], f(x - ix)[None, :]
    a, b = g[iy][:, ix], g[iy][:, (ix + 1) % cx]
    c, d = g[(iy + 1) % cy][:, ix], g[(iy + 1) % cy][:, (ix + 1) % cx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def build():
    """Kembalikan (warna [lapis, n, n, 3] sRGB, detail [lapis, n, n, 3]: normal x, normal y, kekasaran)."""
    n, rng = SIZE, np.random.default_rng(1405)
    v, u = np.mgrid[0:n, 0:n] / n
    S = lambda t: np.sin(2 * np.pi * t)
    fine, mid, big = tile_noise(n, 96, rng), tile_noise(n, 24, rng), tile_noise(n, 6, rng)
    H, C, R = [], [], []

    def add(height, color, rough):
        color = np.asarray(color, float)
        C.append(np.broadcast_to(color[..., None] if color.ndim == 2 else color, (n, n, 3)) if color.ndim != 1 else np.ones((n, n, 1)) * color)
        H.append(np.asarray(height, float) * np.ones((n, n)))
        R.append(np.asarray(rough, float) * np.ones((n, n)))

    add(fine * .15, .92 + .08 * mid, .6)
    weave = .5 + .25 * S(u * 48) * np.sign(S(v * 24)) + .25 * S(v * 48) * np.sign(S(u * 24))
    add(weave * .5 + big * .8, .78 + .14 * weave + .10 * (big - .5), .88)
    # kawung: empat lonjong mengelilingi satu titik
    uu, vv = (u * 4) % 1 - .5, (v * 4) % 1 - .5
    petal = np.zeros((n, n))
    for sx in (1, -1):
        for sy in (1, -1):
            a, b = (uu * sx + vv * sy) / 2 ** .5, (uu * sx - vv * sy) / 2 ** .5
            petal = np.maximum(petal, np.clip((1 - ((a - .34) / .27) ** 2 - (b / .15) ** 2) * 4, 0, 1))
    seedv = np.clip((.0045 - uu ** 2 - vv ** 2) * 900, 0, 1) + np.clip((.0030 - (np.abs(uu) - .5) ** 2 - (np.abs(vv) - .5) ** 2) * 900, 0, 1)
    k = np.clip(petal + seedv, 0, 1)[..., None]
    add(weave * .3 + big * .8, (np.array([.30, .17, .11]) * (1 - k) + np.array([1.0, .92, .74]) * k) * (.92 + .08 * weave[..., None]), .85)
    # lamelar: bilah kecil bertumpuk, tali ikat di atasnya
    row = v * 6
    ru, rv = (u * 12 + .5 * (np.floor(row) % 2)) % 1, row % 1
    plate = np.clip(np.minimum(ru, 1 - ru) * 9, 0, 1) * np.clip((1 - rv) * 7, 0, 1)
    lace = np.exp(-(((ru - .5) / .24) ** 4)) * np.clip((rv - .18) * 8, 0, 1) * np.clip((.92 - rv) * 12, 0, 1)
    braid = .5 + .5 * S(rv * 5 + np.abs(ru - .5) * 3)
    add(plate * 2.2 * (1 - rv * .6) + lace * (1.0 + .5 * braid), np.where(lace > .4, .80 + .20 * braid, .20 + .16 * plate), .50 + .30 * lace)
    add(tile_noise(n, 14, rng) * 1.6 + fine * .3, .84 + .16 * mid, .34 + .22 * mid)
    add(tile_noise(n, 40, rng) * 1.0 + big, .80 + .20 * mid, .62 + .12 * mid)
    grain = tile_noise(n, 4, rng, (1, 16)) * .6 + tile_noise(n, 4, rng, (2, 40)) * .4
    add(grain * 1.4, .66 + .36 * grain, .62)
    # emas ukir: sulur berpilin dengan manik-manik
    curl = S(u * 4 + .22 * S(v * 4)) * S(v * 4 + .22 * S(u * 4))
    bead = np.clip(1 - ((u * 16 % 1 - .5) ** 2 + (v * 16 % 1 - .5) ** 2) * 9, 0, 1) * (np.abs(curl) < .18)
    relief = np.clip(np.abs(curl) * 2.4, 0, 1)
    add(relief * 2.4 + bead * 1.2, .50 + .50 * np.maximum(relief, bead), .26 + .22 * (1 - relief))
    strand = tile_noise(n, 4, rng, (1, 32))
    add(strand * 2.2, .60 + .50 * strand, .55)
    # zirah rantai: cincin yang saling mengait, baris genap bergeser setengah cincin
    mr = v * 28
    mu, mv = (u * 28 + .5 * (np.floor(mr) % 2)) % 1 - .5, mr % 1 - .5
    ring = np.exp(-((np.hypot(mu, mv) - .36) / .13) ** 2)
    add(ring * 1.6, .34 + .62 * ring, .42)
    # brigandin: kain tebal dengan paku keling berbaris
    bu, bv = (u * 10 + .5 * (np.floor(v * 10) % 2)) % 1 - .5, (v * 10) % 1 - .5
    knob = np.clip(1 - np.hypot(bu, bv) / .17, 0, 1) ** .5
    seam = np.exp(-(((v * 5) % 1 - .5) / .03) ** 2)
    add(weave * .3 + knob * 2.6 - seam * .8 + big * .8, np.where(knob > .05, .92 + .08 * knob, (.70 + .12 * weave) * (1 - .25 * seam)), np.where(knob > .05, .35, .86))
    # bulu: helai pendek yang rebah ke bawah
    tuft = tile_noise(n, 8, rng, (2, 14)) * .6 + tile_noise(n, 8, rng, (5, 28)) * .4
    add(tuft * 2.8, .48 + .60 * tuft, .92)
    # kulit gajah: kerutan silang di atas bercak besar
    wr = np.minimum(np.abs(tile_noise(n, 18, rng) - .5), np.abs(tile_noise(n, 30, rng) - .5)) * 9
    crease = np.clip(wr, 0, 1)
    add(crease * 1.5 + mid * .4, .62 + .26 * crease + .14 * (big - .5) + .06 * fine, .84)
    # sutra bermotif: bunga berpola wajik, benang emas tipis
    du, dv = (u * 6 + .5 * (np.floor(v * 6) % 2)) % 1 - .5, (v * 6) % 1 - .5
    an, rr = np.arctan2(dv, du), np.hypot(du, dv)
    bloom = smoothstep((.24 + .09 * np.cos(an * 6) - rr) / .05) * (1 - smoothstep((.07 - rr) / .03) * .6)
    add(weave * .25 + bloom * .9, (.70 + .05 * weave) * (1 - bloom) + 1.0 * bloom, .52 - .14 * bloom)

    # sisik kerang: keping bundar berlubang, dijahit berbaris di atas kulit
    su, sv = (u * 4 + .5 * (np.floor(v * 4) % 2)) % 1 - .5, (v * 4) % 1 - .5
    far = np.hypot(su, sv * 1.04)
    shell = smoothstep((.47 - far) / .06)
    hole = np.exp(-((np.hypot(su, sv + .22) / .055) ** 2))
    tone = (.80 + .20 * np.cos(far * 5)) * (.90 + .20 * (big - .5) + .08 * mid)
    add(shell * 2.4 * (1 - far * .9) - hole * 1.2, (np.array([.30, .19, .11]) * (1 - shell[..., None]) + np.array([1.0, .93, .78]) * (shell * tone)[..., None]) * (1 - .65 * hole[..., None]), .78 - .40 * shell)

    det = []
    for h, r in zip(H, R):
        step = .9 * n / 256  # kemiringan yang sama pada ukuran berapa pun
        gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * step, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * step
        k = 1 / np.sqrt(gx * gx + gy * gy + 1)
        det.append(np.stack([.5 - gx * k * .5, .5 - gy * k * .5, r], -1))
    return np.clip(np.array(C), 0, 1), np.clip(np.array(det), 0, 1)
