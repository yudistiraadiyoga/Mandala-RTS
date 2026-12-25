//! Pintu JavaScript untuk peta kampanye. Hanya lapisan tipis, sama seperti wasm.rs.
//! Dipakai game/src/campaign3d/engine.js.

use crate::campaign_sim::fog::Fog;
use crate::campaign_sim::movement::{Costs, Mover, Paths, Zone, bit};
use crate::campaign_sim::rules::Rules;
use crate::campaign_sim::sites::{self, TREE};
use crate::campaign_sim::textures::Textures;
use crate::campaign_sim::{Land, NO_PROV, Province, Source, World};
use wasm_bindgen::prelude::*;

fn points(v: &[f32]) -> Vec<[f32; 2]> {
    v.chunks_exact(2).map(|p| [p[0], p[1]]).collect()
}

/// Bahan peta, diisi sedikit demi sedikit lalu dibangun dengan `build`.
#[wasm_bindgen]
pub struct MapSource(Source);

#[wasm_bindgen]
impl MapSource {
    #[wasm_bindgen(constructor)]
    pub fn new(width: f32, height: f32) -> MapSource {
        MapSource(Source { width, height, ..Source::default() })
    }
    pub fn land(&mut self, ring: &[f32]) {
        self.0.land.push(points(ring));
    }
    pub fn province(&mut self, x: f32, y: f32, land: u32, coastal: bool, wild: bool) {
        self.0.provinces.push(Province { x, y, land: Land::from_index(land), coastal, wild, rings: vec![] });
    }
    /// Satu cincin milik provinsi terakhir.
    pub fn ring(&mut self, ring: &[f32]) {
        if let Some(p) = self.0.provinces.last_mut() {
            p.rings.push(points(ring));
        }
    }
    pub fn range(&mut self, km: f32, half: f32, line: &[f32]) {
        self.0.ranges.push((km, half, points(line)));
    }
    pub fn plateau(&mut self, x: f32, y: f32, rx: f32, ry: f32, km: f32) {
        self.0.plateaus.push([x, y, rx, ry, km]);
    }
    pub fn volcano(&mut self, x: f32, y: f32, km: f32, half: f32) {
        self.0.volcanoes.push([x, y, km, half]);
    }
    pub fn river(&mut self, half: f32, line: &[f32]) {
        self.0.rivers.push((half, points(line)));
    }
    pub fn link(&mut self, a: u8, b: u8) {
        self.0.links.push((a, b));
    }
    pub fn build(self, costs: &[f32]) -> Result<MapHandle, String> {
        let costs = Costs::from_slice(costs)?;
        let world = World::build(&self.0)?;
        Ok(MapHandle {
            paths: Paths::new(&world.cells),
            fog: Fog::new(&world.cells),
            reach: vec![0; world.cells.flags.len()],
            tex: None,
            trees: (vec![], vec![], 0),
            map_h: self.0.height,
            world,
            costs,
        })
    }
}

#[wasm_bindgen]
pub struct MapHandle {
    world: World,
    costs: Costs,
    paths: Paths,
    fog: Fog,
    reach: Vec<u8>,
    tex: Option<Textures>,
    trees: (Vec<f32>, Vec<u32>, usize),
    map_h: f32,
}

#[wasm_bindgen]
impl MapHandle {
    /// [kolom halus, baris halus, kolom gerak, baris gerak]
    pub fn size(&self) -> Vec<u32> {
        let w = &self.world;
        vec![w.terrain.cols as u32, w.terrain.rows as u32, w.cells.cols as u32, w.cells.rows as u32]
    }

