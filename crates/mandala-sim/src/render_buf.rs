//! Data satu frame untuk kartu grafis. Yang di luar pandangan dibuang, sisanya dibagi ke tiga tingkat detail (LOD),
//! lalu ditulis rapat ke array datar, dari yang terdekat supaya GPU tidak mewarnai piksel yang nanti tertutup. Three.js membaca array itu langsung dari memori WebAssembly, tanpa salinan.
//!
//! Tiap kelompok (jenis pasukan × LOD) punya ruang sendiri sebesar jumlah prajurit jenis itu, jadi alamatnya tidak pernah
//! berpindah setelah `new`. Nomor kelompok = jenis × `LODS` + LOD.

pub const LODS: usize = 3;
/// Matriks 4×4, urut kolom.
pub const MATRIX: usize = 16;
/// nomor klip, fase 0..1, ekspresi wajah, noda darah 0..1
pub const ANIM: usize = 4;
/// pihak, variasi 0..1, bagian yang terlepas dan panah yang tertancap (`combat::events::part`)
pub const LOOK: usize = 3;

/// Kelompok jarak: `BUCKETS` sampai batas LOD1, lalu `FAR_BUCKETS` yang lebih lebar untuk sisanya.
const BUCKETS: usize = 128;
const FAR_BUCKETS: usize = 96;
const HIDDEN: u8 = 255;

/// Tempat satu tubuh pada saat digambar.
#[derive(Clone, Copy, Debug)]
pub struct Place {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    /// Mayat memakai detail lebih rendah, supaya jatah detail tinggi untuk yang masih bertempur.
    pub dead: bool,
}

/// Siapa pun yang bisa digambar berkelompok: laga dengan aturan sendiri (`Battle`) atau panggung untuk aturan JavaScript (`Theatre`).
pub trait Cast {
    fn len(&self) -> usize;
    fn is_empty(&self) -> bool {
        self.len() == 0
    }
    fn kind(&self, i: usize) -> usize;
    /// `alpha` 0..1 adalah letak frame di antara dua langkah simulasi. `None` = tidak digambar.
    fn place(&self, i: usize, alpha: f32) -> Option<Place>;
    fn write(&self, i: usize, alpha: f32, at: Place, m: &mut [f32], anim: &mut [f32], look: &mut [f32]);
}

/// Satu jenis pasukan: jumlah terbanyak, jari-jari bola yang memuatnya, dan seberapa besar ia dibanding orang.
#[derive(Clone, Copy, Debug)]
pub struct KindSize {
    pub capacity: usize,
    pub radius: f32,
    pub bulk: f32,
}

impl KindSize {
    pub const fn foot(capacity: usize) -> Self {
        KindSize { capacity, radius: 1.4, bulk: 1.0 }
    }
}

pub struct RenderBuf {
    pub matrix: Vec<f32>,
    pub anim: Vec<f32>,
    pub look: Vec<f32>,
    pub count: Vec<u32>,
    kinds: Vec<KindSize>,
    /// Tempat pertama tiap kelompok, dihitung dalam tubuh.
    first: Vec<usize>,
    bucket: Vec<u8>,
    order: Vec<u32>,
    dist: Vec<f32>,
    at: Vec<Place>,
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
    pub fn new(kinds: Vec<KindSize>) -> Self {
        let bodies: usize = kinds.iter().map(|k| k.capacity).sum();
        let (mut first, mut total) = (vec![], 0);
        for k in &kinds {
            for _ in 0..LODS {
                first.push(total);
                total += k.capacity;
            }
        }
        RenderBuf {
            matrix: vec![0.0; total * MATRIX],
            anim: vec![0.0; total * ANIM],
            look: vec![0.0; total * LOOK],
            count: vec![0; first.len()],
            kinds,
            first,
            bucket: vec![0; bodies],
            order: vec![0; bodies],
            dist: vec![0.0; bodies],
            at: vec![Place { x: 0.0, y: 0.0, z: 0.0, dead: false }; bodies],
        }
    }

    pub fn kinds(&self) -> &[KindSize] {
        &self.kinds
    }

