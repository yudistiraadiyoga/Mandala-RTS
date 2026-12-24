//! Medan tempur 3D: dua pasukan maju, berduel berpasangan, terluka, gugur, kabur, dan dihimpun kembali.
//! Aturan unit ada di `combat/army.rs`, duel di `combat/fight.rs`. Berkas ini menyimpan prajurit dan geraknya.
//!
//! Satuan meter dan detik. x ke kanan, z ke arah kamera awal, y ke atas. Sudut `yaw` 0 menghadap +z.

use crate::combat::army::{Command, Unit, UnitState};
use crate::combat::duel::{CONTACT, Duel, NONE, Outcome, State};
use crate::combat::events::{Event, Events, Kind};
use crate::combat::setup::Setup;
use crate::grid::Grid;
use crate::math::{angle_diff, atan2, cos, sin, turn_toward};
use crate::render_buf::{Cast, KindSize, Place};
use crate::rng::Rng;

/// Satu langkah simulasi, sama dengan `DT` di game/src/battle/sim.js.
pub const DT: f32 = 0.05;

pub(crate) const HALF_WIDTH: f32 = 260.0;
pub(crate) const HALF_DEPTH: f32 = 160.0;
pub(crate) const WALK: f32 = 1.6;
pub(crate) const RUN: f32 = 3.3;
const PERSONAL: f32 = 0.75;
const TURN: f32 = 6.0; // radian per detik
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

/// Apa yang sedang dilakukan satu prajurit.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Man {
    Rank,
    Duel,
    Flee,
    Dead,
    /// Meninggalkan medan.
    Gone,
}

pub struct Battle {
    pub tick: u32,
    pub(crate) setup: Setup,
    pub(crate) rng: Rng,
    pub(crate) units: Vec<Unit>,
    pub(crate) command: [Command; 2],
    pub x: Vec<f32>,
    pub z: Vec<f32>,
    pub yaw: Vec<f32>,
    pub old_x: Vec<f32>,
    pub old_z: Vec<f32>,
    pub old_yaw: Vec<f32>,
    /// 0..1, tempat di dalam klip animasi, dan perubahannya pada langkah terakhir.
    pub phase: Vec<f32>,
    pub rate: Vec<f32>,
    pub clip: Vec<Clip>,
    pub face: Vec<Face>,
    /// Noda darah 0..1.
    pub blood: Vec<f32>,
    /// Bagian tubuh dan perlengkapan yang terlepas (`events::part`). Hanya untuk tampilan.
    pub lost: Vec<u16>,
    /// Detik sebelum mayat menghilang ke tanah (gore Off). Nol = tetap selamanya. Hanya untuk tampilan.
    pub corpse_secs: f32,
    pub side: Vec<u8>,
    /// Angka acak tetap 0..1 per prajurit, untuk variasi wajah, tinggi, dan warna di tampilan.
    pub variant: Vec<f32>,
    pub man: Vec<Man>,
    /// Langkah saat gugur.
    pub fell: Vec<u32>,
    pub(crate) hp: Vec<f32>,
    /// Langkah sampai pukulan berikutnya boleh dimulai. Nilai negatif adalah tunggakan, jadi laju pukulan tetap tepat.
    pub(crate) swing: Vec<f32>,
    /// Langkah yang dipinjam oleh balasan cepat; ditambahkan ke jeda berikutnya.
    pub(crate) owed: Vec<f32>,
    pub(crate) unit: Vec<u16>,
    pub(crate) slot: Vec<u32>,
    /// Prajurit di tiap tempat barisan: `slot_map[unit.first + slot]`, atau `NONE`.
    pub(crate) slot_map: Vec<u32>,
    pub(crate) duel_of: Vec<u32>,
    pub(crate) duels: Vec<Duel>,
    pub(crate) free_duels: Vec<u32>,
    dying: Vec<u32>,
    /// Prajurit yang masih hidup dan masih di medan, urut nomor.
    pub(crate) live: Vec<u32>,
    live_x: Vec<f32>,
    live_z: Vec<f32>,
    pub(crate) grid: Grid,
    pub events: Events,
}

