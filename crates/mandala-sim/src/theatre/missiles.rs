//! Anak panah, peluru, lembing, bola meriam, batu, dan roket: terbang, mengenai, lalu tertancap.

use super::{Act, Theatre, Troop, set};
use crate::combat::duel::NONE;
use crate::combat::events::{Kind, part};
use crate::combat::pose::{Clip, DT};
use crate::math::{atan2, cos, sin};
use crate::render_buf::MATRIX;

/// Jenis peluru, sama dengan `SHOTS` di game/src/render3d/missiles.js.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Shot {
    Arrow = 0,
    Dart = 1,
    Javelin = 2,
    Bolt = 3,
    Bullet = 4,
    Ball = 5,
    Rocket = 6,
    Stone = 7,
}
pub const SHOTS: usize = 8;
const ALL: [Shot; SHOTS] =
    [Shot::Arrow, Shot::Dart, Shot::Javelin, Shot::Bolt, Shot::Bullet, Shot::Ball, Shot::Rocket, Shot::Stone];
/// Peluru yang terbang bersamaan, dan yang tertancap di tanah.
const FLYING: usize = 1400;
const STUCK: usize = 900;
/// Tempat per jenis di array gambar.
pub const SHOWN: usize = 1000;

impl Shot {
    fn sticks(self) -> bool {
        (self as u8) <= Shot::Bolt as u8
    }
    pub fn bursts(self) -> bool {
        (self as u8) >= Shot::Ball as u8
    }
    /// Tinggi lengkungan dibanding jaraknya.
    fn arc(self) -> f32 {
        match self {
            Shot::Bullet => 0.0,
            Shot::Dart | Shot::Bolt | Shot::Ball => 0.03,
            Shot::Javelin => 0.10,
            Shot::Rocket => 0.09,
            Shot::Arrow => 0.13,
            Shot::Stone => 0.42,
        }
    }
}

#[derive(Clone, Copy, Debug)]
struct Missile {
    shot: Shot,
    from: [f32; 3],
    to: [f32; 3],
    /// Langkah sejak dilepas (negatif = menunggu) dan lama terbangnya.
    t: f32,
    len: f32,
    arc: f32,
    on: u32,
    unit: u16,
    by: i16,
    /// Mengenai badan sasaran karena aturan menyatakannya gugur.
    kill: bool,
    shield: bool,
    dir: f32,
}

pub struct Missiles {
    list: Vec<Missile>,
    stuck: Vec<(Shot, [f32; MATRIX])>,
    next: usize,
    pub matrix: Vec<f32>,
    pub count: [u32; SHOTS],
}

impl Missiles {
    pub fn new() -> Self {
        Missiles {
            list: Vec::with_capacity(FLYING),
            stuck: Vec::with_capacity(STUCK),
            next: 0,
            matrix: vec![0.0; SHOTS * SHOWN * MATRIX],
            count: [0; SHOTS],
        }
    }

    pub fn flying(&self) -> usize {
        self.list.len()
    }

    fn stick(&mut self, shot: Shot, m: [f32; MATRIX]) {
        if self.stuck.len() < STUCK {
            self.stuck.push((shot, m));
        } else {
            self.stuck[self.next] = (shot, m);
            self.next = (self.next + 1) % STUCK;
        }
    }

    /// Matriks semua peluru untuk satu frame: yang terbang lebih dulu, supaya tidak pernah kalah tempat.
    pub fn write(&mut self, alpha: f32) {
        self.count = [0; SHOTS];
        let (matrix, count) = (&mut self.matrix, &mut self.count);
        let mut put = |shot: Shot, m: &[f32; MATRIX]| {
            let k = shot as usize;
            if (count[k] as usize) < SHOWN {
                matrix[(k * SHOWN + count[k] as usize) * MATRIX..][..MATRIX].copy_from_slice(m);
                count[k] += 1;
            }
        };
        for m in &self.list {
            let t = m.t - 1.0 + alpha;
            if t > 0.0 {
                put(m.shot, &m.matrix((t / m.len).min(1.0)));
            }
        }
        for (shot, m) in &self.stuck {
            put(*shot, m);
        }
    }
}

impl Default for Missiles {
    fn default() -> Self {
        Self::new()
    }
}

impl Missile {
    fn at(&self, q: f32) -> [f32; 3] {
        let mut p = core::array::from_fn(|k| self.from[k] + (self.to[k] - self.from[k]) * q);
        p[1] += 4.0 * self.arc * q * (1.0 - q);
        p
    }

    fn matrix(&self, q: f32) -> [f32; MATRIX] {
        let slope = 4.0 * self.arc * (1.0 - 2.0 * q);
        aim(self.at(q), [self.to[0] - self.from[0], self.to[1] - self.from[1] + slope, self.to[2] - self.from[2]])
    }
}

