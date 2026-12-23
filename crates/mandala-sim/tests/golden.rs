//! Sidik jari laga acuan. Tes yang sama dijalankan pada hasil WebAssembly oleh tests/sim3d/test_wasm.mjs, jadi kedua
//! hasil terbukti sama sampai bit terakhir. Bila aturan simulasi sengaja diubah, perbarui golden.txt dan catat di PR.

use mandala_sim::battle_sim::Battle;

#[test]
fn laga_acuan() {
    let mut out = String::new();
    for seed in [1u32, 42] {
        let mut b = Battle::new(seed, 20, 100);
        for _ in 0..600 {
            b.step();
        }
        out += &format!("{seed} 600 {:016x}\n", b.hash());
    }
    assert_eq!(out, include_str!("golden.txt"), "\nhasil sekarang:\n{out}");
}