    // ---------- keterangan tempat ----------
    pub fn height_at(&self, x: f32, y: f32) -> f32 {
        self.world.terrain.height_at(x, y)
    }
    /// Nomor provinsi, atau -1 di laut.
    pub fn province_at(&self, x: f32, y: f32) -> i32 {
        let c = &self.world.cells;
        let i = c.index(x, y);
        if c.is(i, bit::LAND) && c.prov[i] != NO_PROV { i32::from(c.prov[i]) } else { -1 }
    }
    pub fn at_sea(&self, x: f32, y: f32) -> bool {
        let c = &self.world.cells;
        !c.is(c.index(x, y), bit::LAND)
    }
    /// Kelas medan, urutan `Land`.
    pub fn land_at(&self, x: f32, y: f32) -> u32 {
        self.world.terrain.land_at(&self.world.lands, x, y) as u32
    }
    pub fn passable(&self, x: f32, y: f32) -> bool {
        let c = &self.world.cells;
        let i = c.index(x, y);
        c.walkable(i) || c.sailable(i)
    }
    /// Lima tempat [x, y] per provinsi; NaN bila tidak ada.
    pub fn sites(&self) -> Vec<f32> {
        self.world.sites.iter().flatten().copied().collect()
    }
    /// Per jembatan: x, y, arah x, arah y, panjang.
    pub fn bridges(&self) -> Vec<f32> {
        self.world.bridges.iter().flat_map(|b| [b.x, b.y, b.dx, b.dy, b.length]).collect()
    }
    /// Pasangan provinsi yang dihubungkan jalan.
    pub fn roads(&self) -> Vec<u8> {
        self.world.roads.iter().flat_map(|r| [r.a, r.b]).collect()
    }

    // ---------- gerak ----------
    /// `flags`: 1 musim Barat, 2 agen, 4 langkah stepa, 8 kebal lumpur, 16 kebal salju. `zones`: x, y, jari-jari, dan 1 bila armada di laut.
    /// `goal`: kosong, atau [x, y] tempat pencarian boleh berhenti.
    #[allow(clippy::too_many_arguments)]
    pub fn explore(
        &mut self,
        x: f32,
        y: f32,
        budget: f32,
        sea: f32,
        flags: u32,
        gate: &[u8],
        road: &[f32],
        zones: &[f32],
        goal: &[f32],
    ) -> Result<(), String> {
        let n = self.world.lands.len();
        if gate.len() != n || road.len() != n {
            return Err(format!("butuh {n} angka per provinsi"));
        }
        let on = |b: u32| flags & b != 0;
        let mover =
            Mover { x, y, budget, west: on(1), agent: on(2), stride: on(4), sea, mud_proof: on(8), snow_proof: on(16) };
        let zones: Vec<Zone> =
            zones.chunks_exact(4).map(|z| Zone { x: z[0], y: z[1], r: z[2], sea: z[3] > 0.0 }).collect();
        self.paths.explore(
            &self.world.cells,
            &self.costs,
            &mover,
            gate,
            road,
            &zones,
            goal.first_chunk().map(|g: &[f32; 2]| (g[0], g[1])),
        );
        Ok(())
    }
    pub fn cost_at(&self, x: f32, y: f32) -> f32 {
        self.paths.cost_at(&self.world.cells, x, y)
    }
    /// Jejak [x, y, biaya] ke tempat terjangkau yang paling dekat dengan titik ini; kosong bila tidak ada.
    pub fn trail(&self, x: f32, y: f32, reach: f32) -> Vec<f32> {
        let c = &self.world.cells;
        self.paths.nearest(c, x, y, reach).map_or(vec![], |i| self.paths.trail(c, i).into_iter().flatten().collect())
    }
    pub fn paint_reach(&mut self, budget: f32) {
        self.paths.paint(budget, &mut self.reach);
    }
    pub fn reach_ptr(&self) -> *const u8 {
        self.reach.as_ptr()
    }

    // ---------- kabut ----------
    pub fn fog_begin(&mut self, seen: &[u8]) -> Result<(), String> {
        if seen.len() != self.world.lands.len() {
            return Err("butuh satu angka per provinsi".into());
        }
        self.fog.begin(&self.world.cells, seen);
        Ok(())
    }
    pub fn fog_circle(&mut self, x: f32, y: f32, r: f32, now: bool) {
        self.fog.circle(&self.world.cells, x, y, r, now);
    }
    pub fn fog_end(&mut self) {
        self.fog.finish(&self.world.cells);
    }
    pub fn fog_ptr(&self) -> *const u8 {
        self.fog.out.as_ptr()
    }