/// Matriks benda yang ujungnya (sumbu z) di `p` dan menghadap `d`.
fn aim(p: [f32; 3], d: [f32; 3]) -> [f32; MATRIX] {
    let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-6);
    let f = [d[0] / l, d[1] / l, d[2] / l];
    let w = (f[0] * f[0] + f[2] * f[2]).sqrt();
    let r = if w > 1e-4 { [f[2] / w, 0.0, -f[0] / w] } else { [1.0, 0.0, 0.0] };
    let u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    [r[0], r[1], r[2], 0.0, u[0], u[1], u[2], 0.0, f[0], f[1], f[2], 0.0, p[0], p[1], p[2], 1.0]
}

impl Theatre {
    /// Aturan melepas satu salvo dari unit `k` ke unit `on`, terbang `secs` detik. `wall` = membidik tembok, bukan unit.
    pub(super) fn volley(&mut self, k: usize, on: i32, secs: f32, wall: Option<(f32, f32)>) {
        if k >= self.troops.len() || on < 0 || on as usize >= self.troops.len() {
            return;
        }
        let t = self.troops[k];
        let (release, len) = t.volley();
        let at = (release * f32::from(len)) as i16;
        self.troops[k].loose = (on, secs, self.tick + 26);
        for i in t.first..t.first + t.men {
            let b = &self.bodies[i];
            if b.act == Act::Rank && b.solo_len == 0 && b.doom == 0 && !t.beast() {
                // Terlambat membidik: langsung ke saat melepas.
                let late = (b.variant * 7.0) as i16;
                self.play(i, Clip::Attack, len, at - 1 - late);
            }
        }
        if t.missile < 0 || (t.guns == 0 && !t.beast()) {
            return;
        }
        let shot = ALL[t.missile.clamp(0, SHOTS as i8 - 1) as usize];
        if t.beast() {
            // Pemanah di menara gajah melepas bersamaan.
            for i in t.first..t.first + t.men {
                let b = self.bodies[i];
                if b.act >= Act::Fly {
                    continue;
                }
                for n in 0..3 {
                    self.launch(shot, [b.x, b.y + 4.0, b.z], on as usize, secs, n as f32, t.kind as i16, None);
                }
            }
            return;
        }
        let crews = (t.live.div_ceil((t.men / t.guns).max(1))).clamp(1, t.guns);
        // Hwacha dan roket menghujani sasaran; meriam menembak sekali per laras.
        let each = if shot == Shot::Rocket { (28 / crews).max(4) } else { 1 };
        for g in 0..crews {
            let i = t.gun_first + g;
            self.play(i, Clip::Attack, 40, 0);
            let b = self.bodies[i];
            let (s, c) = (sin(b.yaw), cos(b.yaw));
            for n in 0..each {
                let side = (self.rng.unit() as f32 - 0.5) * if each > 1 { 0.8 } else { 0.0 };
                let (up, ahead) = if shot == Shot::Stone { (4.2, 0.6) } else { (1.0, 1.1) };
                let from = [b.x + s * ahead + c * side, b.y + up, b.z + c * ahead - s * side];
                let wait = if each > 1 { n as f32 * 0.8 } else { 0.0 };
                self.launch(shot, from, on as usize, secs, wait, t.kind as i16, wall);
                if n % 4 == 0 {
                    self.tell(Kind::Shot, i, from, b.yaw, 1.0, shot as u16, -1);
                }
            }
        }
    }

