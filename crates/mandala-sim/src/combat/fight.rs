//! Memasangkan prajurit, melempar dadu, dan menerapkan hasil duel.

use super::army::UnitState;
use super::duel::{Cue, Duel, GAP, NONE, Outcome, State, Strike};
use super::events::{Event, Kind, part};
use super::formulas::{From, WEAR_MAX, damage, hit_chance, lethality, wear};
use crate::battle_sim::{Battle, DT, Man};
use crate::math::{angle_diff, atan2, cos, sin};

/// Jarak dua baris depan mulai mencari lawan, dan jarak untuk barisan di belakangnya.
const SEEK_FRONT: f32 = 4.2;
const SEEK_BACK: f32 = 2.7;
/// Orang ketiga hanya bergabung bila sudah dekat.
const JOIN: f32 = 3.4;
/// Lawan yang lari hanya bisa ditusuk dari jarak ini.
const CATCH: f32 = 2.5;

/// Acak 0..1 untuk tampilan saja. Tidak memakai dadu simulasi, jadi menambah variasi gerak tidak mengubah hasil laga.
pub(crate) fn flair(tick: u32, i: usize, salt: u32) -> f32 {
    let mut h = (i as u32).wrapping_mul(0x9E37_79B1) ^ tick.wrapping_mul(0x85EB_CA77) ^ salt.wrapping_mul(0xC2B2_AE3D);
    h = (h ^ (h >> 15)).wrapping_mul(0x2C1B_3C6D);
    h = (h ^ (h >> 12)).wrapping_mul(0x297A_2D39);
    (h ^ (h >> 15)) as f32 / 4_294_967_296.0
}

impl Battle {
    /// Prajurit yang belum berduel mencari lawan terdekat. Pihak yang memilih lebih dulu bergantian tiap langkah.
    pub(crate) fn match_foes(&mut self) {
        let first = (self.tick & 1) as u8;
        for side in [first, 1 - first] {
            for n in 0..self.live.len() {
                let i = self.live[n] as usize;
                if self.side[i] != side || self.man[i] != Man::Rank || !(i as u32 + self.tick / 2).is_multiple_of(3) {
                    continue;
                }
                let u = &self.units[self.unit[i] as usize];
                if !u.near || u.state != UnitState::Ready {
                    continue;
                }
                let front = (self.slot[i] as usize) < u.files * 2;
                self.find_foe(i, if front { SEEK_FRONT } else { SEEK_BACK });
            }
        }
    }

    fn find_foe(&mut self, i: usize, seek: f32) {
        let (x, z, side) = (self.old_x[i], self.old_z[i], self.side[i]);
        // Terdekat menang; jarak sama dimenangkan nomor terkecil.
        let (mut free, mut free_d) = (usize::MAX, seek * seek);
        let (mut busy, mut busy_d) = (usize::MAX, JOIN * JOIN);
        let (live, sides, man) = (&self.live, &self.side, &self.man);
        let (duel_of, duels) = (&self.duel_of, &self.duels);
        self.grid.near(x, z, seek, |k, px, pz| {
            let j = live[k] as usize;
            if sides[j] == side {
                return;
            }
            let d = (x - px).powi(2) + (z - pz).powi(2);
            match man[j] {
                Man::Rank if d < free_d || (d == free_d && j < free) => (free, free_d) = (j, d),
                Man::Flee if d < CATCH * CATCH && d < free_d => (free, free_d) = (j, d),
                Man::Duel if d < busy_d => {
                    let q = &duels[duel_of[j] as usize];
                    if q.men[2] == NONE
                        && !q.chase
                        && q.men[side as usize] != NONE
                        && q.men[1 - side as usize] == j as u32
                    {
                        (busy, busy_d) = (j, d);
                    }
                }
                _ => {}
            }
        });
        if free != usize::MAX {
            self.pair(i, free);
        } else if busy != usize::MAX {
            self.join(i, self.duel_of[busy] as usize);
        }
    }

