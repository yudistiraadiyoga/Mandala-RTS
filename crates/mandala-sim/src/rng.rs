//! Acak yang sama persis dengan `makeRng(seed)` di game/src/core/util.js, supaya aturan yang dipindah dari JavaScript
//! bisa dibandingkan angka demi angka.

#[derive(Clone, Debug)]
pub struct Rng(u32);

impl Rng {
    pub fn new(seed: u32) -> Self {
        Rng(seed)
    }

    pub fn state(&self) -> u32 {
        self.0
    }

    pub fn next_u32(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x6D2B_79F5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        t ^ (t >> 14)
    }

    /// Angka 0..1, sama dengan memanggil `rng()` di JavaScript.
    pub fn unit(&mut self) -> f64 {
        f64::from(self.next_u32()) / 4_294_967_296.0
    }

    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + self.unit() as f32 * (b - a)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Angka acuan dicetak oleh makeRng() di game/src/core/util.js.
    #[test]
    fn sama_dengan_javascript() {
        for (seed, want) in [
            (1, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522, 0.9810509674716741]),
            (42, [0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693]),
            (123_456_789, [0.2577907438389957, 0.9707721115555614, 0.7853280142880976, 0.20616457983851433]),
        ] {
            let mut r = Rng::new(seed);
            assert_eq!([r.unit(), r.unit(), r.unit(), r.unit()], want, "seed {seed}");
        }
    }
}
