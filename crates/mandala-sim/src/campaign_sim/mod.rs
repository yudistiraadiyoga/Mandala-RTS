//! Kampanye di peta kontinu: bentuk daratan, jalan, gerak dengan Action Points, Zone of Control, dan kabut.
//! Satuan: x ke timur dan y ke selatan dalam satuan peta (sekitar 3,4 km), tinggi dalam satuan yang sama tetapi dilebihkan.
//! Keadaan permainan (pasukan, pemilik wilayah) tetap di game/src/core/. Bagian ini hanya menyimpan peta yang tidak berubah
//! dan menjawab pertanyaan, jadi simpanan permainan tidak perlu memuat apa pun dari sini.

pub mod fog;
pub mod movement;
pub mod noise;
pub mod raster;
pub mod roads;
pub mod rules;
pub mod sites;

pub mod terrain;
pub mod textures;

/// Kelas medan, urutannya sama dengan `TERRAIN` di game/src/data/buildings.js.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
pub enum Land {
    Paddy,
    Plain,
    Swamp,
    Hills,
    Forest,
    Desert,
    Steppe,
    Mountain,
}

impl Land {
    pub fn from_index(i: u32) -> Land {
        [Land::Paddy, Land::Plain, Land::Swamp, Land::Hills, Land::Forest, Land::Desert, Land::Steppe, Land::Mountain]
            [(i as usize).min(7)]
    }
}

pub const NO_PROV: u8 = 255;

#[derive(Clone, Debug)]
pub struct Province {
    pub x: f32,
    pub y: f32,
    pub land: Land,
    pub coastal: bool,
    /// Wilayah liar: tidak bisa dimasuki siapa pun.
    pub wild: bool,
    /// Cincin poligon, aturan genap-ganjil.
    pub rings: Vec<Vec<[f32; 2]>>,
}

/// Bahan mentah peta, disusun game/src/campaign3d/engine.js dari game/src/data/.
#[derive(Default)]
pub struct Source {
    pub width: f32,
    pub height: f32,
    pub land: Vec<Vec<[f32; 2]>>,
    pub provinces: Vec<Province>,
    /// Puncak (km), setengah lebar, titik.
    pub ranges: Vec<(f32, f32, Vec<[f32; 2]>)>,
    /// Pusat, jari-jari x dan y, tinggi (km).
    pub plateaus: Vec<[f32; 5]>,
    /// x, y, tinggi (km), jari-jari kaki.
    pub volcanoes: Vec<[f32; 4]>,
    /// Setengah lebar, titik dari hulu ke muara.
    pub rivers: Vec<(f32, Vec<[f32; 2]>)>,
    pub links: Vec<(u8, u8)>,
}

/// Peta jadi: dibuat sekali saat memuat, lalu tidak berubah.
pub struct World {
    pub terrain: terrain::Terrain,
    pub cells: movement::Cells,
    pub lands: Vec<Land>,
    pub roads: Vec<roads::Road>,
    pub bridges: Vec<roads::Bridge>,
    /// Lima tempat per provinsi, lihat `sites::Kind`.
    pub sites: Vec<[f32; 2]>,
}

impl World {
    pub fn build(src: &Source) -> Result<World, String> {
        if src.provinces.is_empty() || src.provinces.len() >= NO_PROV as usize {
            return Err("jumlah provinsi harus 1 sampai 254".into());
        }
        if !(100.0..8000.0).contains(&src.width) || !(100.0..8000.0).contains(&src.height) {
            return Err("ukuran peta di luar batas".into());
        }
        let n = src.provinces.len() as u8;
        if src.links.iter().any(|&(a, b)| a >= n || b >= n) {
            return Err("jalan menunjuk provinsi yang tidak ada".into());
        }
        let lands: Vec<Land> = src.provinces.iter().map(|p| p.land).collect();
        let cities: Vec<[f32; 2]> = src.provinces.iter().map(|p| [p.x, p.y]).collect();
        let mut terrain = terrain::Terrain::build(src);
        let mut cells = movement::Cells::build(&terrain, &lands, &cities);
        let (roads, bridges) = roads::build(&mut terrain, &mut cells, &src.provinces, &src.links);
        let sites = sites::place(&terrain, &mut cells, &src.provinces);
        for s in sites.iter().filter(|s| s[0].is_finite()) {
            terrain.level(s[0], s[1], 3.0, 7.0);
        }
        Ok(World { terrain, cells, lands, roads, bridges, sites })
    }

    /// Sidik jari peta: sama di semua sistem, supaya gerak pasukan juga sama.
    pub fn hash(&self) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        let mut eat = |v: u32| h = (h ^ u64::from(v)).wrapping_mul(0x0100_0000_01b3);
        self.terrain.height.iter().for_each(|v| eat(v.to_bits()));
        self.cells.flags.iter().zip(&self.cells.land).for_each(|(&f, &l)| eat(u32::from(f) << 8 | l as u32));
        self.sites.iter().flatten().for_each(|v| eat(if v.is_nan() { 0 } else { v.to_bits() }));
        h
    }
}

/// Garis halus melalui semua titik (Catmull-Rom), berjarak sekitar `step`.
pub fn curve(points: &[[f32; 2]], step: f32) -> Vec<[f32; 2]> {
    let n = points.len();
    if n < 2 {
        return points.to_vec();
    }
    let at = |i: isize| points[i.clamp(0, n as isize - 1) as usize];
    let mut out = vec![];
    for i in 0..n - 1 {
        let (a, b, c, d) = (at(i as isize - 1), at(i as isize), at(i as isize + 1), at(i as isize + 2));
        let len = ((c[0] - b[0]).powi(2) + (c[1] - b[1]).powi(2)).sqrt();
        let k = (len / step).ceil().max(1.0) as usize;
        for s in 0..k {
            let t = s as f32 / k as f32;
            let f = |j: usize| {
                0.5 * (2.0 * b[j]
                    + (c[j] - a[j]) * t
                    + (2.0 * a[j] - 5.0 * b[j] + 4.0 * c[j] - d[j]) * t * t
                    + (3.0 * b[j] - a[j] - 3.0 * c[j] + d[j]) * t * t * t)
            };
            out.push([f(0), f(1)]);
        }
    }
    out.push(points[n - 1]);
    out
}
