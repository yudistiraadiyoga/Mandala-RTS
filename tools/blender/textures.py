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


def detail(H, R):
    """Tinggi dan kekasaran tiap lapis menjadi [lapis, n, n, 3]: normal x, normal y, kekasaran."""
    det = []
    for h, r in zip(H, R):
        step = .9 * len(h) / 256  # kemiringan yang sama pada ukuran berapa pun
        gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * step, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * step
        k = 1 / np.sqrt(gx * gx + gy * gy + 1)
        det.append(np.stack([.5 - gx * k * .5, .5 - gy * k * .5, r], -1))
    return np.clip(np.array(det), 0, 1)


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

    return np.clip(np.array(C), 0, 1), detail(H, R)


# ---------- benteng dan alat kepung ----------
# Lapis tekstur benteng; satu ulangan = 2 meter. Urutannya dipakai siege_gen.py dan game/src/battle3d/fort.js.
POLOS, BATU, BATA, GENTING, PAPAN, PLESTER, LATERIT, BESI, KAIN, KALI, BALOK, PUING, UKIR, IJUK = range(14)


def pasangan(n, rows, cols, rng, joint, bond=.5, wobble=0.):
    """Susunan balok atau bata yang menyambung di tepi: (jarak ke celah 0..1, nomor acak tiap balok, u di dalam balok, v di dalam balok)."""
    v, u = np.mgrid[0:n, 0:n] / n
    if wobble:
        u, v = u + wobble * (tile_noise(n, 6, rng) - .5) / cols, v + wobble * (tile_noise(n, 6, rng) - .5) / rows
    r = v * rows
    k = np.floor(r).astype(int) % rows
    c = u * cols + bond * (k % 2)
    tone = rng.random((rows, cols))[k, np.floor(c).astype(int) % cols]
    cu, cv = c % 1, r % 1
    gap = np.minimum(np.minimum(cu, 1 - cu) / cols, np.minimum(cv, 1 - cv) / rows) * 2  # meter
    return np.clip(gap / joint, 0, 1), tone, cu, cv


def pecahan(n, cells, rng, stretch=1.0):
    """Batu tak beraturan (Voronoi yang menyambung di tepi): (selisih jarak dua pusat terdekat, nomor acak tiap batu, jarak ke pusat)."""
    v, u = np.mgrid[0:n, 0:n] / n * cells
    P, Q = rng.random((cells, cells, 2)) * .84 + .08, rng.random((cells, cells))
    a, b, tone = np.full((n, n), 9.), np.full((n, n), 9.), np.zeros((n, n))
    iy, ix = v.astype(int), u.astype(int)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            p = P[(iy + dy) % cells, (ix + dx) % cells]
            d = np.hypot((ix + dx + p[..., 0] - u) / stretch, iy + dy + p[..., 1] - v)
            near = d < a
            b = np.where(near, a, np.minimum(b, d))
            tone = np.where(near, Q[(iy + dy) % cells, (ix + dx) % cells], tone)
            a = np.where(near, d, a)
    return b - a, tone, a


