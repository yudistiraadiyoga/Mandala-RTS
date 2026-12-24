//! Bentuk daratan: garis pantai dari poligon, pegunungan, dataran tinggi, lembah sungai, dan tutupan lahan.

use super::noise::{fbm, ridged, smooth, value};
use super::raster::{blur, coverage, distance};
use super::{Land, NO_PROV, Source, curve};

/// Sisi satu petak halus. Petak gerak (`movement`) dua kali lebih besar.
pub const CELL: f32 = 2.5;
/// Jarak terjauh yang disimpan untuk sungai dan jalan di tekstur.
pub const FAR: f32 = 12.0;

pub struct Terrain {
    pub cols: usize,
    pub rows: usize,
    /// Tinggi di tengah petak; permukaan laut = 0.
    pub height: Vec<f32>,
    pub prov: Vec<u8>,
    /// Kelembapan, hutan, lahan garapan: 0..1.
    pub wet: Vec<f32>,
    pub forest: Vec<f32>,
    pub farm: Vec<f32>,
    /// Jarak ke tepi sungai (negatif = di dalam air) dan ke tengah jalan.
    pub river: Vec<f32>,
    pub road: Vec<f32>,
    /// Garis sungai yang sudah dihaluskan: setengah lebar tampak, setengah lebar aturan, titik.
    pub courses: Vec<(f32, f32, Vec<[f32; 2]>)>,
}

/// Kilometer menjadi satuan peta. Dilebihkan, dan puncak tinggi dimampatkan supaya Himalaya tidak menutupi layar.
pub fn rise(km: f32) -> f32 {
    4.2 * km.max(0.0) * (1.0 + 0.045 * km).recip()
}

impl Terrain {
    pub fn index(&self, x: f32, y: f32) -> usize {
        let c = ((x / CELL).max(0.0) as usize).min(self.cols - 1);
        let r = ((y / CELL).max(0.0) as usize).min(self.rows - 1);
        r * self.cols + c
    }

    /// Tinggi yang dihaluskan di antara petak.
    pub fn height_at(&self, x: f32, y: f32) -> f32 {
        let fx = (x / CELL - 0.5).clamp(0.0, self.cols as f32 - 1.001);
        let fy = (y / CELL - 0.5).clamp(0.0, self.rows as f32 - 1.001);
        let (c, r) = (fx as usize, fy as usize);
        let (tx, ty) = (fx - c as f32, fy - r as f32);
        let i = r * self.cols + c;
        let h = &self.height;
        let top = h[i] + (h[i + 1] - h[i]) * tx;
        let low = h[i + self.cols] + (h[i + self.cols + 1] - h[i + self.cols]) * tx;
        top + (low - top) * ty
    }

