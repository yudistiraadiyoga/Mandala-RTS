//! Petak untuk mencari tetangga tanpa membandingkan semua pasangan. Dibangun ulang tiap langkah dengan counting sort,
//! jadi urutan isi petak hanya bergantung pada nomor prajurit. Tidak ada alokasi setelah `new`.

pub struct Grid {
    cell: f32,
    min_x: f32,
    min_z: f32,
    cols: usize,
    rows: usize,
    start: Vec<u32>,
    items: Vec<u32>,
    cell_of: Vec<u32>,
    /// Posisi disalin menurut urutan petak, supaya tetangga berdampingan di memori.
    x: Vec<f32>,
    z: Vec<f32>,
}

impl Grid {
    pub fn new(half_width: f32, half_depth: f32, cell: f32, capacity: usize) -> Self {
        let cols = (half_width * 2.0 / cell).ceil() as usize + 1;
        let rows = (half_depth * 2.0 / cell).ceil() as usize + 1;
        Grid {
            cell,
            min_x: -half_width,
            min_z: -half_depth,
            cols,
            rows,
            start: vec![0; cols * rows + 1],
            items: vec![0; capacity],
            cell_of: vec![0; capacity],
            x: vec![0.0; capacity],
            z: vec![0.0; capacity],
        }
    }

    fn col(&self, x: f32) -> usize {
        (((x - self.min_x) / self.cell).max(0.0) as usize).min(self.cols - 1)
    }

    fn row(&self, z: f32) -> usize {
        (((z - self.min_z) / self.cell).max(0.0) as usize).min(self.rows - 1)
    }

    pub fn rebuild(&mut self, x: &[f32], z: &[f32]) {
        self.start.fill(0);
        for i in 0..x.len() {
            let c = self.row(z[i]) * self.cols + self.col(x[i]);
            self.cell_of[i] = c as u32;
            self.start[c + 1] += 1;
        }
        for c in 1..self.start.len() {
            self.start[c] += self.start[c - 1];
        }
        // Isi dari belakang supaya nomor di dalam satu petak tetap urut naik; `start` kembali ke awal petak setelah selesai.
        for i in (0..x.len()).rev() {
            let c = self.cell_of[i] as usize + 1;
            self.start[c] -= 1;
            let at = self.start[c] as usize;
            self.items[at] = i as u32;
            self.x[at] = x[i];
            self.z[at] = z[i];
        }
        // Setelah pengisian, start[c + 1] adalah awal petak c. Geser satu supaya start[c]..start[c + 1] kembali berlaku.
        self.start.copy_within(1.., 0);
        let last = self.start.len() - 1;
        self.start[last] = x.len() as u32;
    }

    /// Panggil `f(nomor, x, z)` untuk setiap prajurit di petak yang menyentuh kotak `r` di sekitar titik ini.
    pub fn near(&self, x: f32, z: f32, r: f32, mut f: impl FnMut(usize, f32, f32)) {
        let (c0, c1) = (self.col(x - r), self.col(x + r));
        for row in self.row(z - r)..=self.row(z + r) {
            let a = self.start[row * self.cols + c0] as usize;
            let b = self.start[row * self.cols + c1 + 1] as usize;
            for ((&i, &px), &pz) in self.items[a..b].iter().zip(&self.x[a..b]).zip(&self.z[a..b]) {
                f(i as usize, px, pz);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rng::Rng;

    #[test]
    fn sama_dengan_mencari_satu_per_satu() {
        let mut r = Rng::new(5);
        let n = 600;
        let x: Vec<f32> = (0..n).map(|_| r.range(-60.0, 60.0)).collect(); // sebagian di luar batas petak
        let z: Vec<f32> = (0..n).map(|_| r.range(-40.0, 40.0)).collect();
        let mut g = Grid::new(50.0, 30.0, 2.0, n);
        for _ in 0..2 {
            g.rebuild(&x, &z);
            for i in 0..n {
                let hit = |j: usize| (x[j] - x[i]).powi(2) + (z[j] - z[i]).powi(2) < 9.0;
                let mut got = vec![];
                g.near(x[i], z[i], 3.0, |j, px, pz| {
                    assert_eq!((px, pz), (x[j], z[j]));
                    if hit(j) {
                        got.push(j);
                    }
                });
                got.sort_unstable();
                assert_eq!(got, (0..n).filter(|&j| hit(j)).collect::<Vec<_>>());
            }
        }
    }
}
