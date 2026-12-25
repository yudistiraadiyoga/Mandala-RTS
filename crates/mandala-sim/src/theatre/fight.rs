//! Duel di panggung: memasangkan yang berhadapan, memilih gerakan, dan menyelesaikan kematian yang diputuskan aturan.

use super::{Act, Body, Theatre, Troop, cause, off_axis, set};
use crate::combat::duel::{CONTACT, Cue, Duel, NONE, Outcome, State, Strike};
use crate::combat::events::{Kind, part};
use crate::combat::pose::parts;
use crate::combat::pose::{Clip, Face};
use crate::math::{PI, atan2, cos, sin};

const SEEK: f32 = 4.4;
const JOIN: f32 = 3.4;
/// Langkah paling lama menunggu gerakan yang pas sebelum seseorang gugur begitu saja.
const PATIENCE: u16 = 50;

/// Klip bertahan yang dimiliki himpunan gerak ini. `None` = ia tetap bersiaga.
fn answer(s: u8, out: Outcome) -> Option<Clip> {
    match out {
        Outcome::Parry if s < set::BOW => Some(Clip::Parry),
        Outcome::Block if s <= set::BOW || (set::BLOWPIPE..=set::CREW).contains(&s) => Some(Clip::Block),
        Outcome::Dodge => Some(Clip::Dodge),
        Outcome::Wound => Some(Clip::Hurt),
        _ => None,
    }
}

impl Theatre {
    // ---------- memasangkan ----------
    pub(super) fn match_foes(&mut self) {
        let first = (self.tick & 1) as u8;
        for side in [first, 1 - first] {
            for n in 0..self.live.len() {
                let i = self.live[n] as usize;
                let b = &self.bodies[i];
                if b.act != Act::Rank || b.doom > 0 || b.fate > 0 || !(i as u32 + self.tick / 2).is_multiple_of(3) {
                    continue;
                }
                let t = self.troops[b.unit as usize];
                if t.side != side || !t.fights() {
                    continue;
                }
                if t.beast() {
                    self.beast_swing(i);
                } else if self.troops[t.foe as usize].beast() {
                    self.harass(i, &t);
                } else if self.tense(self.bodies[i].x, self.bodies[i].z, side) {
                    self.find_foe(i, &t);
                }
            }
        }
    }

    fn find_foe(&mut self, i: usize, t: &Troop) {
        let b = self.bodies[i];
        let seek = SEEK + if t.mounted() { 1.5 } else { 0.0 };
        let (mut free, mut free_d) = (usize::MAX, seek * seek);
        let (mut busy, mut busy_d) = (usize::MAX, JOIN * JOIN);
        self.grid.near(b.x, b.z, seek, |k, x, z| {
            let j = self.live[k] as usize;
            let e = &self.bodies[j];
            let u = &self.troops[e.unit as usize];
            if u.side == t.side || u.beast() || (e.unit as i32 != t.foe && u.foe != i32::from(b.unit)) {
                return;
            }
            let d = (x - b.x).powi(2) + (z - b.z).powi(2);
            match e.act {
                Act::Rank if e.fate == 0 && (d < free_d || (d == free_d && j < free)) => (free, free_d) = (j, d),
                Act::Duel if d < busy_d => {
                    let q = &self.duels[e.duel as usize];
                    if q.men[2] == NONE && q.men[t.side as usize] != NONE && q.men[1 - t.side as usize] == j as u32 {
                        (busy, busy_d) = (j, d);
                    }
                }
                _ => {}
            }
        });
        if free != usize::MAX {
            self.pair(i, free);
        } else if busy != usize::MAX && !t.mounted() {
            self.join(i, busy);
        }
    }

