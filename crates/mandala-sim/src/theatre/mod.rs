//! Panggung pertempuran 3D. Aturan resmi tetap di game/src/battle/sim.js: siapa menang, siapa gugur, dan kapan.
//! Panggung menerima keadaan tiap prajurit 20 kali per detik, lalu mengatur cara semuanya terlihat: duel berpasangan,
//! tembakan salvo, terjangan kuda, injakan gajah, tubuh yang terlempar, dan panah yang tertancap.
//!
//! Tubuh yang terlihat dipasangkan ke prajurit aturan lewat `man`/`body_of`. Saat aturan mematikan seseorang, tubuh yang
//! gugur dipilih dari yang sedang berduel, tertembak, atau terinjak di dekatnya, lalu keduanya bertukar identitas. Jumlah
//! yang gugur selalu sama persis dengan aturan; panggung tidak pernah mengirim apa pun kembali.
//!
//! Satuan meter dan detik, sudut `yaw` 0 menghadap +z. Tidak ada alokasi di `step`.

mod cast;
mod fight;
mod fly;
mod ground;
pub mod missiles;

use crate::combat::duel::{Duel, NONE, State};
use crate::combat::events::{Event, Events, Kind};
use crate::combat::pose::flair;
use crate::combat::pose::{Clip, DT, FALL_HIT, FALL_TICKS, Face, LAST, RUN_STRIDE, STRIDE};
use crate::grid::Grid;
use crate::math::{angle_diff, atan2, cos, sin, turn_toward};
use crate::render_buf::KindSize;
use crate::rng::Rng;
pub use ground::Ground;
use missiles::Missiles;

/// Himpunan gerak, urutannya sama dengan `SETS` di game/src/data/look3d.js dan tools/blender/poses.py.
pub mod set {
    pub const SWORD_SHIELD: u8 = 2;
    pub const BOW: u8 = 6;
    pub const GUN: u8 = 7;
    pub const BLOWPIPE: u8 = 8;
    pub const JAVELIN: u8 = 9;
    pub const CREW: u8 = 10;
    pub const LANCER: u8 = 11;
    pub const HORSE_BOW: u8 = 13;
    pub const ELEPHANT: u8 = 14;
    pub const CANNON: u8 = 15;
    pub const COUNT: u8 = 17;
}
/// Jarak pukul tiap himpunan, sama dengan `SETS` di poses.py.
const REACH: [f32; set::COUNT as usize] =
    [2.1, 2.1, 1.55, 1.55, 1.6, 1.55, 1.5, 1.7, 2.0, 1.9, 2.1, 3.0, 1.9, 1.9, 3.0, 0.0, 0.0];

/// Angka per unit saat laga dibuat: prajurit, pihak, jenis gambar, himpunan gerak, berperisai, mata senjata
/// (0 tumpul, 1 tebas, 2 tusuk), peluru (-1 = tidak menembak), jumlah meriam, jenis gambar meriam, himpunan meriam.
pub const UNIT_SETUP: usize = 10;
/// Angka per prajurit tiap langkah: x, z, yaw.
pub const MAN_IN: usize = 3;
/// Angka per unit tiap langkah: keadaan (0 siap, 1 kabur, 2 bubar, 3 tidak ada), lawan jarak dekat, sasaran tembak
/// (-1 = tidak ada), detik sampai tembakan berikutnya, bendera (`flag`), lalu tembok yang sedang dipanjat: x, z, arah keluar x, z,
/// dan tingginya (0 = tidak memanjat).
pub const UNIT_IN: usize = 10;
pub mod flag {
    pub const AMOK: u8 = 1;
    pub const CHARGE: u8 = 2;
    pub const WAVER: u8 = 4;
}
/// Kabar dari aturan: [0, prajurit, sebab (`cause`), unit penyebab atau -1], [1, unit penembak, unit sasaran, detik terbang],
/// atau [2 + unit penembak, x, z, detik terbang] untuk tembakan ke tembok.
pub const CUE: usize = 4;
pub const CUES: usize = 2048;
pub mod cause {
    pub const MELEE: u8 = 0;
    pub const MISSILE: u8 = 1;
    pub const CHARGE: u8 = 2;
    pub const TRAMPLE: u8 = 3;
    pub const BLAST: u8 = 4;
    pub const OTHER: u8 = 5;
}

