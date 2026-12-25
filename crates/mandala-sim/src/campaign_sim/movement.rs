//! Petak gerak dan pencarian jalan: Action Points, sungai, laut, angin monsun, dan Zone of Control.
//! Biaya disimpan sebagai bilangan bulat (1 AP = 16), jadi urutan antrean tidak bergantung pada pembulatan.

use super::terrain::{CELL, Terrain};
use super::{Land, NO_PROV};

pub const STEP: f32 = CELL * 2.0;
pub const UNIT: f32 = 16.0;
const NONE: u32 = u32::MAX;

/// Yang ada di satu petak gerak.
pub mod bit {
    pub const LAND: u8 = 1;
    /// Punggung gunung yang terlalu curam.
    pub const WALL: u8 = 2;
    pub const STREAM: u8 = 4;
    /// Sungai besar: hanya di jembatan.
    pub const RIVER: u8 = 8;
    pub const ROAD: u8 = 16;
    pub const BRIDGE: u8 = 32;
    pub const PORT: u8 = 64;
    /// Danau dan teluk tertutup tidak bisa dilayari.
    pub const SEA: u8 = 128;
}

pub struct Cells {
    pub cols: usize,
    pub rows: usize,
    pub flags: Vec<u8>,
    pub prov: Vec<u8>,
    pub land: Vec<Land>,
}

/// Angka dari `MOVE` di game/src/data/geo.js, dalam urutan yang disusun engine.js.
#[derive(Clone, Copy)]
pub struct Costs {
    pub per_unit: f32,
    pub terrain: [f32; 8],
    pub sea: f32,
    pub wind_with: f32,
    pub wind_against: f32,
    pub embark: f32,
    pub port: f32,
    pub ford: f32,
    pub mud: f32,
    pub snow: f32,
    pub stride: f32,
}
pub const COSTS: usize = 18;

impl Costs {
    pub fn from_slice(v: &[f32]) -> Result<Costs, String> {
        if v.len() != COSTS || v.iter().any(|x| !x.is_finite() || *x <= 0.0) {
            return Err(format!("biaya gerak: butuh {COSTS} angka positif"));
        }
        let mut terrain = [0.0; 8];
        terrain.copy_from_slice(&v[1..9]);
        Ok(Costs {
            per_unit: v[0],
            terrain,
            sea: v[9],
            wind_with: v[10],
            wind_against: v[11],
            embark: v[12],
            port: v[13],
            ford: v[14],
            mud: v[15],
            snow: v[16],
            stride: v[17],
        })
    }
}

/// Lingkaran penjagaan musuh. Armada (`sea`) hanya menjaga petak laut; pasukan dan kota hanya menjaga petak darat.
#[derive(Clone, Copy, Debug)]
pub struct Zone {
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub sea: bool,
}

/// Siapa yang bergerak dan dalam keadaan apa.
pub struct Mover {
    pub x: f32,
    pub y: f32,
    pub budget: f32,
    /// Musim Barat (Oktober–Maret): angin ke timur, lumpur di selatan, salju di utara.
    pub west: bool,
    /// Agen tidak ditahan Zone of Control, dan boleh melewati negeri mana pun.
    pub agent: bool,
    /// Pasukan berkuda kerajaan stepa.
    pub stride: bool,
    pub sea: f32,
    pub mud_proof: bool,
    pub snow_proof: bool,
}

pub struct Paths {
    cost: Vec<u32>,
    from: Vec<u32>,
    zone: Vec<u64>,
    touched: Vec<u32>,
    /// Antrean per biaya: petak yang biayanya `d` ada di `queue[d]`.
    queue: Vec<Vec<u32>>,
    zones: Vec<Zone>,
    start: u32,
    sx: f32,
    sy: f32,
}

impl Cells {
    pub fn index(&self, x: f32, y: f32) -> usize {
        let c = ((x / STEP).max(0.0) as usize).min(self.cols - 1);
        let r = ((y / STEP).max(0.0) as usize).min(self.rows - 1);
        r * self.cols + c
    }

    pub fn spot(&self, i: usize) -> [f32; 2] {
        [((i % self.cols) as f32 + 0.5) * STEP, ((i / self.cols) as f32 + 0.5) * STEP]
    }

    pub fn is(&self, i: usize, b: u8) -> bool {
        self.flags[i] & b != 0
    }