    /// `view_proj` matriks kamera 4×4 urut kolom.
    pub fn write(&mut self, cast: &impl Cast, alpha: f32, view_proj: &[f32; 16], eye: [f32; 3], lim: LodLimits) {
        let n = cast.len();
        assert!(n <= self.bucket.len());
        let planes = frustum(view_proj);
        let far = lim.mid.max(1.0);
        let mut hist = [0usize; BUCKETS + FAR_BUCKETS];

        for i in 0..n {
            self.bucket[i] = HIDDEN;
            let Some(p) = cast.place(i, alpha) else { continue };
            let size = self.kinds[cast.kind(i)];
            let y = p.y + size.radius * 0.6;
            if planes.iter().any(|q| q[0] * p.x + q[1] * y + q[2] * p.z + q[3] < -size.radius) {
                continue;
            }
            let (dx, dy, dz) = (p.x - eye[0], y - eye[1], p.z - eye[2]);
            let d = (dx * dx + dy * dy + dz * dz).sqrt() / size.bulk;
            let d = if p.dead { d * 1.6 } else { d };
            let k = if d < far {
                ((d / far * BUCKETS as f32) as usize).min(BUCKETS - 1)
            } else {
                BUCKETS + (((d / far - 1.0) * 24.0) as usize).min(FAR_BUCKETS - 1)
            };
            self.at[i] = p;
            self.dist[i] = d;
            self.bucket[i] = k as u8;
            hist[k] += 1;
        }

        // Majukan batas jarak bila terlalu banyak prajurit di dekat kamera.
        let width = far / BUCKETS as f32;
        let limit = |max_dist: f32, max_count: usize| {
            let mut total = 0;
            for (k, c) in hist[..BUCKETS].iter().enumerate() {
                if total + c > max_count {
                    // Batasnya di dalam kelompok ini, sebanding dengan sisa jatah. Tanpa ini jatah kecil hampir tak terpakai.
                    let part = (max_count - total) as f32 / *c as f32;
                    return ((k as f32 + part) * width).min(max_dist);
                }
                total += c;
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

        self.count.fill(0);
        let mut left = [lim.max_near, lim.max_near + lim.max_mid]; // jatah tetap batas keras; sudah urut dari yang terdekat
        for k in 0..visible {
            let i = self.order[k] as usize;
            let lod = if self.dist[i] < near && left[0].min(left[1]) > 0 {
                left[0] -= 1;
                0
            } else if self.dist[i] < mid && left[1] > 0 {
                1
            } else {
                2
            };
            if lod < 2 {
                left[1] -= 1;
            }
            let group = cast.kind(i) * LODS + lod;
            let at = self.first[group] + self.count[group] as usize;
            self.count[group] += 1;
            cast.write(
                i,
                alpha,
                self.at[i],
                &mut self.matrix[at * MATRIX..][..MATRIX],
                &mut self.anim[at * ANIM..][..ANIM],
                &mut self.look[at * LOOK..][..LOOK],
            );
        }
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
    use crate::battle_sim::Battle;
    use crate::combat::setup::Setup;

    const KINDS: usize = 2;
    const GROUPS: usize = KINDS * LODS;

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
        let mut r = RenderBuf::new(b.kinds());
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
            let m = &r.matrix[((kind * LODS + 2) * b.len() / 2 + next[kind]) * MATRIX..][..MATRIX];
            next[kind] += 1;
            assert!((m[12] - (b.old_x[i] + b.x[i]) / 2.0).abs() < 1e-5);
            assert!((m[14] - (b.old_z[i] + b.z[i]) / 2.0).abs() < 1e-5);
            assert_eq!(m[15], 1.0);
        }
    }

    #[test]
    fn terdekat_ditulis_lebih_dulu() {
        let eye = [0.0, 2.0, 60.0];
        let (b, r) = frame(eye);
        for group in 0..GROUPS {
            let d: Vec<f32> = (0..r.count[group] as usize)
                .map(|k| {
                    let m = &r.matrix[(group * b.len() / 2 + k) * MATRIX..][..MATRIX];
                    ((m[12] - eye[0]).powi(2) + (m[14] - eye[2]).powi(2)).sqrt()
                })
                .collect();
            assert!(d.windows(2).all(|w| w[1] > w[0] - 4.0), "kelompok {group} tidak urut");
        }
    }

    #[test]
    fn alamat_tidak_berpindah() {
        let mut b = Battle::new(1, 20, Setup::sample());
        let mut r = RenderBuf::new(b.kinds());
        let at = (r.matrix.as_ptr(), r.anim.as_ptr(), r.look.as_ptr());
        for _ in 0..50 {
            b.step();
            r.write(&b, 0.3, &camera([0.0, 5.0, 80.0]), [0.0, 5.0, 80.0], LIM);
        }
        assert_eq!(at, (r.matrix.as_ptr(), r.anim.as_ptr(), r.look.as_ptr()));
    }
}