/// Jari-jari terbesar satu tubuh, untuk mencari tetangga.
const WIDEST: f32 = 1.5;
const TURN: f32 = 6.0;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Act {
    Rank,
    Duel,
    Flee,
    /// Gugur dan masih terlempar di udara.
    Fly,
    Dead,
    Gone,
}

#[derive(Clone, Copy, Debug)]
pub struct Body {
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub yaw: f32,
    pub old: [f32; 4],
    pub act: Act,
    pub clip: Clip,
    pub face: Face,
    pub phase: f32,
    pub rate: f32,
    pub blood: f32,
    /// Bagian yang lepas dan panah yang tertancap (`events::part`).
    pub lost: u16,
    pub variant: f32,
    pub unit: u16,
    /// Prajurit aturan yang diwakili tubuh ini. Meriam memakai nomor setelah semua prajurit.
    pub man: u32,
    duel: u32,
    /// Langkah sampai giliran memukul berikutnya.
    swing: f32,
    /// 0 = tidak; selain itu langkah sejak aturan menyatakan ia gugur.
    doom: u16,
    doom_by: i16,
    /// Langkah sampai terlempar oleh gajah `fate_by`.
    fate: u16,
    fate_by: u32,
    pub fell: u32,
    /// Gerakan sekali jalan di luar duel: klip, langkah ke-, panjang (0 = tidak ada), dan apakah tembakannya sudah lepas.
    solo: Clip,
    solo_t: i16,
    solo_len: i16,
    solo_done: bool,
    pace: f32,
    // terlempar
    v: [f32; 3],
    way: f32,
    pub tumble: f32,
    pub old_tumble: f32,
    spin: f32,
    landed: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Troop {
    pub first: usize,
    pub men: usize,
    pub side: u8,
    pub kind: u16,
    pub set: u8,
    pub shield: bool,
    pub blade: u8,
    pub missile: i8,
    pub guns: usize,
    pub gun_first: usize,
    pub gun_kind: u16,
    pub gun_set: u8,
    state: u8,
    foe: i32,
    target: i32,
    reload: f32,
    flags: u8,
    wall: [f32; 5],
    /// Titik tengah prajurit yang masih hidup.
    x: f32,
    z: f32,
    live: usize,
    /// Salvo yang boleh dilepas: unit sasaran, detik terbang, dan langkah terakhirnya.
    loose: (i32, f32, u32),
    /// Tempat ledakan terakhir di tengah unit ini, supaya korbannya berkumpul di sana.
    blast: (f32, f32, u32),
}

impl Troop {
    fn mounted(&self) -> bool {
        (set::LANCER..=set::HORSE_BOW).contains(&self.set)
    }
    fn beast(&self) -> bool {
        self.set == set::ELEPHANT
    }
    fn fights(&self) -> bool {
        self.state == 0 && self.foe >= 0 && self.flags & flag::AMOK == 0
    }
    fn reach(&self) -> f32 {
        REACH[self.set as usize]
    }
    fn radius(&self) -> f32 {
        if self.beast() {
            1.5
        } else if self.mounted() {
            0.75
        } else {
            0.38
        }
    }
    /// Panjang satu putaran langkah berjalan dan berlari, dan laju saat mulai berlari.
    fn gait(&self) -> (f32, f32, f32) {
        if self.beast() {
            (1.1, 1.8, 2.4)
        } else if self.mounted() {
            (0.97, 3.5, 3.4)
        } else {
            (STRIDE, RUN_STRIDE, 2.3)
        }
    }
    /// Fase klip `Attack` saat peluru lepas (RELEASE di poses.py) dan lama klipnya dalam langkah.
    fn volley(&self) -> (f32, i16) {
        match self.set {
            set::GUN => (0.30, 30),
            set::BLOWPIPE => (0.40, 28),
            set::JAVELIN => (0.50, 28),
            set::CREW => (0.42, 24),
            _ => (0.56, 34),
        }
    }
}

/// Sisi petak `zone`; tidak boleh lebih kecil dari jangkauan mencari lawan (SEEK + 1,5 untuk yang berkuda).
const ZONE: f32 = 6.0;

pub struct Theatre {
    pub tick: u32,
    pub(crate) rng: Rng,
    pub ground: Ground,
    pub troops: Vec<Troop>,
    pub bodies: Vec<Body>,
    body_of: Vec<u32>,
    men: usize,
    pub man_in: Vec<f32>,
    pub unit_in: Vec<f32>,
    pub cue_in: Vec<f32>,
    /// Tempat prajurit aturan pada langkah lalu, untuk mengukur lajunya.
    seen: Vec<[f32; 2]>,
    duels: Vec<Duel>,
    free_duels: Vec<u32>,
    live: Vec<u32>,
    live_x: Vec<f32>,
    live_z: Vec<f32>,
    grid: Grid,
    /// Petak 6 m: bit 1 dan 2 menyala bila ada prajurit pihak 0 dan 1. Yang jauh dari musuh tidak perlu mencari lawan.
    zone: Vec<u8>,
    zone_cols: usize,
    falling: Vec<u32>,
    pub missiles: Missiles,
    pub events: Events,
    pub corpse_secs: f32,
}

impl Theatre {
    pub fn new(seed: u32, setup: &[f32], ground: Ground) -> Result<Self, String> {
        if setup.is_empty() || !setup.len().is_multiple_of(UNIT_SETUP) || setup.iter().any(|v| !v.is_finite()) {
            return Err("susunan unit panggung tidak utuh".into());
        }
        let mut troops = Vec::new();
        let (mut men, mut guns) = (0, 0);
        for u in setup.as_chunks::<UNIT_SETUP>().0 {
            let t = Troop {
                first: men,
                men: u[0] as usize,
                side: u8::from(u[1] > 0.5),
                kind: u[2] as u16,
                set: u[3] as u8,
                shield: u[4] > 0.0,
                blade: u[5] as u8,
                missile: u[6] as i8,
                guns: u[7] as usize,
                gun_first: guns,
                gun_kind: u[8] as u16,
                gun_set: u[9] as u8,
                state: 0,
                foe: -1,
                target: -1,
                reload: 9.0,
                flags: 0,
                wall: [0.0; 5],
                x: 0.0,
                z: 0.0,
                live: 0,
                loose: (-1, 0.0, 0),
                blast: (0.0, 0.0, 0),
            };
            if t.set >= set::COUNT || t.gun_set >= set::COUNT || t.men == 0 {
                return Err(format!("unit panggung ke-{} tidak sah", troops.len()));
            }
            men += t.men;
            guns += t.guns;
            troops.push(t);
        }
        if men + guns > 20_000 {
            return Err("terlalu banyak prajurit".into());
        }
        let n = men + guns;
        let mut rng = Rng::new(seed);
        let mut bodies = Vec::with_capacity(n);
        let mut add = |unit: usize, man: usize, rng: &mut Rng| {
            bodies.push(Body {
                x: 0.0,
                y: 0.0,
                z: 0.0,
                yaw: 0.0,
                old: [0.0; 4],
                act: Act::Rank,
                clip: Clip::Idle,
                face: Face::Focus,
                phase: rng.range(0.0, 1.0),
                rate: 0.0,
                blood: 0.0,
                lost: 0,
                variant: rng.range(0.0, 1.0),
                unit: unit as u16,
                man: man as u32,
                duel: NONE,
                swing: 0.0,
                doom: 0,
                doom_by: -1,
                fate: 0,
                fate_by: NONE,
                fell: 0,
                solo: Clip::Idle,
                solo_t: 0,
                solo_len: 0,
                solo_done: false,
                pace: 0.0,
                v: [0.0; 3],
                way: 0.0,
                tumble: 0.0,
                old_tumble: 0.0,
                spin: 0.0,
                landed: false,
            });
        };
        for (k, t) in troops.iter_mut().enumerate() {
            for m in 0..t.men {
                add(k, t.first + m, &mut rng);
            }
            t.gun_first += men;
        }
        for (k, t) in troops.iter().enumerate() {
            for g in 0..t.guns {
                add(k, t.gun_first + g, &mut rng);
            }
        }
        let units = troops.len();
        let (half_w, half_d) = ground.half();
        let zone_cols = (half_w * 2.0 / ZONE) as usize + 3;
        Ok(Theatre {
            tick: 0,
            rng,
            troops,
            bodies,
            body_of: (0..n as u32).collect(),
            men,
            man_in: vec![0.0; n * MAN_IN],
            unit_in: vec![0.0; units * UNIT_IN],
            cue_in: vec![0.0; CUES * CUE],
            seen: vec![[0.0; 2]; n],
            duels: vec![Duel::FREE; n / 2 + 1],
            free_duels: (0..(n / 2 + 1) as u32).rev().collect(),
            live: Vec::with_capacity(n),
            live_x: Vec::with_capacity(n),
            live_z: Vec::with_capacity(n),
            grid: Grid::new(half_w, half_d, 1.6, n),
            zone: vec![0; zone_cols * ((half_d * 2.0 / ZONE) as usize + 3)],
            zone_cols,
            falling: Vec::with_capacity(n),
            missiles: Missiles::new(),
            events: Events::default(),
            corpse_secs: 0.0,
            ground,
        })
    }

