//! Unit dan pasukan: penempatan menurut taktik budaya, gerak barisan, kelelahan, moral, kabur, dan himpun kembali.
//! Padanan JavaScript-nya: game/src/battle/{sim,formations,morale}.js. Satu meter di sini kira-kira 6 satuan peta 2.5D.

use super::battle::{Battle, HALF_DEPTH, HALF_WIDTH, Man, RUN, WALK};
use super::formulas::{From, charge_left, fatigue_step};
use super::morale::{Scene, target};
use super::setup::{Bonus, Doctrine, FatigueStep};
use crate::combat::duel::NONE;
use crate::combat::pose::DT;
use crate::math::{PI, angle_diff, atan2, cos, sin, turn_toward};

const SPACING_X: f32 = 1.0;
const SPACING_Z: f32 = 1.25;
const UNIT_GAP: f32 = 4.0;
/// Satuan peta 2.5D per meter.
const PX: f32 = 6.0;
const MORALE_EVERY: u32 = 5;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum UnitState {
    Ready,
    Routing,
    /// Bubar: lari dan tidak bisa dihimpun lagi.
    Shattered,
    Gone,
}

pub struct Unit {
    pub side: u8,
    /// -1 sayap kiri, 0 inti, 1 sayap kanan, dilihat dari arah hadap pasukannya.
    pub wing: i8,
    pub first: usize,
    pub start_men: usize,
    pub men: usize,
    pub files: usize,
    /// Titik tengah baris depan dan arah hadap.
    pub x: f32,
    pub z: f32,
    pub yaw: f32,
    pub speed: f32,
    pub running: bool,
    pub state: UnitState,
    pub engaged: usize,
    pub was_engaged: bool,
    /// Ada unit lawan yang cukup dekat untuk dicari prajuritnya.
    pub near: bool,
    pub foe: usize,
    /// Langkah gerak memutar Tulughma: 0 ke samping, 1 ke belakang, 2 menyerang.
    pub leg: u8,
    pub morale: f32,
    morale_to: f32,
    lost_morale: f32,
    pub shock: f32,
    recent_loss: f32,
    pub fatigue: f32,
    pub wear: f32,
    pub down: f32,
    pub charge_t: f32,
    pub charge_pow: f32,
    still_t: f32,
    break_t: f32,
    rally_t: f32,
    routs: u32,
    pub dealt: f32,
    pub taken: f32,
    pub kills: u32,
    /// Pukulan yang diterima belakangan ini: semua, dari samping, dan dari belakang.
    pub blows: [f32; 3],
    pub bonus: Bonus,
}

impl Unit {
    pub fn fled(&self) -> bool {
        matches!(self.state, UnitState::Routing | UnitState::Shattered)
    }

    fn ranks(&self) -> f32 {
        self.men.div_ceil(self.files) as f32
    }

    fn width(&self) -> f32 {
        self.files.min(self.men.max(1)) as f32 * SPACING_X
    }

    fn depth(&self) -> f32 {
        self.ranks() * SPACING_Z
    }

    /// Titik tengah seluruh barisan.
    fn centre(&self) -> (f32, f32) {
        let h = (self.depth() - SPACING_Z) * 0.5;
        (self.x - sin(self.yaw) * h, self.z - cos(self.yaw) * h)
    }

    pub fn slot(&self, slot: usize) -> (f32, f32) {
        let (file, rank) = (slot % self.files, slot / self.files);
        let (s, c) = (sin(self.yaw), cos(self.yaw));
        let side = (file as f32 - (self.files as f32 - 1.0) / 2.0) * SPACING_X;
        let back = rank as f32 * SPACING_Z;
        (self.x + c * side - s * back, self.z - s * side - c * back)
    }

    /// Arah serangan terhadap barisan ini dari titik (x, z).
    pub fn from(&self, x: f32, z: f32) -> From {
        let a = angle_diff(self.yaw, atan2(x - self.x, z - self.z)).abs();
        // Titik acuan ada di baris depan: serangan dari depan berada di sisi depannya.
        if a <= PI * 0.5 {
            return From::Front;
        }
        let (cx, cz) = self.centre();
        let a = angle_diff(self.yaw, atan2(x - cx, z - cz)).abs();
        if a < PI * 0.75 { From::Flank } else { From::Rear }
    }
}

