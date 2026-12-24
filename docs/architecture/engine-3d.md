# Arsitektur 3D

Keputusannya ada di [ADR-002](../adr/002-rust-threejs-blender.md). Dokumen ini menjelaskan bentuk folder, kontrak data, dan anggaran.

## Folder

Tanda ○ berarti belum dibuat, dengan slice yang akan membuatnya.

| Tempat | Isi |
| --- | --- |
| `crates/mandala-sim/src/` | Simulasi Rust: `battle_sim`, `render_buf`, `grid`, `rng`, `math`. `wasm.rs` hanya pintu ke JavaScript |
| `crates/mandala-sim/src/combat/` | `duel` (jam dan keadaan duel), `fight` (pasangan, dadu, akibat), `army` (unit, taktik, kabur), `formulas`, `morale`, `events` (kejadian gore), `setup` (angka dari JavaScript) |
| `crates/mandala-sim/src/campaign_sim/` | `terrain` dan `noise` (daratan), `movement` (AP, Zone of Control), `roads`, `sites`, `fog`, `textures`, `rules` (populasi, pengepungan, diplomasi, politik). Pintunya `wasm_map.rs` |
| `game/src/campaign3d/` | `engine.js` (memuat Rust), `view3d.js` (pengganti `MapView`), `land.js` dan `ground.js` (daratan), `trees.js`, `town.js`, `pieces.js` (miniatur), `air.js`, `lanes.js` |
| `game/src/render3d/` | `bridge.js` (memori WASM), `soldier.js` (memuat `.glb`), `vat.js`, `surface.js` (kulit, bahan, warna faksi), `crowd.js` (prajurit instanced), `gore.js` (darah, noda, benda lepas), `pacer.js` (penjaga kelancaran), `panel.js` (panel laga), `portrait.js` (potret), `lineup.js`, `stage.js`, `main.js`, `bench.js` |
| `game/assets/models/` | `.glb` dan tekstur WebP hasil Blender; masuk Git, jadi pemain dan CI tidak butuh Blender |
| `tools/blender/` | `face_gen.py` (wajah), `armor_gen.py` (badan, zirah, senjata), `rig.py` (tulang, gerak), `textures.py`, `figures3d.py` (tokoh), `build_soldiers.py` (ekspor) |
| `tests/sim3d/` | Tes hasil WebAssembly dan jembatan di Node |
| `game/wasm/`, `game/vendor/` | Hasil build, tidak masuk Git |

## Kontrak data per frame

`SimBridge.frame()` menulis kamera ke memori WASM, menjalankan langkah simulasi yang tertunda, lalu memanggil `write_frame`. Rust membuang prajurit di luar pandangan, membagi sisanya ke enam kelompok (jenis model × 3 LOD), dan menulis array rapat. `InstancedMesh` memakai view ke array itu, jadi tidak ada salinan di CPU. Pengiriman ke GPU tetap terjadi, hanya sepanjang jumlah yang terlihat.

| Array | Isi per prajurit |
| --- | --- |
| `matrix` | Matriks 4×4, urut kolom |
| `anim` | nomor klip, fase 0..1, ekspresi wajah (0 fokus, 1 teriak, 2 sakit, 3 panik, 4 gugur), noda darah 0..1 |
| `look` | pihak, variasi tetap 0..1, bagian tubuh yang terlepas (bit, lihat `events::part`) |
| `count` | Jumlah prajurit per kelompok; nomor kelompok = jenis × 3 + LOD |

- Tiap kelompok punya ruang sendiri sebesar jumlah seluruh prajurit, jadi alamatnya tetap.
- Bila memori WASM membesar, semua view lama kosong. `refresh()` mendeteksinya dan `Crowd.update(true)` mengganti view.
- Kejadian (tangkisan, tahanan perisai, luka, kematian, tubuh jatuh) keluar sebagai antrean 10 angka per kejadian, `events_ptr`, paling banyak 512. Tampilan membacanya sekali per frame lalu mengosongkannya.
- Mayat tetap ditulis di array yang sama dengan prajurit hidup, dengan LOD yang lebih cepat turun.
- Prajurit di luar pandangan juga tidak membuat bayangan. Batas buangnya dilonggarkan 1,4 m.

## Laga

