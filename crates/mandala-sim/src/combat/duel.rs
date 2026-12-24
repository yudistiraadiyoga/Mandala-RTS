//! Keadaan satu duel: satu lawan satu, atau dua lawan satu. Berkas ini hanya mengatur jam dan tempat berdiri.
//! Dadu dilempar di `fight.rs` sebelum gerakan dimulai, jadi animasi memperlihatkan hasil dan tidak pernah menentukannya.
//!
//! Semua gerak sinkron memakai jam yang sama: ujung senjata menyentuh sasaran pada `hit`, yaitu fase `CONTACT` klipnya.
//! Klip di tools/blender/rig.py dibuat untuk jarak `GAP` dan fase yang sama.

use crate::math::{cos, sin};

pub const NONE: u32 = u32::MAX;
/// Jarak dua prajurit yang berduel, meter.
pub const GAP: f32 = 2.1;
/// Orang ketiga menyerang dari samping, sejauh sudut ini dari kawannya.
pub const THIRD_ANGLE: f32 = 1.15;
/// Fase klip saat senjata menyentuh sasaran.
pub const CONTACT: f32 = 0.41;
/// Duel tetap dimulai setelah ini, walaupun tempat berdirinya belum pas benar.
const APPROACH_MAX: u16 = 40;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Outcome {
    /// Ditangkis senjata; yang menangkis bisa langsung membalas.
    Parry,
    /// Ditahan perisai.
    Block,
    /// Dihindari dengan melangkah mundur.
    Dodge,
    Wound,
    Kill,
}

impl Outcome {
    /// Lama gerakan dan saat senjata menyentuh sasaran, dalam langkah simulasi.
    pub fn beat(self) -> (u16, u16) {
        if self == Outcome::Kill { (27, 11) } else { (22, 9) }
    }

    pub fn hurts(self) -> bool {
        matches!(self, Outcome::Wound | Outcome::Kill)
    }
}

/// Satu pukulan yang hasilnya sudah pasti.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Strike {
    pub by: u32,
    pub on: u32,
    pub out: Outcome,
    /// Kerusakan yang sudah dihitung, untuk kekuatan semburan darah.
    pub dmg: f32,
    pub parts: u16,
    /// Hasilnya sudah diterapkan ke korban.
    pub landed: bool,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum State {
    /// Tempat kosong di daftar duel.
    Free,
    Approach,
    Guard,
    Strike(Strike),
}

/// Yang harus dikerjakan simulasi setelah jam duel maju satu langkah.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Cue {
    Wait,
    /// Boleh memilih penyerang berikutnya.
    Choose,
    /// Senjata menyentuh sasaran sekarang.
    Land(Strike),
    /// Gerakan selesai.
    Done(Strike),
}

#[derive(Clone, Copy, Debug)]
pub struct Duel {
    /// Prajurit utama pihak 0 dan pihak 1, lalu orang ketiga dari pihak mana pun. `NONE` = kosong.
    pub men: [u32; 3],
    pub state: State,
    pub t: u16,
    /// Titik temu dan arah dari prajurit pihak 0 ke pihak 1.
    pub x: f32,
    pub z: f32,
    pub angle: f32,
    /// +1 atau -1: orang ketiga datang dari kiri atau kanan.
    pub hand: f32,
    /// Mengejar lawan yang lari: hanya satu pukulan, lalu dilepas.
    pub chase: bool,
    /// Jarak berdiri kedua lawan, meter.
    pub gap: f32,
}

impl Duel {
    pub const FREE: Duel = Duel {
        men: [NONE; 3],
        state: State::Free,
        t: 0,
        x: 0.0,
        z: 0.0,
        angle: 0.0,
        hand: 1.0,
        chase: false,
        gap: GAP,
    };

    /// Satu-satunya tempat jam duel maju. `ready` = semua sudah berdiri di tempatnya.
    pub fn tick(&mut self, ready: bool) -> Cue {
        self.t += 1;
        match self.state {
            State::Free => Cue::Wait,
            State::Approach => {
                if ready || self.t >= APPROACH_MAX {
                    self.enter(State::Guard);
                }
                Cue::Wait
            }
            State::Guard => Cue::Choose,
            State::Strike(s) => {
                let (len, hit) = s.out.beat();
                if self.t == hit && !s.landed {
                    self.state = State::Strike(Strike { landed: true, ..s });
                    Cue::Land(s)
                } else if self.t >= len {
                    self.enter(State::Guard);
                    Cue::Done(s)
                } else {
                    Cue::Wait
                }
            }
        }
    }

