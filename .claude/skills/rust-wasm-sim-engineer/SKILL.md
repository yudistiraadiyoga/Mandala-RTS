---
name: rust-wasm-sim-engineer
description: Dipakai saat menulis atau mengubah simulasi Rust MANDALA di crates/mandala-sim, jembatan WebAssembly, atau build wasm-pack. Kata kunci Rust, cargo, wasm, wasm-bindgen, zero-copy, Float32Array, buffer, SIMD, determinisme, golden hash, state machine duel, memindahkan aturan JavaScript ke Rust. Bukan untuk isi rumus tempur (pakai combat-systems-architect), simulasi JavaScript lama (pakai headless-sim-architect), atau shader (pakai threejs-pbr-renderer).
---

# Rust WASM Sim Engineer

Simulasi Rust harus memberi hasil yang sama sampai bit terakhir di Windows, Linux, dan WebAssembly, tanpa alokasi saat berjalan, dan tanpa tahu apa pun tentang layar.

## Trigger/Kapan dipakai

- Menambah sistem di `crates/mandala-sim/`, atau memindahkan aturan dari `game/src/core/` dan `game/src/battle/`.
- "Hasil WASM beda dengan cargo test", "view jadi kosong", "build wasm-pack gagal".
- Menambah data per prajurit yang harus sampai ke shader.

## File Kunci Proyek

- `docs/architecture/engine-3d.md`: folder, kontrak array, anggaran. `docs/adr/002-rust-threejs-blender.md`: keputusan yang mengikat.
- `crates/mandala-sim/src/theatre/`: panggung pertempuran permainan. `crates/mandala-sim/src/lab/`: laga uji `3d.html` (`Battle::step`), bukan aturan permainan. `crates/mandala-sim/src/combat/`: jam duel, kejadian, dan gerak yang dipakai keduanya. Lihat ADR-003.
- `crates/mandala-sim/src/render_buf.rs`: pembuangan, LOD, dan penulisan array frame.
- `crates/mandala-sim/src/grid.rs`: pencarian tetangga. `crates/mandala-sim/src/rng.rs`: sama dengan `makeRng()`.
- `crates/mandala-sim/src/wasm.rs`: satu-satunya berkas yang memakai `wasm-bindgen`.
- `game/src/render3d/bridge.js`: view JavaScript dan langkah tetap.
- `crates/mandala-sim/tests/golden.txt`: sidik jari laga acuan. `tests/sim3d/test_wasm.mjs`: uji yang sama pada WASM.

## Langkah Kerja Wajib

1. Tulis tes `cargo test` untuk aturan baru lebih dulu. Untuk aturan yang dipindah, cetak angka acuan dari kode JavaScript dan pakai di tes Rust.
2. Simpan keadaan per prajurit sebagai `Vec` terpisah per field, dialokasikan sekali di `new`. Tidak ada `Vec::new`, `collect`, atau `format!` di dalam `step`.
3. Baca keadaan awal langkah (`old_*`), tulis ke keadaan baru. Hasil tidak boleh bergantung pada urutan prajurit; bila seri, menangkan nomor terkecil.
4. Pakai `math::sin`, `cos`, `atan2` dari crate ini. `f32::sin()` bawaan berbeda antar-sistem. `sqrt`, tambah, kali, dan bagi aman.
5. Mesin keadaan duel (Slice 3): satu `enum` keadaan per pasangan, durasi dalam langkah (bilangan bulat), dan satu fungsi transisi yang murni. Jangan menyimpan waktu sebagai pecahan yang dijumlahkan.
6. Data baru untuk shader:
   - tambah array di `RenderBuf`, konstanta ukurannya, dan isi `layout`;
   - tambah alamat di `wasm.rs` dan view di `refresh()`;
   - perbarui tabel kontrak di `docs/architecture/engine-3d.md`.
7. Jalankan semuanya:
   ```sh
   cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings
   npm run verify:3d
   ```
8. Bila sidik jari berubah, pastikan perubahannya memang disengaja, lalu perbarui `golden.txt` dan tulis alasannya di PR.

### Memindahkan aturan dari JavaScript

1. Pindahkan satu sistem per PR. JavaScript tetap menjadi aturan resmi sampai padanannya lolos.
2. Bandingkan dengan `rng` yang sama. `f64` di JavaScript dan `f32` di Rust tidak identik, jadi untuk rumus bandingkan dengan toleransi, dan untuk laga utuh bandingkan statistik puluhan seed.
3. Angka keseimbangan tetap satu sumber di `game/src/data/`. Kirim ke Rust sebagai array saat laga dibuat; jangan menulis ulang tabelnya di Rust.

## Anti-Pattern yang Dilarang

- `web-sys`, `js-sys`, waktu nyata, atau `getrandom` di luar `wasm.rs`.
- `HashMap` untuk keputusan simulasi: urutan isinya acak. Pakai `Vec` atau `BTreeMap`.
- `relaxed-simd`, `mul_add`, atau `fast-math`.
- Memanggil WASM per prajurit. Satu panggilan per frame, data lewat array.
- Menyimpan view `Float32Array` di luar `bridge.js`. View mati saat memori membesar.
- Menaikkan toleransi atau mengganti sidik jari hanya supaya tes hijau.

## Checklist Verifikasi

- [ ] `cargo test` dan `test_wasm.mjs` memberi sidik jari yang sama.
- [ ] Clippy bersih tanpa `#[allow]` baru.
- [ ] Alamat array tidak berpindah selama laga (tes `alamat_tidak_berpindah`).
- [ ] Biaya langkah dan tulis frame dicatat, di bawah 6 ms di komputer pemilik proyek.
- [ ] Tabel kontrak di `engine-3d.md` cocok dengan kode.