    pub fn build(t: &Terrain, lands: &[Land], cities: &[[f32; 2]]) -> Cells {
        let (cols, rows) = (t.cols.div_ceil(2), t.rows.div_ceil(2));
        let mut c = Cells {
            cols,
            rows,
            flags: vec![0; cols * rows],
            prov: vec![NO_PROV; cols * rows],
            land: vec![Land::Plain; cols * rows],
        };
        for i in 0..cols * rows {
            let (x, y) = (i % cols, i / cols);
            let (mut dry, mut lo, mut hi) = (0, f32::MAX, 0.0f32);
            for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                let j = (y * 2 + dy).min(t.rows - 1) * t.cols + (x * 2 + dx).min(t.cols - 1);
                if t.height[j] > 0.0 {
                    dry += 1;
                    lo = lo.min(t.height[j]);
                    hi = hi.max(t.height[j]);
                    if t.prov[j] != NO_PROV {
                        c.prov[i] = t.prov[j];
                    }
                }
            }
            let [px, py] = c.spot(i);
            if dry >= 2 && c.prov[i] != NO_PROV {
                c.flags[i] |= bit::LAND;
                c.land[i] = t.land_at(lands, px, py);
                if hi - lo > 3.0 {
                    c.flags[i] |= bit::WALL;
                }
            }
        }
        for p in cities {
            // Kota di pulau kecil tetap punya tanah untuk berdiri.
            let i = c.index(p[0], p[1]);
            let id = t.prov[t.index(p[0], p[1])];
            c.flags[i] = (c.flags[i] | bit::LAND) & !bit::WALL;
            if id != NO_PROV {
                c.prov[i] = id;
            }
        }
        for (_, half, line) in &t.courses {
            let kind = if *half >= 1.0 { bit::RIVER } else { bit::STREAM };
            let mut last: Option<usize> = None;
            for s in line.windows(2) {
                for k in 0..4 {
                    let f = k as f32 / 4.0;
                    let i = c.index(s[0][0] + (s[1][0] - s[0][0]) * f, s[0][1] + (s[1][1] - s[0][1]) * f);
                    if let Some(p) = last {
                        // Rantai bersisi: langkah serong ditambah satu petak, jadi sungai tidak bisa diterobos lewat sudut.
                        if p % cols != i % cols && p / cols != i / cols {
                            c.flags[p / cols * cols + i % cols] |= kind;
                        }
                    }
                    c.flags[i] |= kind;
                    last = Some(i);
                }
            }
        }
        for p in cities {
            let i = c.index(p[0], p[1]);
            c.flags[i] &= !(bit::RIVER | bit::STREAM);
        }
        c.open_sea();
        c
    }

    /// Tandai laut yang bersambung; kolam kecil tidak dihitung.
    fn open_sea(&mut self) {
        let mut seen = vec![false; self.flags.len()];
        for s in 0..self.flags.len() {
            if seen[s] || self.is(s, bit::LAND) {
                continue;
            }
            let mut list = vec![s];
            seen[s] = true;
            let mut k = 0;
            while k < list.len() {
                let i = list[k];
                k += 1;
                self.around(i, |j, straight| {
                    if straight && !seen[j] && !self.is(j, bit::LAND) {
                        seen[j] = true;
                        list.push(j);
                    }
                });
            }
            if list.len() > 700 {
                for i in list {
                    self.flags[i] |= bit::SEA;
                }
            }
        }
    }

    /// Delapan tetangga; `true` untuk yang lurus.
    pub fn around(&self, i: usize, mut f: impl FnMut(usize, bool)) {
        let (c, r) = ((i % self.cols) as i32, (i / self.cols) as i32);
        for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)] {
            let (x, y) = (c + dx, r + dy);
            if x >= 0 && y >= 0 && x < self.cols as i32 && y < self.rows as i32 {
                f(y as usize * self.cols + x as usize, dx == 0 || dy == 0);
            }
        }
    }

    /// Bisa dipijak pasukan, tanpa melihat siapa pemiliknya.
    pub fn walkable(&self, i: usize) -> bool {
        let f = self.flags[i];
        f & bit::LAND != 0 && (f & (bit::ROAD | bit::BRIDGE) != 0 || f & (bit::WALL | bit::RIVER) == 0)
    }

    pub fn sailable(&self, i: usize) -> bool {
        self.is(i, bit::SEA)
    }
}

impl Paths {
    pub fn new(cells: &Cells) -> Paths {
        let n = cells.flags.len();
        Paths {
            cost: vec![NONE; n],
            from: vec![NONE; n],
            zone: vec![0; n],
            touched: Vec::with_capacity(40_000),
            queue: vec![],
            zones: vec![],
            start: 0,
            sx: 0.0,
            sy: 0.0,
        }
    }

