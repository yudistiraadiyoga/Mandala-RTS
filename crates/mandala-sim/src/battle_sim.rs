//! Medan tempur. Slice 1: dua pasukan maju berbaris, saling menjaga jarak, dan berhenti saat bertemu lawan.
//! Belum ada korban; duel, rumus tempur, dan moral masuk di Slice 3.
//!
//! Satuan meter dan detik. x ke kanan, z ke arah kamera awal, y ke atas. Sudut `yaw` 0 menghadap +z.

use crate::grid::Grid;
use crate::math::{atan2, turn_toward};
use crate::rng::Rng;

/// Satu langkah simulasi, sama dengan `DT` di game/src/battle/sim.js.
pub const DT: f32 = 0.05;

const HALF_WIDTH: f32 = 260.0;
const HALF_DEPTH: f32 = 160.0;
const SPACING_X: f32 = 1.0;
const SPACING_Z: f32 = 1.25;
const UNIT_GAP: f32 = 4.0;
const WALK: f32 = 1.6;
const CATCH_UP: f32 = 2.8;
const PERSONAL: f32 = 0.75;
const REACH: f32 = 1.7;
const TURN: f32 = 6.0; // radian per detik
const STRIDE: f32 = 1.5; // panjang satu putaran langkah kaki, meter