    /// Jumlah tubuh dan ukuran tiap jenis gambar.
    pub fn kinds(&self) -> Vec<KindSize> {
        let n = self.troops.iter().map(|t| t.kind.max(if t.guns > 0 { t.gun_kind } else { 0 })).max().unwrap_or(0);
        let mut out = vec![KindSize::foot(0); n as usize + 1];
        for t in &self.troops {
            let k = &mut out[t.kind as usize];
            k.capacity += t.men;
            (k.radius, k.bulk) = if t.beast() {
                (3.4, 2.4)
            } else if t.mounted() {
                (2.2, 1.35)
            } else {
                (1.6, 1.0)
            };
            if t.guns > 0 {
                let k = &mut out[t.gun_kind as usize];
                k.capacity += t.guns;
                (k.radius, k.bulk) = (3.6, 1.6);
            }
        }
        out
    }

    /// Majukan satu langkah `DT` dari isi `man_in`, `unit_in`, dan `cues` kabar pertama di `cue_in`.
    /// `placed` = pasukan masih diatur sebelum laga: semua langsung berdiri di tempatnya.
    pub fn step(&mut self, cues: usize, placed: bool) {
        for b in &mut self.bodies {
            b.old = [b.x, b.y, b.z, b.yaw];
            b.old_tumble = b.tumble;
        }
        self.read_units();
        for c in 0..cues.min(CUES) {
            let q =
                [self.cue_in[c * CUE], self.cue_in[c * CUE + 1], self.cue_in[c * CUE + 2], self.cue_in[c * CUE + 3]];
            match q[0] as usize {
                0 => self.doom(q[1] as usize, q[2] as u8, q[3] as i32),
                1 => self.volley(q[1] as usize, q[2] as i32, q[3], None),
                k => self.volley(k - 2, k as i32 - 2, q[3], Some((q[1], q[2]))),
            }
        }
        self.live.clear();
        self.live_x.clear();
        self.live_z.clear();
        for i in 0..self.men {
            let b = &self.bodies[i];
            if b.act < Act::Fly {
                self.live.push(i as u32);
                self.live_x.push(b.x);
                self.live_z.push(b.z);
            }
        }
        if self.troops.iter().any(|t| t.foe >= 0) {
            self.grid.rebuild(&self.live_x, &self.live_z);
            self.mark_zones();
            self.match_foes();
        }
        self.step_duels();
        for k in 0..self.live.len() {
            let i = self.live[k] as usize;
            if self.bodies[i].act < Act::Fly {
                self.move_body(i, placed);
            }
        }
        for i in self.men..self.bodies.len() {
            self.move_gun(i, placed);
        }
        self.step_dooms();
        self.step_missiles();
        self.step_falling();
        for (s, p) in self.seen.iter_mut().zip(self.man_in.as_chunks::<MAN_IN>().0) {
            *s = [p[0], p[1]];
        }
        self.tick += 1;
    }