    fn pair(&mut self, i: usize, j: usize) {
        let Some(id) = self.free_duels.pop() else { return };
        let (a, b) = if self.side[i] == 0 { (i, j) } else { (j, i) };
        let chase = self.man[j] == Man::Flee;
        // Yang mengejar mendatangi korbannya; selain itu keduanya bertemu di tengah.
        let angle = atan2(self.old_x[b] - self.old_x[a], self.old_z[b] - self.old_z[a]);
        let (mut x, mut z) = ((self.old_x[a] + self.old_x[b]) * 0.5, (self.old_z[a] + self.old_z[b]) * 0.5);
        if chase {
            let s = if j == b { -0.5 } else { 0.5 };
            x = self.old_x[j] + sin(angle) * GAP * s;
            z = self.old_z[j] + cos(angle) * GAP * s;
        }
        self.duels[id as usize] = Duel {
            men: [a as u32, b as u32, NONE],
            state: State::Approach,
            t: 0,
            x,
            z,
            angle,
            hand: 1.0,
            chase,
            gap: GAP,
        };
        for m in [a, b] {
            self.enlist(m, id);
        }
        if chase {
            self.swing[i] = 0.0;
        }
    }

    fn join(&mut self, i: usize, id: usize) {
        let d = &mut self.duels[id];
        d.men[2] = i as u32;
        // Datang dari sisi yang lebih dekat.
        let far = |d: &Duel| {
            let (px, pz) = d.place(2, self.side[i]);
            (px - self.old_x[i]).powi(2) + (pz - self.old_z[i]).powi(2)
        };
        d.hand = 1.0;
        let right = far(d);
        d.hand = -1.0;
        if right <= far(d) {
            d.hand = 1.0;
        }
        self.enlist(i, id as u32);
    }

    fn enlist(&mut self, i: usize, id: u32) {
        self.man[i] = Man::Duel;
        self.duel_of[i] = id;
        let k = self.unit[i] as usize;
        self.units[k].engaged += 1;
        let every = self.setup.sides[self.side[i] as usize].every / DT;
        self.swing[i] = self.rng.range(0.1, 1.0) * every;
    }

    /// Lepaskan satu prajurit dari duelnya. Pukulan yang hasilnya sudah pasti tetap berlaku.
    pub(crate) fn leave_duel(&mut self, i: usize) {
        let id = self.duel_of[i] as usize;
        if let Some(s) = self.duels[id].pending()
            && (s.by == i as u32 || s.on == i as u32)
        {
            self.duels[id].state = State::Strike(Strike { landed: true, ..s });
            self.land(id, s);
            if self.man[i] != Man::Duel {
                return; // gugur oleh pukulan itu
            }
        }
        self.discharge(i);
        self.settle(id);
    }

    fn discharge(&mut self, i: usize) {
        let id = self.duel_of[i] as usize;
        for m in &mut self.duels[id].men {
            if *m == i as u32 {
                *m = NONE;
            }
        }
        self.duel_of[i] = NONE;
        let k = self.unit[i] as usize;
        self.units[k].engaged = self.units[k].engaged.saturating_sub(1);
        if self.man[i] == Man::Duel {
            self.man[i] = if self.units[k].fled() { Man::Flee } else { Man::Rank };
        }
    }

    /// Rapikan duel setelah seseorang pergi: orang ketiga naik menjadi prajurit utama, atau duel dibubarkan.
    fn settle(&mut self, id: usize) {
        let d = &mut self.duels[id];
        if d.men[2] != NONE {
            let side = self.side[d.men[2] as usize] as usize;
            if d.men[side] == NONE {
                d.men[side] = d.men[2];
                d.men[2] = NONE;
                if d.men[1 - side] != NONE {
                    // Tempat berdiri orang ketiga menjadi garis duel yang baru.
                    let (a, b) = (d.men[0] as usize, d.men[1] as usize);
                    d.angle = atan2(self.old_x[b] - self.old_x[a], self.old_z[b] - self.old_z[a]);
                    d.x = (self.old_x[a] + self.old_x[b]) * 0.5;
                    d.z = (self.old_z[a] + self.old_z[b]) * 0.5;
                    if !matches!(d.state, State::Strike(_)) {
                        d.enter(State::Approach);
                    }
                }
            }
        }
        if d.men[0] == NONE || d.men[1] == NONE {
            // Pemenang menyelesaikan ayunannya dulu; yang lain bebas mencari lawan baru.
            let by = match d.state {
                State::Strike(s) if s.landed => s.by,
                _ => NONE,
            };
            for m in d.men {
                if m != NONE && m != by {
                    self.discharge(m as usize);
                }
            }
            if self.duels[id].men.iter().all(|&m| m == NONE) {
                self.duels[id] = Duel::FREE;
                self.free_duels.push(id as u32);
            }
        }
    }

