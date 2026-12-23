//! Derau untuk bentuk alam. Hanya bilangan bulat, tambah, dan kali, jadi hasilnya sama di semua sistem.

fn hash(x: i32, y: i32, seed: u32) -> f32 {
    let mut h =
        (x as u32).wrapping_mul(0x9E37_79B1) ^ (y as u32).wrapping_mul(0x85EB_CA77) ^ seed.wrapping_mul(0xC2B2_AE3D);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    (h ^ (h >> 15)) as f32 / 4_294_967_300.0
}

/// Derau halus 0..1.
pub fn value(x: f32, y: f32, seed: u32) -> f32 {
    let (fx, fy) = (x.floor(), y.floor());
    let (ix, iy) = (fx as i32, fy as i32);
    let (tx, ty) = (x - fx, y - fy);
    let (u, v) = (tx * tx * (3.0 - 2.0 * tx), ty * ty * (3.0 - 2.0 * ty));
    let a = hash(ix, iy, seed);
    let b = hash(ix + 1, iy, seed);
    let c = hash(ix, iy + 1, seed);
    let d = hash(ix + 1, iy + 1, seed);
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/// Jumlah beberapa oktaf, 0..1.
pub fn fbm(x: f32, y: f32, octaves: u32, seed: u32) -> f32 {
    let (mut sum, mut amp, mut norm, mut f) = (0.0, 0.5, 0.0, 1.0);
    for o in 0..octaves {
        sum += amp * value(x * f, y * f, seed + o);
        norm += amp;
        amp *= 0.5;
        f *= 2.03;
    }
    sum / norm
}

/// Derau berpunggung, 0..1: punggung gunung yang tajam dan lembah di antaranya.
pub fn ridged(x: f32, y: f32, octaves: u32, seed: u32) -> f32 {
    let (mut sum, mut amp, mut norm, mut f, mut carry) = (0.0, 0.5, 0.0, 1.0, 1.0);
    for o in 0..octaves {
        let n = 1.0 - (value(x * f, y * f, seed + o) * 2.0 - 1.0).abs();
        let n = n * n * carry;
        sum += amp * n;
        norm += amp;
        carry = (n * 1.6).min(1.0);
        amp *= 0.5;
        f *= 2.07;
    }
    sum / norm
}

pub fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derau_tetap_di_dalam_batas_dan_tidak_datar() {
        let (mut lo, mut hi) = (1.0f32, 0.0f32);
        for i in 0..4000 {
            let (x, y) = (i as f32 * 0.37 - 300.0, i as f32 * 0.11);
            for v in [value(x, y, 3), fbm(x, y, 5, 3), ridged(x, y, 5, 3)] {
                assert!((0.0..=1.0).contains(&v));
                lo = lo.min(v);
                hi = hi.max(v);
            }
        }
        assert!(lo < 0.1 && hi > 0.9);
    }
}