    fn pair(&mut self, i: usize, j: usize) {
        let Some(id) = self.free_duels.pop() else { return };
        let (a, b) = if self.unit(i).side == 0 { (i, j) } else { (j, i) };
        let (p, q) = (&self.bodies[a], &self.bodies[b]);
        self.duels[id as usize] = Duel {
            men: [a as u32, b as u32, NONE],
            state: State::Approach,
            x: (p.x + q.x) * 0.5,
            z: (p.z + q.z) * 0.5,
            angle: atan2(q.x - p.x, q.z - p.z),
            gap: self.unit(a).reach().max(self.unit(b).reach()),
            ..Duel::FREE
        };
        self.enlist(a, id);
        self.enlist(b, id);
    }

    fn join(&mut self, i: usize, busy: usize) {
        let id = self.bodies[busy].duel as usize;
        let side = self.unit(i).side;
        let (x, z) = (self.bodies[i].x, self.bodies[i].z);
        let d = &mut self.duels[id];
        d.men[2] = i as u32;
        // Datang dari sisi yang lebih dekat.
        let far = |d: &Duel| {
            let (px, pz) = d.place(2, side);
            (px - x).powi(2) + (pz - z).powi(2)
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
        let wait = self.rng.range(4.0, 40.0);
        let b = &mut self.bodies[i];
        (b.act, b.duel, b.swing, b.solo_len) = (Act::Duel, id, wait, 0);
    }

    fn discharge(&mut self, i: usize) {
        let id = self.bodies[i].duel as usize;
        for m in &mut self.duels[id].men {
            if *m == i as u32 {
                *m = NONE;
            }
        }
        let ready = self.unit(i).state == 0;
        let b = &mut self.bodies[i];
        b.duel = NONE;
        if b.act == Act::Duel {
            b.act = if ready { Act::Rank } else { Act::Flee };
        }
    }

    /// Keluarkan satu tubuh dari duelnya, lalu rapikan duel itu.
    pub(super) fn release(&mut self, i: usize) {
        if self.bodies[i].act != Act::Duel {
            return;
        }
        let id = self.bodies[i].duel as usize;
        self.discharge(i);
        self.settle(id);
    }

    fn settle(&mut self, id: usize) {
        let d = self.duels[id];
        if d.men[2] != NONE {
            let side = self.unit(d.men[2] as usize).side as usize;
            if d.men[side] == NONE {
                let mut d = d;
                d.men[side] = d.men[2];
                d.men[2] = NONE;
                if d.men[1 - side] != NONE {
                    // Tempat berdiri orang ketiga menjadi garis duel yang baru.
                    let (p, q) = (&self.bodies[d.men[0] as usize], &self.bodies[d.men[1] as usize]);
                    d.angle = atan2(q.x - p.x, q.z - p.z);
                    (d.x, d.z) = ((p.x + q.x) * 0.5, (p.z + q.z) * 0.5);
                    if !matches!(d.state, State::Strike(_)) {
                        d.enter(State::Approach);
                    }
                }
                self.duels[id] = d;
            }
        }
        let d = self.duels[id];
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
            self.close(id);
        }
    }

    fn close(&mut self, id: usize) {
        if self.duels[id].state != State::Free && self.duels[id].men.iter().all(|&m| m == NONE) {
            self.duels[id] = Duel::FREE;
            self.free_duels.push(id as u32);
        }
    }

    // ---------- jalannya duel ----------
    pub(super) fn step_duels(&mut self) {
        for id in 0..self.duels.len() {
            if self.duels[id].state == State::Free {
                continue;
            }
            let d = self.duels[id];
            let ready = d.men[..2].iter().enumerate().all(|(w, &m)| {
                m == NONE || {
                    let ((px, pz), b) = (d.place(w, w as u8), &self.bodies[m as usize]);
                    (px - b.x).powi(2) + (pz - b.z).powi(2) < 0.18 * 0.18
                }
            });
            for m in d.men {
                if m != NONE {
                    self.bodies[m as usize].swing -= 1.0;
                }
            }
            match self.duels[id].tick(ready) {
                Cue::Wait => {}
                Cue::Choose => self.choose(id),
                Cue::Land(s) => self.land(s),
                Cue::Done(_) => {
                    let d = self.duels[id];
                    if d.men[0] == NONE || d.men[1] == NONE {
                        for m in d.men {
                            if m != NONE {
                                self.discharge(m as usize);
                            }
                        }
                        self.close(id);
                    }
                }
            }
        }
    }