    pub fn build(src: &Source) -> Terrain {
        let cols = (src.width / CELL).ceil() as usize;
        let rows = (src.height / CELL).ceil() as usize;
        let n = cols * rows;
        let spot = |i: usize| (((i % cols) as f32 + 0.5) * CELL, ((i / cols) as f32 + 0.5) * CELL);

        let cover = coverage(&src.land, cols, rows, CELL);
        let inland = distance(cols, rows, |i| cover[i] < 0.5);
        let offshore = distance(cols, rows, |i| cover[i] >= 0.5);
        // Di petak pantai, cakupan memberi letak garis pantai yang lebih tepat daripada petaknya sendiri. Derau kecil membuat
        // teluk dan tanjung di antara titik poligon yang jarang; di dekat kota garis pantainya tetap.
        let mut fixed = vec![0.0f32; n];
        for p in src.provinces.iter().filter(|p| !p.wild) {
            let (c0, r0) = ((p.x / CELL) as i32, (p.y / CELL) as i32);
            for r in (r0 - 6).max(0)..(r0 + 7).min(rows as i32) {
                for c in (c0 - 6).max(0)..(c0 + 7).min(cols as i32) {
                    let d = (((c - c0).pow(2) + (r - r0).pow(2)) as f32).sqrt();
                    let v = &mut fixed[r as usize * cols + c as usize];
                    *v = v.max(1.0 - smooth(3.0, 6.0, d));
                }
            }
        }
        let shore: Vec<f32> = (0..n)
            .map(|i| {
                let s = if cover[i] >= 0.5 {
                    if cover[i] < 0.98 { (cover[i] - 0.5) * CELL } else { (inland[i] - 0.5) * CELL }
                } else if cover[i] > 0.02 && offshore[i] < 1.5 {
                    (cover[i] - 0.5) * CELL
                } else {
                    -(offshore[i] - 0.5) * CELL
                };
                if s.abs() > 7.0 {
                    return s;
                }
                let (x, y) = spot(i);
                s + (fbm(x / 9.0, y / 9.0, 4, 90) - 0.5) * 7.0 * (1.0 - fixed[i]) * (1.0 - smooth(4.0, 7.0, s.abs()))
            })
            .collect();

        let prov = provinces(src, cols, rows, &shore);
        let kind = |i: usize| if prov[i] == NO_PROV { None } else { Some(src.provinces[prov[i] as usize].land) };
        let field = |f: &dyn Fn(Land) -> f32, sea: f32, radius: usize| {
            let mut v: Vec<f32> = (0..n).map(|i| kind(i).map_or(sea, f)).collect();
            blur(&mut v, cols, rows, radius);
            v
        };
        let rough = field(
            &|l| match l {
                Land::Mountain => 1.25,
                Land::Hills => 0.62,
                Land::Forest => 0.34,
                Land::Desert => 0.2,
                Land::Steppe => 0.16,
                Land::Plain => 0.1,
                Land::Paddy | Land::Swamp => 0.05,
            },
            0.1,
            5,
        );
        let mut wet = field(
            &|l| match l {
                Land::Swamp => 1.0,
                Land::Forest => 0.88,
                Land::Paddy => 0.8,
                Land::Hills => 0.66,
                Land::Plain => 0.55,
                Land::Mountain => 0.42,
                Land::Steppe => 0.27,
                Land::Desert => 0.03,
            },
            0.6,
            8,
        );
        let wood = field(
            &|l| match l {
                Land::Forest => 0.86,
                Land::Swamp => 0.55,
                Land::Hills => 0.5,
                Land::Mountain => 0.42,
                Land::Plain => 0.24,
                Land::Paddy => 0.2,
                Land::Steppe => 0.06,
                Land::Desert => 0.0,
            },
            0.4,
            5,
        );
        let till = field(
            &|l| match l {
                Land::Paddy => 0.8,
                Land::Plain => 0.55,
                Land::Swamp => 0.3,
                Land::Hills => 0.28,
                Land::Forest => 0.12,
                Land::Mountain | Land::Steppe => 0.06,
                Land::Desert => 0.03,
            },
            0.2,
            5,
        );

        let chain = ranges(src, cols, rows);
        let cones = volcanoes(src, cols, rows);
        let mut height = vec![0.0; n];
        for i in 0..n {
            let s = shore[i];
            let (x, y) = spot(i);
            if s <= 0.0 {
                height[i] = -(0.15 - s * 0.28).min(1.2)
                    - 9.0 * smooth(4.0, 90.0, -s) * (0.7 + 0.6 * value(x / 60.0, y / 60.0, 5));
                continue;
            }
            let mut flat = 0.0f32;
            for p in &src.plateaus {
                let (dx, dy) = ((x - p[0]) / p[2], (y - p[1]) / p[3]);
                let q = dx * dx + dy * dy;
                if q < 1.8 {
                    let edge = q.sqrt() + (fbm(x / 45.0, y / 45.0, 3, 40) - 0.5) * 0.3;
                    flat = flat.max(p[4] * (1.0 - smooth(0.72, 1.12, edge)));
                }
            }
            // Punggung dibengkokkan sedikit supaya tidak lurus seperti garis yang ditarik.
            let (wx, wy) =
                (x + 9.0 * (value(x / 22.0, y / 22.0, 11) - 0.5), y + 9.0 * (value(x / 22.0, y / 22.0, 12) - 0.5));
            let crest = ridged(wx / 23.0, wy / 23.0, 5, 20);
            let spur = ridged(wx / 9.5 + 40.0, wy / 9.5, 3, 24);
            let peak = chain[i] * (0.18 + 0.72 * crest * crest + 0.34 * spur * crest);
            let hills = rough[i] * (0.15 + 1.5 * crest * fbm(x / 40.0, y / 40.0, 3, 31));
            let km = 0.05
                + 0.06 * fbm(x / 12.0, y / 12.0, 3, 50)
                + flat * (0.94 + 0.12 * fbm(x / 30.0, y / 30.0, 3, 33))
                + hills
                + (peak - flat * 0.72).max(0.0);
            height[i] = 0.12 + rise(km) * smooth(0.0, 11.0, s) + rise(cones[i]) * smooth(0.0, 5.0, s);
            // Lereng tertinggi terlalu dingin untuk hutan; sabuk hujan menebal di kaki gunung.
            wet[i] = (wet[i] + 0.16 * (fbm(x / 34.0, y / 34.0, 3, 60) - 0.5) + 0.1 * smooth(0.6, 1.6, km)
                - 0.25 * smooth(3.0, 4.6, km))
            .clamp(0.0, 1.0);
        }

        let mut t = Terrain {
            cols,
            rows,
            height,
            prov,
            wet,
            forest: vec![0.0; n],
            farm: vec![0.0; n],
            river: vec![FAR; n],
            road: vec![FAR; n],
            courses: vec![],
        };
        for p in src.provinces.iter().filter(|p| !p.wild) {
            t.level(p.x, p.y, 6.5, 15.0);
        }
        for (k, (half, line)) in src.rivers.iter().enumerate() {
            t.carve(k as u32, *half, line);
        }
        for i in 0..n {
            if t.height[i] <= 0.0 {
                continue;
            }
            let (x, y) = spot(i);
            let steep = t.slope(i);
            let cold = smooth(13.0, 17.0, t.height[i]);
            let clump = fbm(x / 13.0, y / 13.0, 4, 70) * 0.75 + 0.25 * fbm(x / 70.0, y / 70.0, 2, 71);
            let bank = 1.0 - smooth(1.0, 9.0, t.river[i]);
            // Tepi sungai di gurun tetap hijau.
            t.wet[i] = t.wet[i].max(bank * 0.62);
            t.forest[i] = (smooth(0.62 - 0.5 * wood[i], 0.78 - 0.5 * wood[i], clump) * smooth(0.0, 0.12, wood[i]))
                .min(1.0)
                * (1.0 - cold);
            let level = 1.0 - smooth(0.35, 1.0, steep);
            t.farm[i] = (till[i] + 0.3 * bank * smooth(0.04, 0.2, till[i]))
                * level
                * smooth(0.4, 0.62, fbm(x / 21.0, y / 21.0, 3, 80) + 0.35 * till[i]);
            t.farm[i] = t.farm[i].clamp(0.0, 1.0);
            t.forest[i] *= 1.0 - 0.9 * t.farm[i];
        }
        t
    }

