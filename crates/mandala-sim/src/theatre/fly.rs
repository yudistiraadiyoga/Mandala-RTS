//! Tubuh yang terlempar oleh kuda, gajah, atau ledakan: gravitasi, pantulan, gesekan, dan jungkir balik.

use super::{Act, Theatre};
use crate::battle_sim::{Clip, DT, Face, LAST};
use crate::combat::duel::NONE;
use crate::combat::events::Kind;
use crate::math::{TAU, angle_diff, cos, sin};

const GRAVITY: f32 = 9.8;

impl Theatre {
    /// Prajurit gugur di tempat. `dir` = arah gerak senjata.
    pub(super) fn fall(&mut self, i: usize, dir: f32, by: i16, parts: u16, strength: f32) {
        // Terkena dari belakang jatuh ke depan; dari depan kebanyakan ke belakang.
        let behind = angle_diff(self.bodies[i].yaw, dir).abs() < 1.2;
        let front = behind || self.chance(i, 5) < 0.35;
        self.perish(i, dir, by, parts, strength);
        let b = &mut self.bodies[i];
        b.act = Act::Dead;
        b.set_pose(if front { Clip::DieFront } else { Clip::DieBack }, Face::Dead, 0.0, 0.0);
    }

    /// Prajurit gugur dan terlempar ke arah `dir` dengan laju `out` dan `up` meter per detik.
    pub(super) fn throw(&mut self, i: usize, dir: f32, out: f32, up: f32, by: i16, parts: u16) {
        if self.unit(i).beast() || self.unit(i).mounted() {
            return self.fall(i, dir, by, parts, 1.0); // kuda dan gajah terlalu berat untuk terlempar
        }
        let front = angle_diff(self.bodies[i].yaw, dir).abs() < 1.57;
        let turns = if out + up > 8.5 && self.chance(i, 9) < 0.6 { 1.4 } else { 0.55 };
        self.perish(i, dir, by, parts, 1.0);
        let b = &mut self.bodies[i];
        b.act = Act::Fly;
        b.v = [sin(dir) * out, up, cos(dir) * out];
        b.way = dir;
        b.spin = TAU * turns * GRAVITY / (2.0 * up);
        b.set_pose(if front { Clip::DieFront } else { Clip::DieBack }, Face::Dead, 0.0, 0.0);
    }

    fn perish(&mut self, i: usize, dir: f32, by: i16, parts: u16, strength: f32) {
        self.release(i);
        let high = parts & crate::combat::events::part::HEAD != 0;
        let t = self.unit(i);
        let up = if t.beast() { 1.9 } else { (if high { 1.5 } else { 1.22 }) + if t.mounted() { 0.45 } else { 0.0 } };
        let b = &mut self.bodies[i];
        (b.doom, b.fate, b.fate_by, b.solo_len, b.fell) = (0, 0, NONE, 0, self.tick);
        b.blood = 1.0;
        b.lost |= parts & !crate::combat::events::part::STUCK;
        let at = [b.x, b.y + up, b.z];
        self.falling.push(i as u32);
        self.tell(Kind::Kill, i, at, dir, strength, parts, by);
    }

    /// Mengembalikan true setelah tubuhnya diam.
    pub(super) fn step_fly(&mut self, i: usize) -> bool {
        let floor = self.ground.height(self.bodies[i].x, self.bodies[i].z);
        let n = self.ground.normal(self.bodies[i].x, self.bodies[i].z);
        let b = &mut self.bodies[i];
        b.v[1] -= GRAVITY * DT;
        b.x += b.v[0] * DT;
        b.y += b.v[1] * DT;
        b.z += b.v[2] * DT;
        b.tumble += b.spin * DT;
        let mut hit = false;
        if b.y <= floor {
            b.y = floor;
            hit = !b.landed;
            b.landed = true;
            b.v[1] = if b.v[1] < -1.6 { -b.v[1] * 0.28 } else { 0.0 };
            for (v, slope) in [(0, n[0]), (2, n[2])] {
                b.v[v] = b.v[v] * 0.72 + slope * GRAVITY * DT * 0.6;
            }
        }
        if b.landed {
            // Selesaikan putaran ke posisi rebah terdekat di depannya.
            let rest = (b.tumble / TAU - 0.12).ceil() * TAU;
            b.spin = (rest - b.tumble) * 7.0;
        }
        let (clip, p) = (b.clip, (b.phase + 1.0 / if b.landed { 10.0 } else { 22.0 }).min(LAST));
        b.set_pose(clip, Face::Dead, p, 0.0);
        let still = b.landed
            && b.v[1] == 0.0
            && b.v[0].abs() + b.v[2].abs() < 0.12
            && b.spin.abs() < 0.1
            && b.phase >= LAST;
        if still {
            b.act = Act::Dead;
            b.tumble = 0.0;
            b.old_tumble = 0.0;
            b.fell = self.tick;
        }
        if hit {
            self.thud(i);
        }
        still
    }
}
