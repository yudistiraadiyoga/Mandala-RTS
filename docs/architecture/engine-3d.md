# Arsitektur 3D

Keputusannya ada di [ADR-002](../adr/002-rust-threejs-blender.md). Dokumen ini menjelaskan bentuk folder, kontrak data, dan anggaran.

## Folder

Tanda ○ berarti belum dibuat, dengan slice yang akan membuatnya.

| Tempat | Isi |
| --- | --- |
| `crates/mandala-sim/src/` | Simulasi Rust: `battle_sim`, `render_buf`, `grid`, `rng`, `math`. `wasm.rs` hanya pintu ke JavaScript |
| ○ `crates/mandala-sim/src/combat/` | Duel, rumus tempur, moral, kejadian gore (Slice 3) |
| ○ `crates/mandala-sim/src/campaign_sim/` | Peta kontinu, AP, Zone of Control, ekonomi (Slice 4) |
| `game/src/render3d/` | `bridge.js` (memori WASM), `crowd.js` (prajurit instanced), `vat.js`, `stage.js`, `main.js`, `bench.js` |
| ○ `game/assets/models/` | `.glb` dan VAT dari Blender (Slice 2) |
| ○ `tools/blender/` | Skrip `bpy`: wajah, badan, senjata, bangunan, bake VAT (Slice 2) |
| `tests/sim3d/` | Tes hasil WebAssembly dan jembatan di Node |
| `game/wasm/`, `game/vendor/` | Hasil build, tidak masuk Git |

## Kontrak data per frame

`SimBridge.frame()` menulis kamera ke memori WASM, menjalankan langkah simulasi yang tertunda, lalu memanggil `write_frame`. Rust membuang prajurit di luar pandangan, membagi sisanya ke tiga LOD, dan menulis array rapat. `InstancedMesh` memakai view ke array itu, jadi tidak ada salinan di CPU. Pengiriman ke GPU tetap terjadi, hanya sepanjang jumlah yang terlihat.

| Array | Isi per prajurit |
| --- | --- |
| `matrix` | Matriks 4×4, urut kolom |
| `anim` | nomor klip, fase 0..1, ekspresi wajah (0 fokus, 1 teriak, 2 sakit, 3 panik, 4 gugur), noda darah 0..1 |
| `look` | pihak, variasi tetap 0..1 |
| `count` | Jumlah prajurit per LOD |

- Tiap LOD punya ruang sendiri sebesar jumlah seluruh prajurit, jadi alamatnya tetap.
- Bila memori WASM membesar, semua view lama kosong. `refresh()` mendeteksinya dan `Crowd.update(true)` mengganti view.
- Decal darah, mayat, dan antrean kejadian gore ditambahkan di Slice 3 sebagai array baru dengan pola yang sama.
- Prajurit di luar pandangan juga tidak membuat bayangan. Batas buangnya dilonggarkan 1,4 m.

Satuan meter dan detik; x kanan, y atas, z ke arah kamera awal. Langkah simulasi tetap 0,05 detik; tampilan menginterpolasi di antaranya.

## Anggaran 60 FPS

| Hal | Batas |
| --- | --- |
| Segitiga per frame, termasuk bayangan | 1,5 juta |
| LOD0 (wajah detail, di bawah 14 m) | 48 prajurit, 6.000 segitiga |
| LOD1 (di bawah 55 m) | 500 prajurit, 900 segitiga |
| LOD2 | sisanya, 120 segitiga |
| Waktu GPU | 12 ms, supaya tersisa ruang saat laptop panas |
| Panggilan gambar prajurit | 1 per LOD per jenis model, ditambah bayangan |
| Simulasi per langkah + tulis frame | 6 ms |
| Memori GPU | 600 MB |

Jumlah LOD0 dan LOD1 dijaga Rust: bila kerumunan di dekat kamera terlalu padat, batas jaraknya maju otomatis.

Yang terbukti paling berpengaruh di GPU acuan, dengan prajurit sementara:

- Biaya terbesar adalah mewarnai piksel, bukan jumlah segitiga. `MeshStandardMaterial` pada tanah seluas layar saja memakan 7–8 ms; `MeshLambertMaterial` sekitar separuhnya. PBR penuh hanya untuk LOD0.
- Prajurit ditulis dari yang terdekat dan tanah digambar terakhir, supaya piksel yang tertutup tidak diwarnai.
- Bayangan memakai model satu LOD lebih sederhana.
- LOD2 dan bayangan membaca satu frame VAT, tanpa penghalusan.

Hasil Slice 1 dengan prajurit sementara (FirePro M4150, Chrome 159, 1902×984, 4.000 prajurit, 2026-12-23, beban CPU dari program lain sekitar 40% sebelum diukur):

| Adegan | FPS | Frame telat dari 300 | GPU | CPU + GPU |
| --- | --- | --- | --- | --- |
| Jauh, semua prajurit terlihat | 59,9 | 1 | 6,6 ms | 12,0 ms |
| Tengah | 59,9 | 2 | 8,2 ms | 13,8 ms |
| Dekat, di tengah barisan | 60,1 | 0 | 11,3 ms | 17,0 ms |

Ruangnya tipis: pada pengukuran lain di hari yang sama, saat beban CPU lebih berat, adegan yang sama turun sampai 46 FPS (sekali 22 FPS).

`npm run bench:3d` mencetak dua angka: `kerja` (CPU dan GPU, ikut naik bila program lain sibuk) dan `GPU` (lebih tahan gangguan). Tutup program lain sebelum menyimpulkan FPS.

## Memasang alat

| Alat | Versi |
| --- | --- |
| Rust | Dipilih `rust-toolchain.toml` |
| wasm-pack | 0.15.2 |
| Node | 22 atau lebih baru |

Di Windows tanpa Visual Studio, pasang rustup dengan host `x86_64-pc-windows-gnu`. Bila alat dipasang di luar PATH, isi `MANDALA_TOOLS` dengan folder yang memuat `cargo/`, `rustup/`, dan `bin/`.

```sh
npm ci && npm run vendor      # Three.js ke game/vendor/
npm run build:wasm            # Rust ke game/wasm/
npm run dev                   # buka http://localhost:8000/3d.html
npm run verify:3d             # cargo test, build, tes WASM
npm run bench:3d              # FPS di kartu grafis asli
```

## Determinisme

`crates/mandala-sim/tests/golden.txt` menyimpan sidik jari laga acuan. `cargo test` mengujinya pada kode asli, `test_wasm.mjs` mengujinya pada WebAssembly. Bila aturan sengaja diubah, perbarui berkas itu dan jelaskan di PR.
