//! Data satu frame untuk kartu grafis. Prajurit di luar pandangan dibuang, sisanya dibagi ke tiga tingkat detail (LOD),
//! lalu ditulis rapat ke array datar, dari yang terdekat supaya GPU tidak mewarnai piksel yang nanti tertutup. Three.js membaca array itu langsung dari memori WebAssembly, tanpa salinan.
//!
//! Tiap kelompok (jenis model × LOD) punya ruang sendiri sebesar jumlah prajurit, jadi alamatnya tidak pernah berpindah
//! setelah `new`. Nomor kelompok = jenis × `LODS` + LOD. Jenis model saat ini sama dengan pihak.

use crate::battle_sim::{Battle, DT, Man};
use crate::math::{angle_diff, cos, sin};

pub const LODS: usize = 3;
/// Jenis model prajurit yang digambar bersama.
pub const KINDS: usize = 2;
pub const GROUPS: usize = KINDS * LODS;
/// Matriks 4×4, urut kolom.
pub const MATRIX: usize = 16;
/// nomor klip, fase 0..1, ekspresi wajah, noda darah 0..1
pub const ANIM: usize = 4;
/// pihak, variasi 0..1, bagian yang terlepas (`combat::events::part`)
pub const LOOK: usize = 3;

/// Kelompok jarak: `BUCKETS` sampai batas LOD1, lalu `FAR_BUCKETS` yang lebih lebar untuk sisanya.
const BUCKETS: usize = 128;
const FAR_BUCKETS: usize = 96;
const HIDDEN: u8 = 255;
const HEIGHT: f32 = 1.75;
const RADIUS: f32 = 1.4; // bola yang memuat prajurit beserta tombaknya

pub struct RenderBuf {
    pub matrix: Vec<f32>,
    pub anim: Vec<f32>,
    pub look: Vec<f32>,
    pub count: [u32; GROUPS],
    /// Detik sebelum mayat menghilang ke tanah (gore Off). Nol = tetap selamanya.
    pub corpse_secs: f32,
    capacity: usize,
    bucket: Vec<u8>,
    order: Vec<u32>,
    dist: Vec<f32>,
}

/// Batas LOD: jarak terjauh dan jumlah terbanyak. Jumlah dibatasi supaya anggaran segitiga tetap aman saat kamera
/// berada di tengah kerumunan.
#[derive(Clone, Copy, Debug)]
pub struct LodLimits {
    pub near: f32,
    pub mid: f32,
    pub max_near: usize,
    pub max_mid: usize,
}

impl RenderBuf {
    pub fn new(capacity: usize) -> Self {
        RenderBuf {
            matrix: vec![0.0; capacity * MATRIX * GROUPS],
            anim: vec![0.0; capacity * ANIM * GROUPS],
            look: vec![0.0; capacity * LOOK * GROUPS],
            count: [0; GROUPS],
            corpse_secs: 0.0,
            capacity,
            bucket: vec![0; capacity],
            order: vec![0; capacity],
            dist: vec![0.0; capacity],
        }
    }

    pub fn capacity(&self) -> usize {
        self.capacity
    }