/// Keputusan tingkat pasukan.
#[derive(Clone, Copy, Debug, Default)]
pub struct Command {
    /// Kekuatan bonus taktik 0..1; tumbuh pelan selama syaratnya terpenuhi.
    pub power: f32,
    goal: f32,
    /// Bagian kekuatan yang sudah hilang.
    loss: f32,
}

impl Battle {
    /// Susun satu pasukan menurut taktiknya, dua baris unit bila lebih dari sepuluh.
    pub(crate) fn deploy(&mut self, side: u8, units: usize) {
        let s = self.setup.sides[side as usize];
        let files = ((s.men as f32 * 2.0).sqrt().ceil() as usize).max(1); // lebar dua kali kedalaman
        let ranks = s.men.div_ceil(files);
        let per_line = units.min(10);
        let pitch_x = files as f32 * SPACING_X + UNIT_GAP;
        let pitch_z = ranks as f32 * SPACING_Z + UNIT_GAP;
        let yaw = if side == 0 { 0.0 } else { PI };
        let dir = cos(yaw);
        for k in 0..units {
            let (line, place) = (k / per_line, k % per_line);
            let in_line = per_line.min(units - line * per_line);
            let q = if in_line < 4 { 0 } else { (in_line as f32 * 0.25).round().max(1.0) as usize };
            let wing: i8 = if place < q {
                -1
            } else if place >= in_line - q {
                1
            } else {
                0
            };
            // Geseran sayap ke samping dan ke depan, dari deployDoctrine() di formations.js.
            let (out, ahead) = match s.doctrine {
                Doctrine::Supit => (50.0, 60.0),
                Doctrine::Garuda => (130.0, 10.0),
                Doctrine::Tulughma => (170.0, 30.0),
                _ => (0.0, 0.0),
            };
            let w = f32::from(wing);
            let across = (place as f32 - (in_line as f32 - 1.0) / 2.0) * pitch_x + w * out / PX;
            let deep = 28.0 + line as f32 * pitch_z - w.abs() * ahead / PX;
            let first = self.units.last().map_or(0, |u| u.first + u.start_men);
            self.units.push(Unit {
                side,
                wing,
                first,
                start_men: s.men,
                men: s.men,
                files,
                x: (across * dir).clamp(-HALF_WIDTH + 10.0, HALF_WIDTH - 10.0),
                z: -dir * deep,
                yaw,
                speed: 0.0,
                running: false,
                state: UnitState::Ready,
                engaged: 0,
                was_engaged: false,
                near: false,
                foe: usize::MAX,
                leg: if s.doctrine == Doctrine::Tulughma && wing != 0 { 0 } else { 2 },
                morale: s.mor + 6.0,
                morale_to: s.mor + 6.0,
                lost_morale: 0.0,
                shock: 0.0,
                recent_loss: 0.0,
                fatigue: 0.0,
                wear: 0.0,
                down: 0.0,
                charge_t: 99.0,
                charge_pow: 0.0,
                still_t: 0.0,
                break_t: 0.0,
                rally_t: 0.0,
                routs: 0,
                dealt: 0.0,
                taken: 0.0,
                kills: 0,
                blows: [0.0; 3],
                bonus: Bonus::default(),
            });
        }
    }

    pub(crate) fn tired(&self, k: usize) -> &FatigueStep {
        &self.setup.fatigue[fatigue_step(self.units[k].fatigue, &self.setup.fatigue)]
    }

    /// Bonus terjangan yang masih tersisa untuk unit ini.
    pub(crate) fn charge_bonus(&self, k: usize) -> f32 {
        let u = &self.units[k];
        (self.setup.sides[u.side as usize].chg + u.bonus.chg) * u.charge_pow * charge_left(u.charge_t)
    }

    pub(crate) fn step_units(&mut self) {
        if self.tick.is_multiple_of(30) {
            for side in 0..2 {
                self.judge_doctrine(side);
            }
        }
        for c in &mut self.command {
            c.power = (c.power + (c.goal - c.power).clamp(-0.2 * DT, 0.2 * DT)).clamp(0.0, 1.0);
        }
        for k in 0..self.units.len() {
            match self.units[k].state {
                UnitState::Ready => self.march(k),
                UnitState::Routing | UnitState::Shattered => self.flee(k),
                UnitState::Gone => {}
            }
            let s = self.setup.sides[self.units[k].side as usize];
            let p = self.command[self.units[k].side as usize].power;
            let u = &mut self.units[k];
            let b = if u.wing != 0 { s.wings } else { s.centre };
            u.bonus = Bonus { atk: b.atk * p, def: b.def * p, chg: b.chg * p, mor: b.mor * p };
            u.down = (u.down - DT / 3.5).max(0.0);
            u.charge_t += DT;
        }
    }

