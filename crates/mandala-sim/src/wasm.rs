//! Pintu JavaScript. Hanya lapisan tipis: aturan main tidak ditulis di sini.
//! JavaScript membaca hasil lewat alamat (`*_ptr`) di memori WebAssembly; lihat game/src/render3d/bridge.js.

use crate::combat::events::EVENT;
use crate::combat::pose::DT;
use crate::lab::battle::Battle;
use crate::lab::formulas::{self, From};
use crate::lab::morale::{self, Scene};
use crate::lab::setup::{FATIGUE_STEPS, FatigueStep, Setup};
use crate::render_buf::{ANIM, LODS, LOOK, LodLimits, MATRIX, RenderBuf};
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
    /// `setup` disusun game/src/battle/setup3d.js dari data permainan.
    pub fn new(seed: u32, units: usize, setup: &[f32]) -> Result<BattleHandle, String> {
        let setup = Setup::from_slice(setup)?;
        if units == 0 || units > 60 || units * (setup.sides[0].men + setup.sides[1].men) > 20_000 {
            return Err("jumlah unit atau prajurit di luar batas".into());
        }
        let battle = Battle::new(seed, units, setup);
        let buf = RenderBuf::new(battle.kinds());
        let limits = LodLimits { near: 14.0, mid: 55.0, max_near: 48, max_mid: 500 };
        Ok(BattleHandle { battle, buf, camera: [0.0; 19], limits })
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

    /// Detik sebelum mayat menghilang; 0 = tetap. Hanya tampilan, tidak mengubah laga.
    pub fn set_corpse_secs(&mut self, secs: f32) {
        self.battle.corpse_secs = secs;
    }

    /// Kejadian sejak `clear_events` terakhir.
    pub fn event_count(&self) -> u32 {
        self.battle.events.count
    }
    pub fn events_ptr(&self) -> *const f32 {
        self.battle.events.data.as_ptr()
    }
    pub fn clear_events(&mut self) {
        self.battle.events.clear();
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
    /// Jumlah terbanyak tiap jenis pasukan; menentukan panjang array tiap kelompok.
    pub fn capacities(&self) -> Vec<u32> {
        self.buf.kinds().iter().map(|k| k.capacity as u32).collect()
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
    /// Prajurit hidup pihak 0 dan pihak 1.
    pub fn alive(&self) -> Vec<u32> {
        self.battle.alive().to_vec()
    }
    /// 0 atau 1, atau -1 selama laga belum selesai.
    pub fn winner(&self) -> i32 {
        self.battle.winner().map_or(-1, i32::from)
    }
    pub fn hash(&self) -> String {
        format!("{:016x}", self.battle.hash())
    }
}

/// Bentuk array, supaya JavaScript tidak menyalin angkanya: [LOD, matriks, animasi, rupa, kejadian].
#[wasm_bindgen]
pub fn layout() -> Vec<u32> {
    vec![LODS as u32, MATRIX as u32, ANIM as u32, LOOK as u32, EVENT as u32]
}

#[wasm_bindgen]
pub fn ticks_per_second() -> u32 {
    (1.0 / DT).round() as u32
}

/// Rumus resmi satu per satu, supaya tests/sim3d/test_combat3d.mjs bisa membandingkannya dengan versi JavaScript.
#[wasm_bindgen]
pub fn formula(name: &str, v: &[f32]) -> Result<f32, String> {
    let need = |n: usize| if v.len() == n { Ok(()) } else { Err(format!("{name}: butuh {n} angka")) };
    let from = |x: f32| [From::Front, From::Flank, From::Rear][(x as usize).min(2)];
    Ok(match name {
        "hitChance" => {
            need(3)?;
            formulas::hit_chance(v[0], v[1], from(v[2]))
        }
        "damage" => {
            need(4)?;
            formulas::damage(v[0], v[1], v[2], v[3])
        }
        "lethality" => {
            need(2)?;
            formulas::lethality(v[0], v[1])
        }
        "wear" => {
            need(2)?;
            formulas::wear(v[0], v[1])
        }
        "chargeLeft" => {
            need(1)?;
            formulas::charge_left(v[0])
        }
        "knockdown" => {
            need(4)?;
            formulas::knockdown(v[0], v[1], v[2], v[3])
        }
        "fatigueStep" => {
            need(1 + FATIGUE_STEPS)?;
            let table = core::array::from_fn(|i| FatigueStep { from: v[i + 1], ..FatigueStep::default() });
            formulas::fatigue_step(v[0], &table) as f32
        }
        "morale" => {
            need(16)?;
            morale::target(&Scene {
                base: v[0],
                doctrine: v[1],
                secure: v[2] > 0.0,
                enemy_routs: v[3] as u32,
                friend_routs: v[4] as u32,
                men: v[5],
                start_men: v[6],
                recent_loss: v[7],
                shock: v[8],
                tired: v[9],
                engaged: v[10] > 0.0,
                dealt: v[11],
                taken: v[12],
                flanked: v[13] > 0.0,
                rear: v[14] > 0.0,
                army_loss: v[15],
            })
        }
        _ => return Err(format!("rumus {name} tidak dikenal")),
    })
}
