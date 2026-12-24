//! Tinggi tanah dari petak yang sama dengan `Ground` di game/src/battle/projection.js.

pub struct Ground {
    cols: usize,
    rows: usize,
    cell: f32,
    x0: f32,
    z0: f32,
    h: Vec<f32>,
}

impl Ground {
    /// `cell` = lebar petak dalam meter, (`x0`, `z0`) = sudut petak pertama.
    pub fn new(cols: usize, rows: usize, cell: f32, x0: f32, z0: f32, h: Vec<f32>) -> Result<Self, String> {
        if cols < 2 || rows < 2 || h.len() != cols * rows || cell <= 0.0 || h.iter().any(|v| !v.is_finite()) {
            return Err("petak tinggi tanah tidak utuh".into());
        }
        Ok(Ground { cols, rows, cell, x0, z0, h })
    }

    pub fn flat(half_width: f32, half_depth: f32) -> Self {
        Ground {
            cols: 2,
            rows: 2,
            cell: half_width.max(half_depth) * 2.0,
            x0: -half_width,
            z0: -half_depth,
            h: vec![0.0; 4],
        }
    }

    pub fn half(&self) -> (f32, f32) {
        (self.x0.abs().max(10.0), self.z0.abs().max(10.0))
    }

    pub fn height(&self, x: f32, z: f32) -> f32 {
        let fx = ((x - self.x0) / self.cell).clamp(0.0, (self.cols - 1) as f32 - 1e-3);
        let fz = ((z - self.z0) / self.cell).clamp(0.0, (self.rows - 1) as f32 - 1e-3);
        let (i, j) = (fx as usize, fz as usize);
        let (u, v) = (fx - i as f32, fz - j as f32);
        let k = j * self.cols + i;
        (self.h[k] * (1.0 - u) + self.h[k + 1] * u) * (1.0 - v)
            + (self.h[k + self.cols] * (1.0 - u) + self.h[k + self.cols + 1] * u) * v
    }

    /// Arah tegak lurus tanah.
    pub fn normal(&self, x: f32, z: f32) -> [f32; 3] {
        let d = 0.7;
        let nx = self.height(x - d, z) - self.height(x + d, z);
        let nz = self.height(x, z - d) - self.height(x, z + d);
        let l = (nx * nx + nz * nz + 4.0 * d * d).sqrt();
        [nx / l, 2.0 * d / l, nz / l]
    }
}