impl Battle {
    /// `units` unit per pihak. Jumlah prajurit, statistik, dan taktiknya dari `setup`.
    pub fn new(seed: u32, units: usize, setup: Setup) -> Self {
        assert!(units > 0 && units <= 60, "jumlah unit harus 1 sampai 60 per pihak");
        let n = units * (setup.sides[0].men + setup.sides[1].men);
        let mut b = Battle {
            tick: 0,
            rng: Rng::new(seed),
            units: Vec::with_capacity(units * 2),
            command: [Command::default(); 2],
            x: Vec::with_capacity(n),
            z: Vec::with_capacity(n),
            yaw: Vec::with_capacity(n),
            old_x: Vec::new(),
            old_z: Vec::new(),
            old_yaw: Vec::new(),
            phase: Vec::with_capacity(n),
            rate: vec![0.0; n],
            clip: vec![Clip::Idle; n],
            face: vec![Face::Focus; n],
            blood: vec![0.0; n],
            lost: vec![0; n],
            corpse_secs: 0.0,
            side: Vec::with_capacity(n),
            variant: Vec::with_capacity(n),
            man: vec![Man::Rank; n],
            fell: vec![0; n],
            hp: Vec::with_capacity(n),
            swing: vec![0.0; n],
            owed: vec![0.0; n],
            unit: Vec::with_capacity(n),
            slot: Vec::with_capacity(n),
            slot_map: (0..n as u32).collect(),
            duel_of: vec![NONE; n],
            duels: vec![Duel::FREE; n / 2 + 1],
            free_duels: (0..(n / 2 + 1) as u32).rev().collect(),
            dying: Vec::with_capacity(n),
            live: Vec::with_capacity(n),
            live_x: Vec::with_capacity(n),
            live_z: Vec::with_capacity(n),
            grid: Grid::new(HALF_WIDTH, HALF_DEPTH, 1.4, n),
            events: Events::default(),
            setup,
        };
        for side in 0..2u8 {
            b.deploy(side, units);
        }
        for k in 0..b.units.len() {
            let (first, men, side) = (b.units[k].first, b.units[k].men, b.units[k].side);
            for slot in 0..men {
                let (sx, sz) = b.units[k].slot(slot);
                b.x.push(sx + b.rng.range(-0.15, 0.15));
                b.z.push(sz + b.rng.range(-0.15, 0.15));
                b.yaw.push(b.units[k].yaw);
                b.phase.push(b.rng.range(0.0, 1.0));
                b.side.push(side);
                b.variant.push(b.rng.range(0.0, 1.0));
                b.hp.push(b.setup.sides[side as usize].hp);
                b.unit.push(k as u16);
                b.slot.push(slot as u32);
                debug_assert_eq!(first + slot + 1, b.x.len());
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

    /// Jumlah prajurit yang sedang berduel.
    pub fn engaged(&self) -> usize {
        self.units.iter().map(|u| u.engaged).sum()
    }

    /// Prajurit per pihak yang masih hidup, termasuk yang sudah lari dari medan.
    pub fn alive(&self) -> [u32; 2] {
        let mut out = [0; 2];
        for (m, &s) in self.man.iter().zip(&self.side) {
            out[s as usize] += u32::from(*m != Man::Dead);
        }
        out
    }

    /// Maju satu langkah `DT`. Gerak membaca posisi awal langkah (`old_*`).
    pub fn step(&mut self) {
        self.old_x.copy_from_slice(&self.x);
        self.old_z.copy_from_slice(&self.z);
        self.old_yaw.copy_from_slice(&self.yaw);
        self.live.clear();
        self.live_x.clear();
        self.live_z.clear();
        for i in 0..self.man.len() {
            if self.man[i] < Man::Dead {
                self.live.push(i as u32);
                self.live_x.push(self.old_x[i]);
                self.live_z.push(self.old_z[i]);
            }
        }
        self.grid.rebuild(&self.live_x, &self.live_z);

        self.step_units();
        self.match_foes();
        self.step_duels();
        for k in 0..self.live.len() {
            let i = self.live[k] as usize;
            match self.man[i] {
                Man::Dead | Man::Gone => {} // baru saja gugur pada langkah ini
                _ => self.step_soldier(i),
            }
        }
        self.step_dying();
        self.step_morale();
        self.tick += 1;
    }

    fn step_soldier(&mut self, i: usize) {
        let (x, z) = (self.old_x[i], self.old_z[i]);
        let u = &self.units[self.unit[i] as usize];
        let (mut push_x, mut push_z) = (0.0f32, 0.0f32);
        let live = &self.live;
        self.grid.near(x, z, PERSONAL, |k, px, pz| {
            let (dx, dz) = (x - px, z - pz);
            let d2 = dx * dx + dz * dz;
            let j = live[k] as usize;
            if d2 >= PERSONAL * PERSONAL || j == i {
                return;
            }
            // Dua prajurit di titik yang sama dipisahkan menurut nomornya.
            if d2 < 1e-6 {
                push_x += if i < j { -0.5 } else { 0.5 };
            } else {
                let d = d2.sqrt();
                let w = (PERSONAL - d) / (PERSONAL * d);
                push_x += dx * w;
                push_z += dz * w;
            }
        });

        let man = self.man[i];
        let (goal, top, look) = match man {
            Man::Duel => {
                let d = &mut self.duels[self.duel_of[i] as usize];
                // Pasangan yang terdesak bergeser bersama, jadi jarak keduanya tetap pas.
                d.x += push_x * DT * 0.6;
                d.z += push_z * DT * 0.6;
                let who = d.men.iter().position(|&m| m == i as u32).unwrap_or(0);
                let side = self.side[i];
                let foe = d.men[1 - side as usize];
                let look = if foe == NONE {
                    self.old_yaw[i]
                } else {
                    atan2(self.old_x[foe as usize] - x, self.old_z[foe as usize] - z)
                };
                let look = if d.chase && foe != NONE && self.man[foe as usize] == Man::Duel && u.fled() {
                    u.yaw
                } else {
                    look
                };
                push_x *= 0.3;
                push_z *= 0.3;
                (d.place(who, side), 2.6, look)
            }
            Man::Flee => {
                let far = 4.0;
                ((x + sin(u.yaw) * far, z + cos(u.yaw) * far), RUN * (0.92 + 0.16 * self.variant[i]), u.yaw)
            }
            _ => (u.slot(self.slot[i] as usize), if u.running { RUN * 1.15 } else { 2.8 }, u.yaw),
        };
        let (dx, dz) = (goal.0 - x, goal.1 - z);
        let d = (dx * dx + dz * dz).sqrt();
        let (mut vx, mut vz) = (0.0, 0.0);
        if d > 0.04 {
            let v = (d / 0.35).min(if d > 1.5 || man != Man::Rank { top } else { top.min(u.speed.max(WALK) * 1.15) });
            vx = dx / d * v;
            vz = dz / d * v;
        }
        vx += push_x * 1.5;
        vz += push_z * 1.5;
        let speed = (vx * vx + vz * vz).sqrt();
        let cap = if speed > top { top / speed } else { 1.0 };
        self.x[i] = (x + vx * cap * DT).clamp(-HALF_WIDTH, HALF_WIDTH);
        self.z[i] = (z + vz * cap * DT).clamp(-HALF_DEPTH, HALF_DEPTH);
        if man == Man::Flee && (self.x[i].abs() >= HALF_WIDTH || self.z[i].abs() >= HALF_DEPTH) {
            self.leave(i);
            return;
        }

        let moving = speed.min(top);
        let look = if man != Man::Duel && moving > 0.6 { atan2(vx, vz) } else { look };
        self.yaw[i] = turn_toward(self.old_yaw[i], look, TURN * DT);
        self.pose(i, moving);
    }

    /// Klip, fase, dan ekspresi menurut keadaan prajurit.
    fn pose(&mut self, i: usize, moving: f32) {
        let u = &self.units[self.unit[i] as usize];
        let hurt = self.hp[i] < self.setup.sides[self.side[i] as usize].hp * 0.45;
        let afraid = u.fled() || (u.morale < self.setup.morale.waver && self.variant[i] < 0.5);
        let calm = if afraid {
            Face::Panic
        } else if hurt {
            Face::Pain
        } else {
            Face::Focus
        };
        let duel = if self.man[i] == Man::Duel { Some(&self.duels[self.duel_of[i] as usize]) } else { None };
        // Gerak sinkron: fasenya langsung dari jam duel, sama untuk yang memukul dan yang dipukul.
        if let Some(d) = duel
            && let State::Strike(s) = d.state
        {
            let len = f32::from(s.out.beat().0);
            let now = f32::from(d.t) / len;
            let part = if s.by == i as u32 {
                Some((if s.out == Outcome::Kill { Clip::Finish } else { Clip::Attack }, Face::Shout))
            } else if s.on == i as u32 {
                match s.out {
                    Outcome::Parry => Some((Clip::Parry, calm)),
                    Outcome::Block => Some((Clip::Block, calm)),
                    Outcome::Dodge => Some((Clip::Dodge, calm)),
                    // Kesakitan baru terlihat setelah kena.
                    Outcome::Wound => Some((Clip::Hurt, if now >= CONTACT { Face::Pain } else { calm })),
                    Outcome::Kill => None,
                }
            } else {
                None
            };
            if let Some((clip, face)) = part {
                // Senjata yang tertahan memantul: ayunan diputar balik ke sikap siaga, tidak menembus perisai atau gagang.
                // Perisai berada di depan badan, jadi ayunan ke perisai berhenti lebih awal.
                let top = match s.out {
                    Outcome::Block => CONTACT - 0.06,
                    _ => CONTACT,
                };
                let stopped = clip == Clip::Attack && matches!(s.out, Outcome::Parry | Outcome::Block);
                let (phase, rate) = if !stopped {
                    (now, 1.0 / len)
                } else if now <= CONTACT {
                    (now * top / CONTACT, top / CONTACT / len)
                } else {
                    (top * (1.0 - now) / (1.0 - CONTACT), -top / (1.0 - CONTACT) / len)
                };
                self.set_pose(i, clip, face, phase, rate);
                return;
            }
        }
        let (clip, face, rate) = if moving > 2.3 {
            (Clip::Run, if u.fled() { Face::Panic } else { Face::Shout }, moving / RUN_STRIDE)
        } else if moving > 0.3 && !(duel.is_some_and(|d| d.state == State::Guard) && moving < 0.8) {
            (Clip::Walk, calm, moving / STRIDE)
        } else if duel.is_some() || (u.engaged > 0 && self.slot[i] < 2 * u.files as u32) {
            (Clip::Guard, calm, 0.5 + 0.2 * self.variant[i])
        } else {
            (Clip::Idle, calm, 0.35)
        };
        let p = if self.clip[i].loops() { self.phase[i] } else { 0.0 } + rate * DT;
        self.set_pose(i, clip, face, p - p.floor(), rate * DT);
    }

    fn set_pose(&mut self, i: usize, clip: Clip, face: Face, phase: f32, rate: f32) {
        self.clip[i] = clip;
        self.face[i] = face;
        self.phase[i] = if clip.loops() { phase } else { phase.min(LAST) };
        self.rate[i] = rate;
    }

    /// Prajurit gugur. Barisannya rapat kembali, tubuhnya tetap di medan.
    pub(crate) fn fall(&mut self, i: usize, front: bool) {
        self.man[i] = Man::Dead;
        self.fell[i] = self.tick;
        self.blood[i] = 1.0;
        self.swing[i] = 0.0;
        self.set_pose(i, if front { Clip::DieFront } else { Clip::DieBack }, Face::Dead, 0.0, 1.0 / FALL_TICKS as f32);
        self.dying.push(i as u32);
        self.vacate(i);
    }

    fn leave(&mut self, i: usize) {
        self.man[i] = Man::Gone;
        self.vacate(i);
    }

    fn step_dying(&mut self) {
        let mut k = 0;
        while k < self.dying.len() {
            let i = self.dying[k] as usize;
            let t = self.tick - self.fell[i];
            let face = self.face[i];
            self.set_pose(i, self.clip[i], face, t as f32 / FALL_TICKS as f32, 1.0 / FALL_TICKS as f32);
            if t == FALL_HIT {
                // Titik dada setelah rebah.
                let away = if self.clip[i] == Clip::DieFront { 0.8 } else { -0.8 };
                self.events.push(Event {
                    kind: Kind::Fall,
                    x: self.x[i] + sin(self.yaw[i]) * away,
                    z: self.z[i] + cos(self.yaw[i]) * away,
                    y: 0.05,
                    dir: self.yaw[i],
                    strength: 0.6 + 0.4 * self.variant[i],
                    side: self.side[i],
                    variant: self.variant[i],
                    parts: self.lost[i],
                    yaw: self.yaw[i],
                    of: i16::from(self.side[i]),
                    by: i16::from(1 - self.side[i]),
                });
            }
            if t >= FALL_TICKS {
                self.rate[i] = 0.0;
                self.dying.swap_remove(k);
            } else {
                k += 1;
            }
        }
    }

    /// Sidik jari seluruh keadaan (FNV-1a 64-bit), untuk membuktikan dua laga sama sampai bit terakhir.
    /// Noda darah, bagian yang lepas, dan antrean kejadian tidak ikut: itu hanya tampilan.
    pub fn hash(&self) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        let mut eat = |v: u32| {
            for b in v.to_le_bytes() {
                h = (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3);
            }
        };
        eat(self.tick);
        eat(self.rng.state());
        for i in 0..self.len() {
            for v in [self.x[i], self.z[i], self.yaw[i], self.phase[i], self.hp[i], self.swing[i]] {
                eat(v.to_bits());
            }
            eat(self.clip[i] as u32 | (self.face[i] as u32) << 8 | (self.man[i] as u32) << 16);
        }
        for u in &self.units {
            for v in [u.x, u.z, u.yaw, u.morale, u.fatigue, u.wear] {
                eat(v.to_bits());
            }
            eat(u.men as u32 | (u.state as u32) << 16);
        }
        h
    }

    /// Pihak yang menang, bila lawannya tidak punya unit siap tempur lagi.
    pub fn winner(&self) -> Option<u8> {
        let ready = |s: u8| self.units.iter().any(|u| u.side == s && u.state == UnitState::Ready);
        match (ready(0), ready(1)) {
            (true, false) => Some(0),
            (false, true) => Some(1),
            _ => None,
        }
    }
}

impl Battle {
    /// Satu jenis pasukan per pihak.
    pub fn kinds(&self) -> Vec<KindSize> {
        (0..2u8).map(|s| KindSize::foot(self.side.iter().filter(|&&k| k == s).count())).collect()
    }

    /// 0 = mayat masih utuh di atas tanah, 1 = sudah hilang.
    fn sunk(&self, i: usize) -> f32 {
        sunk(self.tick - self.fell[i], self.corpse_secs)
    }
}

pub(crate) fn sunk(ticks: u32, corpse_secs: f32) -> f32 {
    if corpse_secs <= 0.0 { 0.0 } else { ((ticks as f32 * DT - corpse_secs) / 2.0).clamp(0.0, 1.0) }
}

impl Cast for Battle {
    fn len(&self) -> usize {
        self.x.len()
    }

    fn kind(&self, i: usize) -> usize {
        self.side[i] as usize
    }

    fn place(&self, i: usize, alpha: f32) -> Option<Place> {
        let dead = self.man[i] == Man::Dead;
        let sunk = if dead { self.sunk(i) } else { 0.0 };
        if self.man[i] == Man::Gone || sunk >= 1.0 {
            return None;
        }
        Some(Place {
            x: self.old_x[i] + (self.x[i] - self.old_x[i]) * alpha,
            y: -0.45 * sunk,
            z: self.old_z[i] + (self.z[i] - self.old_z[i]) * alpha,
            dead,
        })
    }

    fn write(&self, i: usize, alpha: f32, at: Place, m: &mut [f32], anim: &mut [f32], look: &mut [f32]) {
        let yaw = self.old_yaw[i] + angle_diff(self.old_yaw[i], self.yaw[i]) * alpha;
        let size = 0.95 + self.variant[i] * 0.1;
        let (s, c) = (sin(yaw) * size, cos(yaw) * size);
        m.copy_from_slice(&[c, 0.0, -s, 0.0, 0.0, size, 0.0, 0.0, s, 0.0, c, 0.0, at.x, at.y, at.z, 1.0]);
        let phase = shown_phase(self.clip[i], self.phase[i], self.rate[i], alpha);
        anim.copy_from_slice(&[self.clip[i] as u8 as f32, phase, self.face[i] as u8 as f32, self.blood[i]]);
        look.copy_from_slice(&[f32::from(self.side[i]), self.variant[i], f32::from(self.lost[i])]);
    }
}

/// Fase simulasi maju 20 kali per detik; di antaranya dihaluskan mundur dari nilai terakhir.
pub(crate) fn shown_phase(clip: Clip, phase: f32, rate: f32, alpha: f32) -> f32 {
    let p = phase - rate * (1.0 - alpha);
    if clip.loops() { p - p.floor() } else { p.max(0.0) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::combat::setup::Doctrine;

    fn run(seed: u32, steps: u32) -> Battle {
        let mut b = Battle::new(seed, 20, Setup::sample());
        for _ in 0..steps {
            b.step();
        }
        b
    }

    #[test]
    fn seed_sama_hasil_sama() {
        assert_eq!(run(7, 500).hash(), run(7, 500).hash());
        assert_ne!(run(7, 500).hash(), run(8, 500).hash());
    }

    #[test]
    fn pasukan_bertemu_berduel_dan_gugur() {
        let b = run(1, 900);
        assert_eq!(b.len(), 4000);
        assert!(b.engaged() > 200, "hanya {} yang bertempur", b.engaged());
        let alive = b.alive();
        assert!(alive[0] < 2000 && alive[1] < 2000, "belum ada korban: {alive:?}");
    }

    /// Hubungan antara prajurit, duel, barisan, dan unit harus selalu utuh, apa pun yang terjadi.
    #[test]
    fn pembukuan_selalu_cocok() {
        let mut b = Battle::new(3, 8, Setup::sample());
        for t in 0..5000 {
            b.step();
            if t % 50 != 0 {
                continue;
            }
            let mut in_duel = 0;
            for (id, d) in b.duels.iter().enumerate() {
                for (w, &m) in d.men.iter().enumerate() {
                    if m == NONE {
                        continue;
                    }
                    let i = m as usize;
                    in_duel += 1;
                    assert_ne!(d.state, State::Free, "duel kosong berisi prajurit");
                    assert_eq!((b.man[i], b.duel_of[i]), (Man::Duel, id as u32), "langkah {t}, prajurit {i}");
                    assert!(w == 2 || b.side[i] as usize == w);
                }
            }
            assert_eq!(in_duel, b.man.iter().filter(|&&m| m == Man::Duel).count());
            assert_eq!(in_duel, b.engaged());
            for u in &b.units {
                let here: Vec<usize> = (u.first..u.first + u.start_men).filter(|&i| b.man[i] < Man::Dead).collect();
                assert_eq!(here.len(), u.men);
                for i in here {
                    assert_eq!(b.slot_map[u.first + b.slot[i] as usize], i as u32);
                }
                assert!(u.men > 0 || u.state == UnitState::Gone);
            }
            let used = b.duels.iter().filter(|d| d.state != State::Free).count();
            assert_eq!(used + b.free_duels.len(), b.duels.len());
        }
    }

    #[test]
    fn laga_selesai_dan_ada_yang_kabur() {
        let mut b = Battle::new(2, 6, Setup::sample());
        let mut fled = false;
        while b.winner().is_none() && b.tick < 20 * 60 * 20 {
            b.step();
            fled |= b.units.iter().any(|u| u.fled());
        }
        assert!(b.winner().is_some(), "laga tidak selesai dalam 20 menit: {:?}", b.alive());
        assert!(fled, "tidak ada unit yang kabur");
    }

    #[test]
    fn angka_tetap_wajar() {
        let b = run(3, 1500);
        for i in 0..b.len() {
            assert!(b.x[i].abs() <= HALF_WIDTH && b.z[i].abs() <= HALF_DEPTH);
            assert!(b.yaw[i].is_finite() && (0.0..1.0).contains(&b.phase[i]) && b.hp[i].is_finite());
            assert!((0.0..=1.0).contains(&b.blood[i]));
        }
    }

    #[test]
    fn prajurit_tidak_bertumpuk() {
        let b = run(1, 700);
        let live: Vec<usize> = (0..b.len()).filter(|&i| b.man[i] < Man::Dead).collect();
        let close = live
            .iter()
            .filter(|&&i| live.iter().any(|&j| j < i && (b.x[i] - b.x[j]).powi(2) + (b.z[i] - b.z[j]).powi(2) < 0.09))
            .count();
        assert!(close * 50 < live.len(), "{close} prajurit berjarak di bawah 30 cm");
    }

    /// Pukulan yang mendarat hanya boleh terjadi dari jarak senjata.
    #[test]
    fn senjata_menyentuh_saat_mendarat() {
        let mut b = Battle::new(5, 10, Setup::sample());
        let (mut hits, mut off) = (0, 0);
        for _ in 0..1500 {
            b.step();
            for d in &b.duels {
                let State::Strike(s) = d.state else { continue };
                if d.t != s.out.beat().1 || !s.landed {
                    continue;
                }
                let (i, j) = (s.by as usize, s.on as usize);
                let far = ((b.x[i] - b.x[j]).powi(2) + (b.z[i] - b.z[j]).powi(2)).sqrt();
                hits += 1;
                off += usize::from((far - crate::combat::duel::GAP).abs() > 0.25);
            }
        }
        assert!(hits > 200, "{hits}");
        assert!(off * 20 < hits, "{off} dari {hits} pukulan mendarat dari jarak yang salah");
    }

    #[test]
    fn taktik_membentuk_barisan_dan_memberi_bonus() {
        let mut b = Battle::new(1, 10, Setup::sample());
        let ahead = |b: &Battle, wing: bool| {
            let v: Vec<f32> = b.units.iter().filter(|u| u.side == 0 && (u.wing != 0) == wing).map(|u| u.z).collect();
            v.iter().sum::<f32>() / v.len() as f32
        };
        assert_eq!(b.setup.sides[0].doctrine, Doctrine::Supit);
        assert!(ahead(&b, true) > ahead(&b, false) + 9.0, "sayap Supit Urang harus lebih maju");
        for _ in 0..200 {
            b.step();
        }
        assert!(b.command[0].power > 0.9, "Supit Urang: {}", b.command[0].power);
        assert!(b.units[0].bonus.atk > 5.0 && b.units[5].bonus.def > 5.0);
    }

    #[test]
    fn sayap_tulughma_menyerang_dari_samping_atau_belakang() {
        let mut setup = Setup::sample();
        setup.sides[0].doctrine = Doctrine::Tulughma;
        for seed in 1..4 {
            let mut b = Battle::new(seed, 8, setup.clone());
            let mut rear = 0.0f32;
            for _ in 0..1500 {
                b.step();
                rear = b.units.iter().filter(|u| u.side == 1).map(|u| u.blows[1] + u.blows[2]).fold(rear, f32::max);
            }
            assert!(rear > 5.0, "seed {seed}: tidak ada serangan dari samping atau belakang: {rear}");
            let idle = b.units.iter().filter(|u| u.wing != 0 && u.side == 0 && u.engaged == 0 && u.speed < 0.1);
            assert!(idle.count() == 0, "seed {seed}: sayap berhenti tanpa bertempur");
        }
    }
}
