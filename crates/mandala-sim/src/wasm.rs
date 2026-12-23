//! Pintu JavaScript. Hanya lapisan tipis: aturan main tidak ditulis di sini.
//! JavaScript membaca hasil lewat alamat (`*_ptr`) di memori WebAssembly; lihat game/src/render3d/bridge.js.

use crate::battle_sim::{Battle, DT};
use crate::render_buf::{ANIM, KINDS, LODS, LOOK, LodLimits, MATRIX, RenderBuf};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct BattleHandle {
    battle: Battle,
    buf: RenderBuf,
    /// Diisi JavaScript tiap frame: 16 angka view-projection, lalu 3 angka posisi kamera.
    camera: [f32; 19],
    limits: LodLimits,
}

#[wasm_bindgen]
impl BattleHandle {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, units: usize, men: usize) -> BattleHandle {
        let battle = Battle::new(seed, units, men);
        let buf = RenderBuf::new(battle.len());
        let limits = LodLimits { near: 14.0, mid: 55.0, max_near: 48, max_mid: 500 };
        BattleHandle { battle, buf, camera: [0.0; 19], limits }
    }

    pub fn set_lod(&mut self, near: f32, mid: f32, max_near: usize, max_mid: usize) {
        self.limits = LodLimits { near, mid, max_near, max_mid };
    }

    pub fn step(&mut self, steps: u32) {
        for _ in 0..steps {
            self.battle.step();
        }
    }

    /// Tulis satu frame dari kamera yang sudah diisi di `camera_ptr`.
    pub fn write_frame(&mut self, alpha: f32) {
        let mut vp = [0.0; 16];
        vp.copy_from_slice(&self.camera[..16]);
        let eye = [self.camera[16], self.camera[17], self.camera[18]];
        self.buf.write(&self.battle, alpha, &vp, eye, self.limits);
    }

    pub fn camera_ptr(&self) -> *const f32 {
        self.camera.as_ptr()
    }
    pub fn matrix_ptr(&self) -> *const f32 {
        self.buf.matrix.as_ptr()
    }
    pub fn anim_ptr(&self) -> *const f32 {
        self.buf.anim.as_ptr()
    }
    pub fn look_ptr(&self) -> *const f32 {
        self.buf.look.as_ptr()
    }
    pub fn count_ptr(&self) -> *const u32 {
        self.buf.count.as_ptr()
    }

    pub fn soldiers(&self) -> usize {
        self.battle.len()
    }
    pub fn tick(&self) -> u32 {
        self.battle.tick
    }
    pub fn engaged(&self) -> usize {
        self.battle.engaged()
    }
    pub fn hash(&self) -> String {
        format!("{:016x}", self.battle.hash())
    }
}

/// Bentuk array, supaya JavaScript tidak menyalin angkanya: [LOD, matriks, animasi, rupa, jenis model].
#[wasm_bindgen]
pub fn layout() -> Vec<u32> {
    vec![LODS as u32, MATRIX as u32, ANIM as u32, LOOK as u32, KINDS as u32]
}

#[wasm_bindgen]
pub fn ticks_per_second() -> u32 {
    (1.0 / DT).round() as u32
}
