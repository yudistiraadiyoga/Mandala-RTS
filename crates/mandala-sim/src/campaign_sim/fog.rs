//! Kabut: petak yang terlihat pemain, dilukis ulang setiap kali pasukan atau wilayah berubah.

use super::NO_PROV;
use super::movement::{Cells, STEP};
use super::raster::blur;

pub struct Fog {
    raw: Vec<f32>,
    /// 0 tertutup, 255 terlihat; tepinya halus.
    pub out: Vec<u8>,
}

impl Fog {
    pub fn new(c: &Cells) -> Fog {
        Fog { raw: vec![0.0; c.flags.len()], out: vec![0; c.flags.len()] }
    }

    /// Mulai dari provinsi yang terlihat penuh (`seen` per provinsi).
    pub fn begin(&mut self, c: &Cells, seen: &[u8]) {
        for (v, &p) in self.raw.iter_mut().zip(&c.prov) {
            *v = if p != NO_PROV && seen[p as usize] != 0 { 1.0 } else { 0.0 };
        }
    }

    pub fn circle(&mut self, c: &Cells, x: f32, y: f32, r: f32) {
        let k = (r / STEP).ceil() as i32 + 1;
        let mid = c.index(x, y);
        let (mc, mr) = ((mid % c.cols) as i32, (mid / c.cols) as i32);
        for row in (mr - k).max(0)..(mr + k + 1).min(c.rows as i32) {
            for col in (mc - k).max(0)..(mc + k + 1).min(c.cols as i32) {
                let i = row as usize * c.cols + col as usize;
                let p = c.spot(i);
                if (p[0] - x).powi(2) + (p[1] - y).powi(2) < r * r {
                    self.raw[i] = 1.0;
                }
            }
        }
    }

    pub fn finish(&mut self, c: &Cells) {
        blur(&mut self.raw, c.cols, c.rows, 2);
        for (o, v) in self.out.iter_mut().zip(&self.raw) {
            *o = (v.clamp(0.0, 1.0) * 255.0) as u8;
        }
    }
}