    /// Hitung biaya ke semua petak yang terjangkau. `gate` per provinsi: 0 tertutup, 1 boleh lewat, 2 musuh.
    /// `road` per provinsi: pengali biaya di jalan. `goal`: berhenti begitu titik ini tercapai; jejaknya sudah pasti.
    #[allow(clippy::too_many_arguments)]
    pub fn explore(
        &mut self,
        c: &Cells,
        k: &Costs,
        m: &Mover,
        gate: &[u8],
        road: &[f32],
        zones: &[Zone],
        goal: Option<(f32, f32)>,
    ) {
        for &i in &self.touched {
            self.cost[i as usize] = NONE;
            self.from[i as usize] = NONE;
            self.zone[i as usize] = 0;
        }
        self.touched.clear();
        self.zones.clear();
        (self.sx, self.sy) = (m.x, m.y);
        let far = m.budget / (k.per_unit * k.sea.min(0.4) * 0.5);
        if !m.agent {
            let gap = |z: &Zone| ((z.x - m.x).powi(2) + (z.y - m.y).powi(2)).sqrt() - z.r;
            self.zones.extend(zones.iter().filter(|z| gap(z) < far));
            // Paling banyak 64 penjagaan terdekat, satu bit untuk tiap penjagaan.
            self.zones.sort_by(|a, b| gap(a).total_cmp(&gap(b)));
            self.zones.truncate(64);
        }
        for (n, z) in self.zones.iter().enumerate() {
            let k = (z.r / STEP).ceil() as i32 + 1;
            let mid = c.index(z.x, z.y);
            let (mc, mr) = ((mid % c.cols) as i32, (mid / c.cols) as i32);
            for row in (mr - k).max(0)..(mr + k + 1).min(c.rows as i32) {
                for col in (mc - k).max(0)..(mc + k + 1).min(c.cols as i32) {
                    let i = row as usize * c.cols + col as usize;
                    let p = c.spot(i);
                    if c.is(i, bit::LAND) != z.sea && (p[0] - z.x).powi(2) + (p[1] - z.y).powi(2) < z.r * z.r {
                        if self.zone[i] == 0 {
                            self.touched.push(i as u32);
                        }
                        self.zone[i] |= 1 << n;
                    }
                }
            }
        }
        let start = c.index(m.x, m.y);
        self.start = start as u32;
        self.cost[start] = 0;
        self.touched.push(start as u32);
        let budget = (m.budget * UNIT) as u32;
        let goal = goal.map(|(x, y)| c.index(x, y));
        self.queue.iter_mut().for_each(Vec::clear);
        if self.queue.len() <= budget as usize {
            self.queue.resize_with(budget as usize + 1, Vec::new);
        }
        self.queue[0].push(start as u32);
        // Yang sudah berdiri di negeri tertutup (izin lewatnya dicabut) boleh berjalan keluar.
        let home = c.prov[start];
        let open = |i: usize| m.agent || c.prov[i] == NO_PROV || gate[c.prov[i] as usize] != 0 || c.prov[i] == home;
        // Di dalam penjagaan musuh sejak awal: boleh menjauh, tidak boleh lebih dekat.
        let mut from_center = [0.0f32; 64];
        for (n, z) in self.zones.iter().enumerate() {
            from_center[n] = (z.x - m.x).powi(2) + (z.y - m.y).powi(2);
        }
        let factor = |i: usize| -> f32 {
            let f = c.flags[i];
            if f & bit::LAND == 0 {
                return k.sea * m.sea;
            }
            let land = c.land[i];
            if f & (bit::ROAD | bit::BRIDGE) != 0 {
                let p = c.prov[i];
                return if p == NO_PROV { 1.0 } else { road[p as usize] };
            }
            let mut v = k.terrain[land as usize];
            if m.stride && matches!(land, Land::Steppe | Land::Desert) {
                v *= k.stride;
            }
            if m.west {
                let y = (i / c.cols) as f32 / c.rows as f32;
                if y > 0.55 && matches!(land, Land::Forest | Land::Swamp | Land::Paddy) && !m.mud_proof {
                    v *= k.mud;
                } else if (y < 0.36 || land == Land::Mountain) && !m.snow_proof {
                    v *= k.snow;
                }
            }
            v
        };
        // Setiap langkah berbiaya paling sedikit 1, jadi isi `queue[d]` sudah lengkap saat gilirannya tiba.
        let mut line: Vec<u32> = vec![];
        let mut d = 0;
        loop {
            let Some(i) = line.pop() else {
                while d <= budget && self.queue[d as usize].is_empty() {
                    d += 1;
                }
                if d > budget {
                    break;
                }
                core::mem::swap(&mut line, &mut self.queue[d as usize]);
                line.sort_unstable_by(|a, b| b.cmp(a)); // nomor petak terkecil lebih dulu, supaya yang seri selalu sama
                continue;
            };
            let i = i as usize;
            if d > self.cost[i] {
                continue;
            }
            if goal == Some(i) {
                break;
            }
            // Di dalam penjagaan musuh orang hanya bisa mendekat ke penjaganya (untuk menyerang), tidak bisa lewat.
            let mut held = 0u64;
            if i != start && self.zone[i] != 0 {
                let p = c.spot(i);
                for (n, z) in self.zones.iter().enumerate() {
                    let q = (z.x - p[0]).powi(2) + (z.y - p[1]).powi(2);
                    // Yang memulai dari dalam penjagaan bebas selama menjauh di sisinya sendiri.
                    let side = (p[0] - z.x) * (m.x - z.x) + (p[1] - z.y) * (m.y - z.y);
                    if self.zone[i] >> n & 1 == 1 && (from_center[n] >= z.r * z.r || q < from_center[n] || side < 0.0) {
                        held |= 1 << n;
                    }
                }
            }
            let dry = c.is(i, bit::LAND);
            let here = factor(i);
            let (cost, from, touched, queue, posts) =
                (&mut self.cost, &mut self.from, &mut self.touched, &mut self.queue, &self.zones);
            c.around(i, |j, straight| {
                if cost[j] <= d + 1 {
                    return; // langkah termurah pun tidak bisa memperbaikinya
                }
                let wet = c.is(j, bit::LAND);
                if !(if wet { c.walkable(j) } else { c.sailable(j) }) || !open(j) {
                    return;
                }
                if held != 0 {
                    let (p, q) = (c.spot(i), c.spot(j));
                    let gap = |z: &Zone, s: [f32; 2]| (z.x - s[0]).powi(2) + (z.y - s[1]).powi(2);
                    if !posts.iter().enumerate().any(|(n, z)| held >> n & 1 == 1 && gap(z, q) < gap(z, p)) {
                        return;
                    }
                }
                if !straight {
                    // Jangan menyelinap di antara dua petak yang tertutup.
                    let (a, b) = (i / c.cols * c.cols + j % c.cols, j / c.cols * c.cols + i % c.cols);
                    let pass = |q: usize| if c.is(q, bit::LAND) { c.walkable(q) } else { c.sailable(q) };
                    if !pass(a) && !pass(b) {
                        return;
                    }
                }
                let len = if straight { STEP } else { STEP * core::f32::consts::SQRT_2 };
                let mut w = len * k.per_unit * (here + factor(j)) * 0.5;
                if !dry && !wet {
                    let dx = (j % c.cols) as f32 - (i % c.cols) as f32;
                    if dx != 0.0 {
                        w *= if (dx > 0.0) == m.west { k.wind_with } else { k.wind_against };
                    }
                } else if dry != wet {
                    let port = c.is(i, bit::PORT) || c.is(j, bit::PORT);
                    w += if m.agent {
                        k.port * 0.5
                    } else if port {
                        k.port
                    } else {
                        k.embark
                    };
                }
                if c.flags[j] & (bit::STREAM | bit::RIVER) != 0
                    && c.flags[j] & (bit::ROAD | bit::BRIDGE) == 0
                    && c.flags[i] & (bit::STREAM | bit::RIVER) == 0
                    && wet
                {
                    w += k.ford;
                }
                let nd = d + ((w * UNIT) as u32).max(1);
                if nd <= budget && nd < cost[j] {
                    if cost[j] == NONE {
                        touched.push(j as u32);
                    }
                    cost[j] = nd;
                    from[j] = i as u32;
                    queue[nd as usize].push(j as u32);
                }
            });
        }
    }

