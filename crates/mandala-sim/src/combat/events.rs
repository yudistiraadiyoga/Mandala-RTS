//! Kejadian yang perlu dilihat pemain: percikan, luka, dan kematian. Tampilan membacanya sekali per frame lalu
//! mengosongkannya. Simulasi tidak pernah membaca antrean ini, jadi tingkat gore tidak bisa mengubah hasil laga.

use crate::math::{cos, sin};

/// Angka per kejadian: jenis, x, y, z, arah (radian), kekuatan 0..1, pihak korban, variasi korban, `Part` yang lepas, yaw korban.
pub const EVENT: usize = 10;
/// Bila tampilan berhenti membaca, kejadian berikutnya dibuang, bukan menambah memori.
pub const CAPACITY: usize = 512;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// Senjata menangkis senjata.
    Parry = 0,
    /// Perisai menahan.
    Block = 1,
    Wound = 2,
    Kill = 3,
    /// Tubuh menyentuh tanah.
    Fall = 4,
}

/// Bagian yang terlepas dari korban. Tampilan memilih mana yang diperlihatkan menurut tingkat gore.
pub mod part {
    pub const HEAD: u8 = 1;
    pub const ARM: u8 = 2;
    pub const HELMET: u8 = 4;
    pub const SHIELD: u8 = 8;
    /// Senjata lawan tertinggal di tubuh.
    pub const STUCK: u8 = 16;
}

#[derive(Clone, Copy, Debug)]
pub struct Event {
    pub kind: Kind,
    pub x: f32,
    pub z: f32,
    pub y: f32,
    /// Arah gerak senjata, supaya darah menyembur searah pukulan.
    pub dir: f32,
    pub strength: f32,
    pub side: u8,
    pub variant: f32,
    pub parts: u8,
    pub yaw: f32,
}

pub struct Events {
    pub data: Vec<f32>,
    pub count: u32,
}

impl Default for Events {
    fn default() -> Self {
        Events { data: vec![0.0; CAPACITY * EVENT], count: 0 }
    }
}

impl Events {
    pub fn push(&mut self, e: Event) {
        let at = self.count as usize;
        if at == CAPACITY {
            return;
        }
        // Titik kena ada di permukaan badan yang menghadap penyerang, bukan di sumbu tubuh.
        let skin = if e.kind == Kind::Fall { 0.0 } else { 0.14 };
        let (x, z) = (e.x - sin(e.dir) * skin, e.z - cos(e.dir) * skin);
        self.data[at * EVENT..][..EVENT].copy_from_slice(&[
            f32::from(e.kind as u8),
            x,
            e.y,
            z,
            e.dir,
            e.strength,
            f32::from(e.side),
            e.variant,
            f32::from(e.parts),
            e.yaw,
        ]);
        self.count += 1;
    }

    pub fn clear(&mut self) {
        self.count = 0;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn antrean_penuh_tidak_membesar() {
        let mut q = Events::default();
        let at = q.data.as_ptr();
        for _ in 0..CAPACITY + 50 {
            q.push(Event {
                kind: Kind::Wound,
                x: 0.0,
                z: 0.0,
                y: 1.0,
                dir: 0.0,
                strength: 1.0,
                side: 0,
                variant: 0.0,
                parts: 0,
                yaw: 0.0,
            });
        }
        assert_eq!((q.count as usize, q.data.len()), (CAPACITY, CAPACITY * EVENT));
        assert_eq!(at, q.data.as_ptr());
    }
}