def build_fort():
    """Bahan benteng, bentuknya sama dengan build()."""
    n, rng = SIZE, np.random.default_rng(1449)
    v, u = np.mgrid[0:n, 0:n] / n
    S = lambda t: np.sin(2 * np.pi * t)
    fine, mid, big = tile_noise(n, 110, rng), tile_noise(n, 26, rng), tile_noise(n, 5, rng)
    rough = .5 * fine + .35 * mid + .15 * big
    H, C, R = [], [], []

    def add(height, color, r):
        color = np.asarray(color, float)
        C.append(np.broadcast_to(color[..., None] if color.ndim == 2 else color, (n, n, 3)))
        H.append(np.asarray(height, float) * np.ones((n, n)))
        R.append(np.asarray(r, float) * np.ones((n, n)))

    add(fine * .4, .84 + .16 * rough, .8)
    g, t, cu, cv = pasangan(n, 5, 3, rng, .035, .5, .10)  # balok batu pahat
    e = smoothstep(g)
    pahat = tile_noise(n, 60, rng, (1, 1))
    add(e * 3.2 + e * (pahat * 1.1 + mid * 1.2 + t * .6), (.30 + .46 * e) * (.80 + .30 * t) * (.80 + .36 * rough), .88)
    g, t, cu, cv = pasangan(n, 20, 7, rng, .016)  # bata
    e = smoothstep(g)
    burnt = np.where(t > .90, .62, 1.)
    add(e * 1.5 + e * (fine * .7 + t * .5), np.where(e[..., None] > .5, 1, np.array([1.0, .97, .90])) * ((.60 * (1 - e) + e * (.62 + .30 * t) * burnt) * (.82 + .32 * rough))[..., None], .90)
    row, col = v * 8, u * 10  # genting: lajur setengah bulat, tiap baris menindih baris di bawahnya
    cu, rv = col % 1, row % 1
    t = rng.random((8, 10))[row.astype(int) % 8, col.astype(int) % 10]
    bulge = np.sqrt(np.clip(1 - ((cu - .5) / .36) ** 2, 0, 1))
    lip = smoothstep((rv - .02) / .10)
    add(bulge * 5.0 + rv * 1.6 + fine * .3, (.34 + .50 * bulge) * (.62 + .38 * lip) * (.80 + .28 * t) * (.86 + .24 * mid), .72)
    k = np.floor(u * 8).astype(int) % 8  # papan tegak dengan serat, celah, dan paku
    pu = u * 8 % 1
    grain = tile_noise(n, 5, rng, (1, 24)) * .55 + tile_noise(n, 5, rng, (2, 52)) * .45
    e = smoothstep(np.minimum(pu, 1 - pu) / .05)
    nail = np.clip(1 - np.hypot((pu - .5) / 8, (v * 2 % 1 - .12) / 2) / .010, 0, 1)
    add(e * 2.4 + grain * 1.5 - nail * 1.5, (.24 + e * (.40 + .34 * grain) * (.80 + .34 * rng.random(8)[k])) * (1 - .6 * nail), .82)
    crack = np.exp(-(np.abs(tile_noise(n, 7, rng) - .5) / .010) ** 2) * smoothstep((big - .45) / .2)  # plester dengan retak dan noda
    add(mid * .9 + fine * .5 - crack * 1.4, (.80 + .16 * rough + .10 * (big - .5)) * (1 - .45 * crack), .92)
    g, t, cu, cv = pasangan(n, 5, 3, rng, .05, .5, .22)  # laterit berpori
    e = smoothstep(g)
    pit = smoothstep((tile_noise(n, 48, rng) - .60) / .12) * e
    add(e * 2.6 + mid * 1.4 - pit * 2.2, (.28 + .52 * e) * (.78 + .30 * t) * (.78 + .40 * rough) * (1 - .45 * pit), .94)
    pu, pv = u * 4 % 1, v * 4 % 1  # pelat besi berpaku keling
    seam = smoothstep(np.minimum(np.minimum(pu, 1 - pu), np.minimum(pv, 1 - pv)) / .03)
    knob = np.clip(1 - np.hypot(np.abs(pu - .5) - .40, np.abs(pv - .5) - .40) / .055, 0, 1) ** .5
    rust = smoothstep((tile_noise(n, 22, rng) * .6 + big * .4 - .50) / .3)
    add(seam * 1.0 + knob * 3 + mid * .8, np.stack([.62 + .02 * rust, .62 - .10 * rust, .64 - .20 * rust], -1) * (.55 + .45 * seam + .25 * knob)[..., None] * (.82 + .3 * rough)[..., None], .50 + .30 * rust)
    weave = .5 + .25 * S(u * 64) * np.sign(S(v * 32)) + .25 * S(v * 64) * np.sign(S(u * 32))  # kain dan kulit: lipatan besar, jahitan
    fold = tile_noise(n, 3, rng, (1, 4))
    add(weave * .35 + fold * 9, (.60 + .22 * fold + .14 * weave) * (.86 + .24 * mid), .90)
    g, t, d = pecahan(n, 5, rng, 1.35)  # batu kali besar tanpa adukan, celahnya diisi batu kecil
    e = smoothstep(g / .10)
    g2, t2, _ = pecahan(n, 18, rng)
    small = smoothstep(g2 / .25) * (.35 + .25 * t2)
    add(e * (4.5 - d * 2.2) + (1 - e) * small * 1.5 + mid * .9, np.where(e > .5, (.50 + .34 * t) * (.74 + .42 * rough), .16 + small * .7), .92)
    k = np.floor(u * 7).astype(int) % 7  # kayu bulat berjajar
    pu = u * 7 % 1
    bulge = np.sqrt(np.clip(1 - ((pu - .5) / .5) ** 2, 0, 1))
    bark = tile_noise(n, 4, rng, (2, 30)) * .6 + tile_noise(n, 6, rng, (5, 40)) * .4
    ring = np.exp(-(((v * 2 + rng.random(7)[k]) % 1 - .5) / .012) ** 2)
    add(bulge * 4 + bark * 1.8 - ring * .8, (.22 + .44 * bulge + .26 * bark) * (.82 + .3 * rng.random(7)[k]) * (1 - .3 * ring), .86)
    g, t, d = pecahan(n, 13, rng)  # puing: pecahan batu dan debu
    e = smoothstep(g / .22)
    dust = smoothstep((tile_noise(n, 6, rng) - .42) / .25)
    add(e * (2.4 + 1.8 * t) * (1 - .7 * dust) + mid, (.30 + e * (.34 + .36 * t)) * (1 - dust) * (.8 + .3 * rough) + dust * (.62 + .16 * rough), .96)
    su, sv = u * 4 % 1 - .5, v * 4 % 1 - .5  # ubin berglasir: bintang delapan dan sulur, garis putih gading
    star = np.minimum(np.abs(su) + np.abs(sv), np.maximum(np.abs(su), np.abs(sv)) * 1.414)
    line = np.exp(-((star - .40) / .030) ** 2) + np.exp(-((star - .20) / .022) ** 2)
    grout = smoothstep(np.minimum(.5 - np.abs(su), .5 - np.abs(sv)) / .02)
    line = np.clip(line, 0, 1)[..., None]
    tile = np.where(star[..., None] < .20, np.array([1.0, .80, .34]), np.where(star[..., None] < .40, np.array([.30, .46, .86]), np.array([.62, .92, .95])))
    add(grout * 1.4 + line[..., 0] * .6, (tile * (1 - line) + np.array([1., .98, .90]) * line) * (.45 + .55 * grout[..., None]) * (.84 + .2 * rough[..., None]), .30)
    tuft = tile_noise(n, 8, rng, (2, 22)) * .55 + tile_noise(n, 9, rng, (4, 44)) * .45  # ijuk dan alang-alang: helai rebah, berlapis
    rv = v * 6 % 1
    add(tuft * 3.4 + rv * 2.6, (.34 + .56 * tuft) * (.60 + .46 * rv), .95)
    return np.clip(np.array(C), 0, 1), detail(H, R)