- **Angka unit berasal dari JavaScript.** `game/src/battle/setup3d.js` mengirim angka unit, taktik, moral, dan kelelahan dari `game/src/data/` ke Rust, jadi tidak ada tabel kedua. `npm run setup:3d` menulis contohnya untuk tes Rust.
- **Rumus dibandingkan otomatis.** `test_combat3d.mjs` menghitung 6.000 contoh acak rumus dan moral di Rust dan JavaScript, lalu membandingkan lama laga, pemenang, dan sisa pasukan pada lima pasangan unit.
- **Duel:** hasil pukulan dilempar dulu, baru geraknya dipilih. Kedua prajurit berdiri 2,1 m dan memakai jam yang sama; senjata menyentuh sasaran pada fase 0,41. Angka itu ada di `duel.rs` dan `rig.py`, dan skrip Blender berhenti bila ujung senjata meleset lebih dari 7 cm.
- **Gore hanya tampilan.** Sidik jari laga sama pada tingkat Off, Sedang, dan Penuh. Noda tanah dicap ke satu tekstur 2048×1024, jadi biayanya tetap berapa pun jumlahnya. Tetes darah dan benda lepas memakai cincin berukuran tetap.
- **Mencoba laga:** `3d.html?units=20&men=100,100&taktik=supit,samurai&gore=penuh&laju=0.25`. Taktik Majapahit: `supit`, `garuda`, `tulughma`; Ashikaga: `samurai`, `tulughma`.
- **Belum ada di 3D:** panglima, kavaleri, pemanah, gajah, dan meriam (Slice 5). Karena itu bonus Tulughma dan bonus penuh Garuda belum bisa tercapai; gerak barisannya sudah.

## Peta kampanye

- **Keadaan permainan tetap di `game/src/core/`.** Rust menyimpan peta yang tidak berubah dan menjawab pertanyaan lewat `core/geo.js`, jadi simpanan tidak memuat isi Rust.
- **Rumus kampanye** ada di `core/formulas.js` dan `rules.rs`. Angkanya dikirim dari `game/src/data/` lewat `weights()`; urutannya harus sama di kedua berkas. `test_rules.mjs` membandingkan hasilnya.
- **Daratan dilukis sekali** ke petak clipmap (`ground.js`), lalu disalin tiap frame. Laut, kabut, dan batas wilayah tetap dihitung per frame.
- **Bayangan dua contoh** (`render3d/shadow.js`) dipakai peta dan pertempuran.
- **Mengukur:** `node tools/bench-3d.mjs --peta`. Hasil 2026-12-24 di FirePro M4150, 1902×984: keenam sudut uji 59,7–60,1 FPS, GPU 5,4–8,1 ms.
- **Tes antarmuka:** `python tests/ui/ui_peta3d.py`.

## Model prajurit

`npm run build:models` menjalankan Blender tanpa layar. Tiap faksi menghasilkan dua `.glb`:

| Berkas | Isi |
| --- | --- |
| `<faksi>.glb` | Rig 18 tulang, 12 klip 16 frame (`idle`, `walk`, `run`, `guard`, `attack`, `parry`, `block`, `dodge`, `hurt`, `finish`, `die_back`, `die_front`; urutannya sama dengan `Clip` di Rust), mesh `LOD0_kepala`, `LOD0_badan`, `LOD1`, `LOD2` |
| `<faksi>-potret.glb` | Kepala lebih halus, jubah, zirah, dan penutup kepala untuk potret |

- **Wajah:** `LOD0_kepala` memuat 16 blendshape wajah dan empat ekspresi. Prajurit memilih wajahnya dari `look.y`. Tekstur wajahnya satu lapis per orang.
- **VAT dibuat saat memuat,** dari rig di `.glb`, bukan disimpan sebagai berkas. Berkasnya lebih kecil, dan urutan titik boleh berubah saat ekspor. Kepala LOD0 tidak masuk VAT: titiknya dibaca dari tekstur wajah, lalu digerakkan matriks tulang kepala.
- **`_BAHAN`:** satu angka per titik. Bagian bulat adalah lapis bahan (-1 = kulit), pecahannya bobot warna faksi × 0,9.
- **Pemeriksaan otomatis:** skrip Blender berhenti bila segitiga melebihi anggaran, atau bila helm menutup mata, hidung, atau mulut dari depan atau dari 45 derajat. `test_models.mjs` memeriksa hasilnya tanpa Blender.
- **Melihat model:** `3d.html?jajar=8`, dengan `klip=0..11`, `fase=0..1`, `lod=0..2`, `darah=0..1`, `lepas=` (bit bagian), dan `putar=` (radian). Tiap baris memakai ekspresi berbeda.

Satuan meter dan detik; x kanan, y atas, z ke arah kamera awal. Langkah simulasi tetap 0,05 detik; tampilan menginterpolasi di antaranya.

## Anggaran 60 FPS