    /// AP sampai ke titik ini, atau -1 bila tidak terjangkau.
    pub fn cost_at(&self, c: &Cells, x: f32, y: f32) -> f32 {
        let v = self.cost[c.index(x, y)];
        if v == NONE { -1.0 } else { v as f32 / UNIT }
    }

    /// Petak terjangkau yang paling dekat dengan titik ini, dalam jarak `reach`; yang seri memilih biaya terkecil.
    pub fn nearest(&self, c: &Cells, x: f32, y: f32, reach: f32) -> Option<usize> {
        let mid = c.index(x, y);
        if self.cost[mid] != NONE {
            return Some(mid);
        }
        let k = (reach / STEP).ceil() as i32;
        let (mc, mr) = ((mid % c.cols) as i32, (mid / c.cols) as i32);
        let mut best: Option<(f32, u32, usize)> = None;
        for row in (mr - k).max(0)..(mr + k + 1).min(c.rows as i32) {
            for col in (mc - k).max(0)..(mc + k + 1).min(c.cols as i32) {
                let i = row as usize * c.cols + col as usize;
                if self.cost[i] == NONE {
                    continue;
                }
                let p = c.spot(i);
                let d = ((p[0] - x).powi(2) + (p[1] - y).powi(2)).sqrt();
                if d <= reach && best.is_none_or(|(bd, bc, _)| (d, self.cost[i]) < (bd, bc)) {
                    best = Some((d, self.cost[i], i));
                }
            }
        }
        best.map(|b| b.2)
    }