    /// `alpha` 0..1 adalah letak frame di antara dua langkah simulasi. `view_proj` matriks kamera 4×4 urut kolom.
    pub fn write(&mut self, b: &Battle, alpha: f32, view_proj: &[f32; 16], eye: [f32; 3], lim: LodLimits) {
        let n = b.len();
        assert!(n <= self.capacity);
        let planes = frustum(view_proj);
        let far = lim.mid.max(1.0);
        let mut hist = [0usize; BUCKETS + FAR_BUCKETS];

        for i in 0..n {
            if b.man[i] == Man::Gone || (b.man[i] == Man::Dead && self.sunk(b, i) >= 1.0) {
                self.bucket[i] = HIDDEN;
                continue;
            }
            let x = b.old_x[i] + (b.x[i] - b.old_x[i]) * alpha;
            let z = b.old_z[i] + (b.z[i] - b.old_z[i]) * alpha;
            let y = HEIGHT * 0.5;
            if planes.iter().any(|p| p[0] * x + p[1] * y + p[2] * z + p[3] < -RADIUS) {
                self.bucket[i] = HIDDEN;
                continue;
            }
            let (dx, dy, dz) = (x - eye[0], y - eye[1], z - eye[2]);
            let d = (dx * dx + dy * dy + dz * dz).sqrt();
            // Mayat memakai detail lebih rendah, supaya jatah detail tinggi untuk yang masih bertempur.
            let d = if b.man[i] == Man::Dead { d * 1.6 } else { d };
            let k = if d < far {
                ((d / far * BUCKETS as f32) as usize).min(BUCKETS - 1)
            } else {
                BUCKETS + (((d / far - 1.0) * 24.0) as usize).min(FAR_BUCKETS - 1)
            };
            self.dist[i] = d;
            self.bucket[i] = k as u8;
            hist[k] += 1;
        }

        // Majukan batas jarak bila terlalu banyak prajurit di dekat kamera.
        let width = far / BUCKETS as f32;
        let limit = |max_dist: f32, max_count: usize| {
            let mut total = 0;
            for (k, c) in hist[..BUCKETS].iter().enumerate() {
                total += c;
                if total > max_count {
                    return (k as f32 * width).min(max_dist);
                }
            }
            max_dist
        };
        let near = limit(lim.near, lim.max_near);
        let mid = limit(lim.mid, lim.max_near + lim.max_mid);

        // Urutkan menurut kelompok jarak dengan counting sort.
        let mut visible = 0;
        for h in &mut hist {
            visible += *h;
            *h = visible - *h;
        }
        for i in 0..n {
            if self.bucket[i] != HIDDEN {
                let at = &mut hist[self.bucket[i] as usize];
                self.order[*at] = i as u32;
                *at += 1;
            }
        }

        self.count = [0; GROUPS];
        for k in 0..visible {
            let i = self.order[k] as usize;
            let lod = if self.dist[i] < near {
                0
            } else if self.dist[i] < mid {
                1
            } else {
                2
            };
            let group = b.side[i] as usize * LODS + lod;
            let at = group * self.capacity + self.count[group] as usize;
            self.count[group] += 1;

            let x = b.old_x[i] + (b.x[i] - b.old_x[i]) * alpha;
            let z = b.old_z[i] + (b.z[i] - b.old_z[i]) * alpha;
            let yaw = b.old_yaw[i] + angle_diff(b.old_yaw[i], b.yaw[i]) * alpha;
            let size = 0.95 + b.variant[i] * 0.1;
            let (s, c) = (sin(yaw) * size, cos(yaw) * size);
            let y = if b.man[i] == Man::Dead { -0.45 * self.sunk(b, i) } else { 0.0 };
            // Fase simulasi maju 20 kali per detik; di antaranya dihaluskan mundur dari nilai terakhir.
            let phase = b.phase[i] - b.rate[i] * (1.0 - alpha);
            let phase = if b.clip[i].loops() { phase - phase.floor() } else { phase.max(0.0) };
            self.matrix[at * MATRIX..][..MATRIX].copy_from_slice(&[
                c, 0.0, -s, 0.0, //
                0.0, size, 0.0, 0.0, //
                s, 0.0, c, 0.0, //
                x, y, z, 1.0,
            ]);
            self.anim[at * ANIM..][..ANIM].copy_from_slice(&[
                b.clip[i] as u8 as f32,
                phase,
                b.face[i] as u8 as f32,
                b.blood[i],
            ]);
            self.look[at * LOOK..][..LOOK].copy_from_slice(&[f32::from(b.side[i]), b.variant[i], f32::from(b.lost[i])]);
        }
    }
}

impl RenderBuf {
    /// 0 = mayat masih utuh di atas tanah, 1 = sudah hilang.
    fn sunk(&self, b: &Battle, i: usize) -> f32 {
        if self.corpse_secs <= 0.0 {
            return 0.0;
        }
        (((b.tick - b.fell[i]) as f32 * DT - self.corpse_secs) / 2.0).clamp(0.0, 1.0)
    }
}