    /// Syarat taktik, dinilai dari tempat unit yang sebenarnya (padanan NEEDS di formations.js).
    fn judge_doctrine(&mut self, side: usize) {
        let mine = || self.units.iter().filter(|u| u.side as usize == side && u.state == UnitState::Ready);
        let foes = || self.units.iter().filter(|u| u.side as usize != side && u.state == UnitState::Ready);
        if mine().next().is_none() || foes().next().is_none() {
            return;
        }
        let mid = |it: &mut dyn Iterator<Item = &Unit>| {
            let (mut x, mut z, mut m) = (0.0, 0.0, 0.0);
            for u in it {
                let w = u.men as f32;
                x += u.x * w;
                z += u.z * w;
                m += w;
            }
            (x / m, z / m)
        };
        let (mx, mz) = mid(&mut mine());
        let (ex, ez) = mid(&mut foes());
        let len = ((ex - mx).powi(2) + (ez - mz).powi(2)).sqrt().max(1e-3);
        let (fx, fz) = ((ex - mx) / len, (ez - mz) / len);
        let ahead = |u: &Unit| (u.x - mx) * fx + (u.z - mz) * fz;
        let across = |u: &Unit| -(u.x - mx) * fz + (u.z - mz) * fx;
        let span = mine().map(|u| across(u).abs() + u.width() * 0.5).fold(0.1f32, f32::max);
        let wing = |u: &Unit| if across(u).abs() > span * 0.42 { across(u).signum() } else { 0.0 };
        let mean = |f: &dyn Fn(&Unit) -> bool| {
            let (mut t, mut n) = (0.0, 0);
            for u in mine().filter(|u| f(u)) {
                t += ahead(u);
                n += 1;
            }
            t / n.max(1) as f32
        };
        let centre = mine().filter(|u| wing(u) == 0.0).count();
        let all = mine().count();
        let wings = [1.0, -1.0].iter().all(|&s| mine().any(|u| wing(u) == s));
        let share = |list: &[bool]| list.iter().filter(|&&b| b).count() as f32 / list.len() as f32;
        let met = match self.setup.sides[side].doctrine {
            Doctrine::Supit => {
                let c = mean(&|u| wing(u) == 0.0);
                let front =
                    |s: f32| mine().filter(|u| wing(u) == s).map(ahead).fold(f32::MIN, f32::max) > c + 12.0 / PX;
                share(&[wings, wings && front(1.0) && front(-1.0), centre >= 2])
            }
            Doctrine::Garuda => {
                let men = |f: &dyn Fn(&Unit) -> bool| mine().filter(|u| f(u)).map(|u| u.men).sum::<usize>();
                // Syarat panglima belum bisa dipenuhi: panglima baru masuk medan 3D di Slice 5.
                share(&[span > 380.0 / PX && wings, men(&|u| wing(u) == 0.0) * 3 >= men(&|_| true), false])
            }
            Doctrine::Samurai => {
                let m = mean(&|_| true);
                let close = mine().filter(|u| (ahead(u) - m).abs() < 90.0 / PX).count();
                let attack = mine().filter(|u| u.engaged > 0 || u.speed > WALK * 0.5).count();
                share(&[self.setup.sides[side].spear, close * 10 >= all * 7, all >= 2 && attack * 2 >= all])
            }
            // Pasukan berkuda dan penembak belum punya model 3D, jadi syaratnya belum bisa dipenuhi.
            Doctrine::Tulughma => share(&[false, span > 380.0 / PX && wings, false]),
            _ => 0.0,
        };
        self.command[side].goal = if met >= 1.0 {
            1.0
        } else if met >= 0.6 {
            0.35
        } else {
            0.0
        };
    }