    fn read_units(&mut self) {
        for k in 0..self.troops.len() {
            let u = &self.unit_in[k * UNIT_IN..][..UNIT_IN];
            let t = &mut self.troops[k];
            t.state = u[0] as u8;
            t.foe = u[1] as i32;
            t.target = u[2] as i32;
            t.reload = u[3];
            t.flags = u[4] as u8;
            t.wall.copy_from_slice(&u[5..10]);
            let (first, men, state, apart) = (t.first, t.men, t.state, t.foe < 0 || t.state != 0);
            let (mut x, mut z, mut n) = (0.0, 0.0, 0);
            for i in first..first + men {
                let b = &mut self.bodies[i];
                if b.act >= Act::Fly {
                    continue;
                }
                (x, z, n) = (x + b.x, z + b.z, n + 1);
                if state == 3 && b.doom == 0 && b.fate == 0 {
                    self.release(i);
                    self.bodies[i].act = Act::Gone;
                } else if apart && b.act == Act::Duel && b.doom == 0 {
                    self.release(i);
                } else if state != 0 && b.act == Act::Rank {
                    b.act = Act::Flee;
                    b.solo_len = 0;
                } else if state == 0 && b.act == Act::Flee {
                    b.act = Act::Rank;
                }
            }
            let t = &mut self.troops[k];
            t.live = n;
            if n > 0 {
                (t.x, t.z) = (x / n as f32, z / n as f32);
            }
        }
    }