    /// Selisih tinggi terbesar dengan empat tetangga, per petak.
    pub fn slope(&self, i: usize) -> f32 {
        let (c, r) = (i % self.cols, i / self.cols);
        let h = self.height[i];
        let mut s = 0.0f32;
        for (ok, j) in [
            (c > 0, i.wrapping_sub(1)),
            (c + 1 < self.cols, i + 1),
            (r > 0, i.wrapping_sub(self.cols)),
            (r + 1 < self.rows, i + self.cols),
        ] {
            if ok {
                s = s.max((self.height[j].max(0.0) - h.max(0.0)).abs());
            }
        }
        s
    }

    /// Panggil `f(petak, jarak)` untuk setiap petak dalam jari-jari `r`.
    pub fn disc(&self, x: f32, y: f32, r: f32, mut f: impl FnMut(usize, f32)) {
        let lo = |v: f32| (((v - r) / CELL - 0.5).ceil().max(0.0)) as usize;
        let hi = |v: f32, n: usize| (((v + r) / CELL + 0.5).max(0.0) as usize).min(n);
        for row in lo(y)..hi(y, self.rows) {
            for col in lo(x)..hi(x, self.cols) {
                let d = (((col as f32 + 0.5) * CELL - x).powi(2) + ((row as f32 + 0.5) * CELL - y).powi(2)).sqrt();
                if d < r {
                    f(row * self.cols + col, d);
                }
            }
        }
    }

    /// Ratakan tanah untuk kota: datar sampai `flat`, lalu menyatu dengan sekitarnya di `edge`.
    pub fn level(&mut self, x: f32, y: f32, flat: f32, edge: f32) {
        let (mut sum, mut k) = (0.0, 0.0);
        self.disc(x, y, flat, |i, _| {
            if self.height[i] > 0.0 {
                sum += self.height[i];
                k += 1.0;
            }
        });
        let h = if k > 0.0 { (sum / k).max(0.5) } else { 0.6 };
        let mut todo = vec![];
        self.disc(x, y, edge, |i, d| todo.push((i, d)));
        for (i, d) in todo {
            if self.height[i] > 0.0 {
                self.height[i] = h + (self.height[i] - h) * smooth(flat, edge, d);
            }
        }
    }