    // ---------- tampilan ----------
    /// Tekstur dan pohon hanya dibuat bila ada layar. Alamatnya tetap setelah ini.
    pub fn prepare_view(&mut self) {
        self.tex = Some(Textures::build(&self.world.terrain));
        self.trees = sites::trees(&self.world.terrain, self.map_h);
    }
    pub fn paint_realm(&mut self, owner: &[u8], color: &[u8]) -> Result<(), String> {
        let n = self.world.lands.len();
        if owner.len() != n || color.len() != n * 3 {
            return Err(format!("butuh {n} pemilik dan warna"));
        }
        if let Some(t) = &mut self.tex {
            t.realm(&self.world.terrain, owner, color);
        }
        Ok(())
    }
    pub fn height_ptr(&self) -> *const u16 {
        self.tex.as_ref().map_or(core::ptr::null(), |t| t.height.as_ptr())
    }
    pub fn relief_ptr(&self) -> *const u8 {
        self.tex.as_ref().map_or(core::ptr::null(), |t| t.relief.as_ptr())
    }
    pub fn cover_ptr(&self) -> *const u8 {
        self.tex.as_ref().map_or(core::ptr::null(), |t| t.cover.as_ptr())
    }
    pub fn realm_ptr(&self) -> *const u8 {
        self.tex.as_ref().map_or(core::ptr::null(), |t| t.realm.as_ptr())
    }
    pub fn trees_ptr(&self) -> *const f32 {
        self.trees.0.as_ptr()
    }
    pub fn tree_count(&self) -> usize {
        self.trees.0.len() / TREE
    }
    /// Awal tiap kotak pohon, ditambah satu angka penutup.
    pub fn tree_blocks(&self) -> Vec<u32> {
        self.trees.1.clone()
    }
    pub fn tree_columns(&self) -> usize {
        self.trees.2
    }
    pub fn hash(&self) -> String {
        format!("{:016x}", self.world.hash())
    }
}

/// Hitungan populasi, pengepungan, diplomasi, dan politik. Dibuat dari `weights()` di formulas.js.
#[wasm_bindgen]
pub struct RuleBook(Rules);

#[wasm_bindgen]
impl RuleBook {
    #[wasm_bindgen(constructor)]
    pub fn new(weights: &[f64]) -> Result<RuleBook, JsError> {
        Rules::read(weights)
            .map(RuleBook)
            .ok_or_else(|| JsError::new("Jumlah angka keseimbangan tidak cocok dengan rules.rs"))
    }
    pub fn pop_cap(&self, k: usize, level: f64, buildings: f64, capital: bool, foreign: bool) -> f64 {
        self.0.pop_cap(k, level, buildings, capital, foreign)
    }
    pub fn pop_growth(&self, k: usize, now: f64, cap: f64, plenty: f64, restless: bool, besieged: bool) -> f64 {
        self.0.pop_growth(k, now, cap, plenty, restless, besieged)
    }
    pub fn tax_loss(&self, now: f64, cap: f64) -> f64 {
        self.0.tax_loss(now, cap)
    }
    pub fn siege_food(&self, farms: f64, level: f64) -> f64 {
        self.0.siege_food(farms, level)
    }
    pub fn escalation(&self, walls: f64, guns: f64, bonus: f64) -> f64 {
        self.0.escalation(walls, guns, bonus)
    }
    pub fn work_rate(&self, men: f64, guns: f64, bonus: f64) -> f64 {
        self.0.work_rate(men, guns, bonus)
    }
    pub fn siege_step(&self, v: &[f64]) -> Result<Vec<f64>, JsError> {
        Ok(self.0.siege_step(v.try_into()?).to_vec())
    }
    pub fn wall_worth(&self, stage: usize, ladder: f64, ram: f64, tower: f64, sap: f64) -> f64 {
        self.0.wall_worth(stage, ladder, ram, tower, sap)
    }
    pub fn deal(&self, context: &[f64], items: &[f64]) -> Result<Vec<f64>, JsError> {
        Ok(self.0.deal(context.try_into()?, items))
    }
    pub fn loyalty(&self, context: &[f64]) -> Result<Vec<f64>, JsError> {
        Ok(self.0.loyalty(context.try_into()?).to_vec())
    }
    pub fn loyal_step(&self, now: f64, aim: f64) -> f64 {
        self.0.loyal_step(now, aim)
    }
    pub fn rise_chance(&self, plotting: bool, turns: f64) -> f64 {
        self.0.rise_chance(plotting, turns)
    }
}
