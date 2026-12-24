//! Mengisi poligon ke petak, dan jarak ke tepi.

/// Bagian tiap petak yang tertutup poligon, 0..1. `SUB` garis per petak; di dalam garis, cakupannya tepat.
pub fn coverage(rings: &[Vec<[f32; 2]>], cols: usize, rows: usize, cell: f32) -> Vec<f32> {
    const SUB: usize = 4;
    let mut lines: Vec<Vec<f32>> = vec![vec![]; rows * SUB];
    let dy = cell / SUB as f32;
    for r in rings {
        for i in 0..r.len() {
            let (a, b) = (r[i], r[(i + 1) % r.len()]);
            let (lo, hi) = if a[1] < b[1] { (a, b) } else { (b, a) };
            let first = ((lo[1] / dy - 0.5).ceil().max(0.0)) as usize;
            for (k, line) in lines.iter_mut().enumerate().skip(first) {
                let y = (k as f32 + 0.5) * dy;
                if y >= hi[1] {
                    break;
                }
                line.push(lo[0] + (hi[0] - lo[0]) * (y - lo[1]) / (hi[1] - lo[1]));
            }
        }
    }
    let mut out = vec![0.0; cols * rows];
    for (k, line) in lines.iter_mut().enumerate() {
        line.sort_by(f32::total_cmp);
        let row = &mut out[k / SUB * cols..][..cols];
        for pair in line.as_chunks::<2>().0 {
            let (a, b) = ((pair[0] / cell).max(0.0), (pair[1] / cell).min(cols as f32));
            if b <= a {
                continue;
            }
            let last = (b.ceil() as usize).min(cols);
            for (c, v) in row.iter_mut().enumerate().take(last).skip(a as usize) {
                *v += ((c as f32 + 1.0).min(b) - (c as f32).max(a)).max(0.0) / SUB as f32;
            }
        }
    }
    out
}

/// Jarak kira-kira (chamfer) ke petak terdekat yang memenuhi `is`, dalam satuan petak.
pub fn distance(cols: usize, rows: usize, is: impl Fn(usize) -> bool) -> Vec<f32> {
    const D: f32 = core::f32::consts::SQRT_2;
    let mut d: Vec<f32> = (0..cols * rows).map(|i| if is(i) { 0.0 } else { 1e6 }).collect();
    for r in 0..rows {
        for c in 0..cols {
            let i = r * cols + c;
            let mut v = d[i];
            if c > 0 {
                v = v.min(d[i - 1] + 1.0);
            }
            if r > 0 {
                v = v.min(d[i - cols] + 1.0);
                if c > 0 {
                    v = v.min(d[i - cols - 1] + D);
                }
                if c + 1 < cols {
                    v = v.min(d[i - cols + 1] + D);
                }
            }
            d[i] = v;
        }
    }
    for r in (0..rows).rev() {
        for c in (0..cols).rev() {
            let i = r * cols + c;
            let mut v = d[i];
            if c + 1 < cols {
                v = v.min(d[i + 1] + 1.0);
            }
            if r + 1 < rows {
                v = v.min(d[i + cols] + 1.0);
                if c > 0 {
                    v = v.min(d[i + cols - 1] + D);
                }
                if c + 1 < cols {
                    v = v.min(d[i + cols + 1] + D);
                }
            }
            d[i] = v;
        }
    }
    d
}

/// Rata-rata bergerak ke samping lalu ke bawah, dua kali: hampir sama dengan kabur Gauss.
pub fn blur(v: &mut [f32], cols: usize, rows: usize, radius: usize) {
    let mut tmp = vec![0.0; v.len()];
    let pass = |src: &[f32], dst: &mut [f32], n: usize, lines: usize, step: usize, jump: usize| {
        let k = 1.0 / (2 * radius + 1) as f32;
        for l in 0..lines {
            let at = |i: isize| src[l * jump + i.clamp(0, n as isize - 1) as usize * step];
            let mut sum: f32 = (-(radius as isize)..=radius as isize).map(at).sum();
            for i in 0..n {
                dst[l * jump + i * step] = sum * k;
                sum += at(i as isize + radius as isize + 1) - at(i as isize - radius as isize);
            }
        }
    };
    for _ in 0..2 {
        pass(v, &mut tmp, cols, rows, 1, cols);
        pass(&tmp, v, rows, cols, cols, 1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cakupan_sama_dengan_luas_poligon() {
        let ring = vec![[3.2, 2.0], [17.7, 2.0], [17.7, 9.5], [3.2, 9.5]];
        let hole = vec![[6.0, 4.0], [8.0, 4.0], [8.0, 6.0], [6.0, 6.0]];
        let c = coverage(&[ring, hole], 20, 12, 1.0);
        assert!((c.iter().sum::<f32>() - (14.5 * 7.5 - 4.0)).abs() < 0.01);
        assert_eq!(c[4 * 20 + 6], 0.0);
        assert!((c[5 * 20 + 3] - 0.8).abs() < 1e-3);
    }

    #[test]
    fn jarak_dan_kabur() {
        let d = distance(9, 9, |i| i == 40);
        assert_eq!((d[40], d[44], d[4]), (0.0, 4.0, 4.0));
        let mut v = vec![2.0; 81];
        blur(&mut v, 9, 9, 2);
        assert!(v.iter().all(|x| (x - 2.0).abs() < 1e-4));
    }
}