    /// Titik-titik dari awal sampai petak ini, masing-masing [x, y, biaya].
    pub fn trail(&self, c: &Cells, to: usize) -> Vec<[f32; 3]> {
        if self.cost[to] == NONE {
            return vec![];
        }
        let mut out = vec![];
        let mut i = to as u32;
        while i != NONE {
            let p = if i == self.start { [self.sx, self.sy] } else { c.spot(i as usize) };
            out.push([p[0], p[1], self.cost[i as usize] as f32 / UNIT]);
            i = self.from[i as usize];
        }
        out.reverse();
        out
    }

    /// Lapisan jangkauan untuk tampilan: 0 di luar, 1..255 makin besar makin murah.
    pub fn paint(&self, budget: f32, out: &mut [u8]) {
        out.fill(0);
        let b = (budget * UNIT).max(1.0);
        for &i in &self.touched {
            let v = self.cost[i as usize];
            if v != NONE && v as f32 <= b {
                out[i as usize] = 255 - (v as f32 / b * 190.0) as u8;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const K: Costs = Costs {
        per_unit: 1.0,
        terrain: [1.0, 1.0, 2.0, 1.5, 1.5, 1.3, 1.0, 2.5],
        sea: 0.4,
        wind_with: 0.7,
        wind_against: 1.4,
        embark: 30.0,
        port: 10.0,
        ford: 25.0,
        mud: 1.3,
        snow: 1.4,
        stride: 0.5,
    };

    /// Dataran 40 x 20 petak; dinding gunung di kolom 20 dengan satu celah berjalan di baris 10; laut di lima baris terbawah.
    fn field() -> Cells {
        let (cols, rows) = (40, 20);
        let mut c = Cells { cols, rows, flags: vec![bit::LAND; 800], prov: vec![0; 800], land: vec![Land::Plain; 800] };
        for i in 0..800 {
            if i / cols >= 15 {
                c.flags[i] = bit::SEA;
                c.prov[i] = NO_PROV;
            } else if i % cols == 20 {
                c.flags[i] |= bit::WALL;
            }
        }
        c.flags[10 * cols + 20] |= bit::ROAD;
        c
    }
    fn at(col: usize, row: usize) -> (f32, f32) {
        ((col as f32 + 0.5) * STEP, (row as f32 + 0.5) * STEP)
    }
    fn walker(col: usize, row: usize, budget: f32) -> Mover {
        let (x, y) = at(col, row);
        Mover { x, y, budget, west: false, agent: false, stride: false, sea: 1.0, mud_proof: false, snow_proof: false }
    }
    fn cost(c: &Cells, m: &Mover, gate: u8, zones: &[Zone], col: usize, row: usize) -> f32 {
        let mut p = Paths::new(c);
        p.explore(c, &K, m, &[gate], &[1.0], zones, None);
        let (x, y) = at(col, row);
        p.cost_at(c, x, y)
    }

    #[test]
    fn celah_yang_dijaga_tidak_bisa_dilewati() {
        let mut c = field();
        c.flags.iter_mut().for_each(|f| *f &= !bit::SEA); // tanpa jalan memutar lewat laut
        let m = walker(10, 10, 500.0);
        assert!((cost(&c, &m, 1, &[], 30, 10) - 100.0).abs() < 1.0);
        let (x, y) = at(20, 10);
        let guard = [Zone { x, y, r: 16.0, sea: false }];
        assert_eq!(cost(&c, &m, 1, &guard, 30, 10), -1.0);
        assert!(cost(&c, &m, 1, &guard, 20, 10) > 0.0, "penjaganya sendiri tetap bisa diserang");
        assert!(cost(&c, &Mover { agent: true, ..walker(10, 10, 500.0) }, 1, &guard, 30, 10) > 0.0);
    }

    #[test]
    fn dari_dalam_penjagaan_hanya_bisa_menjauh() {
        let c = field();
        let (x, y) = at(12, 5);
        let guard = [Zone { x, y, r: 16.0, sea: false }];
        let m = walker(10, 5, 60.0);
        assert!(cost(&c, &m, 1, &guard, 5, 5) > 0.0);
        let straight = 25.0;
        let around = cost(&c, &m, 1, &guard, 15, 5);
        assert!(around < 0.0 || around > straight * 1.5, "{around}");
    }

    /// Selat yang dijaga armada tidak bisa dilayari terus, tetapi pasukan di darat di sebelahnya bebas lewat.
    #[test]
    fn armada_menjaga_laut_saja() {
        let mut c = field();
        c.flags[10 * 40 + 20] &= !bit::ROAD; // celah gunung ditutup: hanya laut yang menghubungkan kedua sisi
        let (x, y) = at(20, 17);
        let fleet = [Zone { x, y, r: 16.0, sea: true }];
        let (ship, foot) = (walker(10, 17, 300.0), walker(10, 14, 300.0));
        assert!(cost(&c, &ship, 1, &[], 30, 17) > 0.0);
        assert_eq!(cost(&c, &ship, 1, &fleet, 30, 17), -1.0);
        assert!(cost(&c, &ship, 1, &fleet, 20, 17) > 0.0, "armada penjaga tetap bisa diserang");
        assert_eq!(cost(&c, &foot, 1, &fleet, 19, 14), cost(&c, &foot, 1, &[], 19, 14));
        let camp = [Zone { sea: false, ..fleet[0] }];
        assert_eq!(
            cost(&c, &ship, 1, &camp, 30, 17),
            cost(&c, &ship, 1, &[], 30, 17),
            "pasukan di pantai tidak menahan kapal"
        );
    }

    /// Berhenti di tujuan menghemat waktu, tetapi jejaknya harus sama persis dengan pencarian penuh.
    #[test]
    fn berhenti_di_tujuan_tidak_mengubah_jejak() {
        let c = field();
        let m = walker(10, 10, 500.0);
        let (mut whole, mut short) = (Paths::new(&c), Paths::new(&c));
        whole.explore(&c, &K, &m, &[1], &[1.0], &[], None);
        for to in [(30, 10), (3, 2), (35, 18), (12, 11)] {
            let i = c.index(at(to.0, to.1).0, at(to.0, to.1).1);
            short.explore(&c, &K, &m, &[1], &[1.0], &[], Some(at(to.0, to.1)));
            assert!(whole.trail(&c, i).len() > 1);
            assert_eq!(whole.trail(&c, i), short.trail(&c, i));
        }
    }

    #[test]
    fn laut_angin_dan_negeri_tertutup() {
        let c = field();
        let east = cost(&c, &walker(10, 14, 500.0), 1, &[], 30, 17);
        let west = cost(&c, &walker(30, 14, 500.0), 1, &[], 10, 17);
        assert!(east > west, "musim Timur mendorong kapal ke barat: {east} {west}");
        assert!(cost(&c, &walker(10, 14, 500.0), 1, &[], 10, 15) > K.embark);
        let mut two = field();
        two.prov.iter_mut().enumerate().for_each(|(i, p)| {
            if i % 40 > 12 && *p == 0 {
                *p = 1;
            }
        });
        let mut p = Paths::new(&two);
        let m = walker(10, 5, 200.0);
        let (x, y) = at(15, 5);
        p.explore(&two, &K, &m, &[1, 0], &[1.0, 1.0], &[], None);
        assert_eq!(p.cost_at(&two, x, y), -1.0);
        p.explore(&two, &K, &m, &[1, 2], &[1.0, 1.0], &[], None);
        assert_eq!(p.cost_at(&two, x, y), 25.0);
        let near = p.nearest(&two, x, y, 1.0).unwrap();
        let trail = p.trail(&two, near);
        assert_eq!((trail.len(), trail[0][2], trail[5][2]), (6, 0.0, 25.0));
    }
}
