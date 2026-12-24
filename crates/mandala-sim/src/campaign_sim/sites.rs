//! Letak bangunan ekonomi di luar kota, dan pohon. Semuanya ditentukan peta, bukan acak permainan.

use super::movement::{Cells, bit};
use super::noise::value;
use super::terrain::Terrain;
use super::{Land, NO_PROV, Province};

pub const KINDS: usize = 5;
/// Urutannya sama dengan `NODE_KINDS` di game/src/data/geo.js.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Farm,
    Harbor,
    Mine,
    Temple,
    Trade,
}
pub const ALL: [Kind; KINDS] = [Kind::Farm, Kind::Harbor, Kind::Mine, Kind::Temple, Kind::Trade];

/// Untuk tiap provinsi, lima tempat [x, y]; NaN bila tidak ada tempat yang bisa dicapai dari kota.
pub fn place(t: &Terrain, c: &mut Cells, provinces: &[Province]) -> Vec<[f32; 2]> {
    let mut out = vec![[f32::NAN; 2]; provinces.len() * KINDS];
    let mut seen = vec![u32::MAX; c.flags.len()];
    for (k, p) in provinces.iter().enumerate() {
        if p.wild {
            continue;
        }
        // Hanya tanah yang bersambung dengan kota di provinsi yang sama.
        let city = c.index(p.x, p.y);
        let mut near = vec![city];
        seen[city] = k as u32;
        let mut at = 0;
        while at < near.len() {
            let i = near[at];
            at += 1;
            c.around(i, |j, _| {
                let s = c.spot(j);
                if seen[j] != k as u32
                    && c.prov[j] == k as u8
                    && c.walkable(j)
                    && (s[0] - p.x).powi(2) + (s[1] - p.y).powi(2) < 52.0 * 52.0
                {
                    seen[j] = k as u32;
                    near.push(j);
                }
            });
        }
        let mut taken = vec![[p.x, p.y]];
        for kind in [Kind::Harbor, Kind::Mine, Kind::Farm, Kind::Trade, Kind::Temple] {
            if kind == Kind::Harbor && !p.coastal {
                continue;
            }
            let mut best: Option<(f32, [f32; 2], usize)> = None;
            // Di pulau kecil jarak antarbangunan dirapatkan.
            for gap in [13.0f32, 10.0, 7.5, 5.0] {
                for &i in &near {
                    let s = c.spot(i);
                    if taken.iter().any(|q| (q[0] - s[0]).powi(2) + (q[1] - s[1]).powi(2) < gap * gap) {
                        continue;
                    }
                    let d = ((s[0] - p.x).powi(2) + (s[1] - p.y).powi(2)).sqrt();
                    let j = t.index(s[0], s[1]);
                    let steep = t.slope(j);
                    let mut score = 3.0 * value(s[0] / 9.0, s[1] / 9.0, 200 + kind as u32) - steep * 1.5;
                    let ideal = |want: f32| -(d - want).abs() * 0.22;
                    if t.river[j] < 1.2 {
                        continue;
                    }
                    match kind {
                        Kind::Harbor => {
                            let mut sea = false;
                            c.around(i, |n, straight| sea |= straight && c.sailable(n));
                            if !sea {
                                continue;
                            }
                            score -= d * 0.4;
                        }
                        Kind::Farm => {
                            score += ideal(18.0) + 5.0 * t.farm[j] + 3.0 * t.wet[j] - steep * 4.0 - 0.15 * t.river[j]
                        }
                        Kind::Mine => {
                            score += ideal(26.0)
                                + (steep * 5.0).min(6.0)
                                + if c.land[i] == Land::Mountain { 2.0 } else { 0.0 }
                        }
                        Kind::Temple => {
                            score +=
                                ideal(20.0) + 2.0 * t.forest[j] + (t.height[j] - t.height_at(p.x, p.y)).clamp(-2.0, 3.0)
                        }
                        Kind::Trade => score += ideal(24.0) + 0.6 * (6.0 - t.road[j]).max(-4.0) - steep * 3.0,
                    }
                    if best.is_none_or(|b| score > b.0) {
                        best = Some((score, s, i));
                    }
                }
                if best.is_some() {
                    break;
                }
            }
            if let Some((_, s, i)) = best {
                out[k * KINDS + kind as usize] = s;
                taken.push(s);
                if kind == Kind::Harbor {
                    c.flags[i] |= bit::PORT;
                }
            }
        }
        if p.coastal {
            // Kota yang menempel laut juga punya dermaga.
            c.flags[city] |= bit::PORT;
        }
    }
    out
}

/// Pohon: x, tinggi, y, ukuran, putaran, jenis (0 berdaun lebar, 1 palem, 2 runjung, 3 bambu), sudah dikelompokkan per kotak 80 satuan.
pub const TREE: usize = 6;
pub const BLOCK: f32 = 80.0;

pub fn trees(t: &Terrain, map_h: f32) -> (Vec<f32>, Vec<u32>, usize) {
    let bc = (t.cols as f32 * super::terrain::CELL / BLOCK).ceil() as usize;
    let br = (t.rows as f32 * super::terrain::CELL / BLOCK).ceil() as usize;
    let mut out = vec![];
    let mut start = vec![0u32];
    const GAP: f32 = 1.95;
    let per = (BLOCK / GAP) as usize;
    for b in 0..bc * br {
        let (bx, by) = ((b % bc) as f32 * BLOCK, (b / bc) as f32 * BLOCK);
        for k in 0..per * per {
            let (gx, gy) = (bx + (k % per) as f32 * GAP, by + (k / per) as f32 * GAP);
            let r = |s: u32| value(gx * 3.71 + 0.5, gy * 3.71 + 0.5, s);
            let (x, y) = (gx + r(301) * GAP, gy + r(302) * GAP);
            let i = t.index(x, y);
            if t.height[i] < 0.15 || t.river[i] < 0.5 || t.road[i] < 1.7 || t.prov[i] == NO_PROV {
                continue;
            }
            if r(303) > t.forest[i] * 0.88 + 0.035 * t.wet[i] {
                continue;
            }
            let south = y / map_h;
            let h = t.height[i];
            let kind = if south < 0.33 || h > 8.0 {
                2.0
            } else if south > 0.52 && h < 1.4 && r(304) < 0.45 {
                1.0
            } else if south > 0.36 && r(305) < 0.16 {
                3.0
            } else if south < 0.45 && r(306) < 0.45 {
                2.0
            } else {
                0.0
            };
            out.extend_from_slice(&[
                x,
                t.height_at(x, y) - 0.05,
                y,
                0.75 + 0.6 * r(307),
                r(308) * std::f32::consts::TAU,
                kind,
            ]);
        }
        start.push((out.len() / TREE) as u32);
    }
    (out, start, bc)
}