    fn choose(&mut self, id: usize) {
        let d = self.duels[id];
        if d.men[0] == NONE || d.men[1] == NONE {
            return self.settle(id);
        }
        let [a, b] = [d.men[0] as usize, d.men[1] as usize];
        let doomed = |i: usize| self.bodies[i].doom > 0;
        // Yang sudah pasti gugur menerima pukulan terakhirnya sekarang.
        let (by, on, out) = if doomed(b) && !doomed(a) {
            (a, b, Outcome::Kill)
        } else if doomed(a) {
            (b, a, Outcome::Kill)
        } else {
            let mut by = NONE;
            let mut least = 0.0;
            for m in d.men {
                if m != NONE && self.bodies[m as usize].swing <= least {
                    (by, least) = (m, self.bodies[m as usize].swing);
                }
            }
            if by == NONE {
                return;
            }
            let by = by as usize;
            let on = if self.unit(by).side == 0 { b } else { a };
            let u = self.unit(on);
            let look = self.chance(by, 1);
            let out = if look < 0.12 {
                Outcome::Wound
            } else if look < 0.24 {
                Outcome::Dodge
            } else if u.shield && look < 0.72 {
                Outcome::Block
            } else {
                Outcome::Parry
            };
            (by, on, out)
        };
        let wait = self.rng.range(26.0, 64.0);
        self.bodies[by].swing = wait;
        let t = self.unit(by);
        let lost = if out == Outcome::Kill {
            let dice = [self.chance(on, 2), self.chance(on, 3), self.chance(on, 4)];
            parts(t.blade == 1, t.blade == 2 && !t.mounted(), self.unit(on).shield, dice)
        } else {
            0
        };
        let s = Strike { by: by as u32, on: on as u32, out, dmg: 0.0, parts: lost, landed: false };
        self.duels[id].enter(State::Strike(s));
    }

    fn land(&mut self, s: Strike) {
        let (i, j) = (s.by as usize, s.on as usize);
        let (a, b) = (self.bodies[i], self.bodies[j]);
        if b.act != Act::Duel || a.act != Act::Duel {
            return;
        }
        let dir = atan2(b.x - a.x, b.z - a.z);
        let up = if self.unit(j).mounted() { 1.65 } else { 1.22 };
        let by = self.unit(i).kind as i16;
        let kind = match s.out {
            Outcome::Parry => Kind::Parry,
            Outcome::Block => Kind::Block,
            Outcome::Dodge => return,
            Outcome::Wound => {
                self.bodies[j].blood = (b.blood + 0.2).min(0.85);
                Kind::Wound
            }
            Outcome::Kill => {
                self.bodies[i].blood = (a.blood + 0.16).min(0.85);
                return self.fall(j, dir, by, s.parts, 1.0);
            }
        };
        self.tell(kind, j, [b.x, b.y + up, b.z], dir, 0.4, 0, by);
    }

    /// Yang berjangkauan pendek melangkah masuk saat memukul.
    pub(super) fn lunge(&self, d: &Duel, i: usize, reach: f32) -> f32 {
        let State::Strike(s) = d.state else { return 0.0 };
        if s.by != i as u32 || d.gap <= reach {
            return 0.0;
        }
        let now = f32::from(d.t) / f32::from(s.out.beat().0);
        let k = if now < CONTACT { now / CONTACT } else { 1.0 - (now - CONTACT) / (1.0 - CONTACT) };
        (d.gap - reach) * (k * 1.6).min(1.0)
    }

