//! Jalan antarkota. Jalan mencari celah gunung dan tempat menyeberang; di sanalah medan bisa dilewati,
//! jadi celah dan jembatan menjadi titik sempit yang bisa dijaga.

use super::movement::{Cells, STEP, bit};
use super::terrain::Terrain;
use super::{Land, NO_PROV, Province};
use std::cmp::Reverse;
use std::collections::BinaryHeap;

pub struct Bridge {
    pub x: f32,
    pub y: f32,
    /// Arah jalan.
    pub dx: f32,
    pub dy: f32,
    pub length: f32,
}

pub struct Road {
    pub a: u8,
    pub b: u8,
    pub path: Vec<[f32; 2]>,
}

pub fn build(t: &mut Terrain, c: &mut Cells, provinces: &[Province], links: &[(u8, u8)]) -> (Vec<Road>, Vec<Bridge>) {
    let n = c.flags.len();
    let (mut cost, mut from, mut used) = (vec![u32::MAX; n], vec![u32::MAX; n], Vec::with_capacity(60_000));
    let mut roads = vec![];
    // Yang pendek dulu: jalan panjang lalu memakai jalan yang sudah ada.
    let mut order: Vec<(u32, u8, u8)> = links
        .iter()
        .map(|&(a, b)| {
            let (p, q) = (&provinces[a as usize], &provinces[b as usize]);
            (((p.x - q.x).powi(2) + (p.y - q.y).powi(2)).sqrt() as u32, a, b)
        })
        .collect();
    order.sort_unstable();
    for (_, a, b) in order {
        let (p, q) = (&provinces[a as usize], &provinces[b as usize]);
        let (start, goal) = (c.index(p.x, p.y), c.index(q.x, q.y));
        let g = c.spot(goal);
        for &i in &used {
            cost[i as usize] = u32::MAX;
            from[i as usize] = u32::MAX;
        }
        used.clear();
        let mut heap = BinaryHeap::new();
        // Taksiran sisa memakai biaya termurah (jalan yang sudah ada), supaya hasilnya tetap yang terbaik.
        let guess = |i: usize| {
            let s = c.spot(i);
            (((s[0] - g[0]).powi(2) + (s[1] - g[1]).powi(2)).sqrt() * 16.0 * 0.45) as u32
        };
        cost[start] = 0;
        used.push(start as u32);
        heap.push(Reverse((guess(start), 0u32, start as u32)));
        while let Some(Reverse((_, d, i))) = heap.pop() {
            let i = i as usize;
            if d > cost[i] {
                continue;
            }
            if i == goal {
                break;
            }
            c.around(i, |j, straight| {
                let f = c.flags[j];
                if f & bit::LAND == 0 || c.prov[j] == NO_PROV || provinces[c.prov[j] as usize].wild {
                    return;
                }
                let mut w = match c.land[j] {
                    Land::Plain | Land::Paddy | Land::Steppe => 1.0,
                    Land::Desert | Land::Forest => 1.3,
                    Land::Hills | Land::Swamp => 1.7,
                    Land::Mountain => 3.2,
                };
                if f & bit::ROAD != 0 {
                    w = 0.45;
                } else if f & bit::WALL != 0 {
                    w = 11.0;
                }
                let mut v = w * if straight { STEP } else { STEP * 1.42 };
                if f & bit::ROAD == 0 {
                    if f & bit::RIVER != 0 {
                        v += 34.0;
                    } else if f & bit::STREAM != 0 {
                        v += 16.0;
                    }
                }
                let nd = d + (v * 16.0) as u32;
                if nd < cost[j] {
                    if cost[j] == u32::MAX {
                        used.push(j as u32);
                    }
                    cost[j] = nd;
                    from[j] = i as u32;
                    heap.push(Reverse((nd + guess(j), nd, j as u32)));
                }
            });
        }
        if cost[goal] == u32::MAX {
            continue; // hanya terhubung lewat laut
        }
        let mut cells = vec![goal];
        while from[cells[cells.len() - 1]] != u32::MAX {
            cells.push(from[cells[cells.len() - 1]] as usize);
        }
        cells.reverse();
        for &i in &cells {
            c.flags[i] |= bit::ROAD;
        }
        let mut path: Vec<[f32; 2]> = cells.iter().map(|&i| c.spot(i)).collect();
        path[0] = [p.x, p.y];
        *path.last_mut().unwrap() = [q.x, q.y];
        roads.push(Road { a, b, path: relax(&path) });
    }
    let mut bridges: Vec<Bridge> = vec![];
    for r in &roads {
        t.pave(&r.path);
        crossings(t, &r.path, &mut bridges);
    }
    for b in &bridges {
        let i = c.index(b.x, b.y);
        c.flags[i] |= bit::BRIDGE | bit::ROAD;
    }
    (roads, bridges)
}

/// Haluskan sudut petak; ujungnya tetap.
fn relax(path: &[[f32; 2]]) -> Vec<[f32; 2]> {
    let mut p = path.to_vec();
    for _ in 0..3 {
        for i in 1..p.len().saturating_sub(1) {
            for k in 0..2 {
                p[i][k] = (p[i - 1][k] + 2.0 * p[i][k] + p[i + 1][k]) * 0.25;
            }
        }
    }
    p
}

/// Tempat jalan menyeberangi sungai, satu jembatan per penyeberangan.
fn crossings(t: &Terrain, path: &[[f32; 2]], out: &mut Vec<Bridge>) {
    let line = super::curve(path, 0.8);
    let wet = |p: &[f32; 2]| t.river[t.index(p[0], p[1])] < 0.3;
    let mut i = 0;
    while i < line.len() {
        if !wet(&line[i]) {
            i += 1;
            continue;
        }
        let from = i;
        while i < line.len() && wet(&line[i]) {
            i += 1;
        }
        let (a, b) = (line[from.saturating_sub(2)], line[(i + 1).min(line.len() - 1)]);
        let len = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt().max(0.1);
        let (x, y) = ((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5);
        if len < 26.0 && out.iter().all(|q| (q.x - x).powi(2) + (q.y - y).powi(2) > 36.0) {
            out.push(Bridge { x, y, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len, length: len });
        }
    }
}