    /// Satu prajurit melepas tembakannya sendiri.
    pub(super) fn shoot(&mut self, i: usize, t: &Troop) {
        if self.tick > t.loose.2 {
            return;
        }
        let shot = ALL[t.missile.clamp(0, SHOTS as i8 - 1) as usize];
        let b = self.bodies[i];
        let up = if t.mounted() { 1.95 } else { 1.5 };
        let from = [b.x + sin(b.yaw) * 0.8, b.y + up, b.z + cos(b.yaw) * 0.8];
        self.launch(shot, from, t.loose.0 as usize, t.loose.1, 0.0, t.kind as i16, None);
        if t.set == set::GUN && shot == Shot::Bullet {
            self.tell(Kind::Shot, i, from, b.yaw, 0.5, shot as u16, -1);
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn launch(
        &mut self,
        shot: Shot,
        from: [f32; 3],
        unit: usize,
        secs: f32,
        wait: f32,
        by: i16,
        wall: Option<(f32, f32)>,
    ) {
        if self.missiles.list.len() >= FLYING {
            return;
        }
        let t = self.troops[unit];
        // Sasaran acak di unit itu; beberapa kali coba bila yang terpilih sudah gugur.
        let mut on = NONE;
        for _ in 0..if wall.is_some() { 0 } else { 6 } {
            let j = t.first + (self.rng.unit() as f32 * t.men as f32) as usize % t.men;
            if self.bodies[j].act < Act::Fly {
                on = j as u32;
                break;
            }
        }
        let wide = if shot.bursts() { 0.8 } else { 1.1 };
        let (sx, sz) = (self.rng.range(-wide, wide), self.rng.range(-wide, wide));
        let shield = on != NONE && t.shield && shot.sticks() && self.rng.unit() < 0.4;
        let (x, z) = match wall {
            Some(p) => p,
            None if on == NONE => (t.x, t.z),
            None => (self.bodies[on as usize].x, self.bodies[on as usize].z),
        };
        let (x, z) = if shield { (x, z) } else { (x + sx, z + sz) };
        let y = self.ground.height(x, z)
            + if shield {
                1.15
            } else if wall.is_some() {
                2.6
            } else {
                0.0
            };
        let far = ((x - from[0]).powi(2) + (z - from[2]).powi(2)).sqrt();
        self.missiles.list.push(Missile {
            shot,
            from,
            to: [x, y, z],
            t: -wait,
            len: (secs / DT).max(1.0),
            arc: far * shot.arc(),
            on,
            unit: unit as u16,
            by,
            kill: false,
            shield,
            dir: atan2(x - from[0], z - from[2]),
        });
    }

    /// Kematian oleh panah atau peluru: pakai peluru yang sebentar lagi tiba di unit itu.
    pub(super) fn pierced(&mut self, i: usize, unit: usize, by: i16, from: f32) {
        let mut best = (usize::MAX, 12.0f32);
        for (k, m) in self.missiles.list.iter().enumerate() {
            let left = m.len - m.t;
            if m.unit as usize != unit || m.kill || m.on == NONE || m.shot.bursts() || m.t < 0.0 || left >= best.1 {
                continue;
            }
            let v = &self.bodies[m.on as usize];
            if v.act < Act::Fly && !Self::fated(v) && v.act != Act::Duel {
                best = (k, left);
            }
        }
        if best.0 == usize::MAX {
            let r = self.chance(i, 23);
            let lost = if self.sticky(by) { part::ARROW << (r * 4.0) as u32 } else { 0 };
            return self.fall(i, from, by, lost, 0.8);
        }
        let j = self.missiles.list[best.0].on as usize;
        if j != i {
            self.swap(i, j);
        }
        self.bodies[j].doom = 1;
        self.bodies[j].doom_by = -2; // menunggu pelurunya sendiri
        let up = if self.unit(j).beast() {
            2.0
        } else if self.unit(j).mounted() {
            1.7
        } else {
            1.25
        };
        let b = self.bodies[j];
        let m = &mut self.missiles.list[best.0];
        m.kill = true;
        m.shield = false;
        m.to = [b.x, b.y + up, b.z];
    }

    fn sticky(&self, kind: i16) -> bool {
        self.troops.iter().any(|t| t.kind as i16 == kind && (0..=Shot::Bolt as i8).contains(&t.missile))
    }

    pub(super) fn step_missiles(&mut self) {
        let mut k = 0;
        while k < self.missiles.list.len() {
            self.missiles.list[k].t += 1.0;
            let m = self.missiles.list[k];
            if m.t < m.len {
                k += 1;
                continue;
            }
            self.missiles.list.swap_remove(k);
            self.arrive(m);
        }
        for t in &mut self.troops {
            if t.loose.0 >= 0 && self.tick > t.loose.2 {
                t.loose.0 = -1;
            }
        }
    }

    fn arrive(&mut self, m: Missile) {
        let r = self.rng.unit() as f32;
        if m.kill {
            let j = m.on as usize;
            if self.bodies[j].act < Act::Fly {
                let lost = if m.shot.sticks() { part::ARROW << (r * 4.0) as u32 } else { 0 };
                self.fall(j, m.dir, m.by, lost, 0.85);
            }
            return;
        }
        if m.shot.bursts() {
            if m.on != NONE {
                self.troops[m.unit as usize].blast = (m.to[0], m.to[2], self.tick.max(1));
            }
            let i = if m.on == NONE { self.troops[m.unit as usize].first } else { m.on as usize };
            return self.tell(Kind::Burst, i, m.to, m.dir, 1.0, m.shot as u16, m.by);
        }
        if m.shield && m.on != NONE {
            let j = m.on as usize;
            let b = self.bodies[j];
            if b.act < Act::Fly && b.lost & part::SHIELD == 0 {
                self.bodies[j].lost |= part::SHIELD_ARROW << u32::from(r < 0.5);
                return self.tell(Kind::Block, j, [b.x, b.y + 1.15, b.z], m.dir, 0.3, 0, m.by);
            }
        }
        if m.shot.sticks() {
            let g = self.ground.height(m.to[0], m.to[2]);
            let mut p = m.matrix(1.0);
            (p[12], p[13], p[14]) = (m.to[0], g - 0.10, m.to[2]);
            // Tertancap lebih tegak daripada arah terbangnya.
            let steep = aim([p[12], p[13], p[14]], [p[8], p[9] - 0.55 - 0.5 * r, p[10]]);
            self.missiles.stick(m.shot, steep);
        } else if r < 0.25 {
            let i = if m.on == NONE { self.troops[m.unit as usize].first } else { m.on as usize };
            self.tell(Kind::Land, i, m.to, m.dir, 0.4, m.shot as u16, m.by);
        }
    }
}