    /// Klip pasangan yang sedang berduel. False = pakai gerak biasa.
    pub(super) fn duel_pose(&mut self, i: usize, t: &Troop, calm: Face) -> bool {
        let Some(State::Strike(s)) = self.duel_state(i) else { return false };
        let len = f32::from(s.out.beat().0);
        let now = f32::from(self.duels[self.bodies[i].duel as usize].t) / len;
        // Pasukan jarak jauh memukul dengan klip `Finish`; `Attack` mereka adalah menembak.
        let ranged = (set::BOW..=set::JAVELIN).contains(&t.set) || t.set == set::HORSE_BOW;
        let (clip, face) = if s.by == i as u32 {
            (if s.out == Outcome::Kill || ranged { Clip::Finish } else { Clip::Attack }, Face::Shout)
        } else if s.on == i as u32 {
            match answer(t.set, s.out) {
                Some(c) => (c, if c == Clip::Hurt && now >= CONTACT { Face::Pain } else { calm }),
                None => return false,
            }
        } else {
            return false;
        };
        let stopped = s.by == i as u32 && matches!(s.out, Outcome::Parry | Outcome::Block);
        // Senjata yang tertahan memantul kembali, tidak menembus perisai atau gagang.
        let top = if s.out == Outcome::Block { CONTACT - 0.06 } else { CONTACT };
        let (phase, rate) = if !stopped {
            (now, 1.0 / len)
        } else if now <= CONTACT {
            (now * top / CONTACT, top / CONTACT / len)
        } else {
            (top * (1.0 - now) / (1.0 - CONTACT), -top / (1.0 - CONTACT) / len)
        };
        self.bodies[i].set_pose(clip, face, phase, rate);
        true
    }

    // ---------- gajah ----------
    fn nearest(&self, unit: usize, x: f32, z: f32, max: f32, ok: impl Fn(&Body) -> bool) -> Option<usize> {
        let t = &self.troops[unit];
        let mut best = (usize::MAX, max * max);
        for (i, b) in self.bodies.iter().enumerate().skip(t.first).take(t.men) {
            let d = (b.x - x).powi(2) + (b.z - z).powi(2);
            if b.act < Act::Fly && d < best.1 && ok(b) {
                best = (i, d);
            }
        }
        (best.0 != usize::MAX).then_some(best.0)
    }

    /// Gajah menghadap lawan terdekatnya, bukan arah barisan.
    pub(super) fn beast_look(&self, i: usize, look: f32) -> f32 {
        let b = &self.bodies[i];
        match self.nearest(self.unit(i).foe as usize, b.x, b.z, 7.0, |_| true) {
            Some(j) => atan2(self.bodies[j].x - b.x, self.bodies[j].z - b.z),
            None => look,
        }
    }

    fn beast_swing(&mut self, i: usize) {
        let b = self.bodies[i];
        let foe = self.unit(i).foe as usize;
        if b.solo_len == 0
            && self.chance(i, 6) < 0.09
            && self.nearest(foe, b.x, b.z, 4.6, |e| off_axis(&b, e.x, e.z) < 0.9).is_some()
        {
            self.play(i, if self.chance(i, 7) < 0.6 { Clip::Attack } else { Clip::Finish }, 34, 0);
        }
    }

    /// Prajurit jalan kaki mengeroyok gajah: maju selangkah lalu menusuk.
    fn harass(&mut self, i: usize, t: &Troop) {
        let b = self.bodies[i];
        if b.solo_len > 0 || self.chance(i, 8) > 0.12 {
            return;
        }
        if let Some(e) = self.nearest(t.foe as usize, b.x, b.z, 2.2 + t.reach(), |_| true) {
            let ranged = t.set >= set::BOW && t.set <= set::JAVELIN;
            self.play(i, if ranged { Clip::Finish } else { Clip::Attack }, 24, 0);
            let q = self.bodies[e];
            let dir = atan2(q.x - b.x, q.z - b.z);
            self.bodies[i].yaw = dir;
            self.bodies[e].blood = (q.blood + 0.02).min(0.6);
            if self.chance(i, 10) < 0.4 {
                self.tell(Kind::Wound, e, [q.x - sin(dir), q.y + 1.3, q.z - cos(dir)], dir, 0.3, 0, t.kind as i16);
            }
        }
    }