    fn march(&mut self, k: usize) {
        let staggered = (self.tick + k as u32).is_multiple_of(5);
        if staggered || self.units[k].foe == usize::MAX {
            self.look_around(k);
        }
        let (tired, side) = (*self.tired(k), self.setup.sides[self.units[k].side as usize]);
        let foe = self.units[k].foe;
        let engaged = self.units[k].engaged as f32;
        let (mut want, mut speed, mut run) = (self.units[k].yaw, 0.0, false);
        if foe != usize::MAX {
            let e = &self.units[foe];
            let (ex, ez) = e.centre();
            let (e_wide, e_deep, e_x, e_z, e_yaw) = (e.width(), e.depth(), e.x, e.z, e.yaw);
            let edge = self.units.iter().filter(|o| o.side == e.side && o.state == UnitState::Ready);
            let (lo, hi) =
                edge.fold((f32::MAX, f32::MIN), |(a, b), o| (a.min(o.x - e_wide * 0.5), b.max(o.x + e_wide * 0.5)));
            let u = &mut self.units[k];
            let (ux, uz) = (u.x, u.z);
            let forward = |a: f32, x: f32, z: f32| (x - ux) * sin(a) + (z - uz) * cos(a);
            // Sayap Tulughma: ke samping barisan lawan, lalu ke belakangnya, baru menyerang.
            let east = f32::from(u.wing) * cos(if u.side == 0 { 0.0 } else { PI }) > 0.0;
            let beside = if east { hi + 16.0 } else { lo - 16.0 };
            let home = if u.side == 0 { 1.0 } else { -1.0 };
            let way = match u.leg {
                0 => Some((beside, e_z)),
                1 => Some((beside * 0.7 + ex * 0.3, e_z + home * (e_deep + 12.0))),
                _ => None,
            };
            if let Some((wx, wz)) = way.filter(|_| u.engaged == 0) {
                if (wx - ux).powi(2) + (wz - uz).powi(2) < 25.0 {
                    u.leg += 1;
                }
                want = atan2(wx - ux, wz - uz);
                (speed, run) = (RUN * 0.8, true);
            } else {
                let far = ((ex - ux).powi(2) + (ez - uz).powi(2)).sqrt();
                // Berhadapan berarti juga segaris: dua barisan yang berselisih ke samping harus saling memutar dulu.
                let aside = (e_x - ux) * cos(u.yaw) - (e_z - uz) * sin(u.yaw);
                let facing = angle_diff(e_yaw + PI, u.yaw).abs() < 0.7 && aside.abs() < (u.width() + e_wide) * 0.42;
                // Barisan yang sudah berhadapan tidak ikut memutar mengejar titik tengah lawan.
                want = if facing && far < 22.0 { e_yaw + PI } else { atan2(ex - ux, ez - uz) };
                let gap =
                    if facing { forward(u.yaw, e_x, e_z) } else { forward(u.yaw, ex, ez) - e_deep.min(e_wide) * 0.5 };
                let storm = if side.doctrine == Doctrine::Samurai { 30.0 } else { 16.0 };
                if gap > 1.6 && engaged < u.files as f32 * 0.7 {
                    run = gap < storm && u.engaged == 0 && gap > 2.5;
                    // Inti Supit Urang maju pelan, supaya kedua sayap tetap di depan.
                    let hold = if side.doctrine == Doctrine::Supit && u.wing == 0 && gap > storm { 0.72 } else { 1.0 };
                    speed = if run { RUN * 0.9 } else { WALK * hold * if u.engaged > 0 { 0.45 } else { 1.0 } };
                }
            }
        }
        if speed > 0.0 && self.blocked(k) {
            (speed, run) = (0.0, false);
        }
        speed *= tired.spd;
        let load = 0.8 + side.arm / 125.0;
        let t = self.setup.tire;
        let u = &mut self.units[k];
        u.speed += (speed - u.speed).clamp(-4.0 * DT, 2.5 * DT);
        u.running = run;
        u.still_t = if u.speed > 0.3 { 0.0 } else { u.still_t + DT };
        let off = angle_diff(u.yaw, want);
        if off.abs() > 2.15 {
            self.about_face(k);
        } else {
            // Barisan memutar secepat prajurit terluarnya.
            let rate = 2.6 / (self.units[k].width() * 0.5).max(1.0);
            let u = &mut self.units[k];
            u.yaw = turn_toward(u.yaw, want, rate * DT);
        }
        let u = &mut self.units[k];
        let tire = if engaged > 0.0 {
            t.fight * load
        } else if u.running {
            t.run * load
        } else if u.speed > 0.3 {
            t.walk
        } else {
            t.rest
        };
        u.fatigue = (u.fatigue + tire * DT).clamp(0.0, 1.0);
        u.x = (u.x + sin(u.yaw) * u.speed * DT).clamp(-HALF_WIDTH, HALF_WIDTH);
        u.z = (u.z + cos(u.yaw) * u.speed * DT).clamp(-HALF_DEPTH, HALF_DEPTH);
        if u.engaged > 0 && !u.was_engaged && foe != usize::MAX {
            self.charge(k, foe);
        }
        let u = &mut self.units[k];
        u.was_engaged = u.engaged > 0;
    }