    fn unit(&self, i: usize) -> &Troop {
        &self.troops[self.bodies[i].unit as usize]
    }

    /// Tempat, arah, dan laju prajurit aturan yang diwakili tubuh ini.
    fn given(&self, i: usize) -> (f32, f32, f32, f32) {
        let m = self.bodies[i].man as usize;
        let p = &self.man_in[m * MAN_IN..][..MAN_IN];
        let s = self.seen[m];
        (p[0], p[1], p[2], ((p[0] - s[0]).powi(2) + (p[1] - s[1]).powi(2)).sqrt() / DT)
    }

    fn move_body(&mut self, i: usize, placed: bool) {
        let t = *self.unit(i);
        let (gx, gz, gyaw, speed) = self.given(i);
        let b = self.bodies[i];
        // Yang sudah pasti gugur tidak lagi punya tempat di barisan: prajurit aturannya sudah tidak bergerak.
        let doomed = b.doom > 0 || b.fate > 0;
        let (goal, look, cap) = if b.act == Act::Duel {
            let d = &self.duels[b.duel as usize];
            let who = d.men.iter().position(|&m| m == i as u32).unwrap_or(0);
            let foe = d.men[1 - t.side as usize];
            let (mut x, mut z) = d.place(who, t.side);
            let mut look = b.yaw;
            if foe != NONE {
                let f = &self.bodies[foe as usize];
                look = atan2(f.x - b.x, f.z - b.z) + if t.mounted() { 0.27 } else { 0.0 };
                let lunge = self.lunge(d, i, t.reach());
                (x, z) = (x + sin(look) * lunge, z + cos(look) * lunge);
            }
            ((x, z), look, if t.mounted() { 5.0 } else { 3.6 })
        } else if doomed {
            ((b.x, b.z), b.yaw, 1.0)
        } else {
            ((gx, gz), gyaw, speed + if t.mounted() { 4.0 } else { 2.6 })
        };
        let (mut x, mut z) = (b.x, b.z);
        let (dx, dz) = (goal.0 - x, goal.1 - z);
        let far = (dx * dx + dz * dz).sqrt();
        if placed {
            (x, z) = goal;
        } else {
            let step = if b.act == Act::Duel { (far / 0.3).min(cap) * DT } else { cap * DT };
            if far > 1e-5 {
                let k = (step / far).min(1.0);
                (x, z) = (x + dx * k, z + dz * k);
            }
            if t.foe >= 0 && !t.beast() && (b.act == Act::Duel || self.tense(b.x, b.z, t.side)) {
                let (px, pz) = self.push(i, &t);
                let soft = if b.act == Act::Duel { 0.5 } else { 1.6 };
                (x, z) = (x + px * soft * DT, z + pz * soft * DT);
                if b.act == Act::Duel {
                    // Pasangan yang terdesak bergeser bersama, jadi jarak keduanya tetap pas.
                    let d = &mut self.duels[b.duel as usize];
                    d.x += px * 0.6 * DT;
                    d.z += pz * 0.6 * DT;
                }
            }
        }
        let (vx, vz) = ((x - b.x) / DT, (z - b.z) / DT);
        let moved = if placed { 0.0 } else { (vx * vx + vz * vz).sqrt() };
        let look = if b.act != Act::Duel && moved > 0.8 && far > 1.2 { atan2(vx, vz) } else { look };
        let look = if t.beast() && t.fights() { self.beast_look(i, look) } else { look };
        let lift = self.climb(&t, x, z);
        let y = self.ground.height(x, z) + lift;
        let b = &mut self.bodies[i];
        (b.x, b.y, b.z) = (x, y, z);
        b.yaw = if placed { look } else { turn_toward(b.yaw, look, if t.beast() { 1.4 } else { TURN } * DT) };
        b.pace += (moved - b.pace) * 0.35;
        self.drill(i, &t);
        self.pose(i, &t);
    }