/// Animasi yang dipilih tampilan. Nilainya adalah nomor klip di tekstur animasi (VAT).
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Clip {
    Idle = 0,
    Walk = 1,
    Fight = 2,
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

struct Unit {
    side: u8,
    first: usize,
    men: usize,
    files: usize,
    x: f32,
    z: f32,
    engaged: usize,
}

pub struct Battle {
    pub tick: u32,
    units: Vec<Unit>,
    pub x: Vec<f32>,
    pub z: Vec<f32>,
    pub yaw: Vec<f32>,
    pub old_x: Vec<f32>,
    pub old_z: Vec<f32>,
    pub old_yaw: Vec<f32>,
    /// 0..1, tempat di dalam klip animasi.
    pub phase: Vec<f32>,
    pub clip: Vec<Clip>,
    pub face: Vec<Face>,
    /// Noda darah 0..1. Tetap 0 sampai Slice 3.
    pub blood: Vec<f32>,
    pub side: Vec<u8>,
    /// Angka acak tetap 0..1 per prajurit, untuk variasi wajah, tinggi, dan warna di tampilan.
    pub variant: Vec<f32>,
    grid: Grid,
}

impl Battle {
    /// `units` unit per pihak, masing-masing `men` prajurit.
    pub fn new(seed: u32, units: usize, men: usize) -> Self {
        assert!(units > 0 && men > 0, "pasukan kosong");
        let n = units * men * 2;
        let mut rng = Rng::new(seed);
        let files = ((men as f32 * 2.0).sqrt().ceil() as usize).max(1); // lebar dua kali kedalaman
        let ranks = men.div_ceil(files);
        let per_line = units.min(10);
        let pitch_x = files as f32 * SPACING_X + UNIT_GAP;
        let pitch_z = ranks as f32 * SPACING_Z + UNIT_GAP;
        let mut b = Battle {
            tick: 0,
            units: Vec::with_capacity(units * 2),
            x: Vec::with_capacity(n),
            z: Vec::with_capacity(n),
            yaw: Vec::with_capacity(n),
            old_x: Vec::new(),
            old_z: Vec::new(),
            old_yaw: Vec::new(),
            phase: Vec::with_capacity(n),
            clip: vec![Clip::Idle; n],
            face: vec![Face::Focus; n],
            blood: vec![0.0; n],
            side: Vec::with_capacity(n),
            variant: Vec::with_capacity(n),
            grid: Grid::new(HALF_WIDTH, HALF_DEPTH, REACH, n),
        };
        for side in 0..2u8 {
            let dir = if side == 0 { 1.0 } else { -1.0 };
            for k in 0..units {
                let (line, place) = (k / per_line, k % per_line);
                let in_line = per_line.min(units - line * per_line);
                let u = Unit {
                    side,
                    first: b.x.len(),
                    men,
                    files,
                    x: (place as f32 - (in_line as f32 - 1.0) / 2.0) * pitch_x,
                    z: -dir * (25.0 + line as f32 * pitch_z),
                    engaged: 0,
                };
                for slot in 0..men {
                    let (sx, sz) = slot_of(&u, slot);
                    b.x.push(sx + rng.range(-0.15, 0.15));
                    b.z.push(sz + rng.range(-0.15, 0.15));
                    b.yaw.push(facing(side));
                    b.phase.push(rng.range(0.0, 1.0));
                    b.side.push(side);
                    b.variant.push(rng.range(0.0, 1.0));
                }
                b.units.push(u);
            }
        }
        b.old_x = b.x.clone();
        b.old_z = b.z.clone();
        b.old_yaw = b.yaw.clone();
        b
    }

    pub fn len(&self) -> usize {
        self.x.len()
    }

    pub fn is_empty(&self) -> bool {
        self.x.is_empty()
    }

    /// Jumlah prajurit yang sedang berhadapan dengan lawan.
    pub fn engaged(&self) -> usize {
        self.units.iter().map(|u| u.engaged).sum()
    }

    /// Maju satu langkah `DT`. Semua keputusan membaca posisi awal langkah (`old_*`), jadi urutan prajurit tidak berpengaruh.
    pub fn step(&mut self) {
        self.old_x.copy_from_slice(&self.x);
        self.old_z.copy_from_slice(&self.z);
        self.old_yaw.copy_from_slice(&self.yaw);
        self.grid.rebuild(&self.old_x, &self.old_z);

        for k in 0..self.units.len() {
            let u = &mut self.units[k];
            // Barisan berhenti maju begitu seperdelapan prajuritnya bertemu lawan.
            if u.engaged * 8 < u.men {
                let dir = if u.side == 0 { 1.0 } else { -1.0 };
                u.z = (u.z + dir * WALK * DT).clamp(-HALF_DEPTH, HALF_DEPTH);
            }
            let u = &self.units[k];
            let (first, men) = (u.first, u.men);
            let mut engaged = 0;
            for slot in 0..men {
                let goal = slot_of(&self.units[k], slot);
                engaged += usize::from(self.step_soldier(first + slot, goal));
            }
            self.units[k].engaged = engaged;
        }
        self.tick += 1;
    }

    /// Mengembalikan `true` bila prajurit ini berhadapan dengan lawan.
    fn step_soldier(&mut self, i: usize, goal: (f32, f32)) -> bool {
        let (x, z, side) = (self.old_x[i], self.old_z[i], self.side[i]);
        let (mut push_x, mut push_z) = (0.0f32, 0.0f32);
        let (mut foe, mut foe_d2) = (usize::MAX, REACH * REACH);
        let (ox, oz, sides) = (&self.old_x, &self.old_z, &self.side);
        self.grid.near(x, z, REACH, |j| {
            if j == i {
                return;
            }
            let (dx, dz) = (x - ox[j], z - oz[j]);
            let d2 = dx * dx + dz * dz;
            if d2 < PERSONAL * PERSONAL {
                // Dua prajurit di titik yang sama dipisahkan menurut nomornya.
                if d2 < 1e-6 {
                    push_x += if i < j { -0.5 } else { 0.5 };
                } else {
                    let d = d2.sqrt();
                    let w = (PERSONAL - d) / (PERSONAL * d);
                    push_x += dx * w;
                    push_z += dz * w;
                }
            }
            if sides[j] != side && (d2 < foe_d2 || (d2 == foe_d2 && j < foe)) {
                foe = j;
                foe_d2 = d2;
            }
        });

        let fighting = foe != usize::MAX;
        let (mut vx, mut vz) = (0.0, 0.0);
        if !fighting {
            let (dx, dz) = (goal.0 - x, goal.1 - z);
            let d = (dx * dx + dz * dz).sqrt();
            if d > 0.05 {
                let v = (d / 0.4).min(if d > 1.5 { CATCH_UP } else { WALK * 1.15 });
                vx = dx / d * v;
                vz = dz / d * v;
            }
        }
        vx += push_x * 1.5;
        vz += push_z * 1.5;
        let speed = (vx * vx + vz * vz).sqrt();
        let cap = if speed > CATCH_UP { CATCH_UP / speed } else { 1.0 };
        self.x[i] = (x + vx * cap * DT).clamp(-HALF_WIDTH, HALF_WIDTH);
        self.z[i] = (z + vz * cap * DT).clamp(-HALF_DEPTH, HALF_DEPTH);

        let moving = speed.min(CATCH_UP);
        let look = if fighting {
            atan2(self.old_x[foe] - x, self.old_z[foe] - z)
        } else if moving > 0.6 {
            atan2(vx, vz)
        } else {
            facing(side)
        };
        self.yaw[i] = turn_toward(self.old_yaw[i], look, TURN * DT);

        let (clip, face, rate) = if fighting {
            (Clip::Fight, Face::Shout, 0.8 + self.variant[i] * 0.4)
        } else if moving > 0.3 {
            (Clip::Walk, Face::Focus, moving / STRIDE)
        } else {
            (Clip::Idle, Face::Focus, 0.35)
        };
        self.clip[i] = clip;
        self.face[i] = face;
        let p = self.phase[i] + rate * DT;
        self.phase[i] = p - p.floor();
        fighting
    }

    /// Sidik jari seluruh keadaan (FNV-1a 64-bit), untuk membuktikan dua laga sama sampai bit terakhir.
    pub fn hash(&self) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        let mut eat = |v: u32| {
            for b in v.to_le_bytes() {
                h = (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3);
            }
        };
        eat(self.tick);
        for i in 0..self.len() {
            for v in [self.x[i], self.z[i], self.yaw[i], self.phase[i]] {
                eat(v.to_bits());
            }
            eat(self.clip[i] as u32 | (self.face[i] as u32) << 8);
        }
        h
    }
}

