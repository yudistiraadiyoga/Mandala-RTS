//! Rumus tempur resmi, dipindah dari game/src/battle/combat-math.js. Isinya sama; tests/sim3d/test_combat3d.mjs
//! membandingkan kedua versi pada ribuan masukan. Angka tetap di sini adalah bagian rumus, bukan statistik unit.
//! Statistik unit, kelelahan, dan moral datang dari game/src/data/ lewat `setup.rs`.

use super::setup::{FATIGUE_STEPS, FatigueStep};

pub const HIT_BASE: f32 = 35.0;
pub const HIT_MIN: f32 = 0.08;
pub const HIT_MAX: f32 = 0.9;
pub const ARMOR_CAP: f32 = 200.0;
pub const CHARGE_SECS: f32 = 13.0;
pub const WEAR_MAX: f32 = 0.5;

/// Arah datangnya serangan dilihat dari yang diserang.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum From {
    Front = 0,
    Flank = 1,
    Rear = 2,
}

/// Bagian pertahanan yang masih berlaku.
pub fn side_def(from: From) -> f32 {
    match from {
        From::Front => 1.0,
        From::Flank => 0.6,
        From::Rear => 0.25,
    }
}

pub fn hit_chance(attack: f32, defence: f32, from: From) -> f32 {
    ((HIT_BASE + attack - defence.max(0.0) * side_def(from)) / 100.0).clamp(HIT_MIN, HIT_MAX)
}

/// Bagian kerusakan dasar yang ditahan zirah: acak antara separuh dan seluruh nilainya.
pub fn armor_share(armor: f32, roll: f32) -> f32 {
    (armor.clamp(0.0, ARMOR_CAP) * (0.5 + 0.5 * roll) / 100.0).min(1.0)
}

/// `ap` = bagian yang menembus zirah. Sedikitnya 1 kerusakan dasar selalu lolos.
pub fn damage(dmg: f32, ap: f32, armor: f32, roll: f32) -> f32 {
    (dmg * (1.0 - ap) * (1.0 - armor_share(armor, roll))).max(1.0) + dmg * ap
}

/// Peluang satu pukulan yang kena langsung membunuh. Zirah menurunkannya, tetapi tidak pernah sampai nol.
pub fn lethality(leth: f32, armor: f32) -> f32 {
    leth * (1.0 / (1.0 + armor.clamp(0.0, ARMOR_CAP) / 60.0)).max(0.25)
}

/// Bagian zirah unit yang rusak oleh satu pukulan.
pub fn wear(dmg: f32, men: f32) -> f32 {
    dmg / (men.max(8.0) * 420.0)
}

/// Sisa bonus terjangan setelah `t` detik.
pub fn charge_left(t: f32) -> f32 {
    (1.0 - t / CHARGE_SECS).max(0.0)
}

/// Peluang prajurit barisan depan terjatuh saat diterjang.
pub fn knockdown(mass: f32, speed_share: f32, target_mass: f32, ranks: f32) -> f32 {
    (0.16 * (mass / target_mass) * speed_share * speed_share / (0.7 + 0.1 * ranks.min(6.0))).clamp(0.0, 0.85)
}

pub fn fatigue_step(f: f32, table: &[FatigueStep; FATIGUE_STEPS]) -> usize {
    let mut i = 0;
    while i + 1 < FATIGUE_STEPS && f >= table[i + 1].from {
        i += 1;
    }
    i
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn peluang_kena_sesuai_gdd() {
        assert!((hit_chance(40.0, 30.0, From::Front) - 0.45).abs() < 1e-6);
        assert!((hit_chance(40.0, 30.0, From::Rear) - 0.675).abs() < 1e-6);
        assert_eq!(hit_chance(0.0, 200.0, From::Front), HIT_MIN);
        assert_eq!(hit_chance(200.0, 0.0, From::Front), HIT_MAX);
    }

    #[test]
    fn zirah_tidak_pernah_membuat_kebal() {
        for armor in [0.0, 50.0, 200.0, 999.0] {
            for roll in [0.0, 0.5, 1.0] {
                assert!(damage(30.0, 0.1, armor, roll) >= 4.0 - 1e-5);
            }
            assert!(lethality(0.05, armor) >= 0.0125 - 1e-6);
        }
    }

    #[test]
    fn terjangan_habis_setelah_tiga_belas_detik() {
        assert_eq!(charge_left(0.0), 1.0);
        assert!((charge_left(6.5) - 0.5).abs() < 1e-6);
        assert_eq!(charge_left(20.0), 0.0);
    }
}