    // ---------- kematian dari aturan ----------
    pub(super) fn swap(&mut self, a: usize, b: usize) {
        let (ma, mb) = (self.bodies[a].man, self.bodies[b].man);
        (self.bodies[a].man, self.bodies[b].man) = (mb, ma);
        self.body_of[ma as usize] = b as u32;
        self.body_of[mb as usize] = a as u32;
    }

    pub(super) fn fated(b: &Body) -> bool {
        b.doom > 0 || b.fate > 0
    }

    /// Aturan menyatakan prajurit `man` gugur. Pilih tubuh dan cara gugurnya.
    pub(super) fn doom(&mut self, man: usize, why: u8, by: i32) {
        if man >= self.men {
            return;
        }
        let i = self.body_of[man] as usize;
        if self.bodies[i].act >= Act::Fly || Self::fated(&self.bodies[i]) {
            return;
        }
        let unit = self.bodies[i].unit as usize;
        let b = self.bodies[i];
        let src = usize::try_from(by).ok().filter(|&k| k < self.troops.len());
        let kind = src.map_or(-1, |k| self.troops[k].kind as i16);
        let from = src.map_or(b.yaw + 3.0, |k| atan2(b.x - self.troops[k].x, b.z - self.troops[k].z));
        let first = self.troops[unit].first;
        let last = first + self.troops[unit].men;
        match why {
            cause::MELEE if !self.troops[unit].beast() => {
                // Yang sedang berduel lebih dulu, yang terdekat dari tempat prajurit itu.
                let mut best = (usize::MAX, 40.0f32 * 40.0);
                for j in first..last {
                    let c = &self.bodies[j];
                    if c.act != Act::Duel || Self::fated(c) || self.duels[c.duel as usize].men[2] == j as u32 {
                        continue;
                    }
                    let d = (c.x - b.x).powi(2) + (c.z - b.z).powi(2);
                    if d < best.1 {
                        best = (j, d);
                    }
                }
                let j = if best.0 != usize::MAX { best.0 } else { i };
                if j != i {
                    self.swap(i, j);
                }
                self.bodies[j].doom = 1;
                self.bodies[j].doom_by = by as i16;
            }
            cause::TRAMPLE => {
                let Some(e) = src.and_then(|k| self.nearest(k, b.x, b.z, 60.0, |_| true)) else {
                    return self.throw(i, from, 3.0, 3.0, kind, 0);
                };
                let q = self.bodies[e];
                let (fx, fz) = (q.x + sin(q.yaw) * 2.4, q.z + cos(q.yaw) * 2.4);
                let j = self.nearest(unit, fx, fz, 6.0, |c| !Self::fated(c)).unwrap_or(i);
                if j != i {
                    self.swap(i, j);
                }
                let hit = (CONTACT * 34.0) as i16;
                if q.solo_len == 0 {
                    let stomp = self.chance(e, 7) < 0.7;
                    self.play(e, if stomp { Clip::Finish } else { Clip::Attack }, 34, 4);
                }
                let now = self.bodies[e].solo_t;
                self.bodies[j].fate = if now < hit { (hit - now) as u16 } else { 3 };
                self.bodies[j].fate_by = e as u32;
            }
            cause::CHARGE => {
                let way = src.map_or(from, |k| {
                    let (x, z) = (self.troops[k].x, self.troops[k].z);
                    atan2(b.x - x, b.z - z) + (self.chance(i, 11) - 0.5) * 1.2
                });
                if self.chance(i, 12) < 0.65 {
                    let (out, up) = (3.0 + 3.5 * self.chance(i, 13), 2.2 + 2.2 * self.chance(i, 14));
                    self.throw(i, way, out, up, kind, 0);
                } else {
                    self.fall(i, way, kind, 0, 1.0);
                }
            }
            cause::BLAST => self.blast(i, unit, kind, from),
            cause::MISSILE => self.pierced(i, unit, kind, from),
            _ => self.fall(i, from, kind, 0, 0.8),
        }
    }