/// Enam bidang pandang kamera, dinormalkan, dari matriks view-projection gaya WebGL (kedalaman -1..1).
fn frustum(m: &[f32; 16]) -> [[f32; 4]; 6] {
    let row = |r: usize| [m[r], m[r + 4], m[r + 8], m[r + 12]];
    let w = row(3);
    let mut out = [[0.0; 4]; 6];
    for (k, p) in out.iter_mut().enumerate() {
        let r = row(k / 2);
        let sign = if k % 2 == 0 { 1.0 } else { -1.0 };
        for c in 0..4 {
            p[c] = w[c] + sign * r[c];
        }
        let len = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt().max(1e-9);
        for v in p.iter_mut() {
            *v /= len;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combat::setup::Setup;

    const LIM: LodLimits = LodLimits { near: 20.0, mid: 60.0, max_near: 100, max_mid: 800 };

    /// Kamera di `eye` melihat lurus ke -z, sudut pandang 90 derajat.
    #[rustfmt::skip]
    fn camera(eye: [f32; 3]) -> [f32; 16] {
        let (n, f) = (0.1f32, 1000.0f32);
        let (a, b) = ((f + n) / (n - f), 2.0 * f * n / (n - f));
        [
            1.0, 0.0, 0.0, 0.0,
            0.0, 1.0, 0.0, 0.0,
            0.0, 0.0, a, -1.0,
            -eye[0], -eye[1], -eye[2] * a + b, eye[2],
        ]
    }

    fn frame(eye: [f32; 3]) -> (Battle, RenderBuf) {
        let mut b = Battle::new(1, 20, Setup::sample());
        b.step();
        let mut r = RenderBuf::new(b.len());
        r.write(&b, 0.5, &camera(eye), eye, LIM);
        (b, r)
    }

    #[test]
    fn semua_terlihat_dari_jauh_dan_tidak_ada_dari_balik_kamera() {
        let (b, r) = frame([0.0, 2.0, 400.0]);
        let half = b.len() as u32 / 2;
        assert_eq!(r.count, [0, 0, half, 0, 0, half]);
        let (_, r) = frame([0.0, 2.0, -400.0]);
        assert_eq!(r.count, [0; GROUPS]);
    }

    #[test]
    fn jumlah_detail_tinggi_dibatasi() {
        let (_, r) = frame([0.0, 2.0, 60.0]);
        let total = |lod: usize| (0..KINDS).map(|k| r.count[k * LODS + lod] as usize).sum::<usize>();
        assert!(total(0) > 0 && total(0) <= LIM.max_near, "{:?}", r.count);
        assert!(total(0) + total(1) <= LIM.max_near + LIM.max_mid, "{:?}", r.count);
        assert!(total(2) > 0);
    }

    #[test]
    fn matriks_memuat_posisi_antara_dua_langkah() {
        let (b, r) = frame([0.0, 2.0, 400.0]);
        // Semua masuk LOD2; `order` mencatat urutan prajurit, dan tiap pihak ditulis ke kelompoknya sendiri.
        let mut next = [0; KINDS];
        for &i in &r.order {
            let i = i as usize;
            let kind = b.side[i] as usize;
            let m = &r.matrix[((kind * LODS + 2) * r.capacity() + next[kind]) * MATRIX..][..MATRIX];
            next[kind] += 1;
            assert!((m[12] - (b.old_x[i] + b.x[i]) / 2.0).abs() < 1e-5);
            assert!((m[14] - (b.old_z[i] + b.z[i]) / 2.0).abs() < 1e-5);
            assert_eq!(m[15], 1.0);
        }
    }

    #[test]
    fn terdekat_ditulis_lebih_dulu() {
        let eye = [0.0, 2.0, 60.0];
        let (_, r) = frame(eye);
        for group in 0..GROUPS {
            let d: Vec<f32> = (0..r.count[group] as usize)
                .map(|k| {
                    let m = &r.matrix[(group * r.capacity() + k) * MATRIX..][..MATRIX];
                    ((m[12] - eye[0]).powi(2) + (m[14] - eye[2]).powi(2)).sqrt()
                })
                .collect();
            assert!(d.windows(2).all(|w| w[1] > w[0] - 4.0), "kelompok {group} tidak urut");
        }
    }

    #[test]
    fn alamat_tidak_berpindah() {
        let mut b = Battle::new(1, 20, Setup::sample());
        let mut r = RenderBuf::new(b.len());
        let at = (r.matrix.as_ptr(), r.anim.as_ptr(), r.look.as_ptr());
        for _ in 0..50 {
            b.step();
            r.write(&b, 0.3, &camera([0.0, 5.0, 80.0]), [0.0, 5.0, 80.0], LIM);
        }
        assert_eq!(at, (r.matrix.as_ptr(), r.anim.as_ptr(), r.look.as_ptr()));
    }
}