fn facing(side: u8) -> f32 {
    if side == 0 { 0.0 } else { crate::math::PI }
}

fn slot_of(u: &Unit, slot: usize) -> (f32, f32) {
    let (file, rank) = (slot % u.files, slot / u.files);
    let dir = if u.side == 0 { 1.0 } else { -1.0 };
    (
        u.x + (file as f32 - (u.files as f32 - 1.0) / 2.0) * SPACING_X * dir,
        u.z - rank as f32 * SPACING_Z * dir,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(seed: u32, steps: u32) -> Battle {
        let mut b = Battle::new(seed, 20, 100);
        for _ in 0..steps {
            b.step();
        }
        b
    }

    #[test]
    fn seed_sama_hasil_sama() {
        assert_eq!(run(7, 300).hash(), run(7, 300).hash());
        assert_ne!(run(7, 300).hash(), run(8, 300).hash());
    }

    #[test]
    fn dua_pasukan_bertemu_dan_berhenti() {
        let b = run(1, 700);
        assert_eq!(b.len(), 4000);
        assert!(b.engaged() > 200, "hanya {} yang bertempur", b.engaged());
        let mid = |s: u8| {
            let v: Vec<f32> = (0..b.len()).filter(|&i| b.side[i] == s).map(|i| b.z[i]).collect();
            v.iter().sum::<f32>() / v.len() as f32
        };
        assert!(mid(0) < 0.0 && mid(1) > 0.0, "barisan saling menembus");
    }

    #[test]
    fn angka_tetap_wajar() {
        let b = run(3, 900);
        for i in 0..b.len() {
            assert!(b.x[i].abs() <= HALF_WIDTH && b.z[i].abs() <= HALF_DEPTH);
            assert!(b.yaw[i].is_finite() && (0.0..1.0).contains(&b.phase[i]));
        }
    }

    #[test]
    fn prajurit_tidak_bertumpuk() {
        let b = run(1, 700);
        let close = (0..b.len())
            .filter(|&i| (0..i).any(|j| (b.x[i] - b.x[j]).powi(2) + (b.z[i] - b.z[j]).powi(2) < 0.09))
            .count();
        assert!(close * 50 < b.len(), "{close} prajurit berjarak di bawah 30 cm");
    }
}
