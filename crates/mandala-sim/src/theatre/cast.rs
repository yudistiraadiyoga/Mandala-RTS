//! Panggung sebagai sumber gambar untuk `RenderBuf`.

use super::{Act, Theatre};
use crate::combat::pose::sunk;
use crate::math::{angle_diff, cos, sin};
use crate::render_buf::{Cast, Place};

impl Cast for Theatre {
    fn len(&self) -> usize {
        self.bodies.len()
    }

    fn kind(&self, i: usize) -> usize {
        let t = &self.troops[self.bodies[i].unit as usize];
        (if i < self.men { t.kind } else { t.gun_kind }) as usize
    }

    fn place(&self, i: usize, alpha: f32) -> Option<Place> {
        let b = &self.bodies[i];
        let dead = b.act == Act::Dead;
        let down = if dead { sunk(self.tick - b.fell, self.corpse_secs) } else { 0.0 };
        if b.act == Act::Gone || down >= 1.0 {
            return None;
        }
        let mix = |k: usize, now: f32| b.old[k] + (now - b.old[k]) * alpha;
        let deep = if b.lost_height(self) { 1.6 } else { 0.45 };
        Some(Place { x: mix(0, b.x), y: mix(1, b.y) - deep * down, z: mix(2, b.z), dead })
    }

    fn write(&self, i: usize, alpha: f32, at: Place, m: &mut [f32], anim: &mut [f32], look: &mut [f32]) {
        let b = &self.bodies[i];
        let t = &self.troops[b.unit as usize];
        let gun = i >= self.men;
        let yaw = b.old[3] + angle_diff(b.old[3], b.yaw) * alpha;
        let size = if gun { 1.0 } else { 0.95 + b.variant * 0.1 };
        let (s, c) = (sin(yaw), cos(yaw));
        // Orang berdiri tegak di lereng; kuda, gajah, meriam, dan mayat mengikuti kemiringan tanah.
        let up = if gun || b.act == Act::Dead || t.mounted() || t.beast() {
            self.ground.normal(at.x, at.z)
        } else {
            [0.0, 1.0, 0.0]
        };
        let dot = s * up[0] + c * up[2];
        let (mut fx, mut fy, mut fz) = (s - up[0] * dot, -up[1] * dot, c - up[2] * dot);
        let l = (fx * fx + fy * fy + fz * fz).sqrt().max(1e-6);
        (fx, fy, fz) = (fx / l, fy / l, fz / l);
        let r = [up[1] * fz - up[2] * fy, up[2] * fx - up[0] * fz, up[0] * fy - up[1] * fx];
        let mut axes = [r, up, [fx, fy, fz]];
        let mut p = [at.x, at.y, at.z];
        let turn = b.old_tumble + (b.tumble - b.old_tumble) * alpha;
        if b.act == Act::Fly && turn != 0.0 {
            // Berputar ke arah lemparan, mengelilingi titik berat yang turun saat tubuhnya rebah.
            let k = [cos(b.way), 0.0, -sin(b.way)];
            let (ts, tc) = (sin(turn), cos(turn));
            let spin = |v: [f32; 3]| {
                let d = (k[0] * v[0] + k[2] * v[2]) * (1.0 - tc);
                let x = [-k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1]];
                core::array::from_fn(|n| v[n] * tc + x[n] * ts + k[n] * d)
            };
            axes = axes.map(spin);
            let high = 0.9 - 0.75 * b.phase;
            let off = spin([0.0, high, 0.0]);
            p = [p[0] - off[0], p[1] + high - off[1], p[2] - off[2]];
        }
        for (k, a) in axes.iter().enumerate() {
            m[k * 4..k * 4 + 4].copy_from_slice(&[a[0] * size, a[1] * size, a[2] * size, 0.0]);
        }
        m[12..16].copy_from_slice(&[p[0], p[1], p[2], 1.0]);
        let phase = b.phase - b.rate * (1.0 - alpha);
        let phase = if b.looping() { phase - phase.floor() } else { phase.max(0.0) };
        anim.copy_from_slice(&[b.clip as u8 as f32, phase, b.face as u8 as f32, b.blood]);
        // Bit panah di shader dimulai dari 16, tepat setelah empat bagian yang bisa lepas.
        look.copy_from_slice(&[f32::from(t.side), b.variant, f32::from(b.lost & 1023)]);
    }
}

impl super::Body {
    fn lost_height(&self, t: &Theatre) -> bool {
        let u = &t.troops[self.unit as usize];
        u.beast() || u.mounted()
    }
}
