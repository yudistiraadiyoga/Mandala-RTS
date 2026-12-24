//! Peta menjadi tekstur untuk tampilan. Bentuk tiap kanal: docs/architecture/engine-3d.md.

use super::NO_PROV;
use super::raster::distance;
use super::terrain::{CELL, FAR, Terrain};

pub struct Textures {
    /// Tinggi, bilangan pecahan 16 bit.
    pub height: Vec<u16>,
    /// Normal x dan z, lekukan (128 = datar), jarak sungai.
    pub relief: Vec<u8>,
    /// Kelembapan, hutan, garapan, jarak jalan.
    pub cover: Vec<u8>,
    /// Warna wilayah dan kedekatan dengan perbatasan. Dilukis ulang oleh `realm`.
    pub realm: Vec<u8>,
}

/// Pecahan 32 bit menjadi 16 bit, dibulatkan ke bawah; cukup untuk tinggi tanah.
pub fn half(v: f32) -> u16 {
    let b = v.to_bits();
    let sign = (b >> 16 & 0x8000) as u16;
    let e = (b >> 23 & 0xff) as i32 - 112;
    if e <= 0 {
        return sign;
    }
    if e >= 31 {
        return sign | 0x7bff;
    }
    sign | (e as u16) << 10 | (b >> 13 & 0x3ff) as u16
}

fn byte(v: f32) -> u8 {
    (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8
}

impl Textures {
    pub fn build(t: &Terrain) -> Textures {
        let (cols, rows) = (t.cols, t.rows);
        let n = cols * rows;
        let mut out = Textures {
            height: t.height.iter().map(|&h| half(h)).collect(),
            relief: vec![0; n * 4],
            cover: vec![0; n * 4],
            realm: vec![0; n * 4],
        };
        let h = |c: usize, r: usize| t.height[r.min(rows - 1) * cols + c.min(cols - 1)];
        for r in 0..rows {
            for c in 0..cols {
                let i = r * cols + c;
                let (l, e) = (h(c.saturating_sub(1), r), h(c + 1, r));
                let (u, d) = (h(c, r.saturating_sub(1)), h(c, r + 1));
                let (nx, nz) = ((l - e) / (2.0 * CELL), (u - d) / (2.0 * CELL));
                let k = 1.0 / (1.0 + nx * nx + nz * nz).sqrt();
                // Lekukan pada jarak dua petak: lembah gelap, punggung terang.
                let wide = (h(c.saturating_sub(2), r) + h(c + 2, r) + h(c, r.saturating_sub(2)) + h(c, r + 2)) * 0.25;
                let bend = 0.5 + (h(c, r) - wide) * 0.22;
                out.relief[i * 4..][..4].copy_from_slice(&[
                    byte(nx * k * 0.5 + 0.5),
                    byte(nz * k * 0.5 + 0.5),
                    byte(bend),
                    byte((t.river[i] + 4.0) / (FAR + 4.0)),
                ]);
                out.cover[i * 4..][..4].copy_from_slice(&[
                    byte(t.wet[i]),
                    byte(t.forest[i]),
                    byte(t.farm[i]),
                    byte(t.road[i] / FAR),
                ]);
            }
        }
        out
    }

    /// `owner` dan `color` (r, g, b) per provinsi. Perbatasan hanya di antara pemilik yang berbeda.
    pub fn realm(&mut self, t: &Terrain, owner: &[u8], color: &[u8]) {
        let of = |i: usize| if t.prov[i] == NO_PROV { NO_PROV } else { owner[t.prov[i] as usize] };
        let (cols, n) = (t.cols, t.prov.len());
        let edge = distance(cols, t.rows, |i| {
            let o = of(i);
            o != NO_PROV
                && ((i % cols + 1 < cols && of(i + 1) != o && of(i + 1) != NO_PROV)
                    || (i + cols < n && of(i + cols) != o && of(i + cols) != NO_PROV))
        });
        // Laut memakai warna pantai terdekat supaya penghalusan tekstur tidak membuat tepi hitam.
        for i in 0..n {
            let q = &mut self.realm[i * 4..][..4];
            if t.prov[i] == NO_PROV {
                q[3] = 0;
                if i > 0 && i % cols != 0 {
                    let (a, b) = self.realm.split_at_mut(i * 4);
                    b[..3].copy_from_slice(&a[i * 4 - 4..i * 4 - 1]);
                }
                continue;
            }
            let p = t.prov[i] as usize * 3;
            q[..3].copy_from_slice(&color[p..p + 3]);
            q[3] = byte(1.0 - edge[i] / 6.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pecahan_16_bit() {
        assert_eq!(half(1.0), 0x3c00);
        assert_eq!(half(-2.0), 0xc000);
        assert_eq!(half(0.0), 0);
        assert_eq!(half(24.5), 0x4e20);
    }
}