    /// Saling menjauh dengan tetangga yang terlalu rapat.
    fn zone_of(&self, x: f32, z: f32) -> usize {
        let (half_w, half_d) = self.ground.half();
        let rows = self.zone.len() / self.zone_cols;
        let c = (((x + half_w) / ZONE).max(0.0) as usize).min(self.zone_cols - 3);
        let r = (((z + half_d) / ZONE).max(0.0) as usize).min(rows - 3);
        (r + 1) * self.zone_cols + c + 1
    }

    fn mark_zones(&mut self) {
        self.zone.fill(0);
        for k in 0..self.live.len() {
            let c = self.zone_of(self.live_x[k], self.live_z[k]);
            self.zone[c] |= 1 << self.unit(self.live[k] as usize).side;
        }
    }

    /// Mungkin ada musuh dalam jarak `ZONE`.
    fn tense(&self, x: f32, z: f32, side: u8) -> bool {
        let (c, w) = (self.zone_of(x, z), self.zone_cols);
        [c - w, c, c + w].iter().any(|&m| self.zone[m - 1..=m + 1].iter().any(|v| v & (2 >> side) != 0))
    }

    fn push(&self, i: usize, t: &Troop) -> (f32, f32) {
        let (b, r) = (&self.bodies[i], t.radius());
        let (mut px, mut pz) = (0.0f32, 0.0f32);
        let near_beast = t.foe >= 0 && self.troops[t.foe as usize].beast();
        self.grid.near(b.x, b.z, r + if near_beast { WIDEST } else { 0.76 }, |k, x, z| {
            let j = self.live[k] as usize;
            if j == i {
                return;
            }
            let want = r + self.unit(j).radius();
            let (dx, dz) = (b.x - x, b.z - z);
            let d2 = dx * dx + dz * dz;
            if d2 >= want * want {
                return;
            }
            if d2 < 1e-6 {
                px += if i < j { -0.5 } else { 0.5 };
            } else {
                let d = d2.sqrt();
                let w = (want - d) / (want * d);
                (px, pz) = (px + dx * w, pz + dz * w);
            }
        });
        let l = (px * px + pz * pz).sqrt().max(1.0);
        (px / l, pz / l)
    }

    /// Tinggi di atas tanah selama melintasi puncak tembok.
    fn climb(&self, t: &Troop, x: f32, z: f32) -> f32 {
        let [wx, wz, nx, nz, high] = t.wall;
        if high <= 0.0 {
            return 0.0;
        }
        let out = ((x - wx) * nx + (z - wz) * nz).abs();
        let k = ((1.9 - out) / 1.4).clamp(0.0, 1.0);
        high * k * k * (3.0 - 2.0 * k)
    }

