//! Gerak, wajah, dan waktu jatuh yang dipakai bersama oleh panggung pertempuran dan laga uji.
//! Nomor klip dan wajah sama dengan urutan di `gerak.bin` dan tekstur wajah.

use super::events::part;

/// Satu langkah simulasi, sama dengan `DT` di game/src/battle/sim.js.
pub const DT: f32 = 0.05;

pub(crate) const STRIDE: f32 = 1.5; // panjang satu putaran langkah kaki, meter
pub(crate) const RUN_STRIDE: f32 = 2.3;
/// Lama tubuh jatuh sampai diam, dan saat ia menyentuh tanah, dalam langkah simulasi.
pub(crate) const FALL_TICKS: u32 = 26;
pub(crate) const FALL_HIT: u32 = 17;
/// Klip sekali jalan berhenti di frame terakhirnya (frame ke-16 menyambung ke awal klip).
pub(crate) const LAST: f32 = 15.0 / 16.0;

/// Animasi yang dipilih tampilan. Nilainya adalah nomor klip di tekstur animasi (VAT).
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Clip {
    Idle = 0,
    Walk = 1,
    Run = 2,
    /// Siaga dengan senjata terarah.
    Guard = 3,
    Attack = 4,
    Parry = 5,
    Block = 6,
    Dodge = 7,
    Hurt = 8,
    /// Pukulan yang mematikan.
    Finish = 9,
    DieBack = 10,
    DieFront = 11,
}

impl Clip {
    /// Klip berulang menyambung ke awal; klip lain berhenti di ujungnya.
    pub fn loops(self) -> bool {
        matches!(self, Clip::Idle | Clip::Walk | Clip::Run | Clip::Guard)
    }
}

/// Ekspresi wajah untuk LOD0 dan LOD1.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Face {
    Focus = 0,
    Shout = 1,
    Pain = 2,
    Panic = 3,
    Dead = 4,
}

/// Acak 0..1 untuk tampilan saja. Tidak memakai dadu simulasi, jadi menambah variasi gerak tidak mengubah hasil laga.
pub(crate) fn flair(tick: u32, i: usize, salt: u32) -> f32 {
    let mut h = (i as u32).wrapping_mul(0x9E37_79B1) ^ tick.wrapping_mul(0x85EB_CA77) ^ salt.wrapping_mul(0xC2B2_AE3D);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    (h ^ (h >> 15)) as f32 / 4_294_967_296.0
}

pub(crate) fn sunk(ticks: u32, corpse_secs: f32) -> f32 {
    if corpse_secs <= 0.0 { 0.0 } else { ((ticks as f32 * DT - corpse_secs) / 2.0).clamp(0.0, 1.0) }
}

/// Bagian yang terlepas dari korban. Tebasan bisa memutus; tusukan tidak, tetapi tombaknya bisa tertinggal.
pub(crate) fn parts(cuts: bool, spear: bool, shield: bool, r: [f32; 3]) -> u16 {
    let mut p = 0;
    if cuts && r[0] < 0.13 {
        p |= part::HEAD;
    } else if cuts && r[0] < 0.30 {
        p |= part::ARM;
    } else if !cuts && spear && r[0] < 0.22 {
        p |= part::STUCK;
    }
    if p & part::HEAD == 0 && r[1] < 0.3 {
        p |= part::HELMET;
    }
    if shield && r[2] < 0.5 {
        p |= part::SHIELD;
    }
    p
}