    pub(crate) fn step_duels(&mut self) {
        for id in 0..self.duels.len() {
            if self.duels[id].state == State::Free {
                continue;
            }
            let ready = self.in_place(id);
            for m in self.duels[id].men {
                if m != NONE {
                    self.swing[m as usize] -= 1.0;
                }
            }
            match self.duels[id].tick(ready) {
                Cue::Wait => {}
                Cue::Choose => self.choose(id),
                Cue::Land(s) => self.land(id, s),
                Cue::Done(_) => {
                    let d = self.duels[id];
                    if d.chase || d.men[0] == NONE || d.men[1] == NONE {
                        for m in d.men {
                            if m != NONE {
                                self.discharge(m as usize);
                            }
                        }
                        self.duels[id] = Duel::FREE;
                        self.free_duels.push(id as u32);
                    }
                }
            }
        }
    }

    fn in_place(&self, id: usize) -> bool {
        let d = &self.duels[id];
        d.men[..2].iter().enumerate().all(|(w, &m)| {
            m == NONE || {
                let (px, pz) = d.place(w, w as u8);
                (px - self.x[m as usize]).powi(2) + (pz - self.z[m as usize]).powi(2) < 0.12 * 0.12
            }
        })
    }

    /// Yang paling lama menunggu giliran menyerang lebih dulu.
    fn choose(&mut self, id: usize) {
        let d = self.duels[id];
        let mut by = NONE;
        let mut least = 0.0;
        for m in d.men {
            if m == NONE {
                continue;
            }
            let i = m as usize;
            // Orang ketiga menunggu sampai berdiri di tempatnya; yang lari tidak membalas.
            if m == d.men[2] {
                let (px, pz) = d.place(2, self.side[i]);
                if (px - self.x[i]).powi(2) + (pz - self.z[i]).powi(2) > 0.09 {
                    continue;
                }
            }
            if self.swing[i] <= least && !self.units[self.unit[i] as usize].fled() {
                (by, least) = (m, self.swing[i]);
            }
        }
        if by == NONE {
            return;
        }
        let i = by as usize;
        let on = d.men[1 - self.side[i] as usize];
        self.swing[i] += self.setup.sides[self.side[i] as usize].every / DT + self.owed[i];
        self.owed[i] = 0.0;
        let s = self.roll(i, on as usize, by == d.men[2]);
        self.duels[id].enter(State::Strike(s));
    }

