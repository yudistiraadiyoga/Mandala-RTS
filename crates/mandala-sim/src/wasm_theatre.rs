//! Pintu JavaScript untuk panggung pertempuran; dipakai game/src/render3d/theatre.js.

use crate::combat::pose::DT;
use crate::render_buf::{LodLimits, RenderBuf};
use crate::theatre::missiles::{SHOTS, SHOWN};
use crate::theatre::{CUE, CUES, Ground, MAN_IN, Theatre, UNIT_IN, UNIT_SETUP};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct TheatreHandle {
    stage: Theatre,
    buf: RenderBuf,
    /// 16 angka view-projection, lalu 3 angka posisi kamera.
    camera: [f32; 19],
    limits: LodLimits,
}

#[wasm_bindgen]
impl TheatreHandle {
    /// `grid`: kolom, baris, lebar petak, x dan z petak pertama. `heights`: tinggi tanah tiap titik petak, meter.
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, setup: &[f32], grid: &[f32], heights: Vec<f32>) -> Result<TheatreHandle, String> {
        let &[cols, rows, cell, x, z] = grid else { return Err("petak tanah butuh 5 angka".into()) };
        let stage = Theatre::new(seed, setup, Ground::new(cols as usize, rows as usize, cell, x, z, heights)?)?;
        let buf = RenderBuf::new(stage.kinds());
        let limits = LodLimits { near: 14.0, mid: 55.0, max_near: 48, max_mid: 500 };
        Ok(TheatreHandle { stage, buf, camera: [0.0; 19], limits })
    }
    pub fn set_lod(&mut self, near: f32, mid: f32, max_near: usize, max_mid: usize) {
        self.limits = LodLimits { near, mid, max_near, max_mid };
    }
    pub fn set_corpse_secs(&mut self, secs: f32) {
        self.stage.corpse_secs = secs;
    }
    /// Maju satu langkah dari isi array masukan. `placed` = pasukan masih diatur sebelum laga.
    pub fn step(&mut self, cues: usize, placed: bool) {
        self.stage.step(cues, placed);
    }
    pub fn write_frame(&mut self, alpha: f32) {
        let mut vp = [0.0; 16];
        vp.copy_from_slice(&self.camera[..16]);
        self.buf.write(&self.stage, alpha, &vp, [self.camera[16], self.camera[17], self.camera[18]], self.limits);
        self.stage.missiles.write(alpha);
    }

    pub fn man_in_ptr(&self) -> *const f32 {
        self.stage.man_in.as_ptr()
    }
    pub fn unit_in_ptr(&self) -> *const f32 {
        self.stage.unit_in.as_ptr()
    }
    pub fn cue_in_ptr(&self) -> *const f32 {
        self.stage.cue_in.as_ptr()
    }
    pub fn event_count(&self) -> u32 {
        self.stage.events.count
    }
    pub fn events_ptr(&self) -> *const f32 {
        self.stage.events.data.as_ptr()
    }
    pub fn clear_events(&mut self) {
        self.stage.events.clear();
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
    pub fn capacities(&self) -> Vec<u32> {
        self.buf.kinds().iter().map(|k| k.capacity as u32).collect()
    }
    pub fn shot_matrix_ptr(&self) -> *const f32 {
        self.stage.missiles.matrix.as_ptr()
    }
    pub fn shot_count_ptr(&self) -> *const u32 {
        self.stage.missiles.count.as_ptr()
    }
    pub fn soldiers(&self) -> usize {
        self.stage.bodies.len()
    }
    /// Yang masih berdiri menurut panggung; harus sama dengan aturan setiap langkah.
    pub fn standing(&self) -> usize {
        self.stage.standing()
    }
    pub fn engaged(&self) -> usize {
        self.stage.duelling()
    }
    pub fn height(&self, x: f32, z: f32) -> f32 {
        self.stage.ground.height(x, z)
    }
}

/// [angka per unit saat dibuat, per prajurit, per unit tiap langkah, per kabar, kabar terbanyak, jenis peluru, tempat per jenis, langkah per detik]
#[wasm_bindgen]
pub fn theatre_layout() -> Vec<u32> {
    [UNIT_SETUP, MAN_IN, UNIT_IN, CUE, CUES, SHOTS, SHOWN, (1.0 / DT).round() as usize].map(|v| v as u32).to_vec()
}