    /// Pilih lawan terdekat dan catat apakah sudah cukup dekat untuk duel.
    fn look_around(&mut self, k: usize) {
        let (cx, cz) = self.units[k].centre();
        let (mut foe, mut best, mut near) = (usize::MAX, f32::MAX, false);
        for (j, e) in self.units.iter().enumerate() {
            if e.side == self.units[k].side || e.state == UnitState::Gone {
                continue;
            }
            let (ex, ez) = e.centre();
            let d = ((ex - cx).powi(2) + (ez - cz).powi(2)).sqrt();
            near |= d < (self.units[k].width() + e.width()) * 0.5 + 10.0;
            // Tetap pada lawan yang sama kecuali ada yang jauh lebih dekat.
            let d = if j == self.units[k].foe { d * 0.8 } else { d };
            if e.state == UnitState::Ready && d < best {
                (foe, best) = (j, d);
            }
        }
        let u = &mut self.units[k];
        u.foe = foe;
        u.near = near;
    }

    /// Kawan yang siap tempur berdiri tepat di depan.
    fn blocked(&self, k: usize) -> bool {
        let u = &self.units[k];
        let (s, c) = (sin(u.yaw), cos(u.yaw));
        self.units.iter().enumerate().any(|(j, o)| {
            if j == k || o.side != u.side || o.state != UnitState::Ready {
                return false;
            }
            let (ox, oz) = o.centre();
            let (dx, dz) = (ox - u.x, oz - u.z);
            let (ahead, side) = (dx * s + dz * c, dx * c - dz * s);
            let aligned = cos(angle_diff(u.yaw, o.yaw)).abs();
            let deep = o.depth() * aligned + o.width() * (1.0 - aligned);
            ahead > 0.0 && ahead < deep * 0.5 + 2.5 && side.abs() < (u.width() + o.width()) * 0.35
        })
    }

    /// Balik kanan di tempat: baris belakang menjadi baris depan.
    fn about_face(&mut self, k: usize) {
        let u = &mut self.units[k];
        let back = u.depth() - SPACING_Z;
        u.x -= sin(u.yaw) * back;
        u.z -= cos(u.yaw) * back;
        u.yaw = angle_diff(0.0, u.yaw + PI);
        let (first, men) = (u.first, u.men);
        self.slot_map[first..first + men].reverse();
        for slot in 0..men {
            let i = self.slot_map[first + slot];
            if i != NONE {
                self.slot[i as usize] = slot as u32;
            }
        }
    }

    /// Benturan pertama: guncangan moral dan sebagian barisan depan lawan terjatuh.
    fn charge(&mut self, k: usize, foe: usize) {
        let (us, them) =
            (self.setup.sides[self.units[k].side as usize], self.setup.sides[self.units[foe].side as usize]);
        let chg = us.chg + self.units[k].bonus.chg;
        if chg < 10.0 || self.units[k].speed < WALK * 0.6 {
            return;
        }
        let from = self.units[foe].from(self.units[k].x, self.units[k].z);
        let pow = self.tired(k).chg;
        // Tombak yang sudah berdiri siap meredam terjangan dari depan.
        let t = &self.units[foe];
        let braced = them.spear && t.still_t >= 2.5 && from == From::Front;
        let brace = if braced { (0.7 + t.ranks() * 0.075).clamp(0.75, 1.15) } else { 0.0 };
        let hit = pow * (1.0 - brace * 0.8).max(0.0);
        let speed = (self.units[k].speed / RUN).min(1.0);
        let p = super::formulas::knockdown(us.mass, speed, them.mass, t.ranks()) / (1.0 + brace * 3.0);
        let files = self.units[k].files.min(self.units[k].men) as f32;
        let u = &mut self.units[k];
        u.charge_t = 0.0;
        u.charge_pow = if braced { pow * 0.4 } else { pow };
        let t = &mut self.units[foe];
        t.down = (t.down + files * p / (t.files as f32 * 1.5).max(6.0)).min(0.8);
        t.shock += chg / 5.0
            * hit
            * match from {
                From::Front => 1.0,
                From::Flank => 1.3,
                From::Rear => 1.8,
            };
    }