    /// Semua dadu satu pukulan, dilempar sebelum gerakannya dimulai.
    fn roll(&mut self, i: usize, j: usize, third: bool) -> Strike {
        let (ku, kt) = (self.unit[i] as usize, self.unit[j] as usize);
        let (us, them) = (self.setup.sides[self.side[i] as usize], self.setup.sides[self.side[j] as usize]);
        let (fu, ft) = (*self.tired(ku), *self.tired(kt));
        let charge = self.charge_bonus(ku);
        let plus = us.vs_foot;
        let run = self.units[kt].fled();
        let line = self.units[kt].from(self.x[i], self.z[i]);
        let from = if run {
            From::Rear
        } else if third && line == From::Front {
            From::Flank // sibuk dengan lawan utamanya
        } else {
            line
        };
        let t = &mut self.units[kt];
        t.blows[0] += 1.0;
        match line {
            From::Front => {}
            From::Flank => t.blows[1] += 1.0,
            From::Rear => t.blows[2] += 1.0,
        }
        let t = &self.units[kt];
        let atk = us.atk * fu.atk + self.units[ku].bonus.atk + charge + plus;
        let def = if run { 0.0 } else { (them.def * ft.def + t.bonus.def) * (1.0 - t.down * 0.5) };
        let look = flair(self.tick, i, 1);
        let mut s = Strike { by: i as u32, on: j as u32, out: Outcome::Parry, dmg: 0.0, parts: 0, landed: false };
        if self.rng.unit() as f32 >= hit_chance(atk, def, from) {
            s.out = if them.shield && look < 0.6 {
                Outcome::Block
            } else if look < 0.85 {
                Outcome::Parry
            } else {
                Outcome::Dodge
            };
            return s;
        }
        let armor = them.arm * (1.0 - self.units[kt].wear) * ft.arm;
        let base = us.dmg + plus + charge;
        s.dmg = damage(base, us.ap, armor, self.rng.unit() as f32);
        let t = &mut self.units[kt];
        t.wear = (t.wear + wear(base, t.men as f32)).min(WEAR_MAX);
        let dead = (self.rng.unit() as f32) < lethality(us.leth, armor) || s.dmg >= self.hp[j];
        s.out = if dead { Outcome::Kill } else { Outcome::Wound };
        if dead {
            s.parts = parts(
                us.cuts,
                us.spear,
                them.shield,
                [flair(self.tick, j, 2), flair(self.tick, j, 3), flair(self.tick, j, 4)],
            );
        }
        s
    }

    /// Senjata menyentuh sasaran: terapkan hasilnya dan beri tahu tampilan.
    fn land(&mut self, id: usize, s: Strike) {
        let (i, j) = (s.by as usize, s.on as usize);
        if self.man[j] == Man::Dead {
            return;
        }
        let dir = atan2(self.x[j] - self.x[i], self.z[j] - self.z[i]);
        let hp = self.setup.sides[self.side[j] as usize].hp;
        let kind = match s.out {
            Outcome::Parry => Kind::Parry,
            Outcome::Block => Kind::Block,
            Outcome::Dodge => return,
            Outcome::Wound => Kind::Wound,
            Outcome::Kill => Kind::Kill,
        };
        let high = s.parts & part::HEAD != 0;
        self.events.push(Event {
            kind,
            x: self.x[j],
            z: self.z[j],
            y: if high { 1.5 } else { 1.22 },
            dir,
            strength: if s.out.hurts() { (s.dmg / hp * 1.6).clamp(0.25, 1.0) } else { 0.5 },
            side: self.side[j],
            variant: self.variant[j],
            parts: s.parts,
            yaw: self.yaw[j],
            of: i16::from(self.side[j]),
            by: i16::from(self.side[i]),
        });
        match s.out {
            // Menangkis memberi celah: bila gilirannya sudah dekat, ia langsung membalas. Jeda berikutnya ikut
            // memanjang, jadi jumlah pukulannya tetap sesuai statistik.
            Outcome::Parry if self.swing[j] < 24.0 => {
                let early = self.swing[j].max(0.0);
                self.swing[j] -= early;
                self.owed[j] += early;
            }
            Outcome::Wound => {
                self.hp[j] -= s.dmg;
                self.blood[j] = (self.blood[j] + 0.18 + s.dmg / hp * 0.5).min(1.0);
                self.blood[i] = (self.blood[i] + 0.04).min(0.85);
            }
            Outcome::Kill => {
                self.hp[j] = 0.0;
                self.lost[j] = s.parts & !part::STUCK;
                self.blood[i] = (self.blood[i] + 0.16).min(0.85);
                let (ku, kt) = (self.unit[i] as usize, self.unit[j] as usize);
                // Terkena dari belakang jatuh ke depan; dari depan kebanyakan ke belakang.
                let behind = angle_diff(self.yaw[j], dir).abs() < 1.2;
                let front = behind || flair(self.tick, j, 5) < 0.35;
                self.discharge(j);
                self.fall(j, front);
                self.count_death(kt, ku);
                self.settle(id);
            }
            _ => {}
        }
    }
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