    pub fn enter(&mut self, state: State) {
        self.state = state;
        self.t = 0;
    }

    /// Pukulan yang hasilnya sudah pasti tetapi belum diterapkan; dipakai saat duel dibubarkan mendadak.
    pub fn pending(&self) -> Option<Strike> {
        match self.state {
            State::Strike(s) if !s.landed => Some(s),
            _ => None,
        }
    }

    /// Tempat berdiri tiap prajurit. `third_side` = pihak orang ketiga.
    pub fn place(&self, who: usize, third_side: u8) -> (f32, f32) {
        let (dx, dz) = (sin(self.angle) * self.gap * 0.5, cos(self.angle) * self.gap * 0.5);
        match who {
            0 => (self.x - dx, self.z - dz),
            1 => (self.x + dx, self.z + dz),
            _ => {
                // Berdiri mengelilingi lawannya, bukan titik temunya.
                let (sign, base) =
                    if third_side == 0 { (1.0, self.angle + crate::math::PI) } else { (-1.0, self.angle) };
                let a = base + self.hand * THIRD_ANGLE;
                (self.x + sign * dx + sin(a) * self.gap, self.z + sign * dz + cos(a) * self.gap)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn strike(out: Outcome) -> State {
        State::Strike(Strike { by: 0, on: 1, out, dmg: 10.0, parts: 0, landed: false })
    }

    #[test]
    fn setiap_pukulan_mendarat_tepat_sekali_lalu_kembali_siaga() {
        for out in [Outcome::Parry, Outcome::Block, Outcome::Dodge, Outcome::Wound, Outcome::Kill] {
            let mut d = Duel { state: strike(out), ..Duel::FREE };
            let (len, hit) = out.beat();
            let (mut landed, mut done) = (vec![], vec![]);
            for t in 1..=len {
                match d.tick(true) {
                    Cue::Land(_) => landed.push(t),
                    Cue::Done(_) => done.push(t),
                    _ => {}
                }
            }
            assert_eq!((landed, done), (vec![hit], vec![len]), "{out:?}");
            assert_eq!(d.state, State::Guard);
            assert!((f32::from(hit) / f32::from(len) - CONTACT).abs() < 0.01, "{out:?} tidak seirama dengan klipnya");
        }
    }

    #[test]
    fn mendekat_tidak_pernah_macet() {
        let mut d = Duel { state: State::Approach, ..Duel::FREE };
        for _ in 0..APPROACH_MAX {
            d.tick(false);
        }
        assert_eq!(d.state, State::Guard);
    }

    #[test]
    fn hasil_yang_sudah_pasti_tidak_hilang_saat_dibubarkan() {
        let mut d = Duel { state: strike(Outcome::Kill), ..Duel::FREE };
        assert!(d.pending().is_some());
        for _ in 0..11 {
            d.tick(true);
        }
        assert!(d.pending().is_none());
    }

    #[test]
    fn semua_berdiri_sejauh_jangkauan_senjata() {
        let far = |a: (f32, f32), b: (f32, f32)| ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt();
        for hand in [-1.0, 1.0] {
            for k in 0..8 {
                let d = Duel { x: 3.0, z: -2.0, angle: k as f32 * 0.7, hand, ..Duel::FREE };
                assert!((far(d.place(0, 0), d.place(1, 0)) - GAP).abs() < 1e-4);
                assert!((far(d.place(2, 0), d.place(1, 0)) - GAP).abs() < 1e-4, "kawan pihak 0 mengepung pihak 1");
                assert!((far(d.place(2, 1), d.place(0, 1)) - GAP).abs() < 1e-4, "kawan pihak 1 mengepung pihak 0");
                assert!(far(d.place(2, 0), d.place(0, 0)) > 1.5, "dua kawan tidak berdesakan");
            }
        }
    }
}