    fn blast(&mut self, i: usize, unit: usize, kind: i16, from: f32) {
        let t = self.troops[unit];
        let b = self.bodies[i];
        let (x, z, when) = t.blast;
        let (x, z) =
            if when > 0 && self.tick - when < 12 { (x, z) } else { (b.x - sin(from) * 0.5, b.z - cos(from) * 0.5) };
        self.troops[unit].blast = (x, z, self.tick.max(1));
        // Korban satu ledakan berkumpul di sekitar titik jatuhnya.
        let j = self.nearest(unit, x, z, 30.0, |c| !Self::fated(c)).unwrap_or(i);
        if j != i {
            self.swap(i, j);
        }
        let v = self.bodies[j];
        let near = (v.x - x).abs() + (v.z - z).abs();
        let way = if near > 0.2 { atan2(v.x - x, v.z - z) } else { from };
        let r = self.chance(j, 15);
        let mut lost = 0;
        if r < 0.16 {
            lost |= part::HEAD;
        } else if r < 0.45 {
            lost |= part::ARM;
        }
        if self.chance(j, 16) < 0.5 {
            lost |= part::HELMET;
        }
        if t.shield && self.chance(j, 17) < 0.7 {
            lost |= part::SHIELD;
        }
        let power = 1.0 / (1.0 + near * 0.25);
        let (out, up) = ((2.5 + 5.0 * self.chance(j, 18)) * power, 2.4 + 4.6 * self.chance(j, 19) * power);
        self.throw(j, way, out, up, kind, lost);
    }

    pub(super) fn step_dooms(&mut self) {
        for n in 0..self.live.len() {
            let i = self.live[n] as usize;
            let b = self.bodies[i];
            if b.act >= Act::Fly {
                continue;
            }
            if b.fate > 0 {
                self.bodies[i].fate -= 1;
                if b.fate == 1 {
                    let e = self.bodies[b.fate_by as usize];
                    let kind = self.unit(b.fate_by as usize).kind as i16;
                    let dir = atan2(b.x - e.x, b.z - e.z) + (self.chance(i, 20) - 0.5) * 1.4;
                    let (out, up) = (3.5 + 4.0 * self.chance(i, 21), 3.2 + 3.0 * self.chance(i, 22));
                    if e.solo == Clip::Finish && e.solo_len > 0 {
                        let at = [e.x + sin(e.yaw) * 1.6, e.y + 0.05, e.z + cos(e.yaw) * 1.6];
                        self.tell(Kind::Stomp, b.fate_by as usize, at, e.yaw, 1.0, 0, -1);
                    }
                    self.throw(i, dir, out, up, kind, 0);
                }
                continue;
            }
            if b.doom == 0 {
                continue;
            }
            self.bodies[i].doom += 1;
            if b.doom_by == -2 && b.doom < PATIENCE {
                continue; // pelurunya sedang terbang; lihat `pierced`
            }
            let striking =
                matches!(self.duel_state(i), Some(State::Strike(s)) if s.out == Outcome::Kill && s.on == i as u32);
            if striking || (b.act == Act::Duel && b.doom < PATIENCE) {
                continue;
            }
            // Tidak ada pasangan duel: lawan terdekat yang menganggur menebasnya sekarang.
            let foe = usize::try_from(b.doom_by).ok().and_then(|k| self.nearest(k, b.x, b.z, 4.0, |_| true));
            let hit = (CONTACT * 24.0) as u16;
            if let Some(e) = foe
                && b.doom == 1
                && self.bodies[e].act == Act::Rank
                && self.bodies[e].solo_len == 0
            {
                let q = self.bodies[e];
                self.bodies[e].yaw = atan2(b.x - q.x, b.z - q.z);
                self.play(e, Clip::Finish, 24, 0);
            }
            if b.act == Act::Duel || foe.is_none() || b.doom >= hit {
                let from = foe.map_or(b.yaw + PI, |e| atan2(b.x - self.bodies[e].x, b.z - self.bodies[e].z));
                let kind = usize::try_from(b.doom_by).map_or(-1, |k| self.troops[k].kind as i16);
                self.fall(i, from, kind, 0, 1.0);
            }
        }
    }
}
