# ADR-002: Pindah ke 3D dengan Rust, Three.js, dan Blender

- **Status:** Diterima
- **Tanggal:** 2026-12-23
- **Tahap:** Slice 1–5
- **Diputuskan oleh:** pemilik proyek
- **Menggantikan:** [ADR-001](001-engine-choice.md)

## Konteks

Tahap 1–5 v0.4 selesai dengan HTML5 Canvas 2.5D. Pemilik proyek menaikkan sasaran menjadi 3D realistis: wajah terlihat pada semua prajurit, duel tersinkronisasi, dan peta kontinu, dengan 60 FPS untuk sekitar 4.000 prajurit.

## Keputusan

| Bagian | Pilihan | Alasan |
| --- | --- | --- |
| Simulasi | Rust di `crates/mandala-sim`, dikompilasi `wasm-pack` | Tanpa jeda GC; bisa diuji tanpa browser |
| Tampilan | Three.js, `WebGLRenderer` (WebGL2) | Terbukti jalan di GPU lama milik pemilik proyek. `WebGPURenderer` ditinjau lagi setelah Slice 3 |
| Animasi massal | Vertex Animation Texture | Tidak ada tulang yang dihitung CPU |
| Aset | Blender headless, keluar `.glb` | Bisa dibuat ulang dari skrip |
| Paket | Launcher Go tetap dipakai | Tidak perlu bundler; Three.js dimuat lewat import map |

Rincian yang mengikat:

- **Satu utas.** `SharedArrayBuffer` butuh header COOP/COEP di launcher dan membuat hasil lebih sulit dibuat deterministik. Ditinjau bila simulasi melewati 6 ms per langkah.
- **SIMD 128-bit biasa dipakai, relaxed-simd dilarang.** Yang kedua boleh memberi hasil berbeda antar-CPU.
- **Fungsi sudut dari `libm`,** bukan dari sistem operasi, supaya hasil Windows, Linux, dan WebAssembly sama sampai bit terakhir.
- **`game/wasm/` dan `game/vendor/` tidak masuk Git.** Keduanya hasil build.

## Akibat

- Selama peralihan ada dua simulasi. Simulasi JavaScript tetap menjadi aturan resmi sampai padanan Rust-nya lolos uji di Slice 3 (tempur) dan Slice 4 (kampanye). Game 2.5D tetap bisa dimainkan.
- `makeRng` di Rust sama persis dengan versi JavaScript, jadi rumus yang dipindah bisa dibandingkan angka demi angka.
- Kontributor butuh Rust dan wasm-pack untuk bagian 3D. Bagian 2.5D tetap tanpa dependensi.

## Risiko

GPU pemilik proyek adalah Intel HD 5500 dan AMD FirePro M4150 1 GB. Ukuran awal dengan WebGL2 murni, 1920×1080, 4.000 prajurit beranimasi VAT, tanpa bayangan dan tanpa LOD (Chrome 159, 2026-12-23):

| Segitiga per prajurit | Intel HD 5500 | FirePro M4150 |
| --- | --- | --- |
| 144 | 7,6 ms | 5,0 ms |
| 484 | 14,2 ms | 8,7 ms |
| 1.482 | 28,0 ms | 22,6 ms |
| 2.970 | 42,3 ms | 43,0 ms |

Artinya 60 FPS (16,7 ms) hanya masuk akal bila satu frame berisi paling banyak sekitar 1,5 juta segitiga, sudah termasuk bayangan. Wajah detail hanya bisa diberikan ke puluhan prajurit terdekat. SSAO, bloom, dan CSM harus menjadi pilihan di menu, bukan bawaan untuk komputer sekelas ini.
