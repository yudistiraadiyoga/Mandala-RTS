//! Fungsi sudut dari `libm`, bukan dari sistem operasi: `f32::sin()` bawaan bisa berbeda bit terakhirnya antara Windows,
//! Linux, dan WebAssembly, dan itu cukup untuk membuat dua laga dengan seed sama berakhir berbeda.
//! `sqrt` aman dipakai langsung karena hasilnya ditentukan standar IEEE 754.

pub use core::f32::consts::{PI, TAU};
pub use libm::{atan2f as atan2, cosf as cos, sinf as sin};

/// Selisih sudut terpendek, -PI..PI.
pub fn angle_diff(from: f32, to: f32) -> f32 {
    let mut d = to - from;
    while d > PI {
        d -= TAU;
    }
    while d < -PI {
        d += TAU;
    }
    d
}

/// Putar `from` ke arah `to`, paling banyak `max` radian. Hasilnya selalu -PI..PI.
pub fn turn_toward(from: f32, to: f32, max: f32) -> f32 {
    angle_diff(0.0, from + angle_diff(from, to).clamp(-max, max))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sudut_memilih_jalan_terpendek() {
        assert!((angle_diff(3.0, -3.0) - (TAU - 6.0)).abs() < 1e-5);
        assert!((turn_toward(3.0, -3.0, 0.1) - 3.1).abs() < 1e-5);
        assert!((turn_toward(0.0, 0.05, 0.1) - 0.05).abs() < 1e-6);
    }
}