| Hal | Batas |
| --- | --- |
| Segitiga per frame, termasuk bayangan | 1,5 juta |
| LOD0 (wajah detail, di bawah 14 m) | 48 prajurit, 7.000 segitiga |
| LOD1 (di bawah 55 m) | 500 prajurit, 1.000 segitiga |
| LOD2 | sisanya, 140 segitiga |
| Waktu GPU | 12 ms, supaya tersisa ruang saat laptop panas |
| Panggilan gambar prajurit | 1 per LOD per jenis model, ditambah bayangan |
| Simulasi per langkah + tulis frame | 6 ms |
| Memori GPU | 600 MB |

Jumlah LOD0 dan LOD1 dijaga Rust: bila kerumunan di dekat kamera terlalu padat, batas jaraknya maju otomatis.

Yang terbukti paling berpengaruh di GPU acuan:

- Biaya terbesar adalah mewarnai piksel, bukan jumlah segitiga. `MeshStandardMaterial` pada tanah seluas layar saja memakan 7–8 ms; `MeshLambertMaterial` sekitar separuhnya. LOD0 memakai kilap Blinn-Phong yang mengikuti kekasaran dan logam tiap bahan (`surface.js`); PBR penuh hanya untuk potret, karena di medan perang 4–5 ms lebih mahal.
- Prajurit ditulis dari yang terdekat dan tanah digambar terakhir, supaya piksel yang tertutup tidak diwarnai.
- **Jangan memakai `flat varying`.** Di Direct3D, ANGLE menirunya dengan geometry shader. Satu kata itu membuat waktu GPU 2–3 kali lipat (75 menjadi 35 ms di adegan dekat).
- Segitiga diurutkan ulang saat memuat (`mesh-order.js`), supaya titik yang sudah dihitung dipakai lagi. Adegan dekat turun dari 18 menjadi 13 ms.
- LOD0 mengisi kedalaman lebih dulu, karena zirah, kain, dan badan bertumpuk (30 menjadi 22 ms).
- `scene.environment` tidak dipakai di medan perang: material Lambert pada tanah dan LOD jauh ikut menghitungnya.
- Bayangan membaca dua contoh per piksel, bukan lima bawaan Three.js.
- Bayangan memakai model satu LOD lebih sederhana.
- LOD2 dan bayangan membaca satu frame VAT, tanpa penghalusan.

Hasil Slice 2 dengan Bhayangkara dan samurai (FirePro M4150, Chrome 159, 1902×984, 4.000 prajurit, 2026-12-23). Diukur tepat setelah Slice 1, saat Blender dari proyek lain juga berjalan:

| Adegan | FPS | Frame telat dari 300 | GPU | CPU + GPU | Slice 1: FPS, GPU |
| --- | --- | --- | --- | --- | --- |
| Jauh, semua prajurit terlihat | 60,1 | 0 | 3,8 ms | 8,0 ms | 60,1, 6,6 ms |
| Tengah | 60,1 | 0 | 5,7 ms | 10,0 ms | 60,1, 9,0 ms |
| Dekat, di tengah barisan | 59,9 | 1 | 9,9 ms | 15,8 ms | 58,9, 12,0 ms |

Hasil Slice 3 dengan gore Penuh sesudah 70 detik bentrokan (alat yang sama, 2026-12-24), diukur langsung setelah Slice 2 pada saat yang sama:

| Adegan | FPS | Frame telat dari 300 | GPU | CPU + GPU | Slice 2: FPS, GPU |
| --- | --- | --- | --- | --- | --- |
| Jauh | 60,1 | 0 | 4,8 ms | 9,6 ms | 60,1, 3,4 ms |
| Tengah | 59,7 | 2 | 5,9 ms | 11,3 ms | 60,1, 5,5 ms |
| Dekat, di tengah barisan | 60,1 | 0 | 9,9 ms | 15,3 ms | 58,9, 9,6 ms |
| Laga, tepat di garis tempur | 60,1 | 0 | 9,6 ms | 15,3 ms | belum ada |

Angkanya berubah menurut panas laptop dan program lain: pada malam yang sama adegan laga terukur antara 55 dan 60 FPS. Karena itu ada **penjaga kelancaran** (`pacer.js`): bila ada frame terlambat, jatah LOD1 turun bertahap dari 500 sampai paling sedikit 160, lalu naik lagi setelah lama lancar. `rinci=500` di alamat mematikan penjaga, untuk mengukur beban penuh.

Ruang CPU tetap tipis di i7-5600U: pada pengukuran lain di hari yang sama, saat CPU 100% terpakai, adegan dekat turun sampai 44 FPS.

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