    fn flee(&mut self, k: usize) {
        let (cx, cz) = (self.units[k].x, self.units[k].z);
        let side = self.units[k].side;
        let (mut ex, mut ez, mut n) = (0.0, 0.0, 0.0);
        for e in &self.units {
            if e.side != side
                && e.state == UnitState::Ready
                && (e.x - cx).powi(2) + (e.z - cz).powi(2) < (400.0 / PX).powi(2)
            {
                ex += e.x;
                ez += e.z;
                n += 1.0;
            }
        }
        let home = if side == 0 { -1.0 } else { 1.0 };
        let (dx, dz) = if n > 0.0 { (cx - ex / n, cz - ez / n) } else { (0.0, home) };
        let len = (dx * dx + dz * dz).sqrt().max(1e-3);
        let want = atan2(dx / len, dz / len + home * 0.8);
        let load = 0.8 + self.setup.sides[side as usize].arm / 125.0;
        let run = self.setup.tire.run;
        let u = &mut self.units[k];
        u.speed = RUN * 0.95;
        u.running = true;
        u.fatigue = (u.fatigue + run * load * DT).min(1.0);
        u.yaw = turn_toward(u.yaw, want, 3.0 * DT);
        // Yang tercepat keluar dulu; unit hilang setelah prajurit terakhirnya pergi.
        u.x = (u.x + sin(u.yaw) * u.speed * DT).clamp(-HALF_WIDTH, HALF_WIDTH);
        u.z = (u.z + cos(u.yaw) * u.speed * DT).clamp(-HALF_DEPTH, HALF_DEPTH);
    }

    pub(crate) fn step_morale(&mut self) {
        if self.tick % 20 == 1 {
            for side in 0..2 {
                let (mut all, mut now) = (0, 0);
                for u in self.units.iter().filter(|u| u.side == side) {
                    all += u.start_men;
                    now += if u.state == UnitState::Ready { u.men } else { 0 };
                }
                self.command[side as usize].loss = 1.0 - now as f32 / all.max(1) as f32;
            }
        }
        let rules = self.setup.morale;
        for k in 0..self.units.len() {
            if self.units[k].state == UnitState::Gone {
                continue;
            }
            if (self.tick + k as u32).is_multiple_of(MORALE_EVERY) {
                self.units[k].morale_to = target(&self.scene(k));
            }
            let u = &mut self.units[k];
            let fade = 1.0 - 0.1 * DT;
            for v in [&mut u.recent_loss, &mut u.dealt, &mut u.taken].into_iter().chain(&mut u.blows) {
                *v *= fade;
            }
            u.shock = (u.shock - 3.0 * DT).max(0.0);
            u.morale += (u.morale_to - u.morale) * (DT / rules.roll_secs).min(1.0);
            match u.state {
                UnitState::Ready => {
                    u.break_t = if u.morale < 0.0 {
                        u.break_t + DT
                    } else if u.morale > 5.0 {
                        0.0
                    } else {
                        u.break_t
                    };
                    let few = (u.men as f32) < u.start_men as f32 * 0.12;
                    if u.break_t > rules.break_secs || u.morale < rules.crash || few {
                        self.rout(k);
                    }
                }
                UnitState::Routing => self.rally(k),
                _ => {}
            }
        }
    }

    fn scene(&self, k: usize) -> Scene {
        let u = &self.units[k];
        let (s, c) = (sin(u.yaw), cos(u.yaw));
        let (mut left, mut right, mut friend_routs, mut enemy_routs) = (false, false, 0, 0);
        for (j, o) in self.units.iter().enumerate() {
            let (dx, dz) = (o.x - u.x, o.z - u.z);
            let d2 = dx * dx + dz * dz;
            if j == k || o.state == UnitState::Gone || d2 > 67_600.0 / (PX * PX) {
                continue;
            }
            if o.side != u.side {
                enemy_routs += u32::from(o.fled());
            } else if o.fled() {
                friend_routs += 1;
            } else if d2 < ((u.width() + o.width()) * 0.5 + 60.0 / PX).powi(2) {
                let l = dx * c - dz * s;
                right |= l > u.width() * 0.3;
                left |= l < -u.width() * 0.3;
            }
        }
        // Satu dua orang yang menyelinap ke samping belum mengguncang seluruh unit.
        let share = |n: f32| u.blows[0] > 1.0 && n > u.blows[0] * 0.3;
        Scene {
            base: self.setup.sides[u.side as usize].mor - u.lost_morale,
            doctrine: u.bonus.mor,
            secure: left && right,
            enemy_routs,
            friend_routs,
            men: u.men as f32,
            start_men: u.start_men as f32,
            recent_loss: u.recent_loss,
            shock: u.shock,
            tired: self.tired(k).mor,
            engaged: u.engaged > 0 && u.state == UnitState::Ready,
            dealt: u.dealt,
            taken: u.taken,
            flanked: share(u.blows[1] + u.blows[2]),
            rear: share(u.blows[2]),
            army_loss: self.command[u.side as usize].loss,
        }
    }