    fn carve(&mut self, seed: u32, half: f32, line: &[[f32; 2]]) {
        let mut path = curve(line, 1.6);
        // Kelokan kecil. Ujungnya tetap di tempat supaya anak sungai bertemu induknya.
        let n = path.len();
        let raw = path.clone();
        for i in 1..n - 1 {
            let (a, b) = (raw[i - 1], raw[i + 1]);
            let len = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt().max(1e-3);
            let ends = smooth(0.0, 12.0, i.min(n - 1 - i) as f32);
            let push = (fbm(i as f32 / 11.0, 0.5, 3, 100 + seed * 7) - 0.5) * 11.0 * ends;
            path[i] = [raw[i][0] - (b[1] - a[1]) / len * push, raw[i][1] + (b[0] - a[0]) / len * push];
        }
        let shown = half * 1.15 + 0.75;
        let ground: Vec<f32> = path.iter().map(|p| self.height_at(p[0], p[1])).collect();
        let mut level = f32::MAX;
        let mut lost = 0;
        let mut kept = vec![];
        for (i, p) in path.iter().enumerate() {
            if ground[i] <= 0.05 {
                // Berhenti di laut, tetapi jangan terputus oleh teluk kecil.
                lost += 1;
                if lost > 6 {
                    break;
                }
            } else {
                lost = 0;
            }
            level = level.min((ground[i] - 0.35).max(0.06));
            kept.push(*p);
            // Hulu yang sempit melebar ke muara.
            let w = shown * (0.55 + 0.45 * smooth(0.0, 60.0, i as f32));
            let mut todo = vec![];
            self.disc(p[0], p[1], 17.0, |i, d| todo.push((i, d)));
            for (i, d) in todo {
                let e = d - w;
                self.river[i] = self.river[i].min(e);
                if self.height[i] <= 0.0 {
                    continue;
                }
                let bank = if e < 0.0 { level - 0.4 } else { level + 0.12 + 0.16 * e.powf(1.65) };
                self.height[i] = self.height[i].min(bank.max(0.02));
            }
        }
        self.courses.push((shown, half, kept));
    }

    /// Haluskan jalan ke lereng dan catat jaraknya.
    pub fn pave(&mut self, path: &[[f32; 2]]) {
        let line = curve(path, 1.8);
        let mut h: Vec<f32> = line.iter().map(|p| self.height_at(p[0], p[1])).collect();
        for _ in 0..6 {
            for i in 1..h.len().saturating_sub(1) {
                h[i] = (h[i - 1] + h[i] * 2.0 + h[i + 1]) * 0.25;
            }
        }
        for (p, &h) in line.iter().zip(&h) {
            let mut todo = vec![];
            self.disc(p[0], p[1], FAR, |i, d| todo.push((i, d)));
            for (i, d) in todo {
                self.road[i] = self.road[i].min(d);
                if d < 7.0 && self.river[i] > 0.6 && self.height[i] > 0.0 {
                    let k = 1.0 - smooth(1.6, 7.0, d);
                    self.height[i] += (h.max(0.2) - self.height[i]) * k * 0.55;
                }
            }
        }
    }

    /// Kelas medan tepat di satu titik, untuk medan tempur dan keterangan peta.
    pub fn land_at(&self, src: &[Land], x: f32, y: f32) -> Land {
        let i = self.index(x, y);
        let base = if self.prov[i] == NO_PROV { Land::Plain } else { src[self.prov[i] as usize] };
        let steep = self.slope(i);
        if steep > 1.5 {
            Land::Mountain
        } else if self.forest[i] > 0.55 && base != Land::Swamp {
            Land::Forest
        } else if steep > 0.7 {
            Land::Hills
        } else if self.farm[i] > 0.5 && self.wet[i] > 0.62 {
            Land::Paddy
        } else if matches!(base, Land::Mountain | Land::Hills | Land::Forest) {
            if self.wet[i] < 0.3 { Land::Steppe } else { Land::Plain }
        } else {
            base
        }
    }
}