    fn move_gun(&mut self, i: usize, placed: bool) {
        let (x, z, yaw, speed) = self.given(i);
        let y = self.ground.height(x, z);
        let b = &mut self.bodies[i];
        (b.x, b.y, b.z) = (x, y, z);
        b.yaw = if placed { yaw } else { turn_toward(b.yaw, yaw, 1.5 * DT) };
        b.pace += (speed.min(4.0) - b.pace) * 0.35;
        self.solo_tick(i);
        let b = &mut self.bodies[i];
        if b.solo_len > 0 {
            let (c, t, n) = (b.solo, b.solo_t, b.solo_len);
            b.set_pose(c, Face::Focus, f32::from(t) / f32::from(n), 1.0 / f32::from(n));
        } else {
            b.loop_pose(if b.pace > 0.3 { Clip::Walk } else { Clip::Idle }, Face::Focus, 0.4);
        }
    }

    /// Mulai satu gerakan di luar duel. `at` negatif menundanya.
    fn play(&mut self, i: usize, clip: Clip, len: i16, at: i16) {
        let b = &mut self.bodies[i];
        (b.solo, b.solo_len, b.solo_t, b.solo_done) = (clip, len, at, false);
    }

    fn solo_tick(&mut self, i: usize) {
        let b = &mut self.bodies[i];
        if b.solo_len > 0 {
            b.solo_t += 1;
            if b.solo_t >= b.solo_len {
                b.solo_len = 0;
            }
        }
    }

    /// Latihan menembak: semua membidik sebelum salvo, dan tiap orang melepas tembakannya sendiri-sendiri.
    fn drill(&mut self, i: usize, t: &Troop) {
        self.solo_tick(i);
        let b = self.bodies[i];
        if b.act != Act::Rank || t.missile < 0 || t.beast() || b.doom > 0 {
            return;
        }
        let (release, len) = t.volley();
        let at = (release * f32::from(len)) as i16;
        if b.solo_len == 0 && t.target >= 0 && t.reload <= f32::from(at) * DT && (b.pace < 0.5 || t.mounted()) {
            self.play(i, Clip::Attack, len, -((b.variant * 7.0) as i16));
        }
        let b = self.bodies[i];
        if b.solo_len > 0 && b.solo == Clip::Attack && !b.solo_done && b.solo_t >= at && t.loose.0 >= 0 && t.guns == 0 {
            self.bodies[i].solo_done = true;
            self.shoot(i, t);
        }
    }

    fn pose(&mut self, i: usize, t: &Troop) {
        let b = self.bodies[i];
        let calm = if b.act == Act::Flee || (t.flags & flag::WAVER != 0 && b.variant < 0.5) {
            Face::Panic
        } else if b.blood > 0.45 {
            Face::Pain
        } else {
            Face::Focus
        };
        if b.act == Act::Duel && self.duel_pose(i, t, calm) {
            return;
        }
        if b.solo_len > 0 {
            let (n, now) = (f32::from(b.solo_len), f32::from(b.solo_t.max(0)));
            let face = if b.solo == Clip::Finish || t.missile < 0 { Face::Shout } else { calm };
            self.bodies[i].set_pose(b.solo, face, now / n, 1.0 / n);
            return;
        }
        let (walk, run, fast) = t.gait();
        let guard = b.act == Act::Duel || t.fights();
        let ranged = t.missile >= 0 && t.target >= 0 && t.state == 0;
        let (clip, face, rate) = if t.beast() && t.flags & flag::AMOK != 0 {
            (Clip::Parry, Face::Panic, (b.pace / run).max(0.8))
        } else if b.pace > fast {
            let charge = t.mounted() && (t.flags & flag::CHARGE != 0 || (ranged && t.set == set::HORSE_BOW));
            (
                if charge { Clip::Parry } else { Clip::Run },
                if b.act == Act::Flee { Face::Panic } else { Face::Shout },
                b.pace / run,
            )
        } else if b.pace > 0.35 {
            (Clip::Walk, calm, b.pace / walk)
        } else if ranged && t.guns == 0 && !t.mounted() {
            // Mengisi ulang. Busur dan lembing langsung bersiap lagi.
            (Clip::Parry, calm, 0.9)
        } else if t.guns > 0 && t.target >= 0 {
            (Clip::Parry, calm, 0.7)
        } else if guard {
            (Clip::Guard, calm, 0.5 + 0.2 * b.variant)
        } else {
            (Clip::Idle, calm, 0.35)
        };
        self.bodies[i].loop_pose(clip, face, rate);
    }