    fn rout(&mut self, k: usize) {
        let rules = self.setup.morale;
        let u = &mut self.units[k];
        let gone = u.routs >= rules.max_routs || (u.men as f32) < u.start_men as f32 * 0.2;
        u.state = if gone { UnitState::Shattered } else { UnitState::Routing };
        (u.break_t, u.rally_t, u.was_engaged) = (0.0, 0.0, false);
        u.yaw = angle_diff(0.0, u.yaw + PI);
        let (first, men) = (u.first, u.start_men);
        // Semua duel unit ini dilepas dalam satu langkah.
        for i in first..first + men {
            if self.man[i] == Man::Duel {
                self.leave_duel(i);
            }
            if self.man[i] == Man::Rank {
                self.man[i] = Man::Flee;
            }
        }
    }

    fn rally(&mut self, k: usize) {
        let rules = self.setup.morale;
        if self.units[k].morale < rules.shatter {
            self.units[k].state = UnitState::Shattered;
            return;
        }
        let (x, z, side) = (self.units[k].x, self.units[k].z, self.units[k].side);
        let close = self.units.iter().any(|e| {
            e.side != side
                && e.state == UnitState::Ready
                && (e.x - x).powi(2) + (e.z - z).powi(2) < (180.0 / PX).powi(2)
        });
        let u = &mut self.units[k];
        u.rally_t = if close { 0.0 } else { u.rally_t + DT };
        if u.rally_t <= 7.0 || u.morale_to + 18.0 <= 0.0 || (u.men as f32) < u.start_men as f32 * 0.2 {
            return;
        }
        u.state = UnitState::Ready;
        u.routs += 1;
        u.lost_morale += rules.rally_loss;
        (u.shock, u.recent_loss, u.break_t, u.rally_t, u.speed) = (0.0, 0.0, 0.0, 0.0, 0.0);
        u.morale = u.morale_to.max(rules.waver);
        u.yaw = if side == 0 { 0.0 } else { PI };
        u.running = false;
        u.foe = usize::MAX;
        let (first, men) = (u.first, u.start_men);
        // Berkumpul di tempat prajuritnya sekarang berada.
        let (mut mx, mut mz, mut n) = (0.0, 0.0, 0.0);
        for i in first..first + men {
            if self.man[i] == Man::Flee {
                self.man[i] = Man::Rank;
                mx += self.x[i];
                mz += self.z[i];
                n += 1.0;
            }
        }
        if n > 0.0 {
            (self.units[k].x, self.units[k].z) = (mx / n, mz / n);
        }
    }

    /// Kosongkan tempat prajurit yang gugur atau pergi; yang di belakangnya maju satu baris.
    pub(crate) fn vacate(&mut self, i: usize) {
        let k = self.unit[i] as usize;
        let u = &mut self.units[k];
        u.men -= 1;
        if u.men == 0 {
            u.state = UnitState::Gone;
        }
        let (first, start, files) = (u.first, u.start_men, u.files);
        let mut hole = self.slot[i] as usize;
        self.slot_map[first + hole] = NONE;
        while hole + files < start {
            let back = self.slot_map[first + hole + files];
            if back == NONE {
                break;
            }
            self.slot_map[first + hole] = back;
            self.slot[back as usize] = hole as u32;
            self.slot_map[first + hole + files] = NONE;
            hole += files;
        }
    }

    /// Kematian di unit `k` oleh unit `by`, untuk moral dan statistik.
    pub(crate) fn count_death(&mut self, k: usize, by: usize) {
        let u = &mut self.units[k];
        u.recent_loss += 1.0 / u.start_men as f32;
        u.taken += 1.0;
        self.units[by].dealt += 1.0;
        self.units[by].kills += 1;
    }
}