/// Nomor provinsi tiap petak darat. Celah kecil di antara poligon diisi tetangga terdekat.
fn provinces(src: &Source, cols: usize, rows: usize, shore: &[f32]) -> Vec<u8> {
    let mut id = vec![NO_PROV; cols * rows];
    for (k, p) in src.provinces.iter().enumerate() {
        let (mut top, mut low) = (f32::MAX, f32::MIN);
        for q in p.rings.iter().flatten() {
            top = top.min(q[1]);
            low = low.max(q[1]);
        }
        if top > low {
            continue;
        }
        let r0 = (top / CELL).max(0.0) as usize;
        let r1 = ((low / CELL).ceil().max(0.0) as usize).min(rows);
        let shifted: Vec<Vec<[f32; 2]>> =
            p.rings.iter().map(|r| r.iter().map(|q| [q[0], q[1] - r0 as f32 * CELL]).collect()).collect();
        for (i, c) in coverage(&shifted, cols, r1.saturating_sub(r0), CELL).into_iter().enumerate() {
            if c >= 0.5 {
                id[r0 * cols + i] = k as u8;
            }
        }
    }
    for _ in 0..8 {
        let old = id.clone();
        for i in 0..id.len() {
            if old[i] != NO_PROV || shore[i] < -1.5 {
                continue;
            }
            let (c, r) = (i % cols, i / cols);
            for (ok, j) in [
                (c > 0, i.wrapping_sub(1)),
                (c + 1 < cols, i + 1),
                (r > 0, i.wrapping_sub(cols)),
                (r + 1 < rows, i + cols),
            ] {
                if ok && old[j] != NO_PROV {
                    id[i] = old[j];
                    break;
                }
            }
        }
    }
    id
}

/// Tinggi punggung pegunungan (km) di tiap petak: yang tertinggi dari semua rangkaian di dekatnya.
fn ranges(src: &Source, cols: usize, rows: usize) -> Vec<f32> {
    let mut out = vec![0.0f32; cols * rows];
    for (km, half, line) in &src.ranges {
        let path = curve(line, 8.0);
        for s in path.windows(2) {
            let (a, b) = (s[0], s[1]);
            let reach = half * 2.3;
            let c0 = (((a[0].min(b[0]) - reach) / CELL).max(0.0)) as usize;
            let c1 = ((((a[0].max(b[0]) + reach) / CELL).max(0.0)) as usize).min(cols);
            let r0 = (((a[1].min(b[1]) - reach) / CELL).max(0.0)) as usize;
            let r1 = ((((a[1].max(b[1]) + reach) / CELL).max(0.0)) as usize).min(rows);
            let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
            let len = (dx * dx + dy * dy).max(1e-6);
            for r in r0..r1 {
                for c in c0..c1 {
                    let (x, y) = ((c as f32 + 0.5) * CELL, (r as f32 + 0.5) * CELL);
                    let t = (((x - a[0]) * dx + (y - a[1]) * dy) / len).clamp(0.0, 1.0);
                    let d2 = (x - a[0] - t * dx).powi(2) + (y - a[1] - t * dy).powi(2);
                    let q = d2 / (half * half);
                    if q < 5.2 {
                        // Lancip di punggungnya, landai di kakinya.
                        let k = 1.0 - q.sqrt() / 2.28;
                        let k = k * k * (0.35 + 0.65 * k);
                        let v = &mut out[r * cols + c];
                        *v = v.max(km * k.max(0.0));
                    }
                }
            }
        }
    }
    out
}

/// Gunung api berdiri sendiri: kerucut dengan kawah, selokan lahar menurun dari puncaknya.
fn volcanoes(src: &Source, cols: usize, rows: usize) -> Vec<f32> {
    let mut out = vec![0.0f32; cols * rows];
    for (k, &[x, y, km, half]) in src.volcanoes.iter().enumerate() {
        let reach = (half / CELL).ceil() as i32 + 1;
        let (c0, r0) = ((x / CELL) as i32, (y / CELL) as i32);
        for r in (r0 - reach).max(0)..(r0 + reach + 1).min(rows as i32) {
            for c in (c0 - reach).max(0)..(c0 + reach + 1).min(cols as i32) {
                let (px, py) = ((c as f32 + 0.5) * CELL, (r as f32 + 0.5) * CELL);
                let q = ((px - x).powi(2) + (py - y).powi(2)).sqrt() / half;
                if q < 1.0 {
                    let gully = 0.8 + 0.4 * fbm(px / 4.0, py / 4.0, 2, 500 + k as u32);
                    let slope = (1.0 - q).powf(1.9) * (1.0 + (gully - 1.0) * smooth(0.1, 0.5, q));
                    let crater = 0.16 * (1.0 - smooth(0.0, 0.13, q));
                    let v = &mut out[r as usize * cols + c as usize];
                    *v = v.max(km * (slope - crater));
                }
            }
        }
    }
    out
}