    /// Tubuh jatuh: klip rebah berjalan sampai diam, atau terlempar (`fly.rs`).
    fn step_falling(&mut self) {
        let mut k = 0;
        while k < self.falling.len() {
            let i = self.falling[k] as usize;
            let done = if self.bodies[i].act == Act::Fly { self.step_fly(i) } else { self.step_fall(i) };
            if done {
                self.falling.swap_remove(k);
            } else {
                k += 1;
            }
        }
    }

    fn step_fall(&mut self, i: usize) -> bool {
        let t = self.tick - self.bodies[i].fell;
        let y = self.ground.height(self.bodies[i].x, self.bodies[i].z);
        let b = &mut self.bodies[i];
        // Yang gugur di atas tembok jatuh ke kakinya.
        b.y = (b.y - 0.35).max(y);
        let clip = b.clip;
        b.set_pose(clip, Face::Dead, t as f32 / FALL_TICKS as f32, 1.0 / FALL_TICKS as f32);
        if t == FALL_HIT {
            self.thud(i);
        }
        if t < FALL_TICKS {
            return false;
        }
        self.bodies[i].rate = 0.0;
        true
    }

    /// Badan menyentuh tanah.
    fn thud(&mut self, i: usize) {
        let b = self.bodies[i];
        let away = if b.clip == Clip::DieFront { 0.8 } else { -0.8 };
        self.tell(
            Kind::Fall,
            i,
            [b.x + sin(b.yaw) * away, b.y + 0.05, b.z + cos(b.yaw) * away],
            b.yaw,
            0.6 + 0.4 * b.variant,
            b.lost,
            -1,
        );
    }

    #[allow(clippy::too_many_arguments)]
    fn tell(&mut self, kind: Kind, i: usize, at: [f32; 3], dir: f32, strength: f32, parts: u16, by: i16) {
        let b = &self.bodies[i];
        let t = &self.troops[b.unit as usize];
        self.events.push(Event {
            kind,
            x: at[0],
            y: at[1],
            z: at[2],
            dir,
            strength,
            side: t.side,
            variant: b.variant,
            parts,
            yaw: b.yaw,
            of: if i < self.men { t.kind as i16 } else { t.gun_kind as i16 },
            by,
        });
    }

    /// Acak 0..1 untuk hiasan, tidak memakai dadu bersama.
    fn chance(&self, i: usize, salt: u32) -> f32 {
        flair(self.tick, i, salt)
    }

    /// Prajurit aturan pihak mana pun yang masih hidup menurut panggung, untuk tes.
    pub fn standing(&self) -> usize {
        self.bodies[..self.men].iter().filter(|b| b.act < Act::Fly && b.doom == 0 && b.fate == 0).count()
    }

    pub fn duelling(&self) -> usize {
        self.bodies.iter().filter(|b| b.act == Act::Duel).count()
    }

    fn duel_state(&self, i: usize) -> Option<State> {
        let b = &self.bodies[i];
        (b.act == Act::Duel).then(|| self.duels[b.duel as usize].state)
    }
}

impl Body {
    fn set_pose(&mut self, clip: Clip, face: Face, phase: f32, rate: f32) {
        self.clip = clip;
        self.face = face;
        self.phase = if self.looping() { phase } else { phase.min(LAST) };
        self.rate = rate;
    }

    /// Klip berulang dengan laju `rate` putaran per detik.
    fn loop_pose(&mut self, clip: Clip, face: Face, rate: f32) {
        let keep = self.looping();
        self.clip = clip;
        self.face = face;
        let p = if keep { self.phase } else { 0.0 } + rate * DT;
        self.phase = p - p.floor();
        self.rate = rate * DT;
    }

    /// `Parry` di luar duel adalah gerak berulang: mengisi ulang, menerjang, atau mengamuk.
    pub fn looping(&self) -> bool {
        self.clip.loops() || (self.clip == Clip::Parry && self.act != Act::Duel)
    }
}

/// Selisih arah pandang ke sebuah titik, 0..PI.
fn off_axis(b: &Body, x: f32, z: f32) -> f32 {
    angle_diff(b.yaw, atan2(x - b.x, z - b.z)).abs()
}

#[cfg(test)]
mod tests;
