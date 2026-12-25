# Arsitektur 3D

Keputusannya ada di [ADR-002](../adr/002-rust-threejs-blender.md). Dokumen ini menjelaskan bentuk folder, kontrak data, dan anggaran.

## Folder

Tanda ○ berarti belum dibuat, dengan slice yang akan membuatnya.

| Tempat | Isi |
| --- | --- |
| `crates/mandala-sim/src/` | Simulasi Rust: `render_buf`, `grid`, `rng`, `math`. `wasm*.rs` hanya pintu ke JavaScript |
| `crates/mandala-sim/src/combat/` | Dipakai bersama: `duel` (jam dan keadaan duel), `events` (kejadian gore), `pose` (nomor gerak dan wajah, waktu jatuh). Tanpa rumus tempur |
| `crates/mandala-sim/src/lab/` | Laga uji `3d.html`, **bukan aturan permainan** ([ADR-003](../adr/003-aturan-dan-panggung.md)): `battle`, `army` (unit, taktik, kabur), `fight` (dadu dan akibat), `formulas`, `morale`, `setup` (angka dari JavaScript) |
| `crates/mandala-sim/src/theatre/` | Panggung pertempuran resmi: `fight` (memasangkan duel), `fly` (tubuh terlempar), `missiles` (panah, peluru, bola meriam), `cast` (menulis array gambar) |
| `crates/mandala-sim/src/campaign_sim/` | `terrain` dan `noise` (daratan), `movement` (AP, Zone of Control), `roads`, `sites`, `fog`, `textures`, `rules` (populasi, pengepungan, diplomasi, politik). Pintunya `wasm_map.rs` |
| `game/src/campaign3d/` | `engine.js` (memuat Rust), `view3d.js` (pengganti `MapView`), `land.js` dan `ground.js` (daratan), `trees.js`, `town.js`, `pieces.js` (miniatur), `air.js`, `lanes.js` |
| `game/src/render3d/` | `bridge.js` dan `theatre.js` (memori WASM), `kit.js` (merakit pasukan), `skin.js` (gerak di GPU), `surface.js` (kulit, bahan, warna faksi), `crowd.js` (prajurit instanced), `gore.js` (darah, noda, benda lepas), `pacer.js` (penjaga kelancaran), `panel.js` (panel laga), `portrait.js` (potret), `lineup.js`, `stage.js`, `main.js`, `bench.js` |
| `game/src/battle3d/` | Pertempuran dari kampanye: `load.js`, `scene3d.js`, `view3d.js` (kamera dan perintah), `land.js`, `grass.js`, `fort.js` (tembok, menara, gerbang, alat kepung), `sea3d.js` dan `sea.js` (pertempuran laut), `things.js` (pohon, rumah, istana), `puffs.js` (asap, debu, api) |
| `game/src/data/look3d.js`, `portraits.js` | Resep bentuk 166 unit dan rupa 167 tokoh. Dibaca game, tes, dan Blender |
| `game/assets/models/` | `.glb` dan tekstur WebP hasil Blender; masuk Git, jadi pemain dan CI tidak butuh Blender |
| `tools/blender/` | `build_kit.py` (pasukan), `build_faces.py` (potret), `build_map.py` (peta), `build_siege.py` (benteng medan laga), `common.py`; `face_gen.py`, `armor_gen.py`, `hias_gen.py`, `kit_gen.py`, `siege_gen.py` (bentuk), `rig.py`, `poses.py` (gerak), `textures.py`, `glb.py` (penulis `.glb` ringkas) |
| `tests/sim3d/` | Tes hasil WebAssembly dan jembatan di Node |
| `game/wasm/`, `game/vendor/` | Hasil build, tidak masuk Git |

## Kontrak data per frame

`SimBridge.frame()` menulis kamera ke memori WASM, menjalankan langkah simulasi yang tertunda, lalu memanggil `write_frame`. Rust membuang prajurit di luar pandangan, membagi sisanya ke kelompok (jenis model × 3 LOD), dan menulis array rapat. `InstancedMesh` memakai view ke array itu, jadi tidak ada salinan di CPU. Pengiriman ke GPU tetap terjadi, hanya sepanjang jumlah yang terlihat.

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

## Laga uji

Halaman `3d.html` tanpa parameter memainkan laga Majapahit lawan Ashikaga dengan aturan versi Rust. Pertempuran di dalam game memakai panggung di bagian berikutnya.

- **Angka unit berasal dari JavaScript.** `game/src/battle/setup3d.js` mengirim angka unit, taktik, moral, dan kelelahan dari `game/src/data/` ke Rust, jadi tidak ada tabel kedua. `npm run setup:3d` menulis contohnya untuk tes Rust.
- **Rumus dibandingkan otomatis.** `test_combat3d.mjs` menghitung 6.000 contoh acak rumus dan moral di Rust dan JavaScript, lalu membandingkan lama laga, pemenang, dan sisa pasukan pada lima pasangan unit.
- **Duel:** hasil pukulan dilempar dulu, baru geraknya dipilih. Kedua prajurit berdiri 2,1 m dan memakai jam yang sama; senjata menyentuh sasaran pada fase 0,41. Angka itu ada di `duel.rs` dan `rig.py`, dan skrip Blender berhenti bila ujung senjata meleset lebih dari 7 cm.
- **Gore hanya tampilan.** Sidik jari laga sama pada tingkat Off, Sedang, dan Penuh. Noda tanah dicap ke satu tekstur 2048×1024, jadi biayanya tetap berapa pun jumlahnya. Tetes darah dan benda lepas memakai cincin berukuran tetap: 128 benda per jenis pasukan dan bagian, yang tertua diganti lebih dulu. Benda yang tinggal sekitar 4 piksel di layar tidak digambar, dan hanya yang di bawah 24 m yang berbayangan (`test_gore.mjs`).
- **Mencoba laga:** `3d.html?units=20&men=100,100&taktik=supit,samurai&gore=penuh&laju=0.25`. Taktik Majapahit: `supit`, `garuda`, `tulughma`; Ashikaga: `samurai`, `tulughma`.

## Pertempuran di dalam game

- **Aturan resmi tetap `battle/sim.js`.** Panggung Rust menerima letak dan keadaan tiap prajurit 20 kali per detik, lalu mengatur cara semuanya terlihat: duel berpasangan, panah terbang dan tertancap, tubuh terlempar, dan mayat. Hasil laga sama dengan atau tanpa gambar 3D, dan jumlah yang masih berdiri di gambar sama dengan aturan di setiap langkah (`test_theatre.mjs`).
- **Jenis pasukan dirakit saat laga dibuka.** `kit.js` hanya membangun jenis yang ikut bertempur, dari badan, kepala, topi, perisai, senjata, dan tunggangan.
- **17 himpunan gerak × 12 klip** ada di satu tekstur 3×4 per tulang (`gerak.bin`, 1,5 MB), jadi unit baru tidak menambah memori gerak.
- **Pilihan pemain:** Pengaturan, "Pertempuran" 3D atau 2.5D. Bila WebGL2 gagal, game kembali ke 2.5D.
- **Mencoba:** `3d.html?laga=dataran` atau `?laga=kota`, dengan `&unit=17&a=nusantara&b=tiongkok&seed=5`. Mengukur: `node tools/bench-3d.mjs --laga dataran`.
- **Bentuk objek pasukan harus seragam.** Semua field sebuah pasukan didaftarkan di `addUnit`, walau baru diisi nanti. Saat tiap pasukan punya bentuk sendiri, V8 membungkus setiap angka yang dibaca per prajurit: 548 kB sampah per langkah, sekarang 64 kB, dan waktu langkah rata-rata 0,78 menjadi 0,40 ms (Node, 2 × 17 pasukan, 2026-12-25).
- **Uji beban:** `npm run stress -- majapahit 300` menjalankan AI lawan AI di peta kontinu, memeriksa keadaan kampanye setiap giliran, memainkan sebagian pertempuran di panggung, dan memastikan simpanan di tengah jalan berakhir di dunia yang sama.
- **Pertempuran laut** tidak memakai panggung Rust. `battle/naval.js` memutuskan hasilnya; `battle3d/sea3d.js` membaca letak, haluan, api, dan awak tiap kapal, lalu menggambarnya di atas laut `sea.js`. Mencoba: `3d.html?laut=3d&a=nusantara&b=tiongkok&kapal=6&musim=timur` (`laut=2.5d` untuk tampilan 2.5D). Mengukur: `node tools/bench-3d.mjs --laut`.
- **Batas gerak:** tubuh yang jatuh memakai klip gerak; hanya yang terlempar kuda, gajah, atau meriam yang dihitung fisikanya.

## Peta kampanye

- **Keadaan permainan tetap di `game/src/core/`.** Rust menyimpan peta yang tidak berubah dan menjawab pertanyaan lewat `core/geo.js`, jadi simpanan tidak memuat isi Rust.
- **Rumus kampanye** ada di `core/formulas.js` dan `rules.rs`. Angkanya dikirim dari `game/src/data/` lewat `weights()`; urutannya harus sama di kedua berkas. `test_rules.mjs` membandingkan hasilnya.
- **Daratan dilukis sekali** ke petak clipmap (`ground.js`), lalu disalin tiap frame. Laut, kabut, dan batas wilayah tetap dihitung per frame.
- **Bayangan dua contoh** (`render3d/shadow.js`) dipakai peta dan pertempuran.
- **Mengukur:** `node tools/bench-3d.mjs --peta`. Hasil 2026-12-24 di FirePro M4150, 1902×984: keenam sudut uji 59,7–60,1 FPS, GPU 5,4–8,1 ms.
- **Tes antarmuka:** `python tests/ui/ui_peta3d.py`.

## Model

`npm run build:models` menjalankan Blender tanpa layar. Satu nama atau lebih membangun sebagian saja: `npm run build:models -- potret lukisan`.

`MANDALA_MUTU=2` melipatduakan ukuran tekstur wajah prajurit, bahan, dan miniatur peta. Potret tetap 512 px, karena paling besar tampil 132 px di layar. Permainan membaca ukurannya dari berkas, dan `test_models.mjs` memastikan semua wajah prajurit semutu. Notebook di `tools/colab/` menjalankannya di Google Colab.

`npm run pack:models` memampatkan semua `.glb` dengan Meshopt (`EXT_meshopt_compression`). Titik dan segitiganya sama; hanya `peta.glb` yang juga dibulatkan ke 16 dan 8 bit. Berkas di Git sudah dimampatkan (isi folder 19,1 MB). Jalankan perintah ini lagi setelah `build:models`; ia gagal bila isinya lebih dari 24 MB. Permainan membuka berkas mampat maupun biasa lewat `render3d/glb.js`, dan `test_pack.mjs` membandingkan isinya.

`scripts/qa-scene.mjs` merakit prajurit dan bangunan seperti permainan, lalu `tools/blender/qa_render.py` memotretnya untuk diperiksa mata (Job B di Colab).

| Nama | Berkas | Isi |
| --- | --- | --- |
| `bahan` | `bahan-*.webp` | Tekstur bahan bersama |
| `prajurit` | `prajurit.glb` | Badan, topi, perisai, senjata, kuda, gajah, dan mesin perang sembilan budaya, masing-masing tiga LOD |
| `kepala`, `wajah` | `kepala.glb`, `wajah-<kawasan>.webp` | 16 wajah untuk tiap dari enam kawasan, dengan empat ekspresi |
| `gerak` | `gerak.bin` | Matriks tulang semua himpunan gerak |
| `potret` | `potret.glb` | Kepala halus 167 tokoh dan 99 wajah umum, topi istana, jubah, zirah, dan janggut |
| `lukisan` | `potret-<kerajaan>.webp`, `potret-umum-<budaya>.webp` | Lukisan wajah 512 px |
| `peta` | `peta.glb`, `peta-wajah.webp` | Bangunan, kapal, pohon, dan miniatur kampanye |
| `benteng` | `benteng.glb` | Tembok, menara, gerbang, dan alat kepung skala medan laga untuk delapan budaya, dengan bentuk dekat dan `_jauh` |
| `kapal` | `kapal.glb` | 14 kapal perang, bentuk dekat dan `_jauh`, dengan titik awak, meriam, dan panji |
| `benteng-bahan` | `benteng-warna.webp`, `benteng-detail.webp` | 14 bahan bangunan; satu ulangan = 2 meter |

- **Wajah prajurit:** `kepala_0` memuat semua wajah sebagai blendshape. Prajurit memilih wajahnya dari `look.y`; tekstur wajahnya satu lapis per orang. Titik kepala dibaca dari tekstur wajah, lalu digerakkan tulang kepala.
- **Potret:** 252 bentuk kepala disimpan sebagai campuran 39 arah, dengan selisih paling besar 0,5 mm. Semua potret memakai satu renderer kecil dan 28 tempat lukisan yang dipakai bergantian.
- **`_BAHAN`:** satu angka per titik. Bagian bulat adalah lapis bahan (-1 = kulit), pecahannya bobot warna faksi × 0,9.
- **Benteng:** ukurannya mengikuti aturan (6 satuan simulasi = 1 meter, tembok 5,2 m). Tembok punya empat keadaan: utuh, retak (HP di bawah 70%), rusak (di bawah 35%), dan runtuh. Daun gerbang punya tiga keadaan, ditambah gerbang runtuh. Keadaan dibaca dari HP di `sim.js`; gambar tidak menentukan apa pun. Bentuk dekat dipakai di bawah 75 m, relief bahannya di bawah 24 m. Lekuk digelapkan sekali di Blender. Stepa hanya punya pagar kereta, tanpa gerbang dan menara.
- **Pemeriksaan otomatis:** skrip Blender berhenti bila segitiga melebihi anggaran, atau bila helm menutup mata, hidung, atau mulut dari depan atau dari 45 derajat. `test_models.mjs` memeriksa hasilnya tanpa Blender, termasuk potongan untuk semua 166 unit dan rupa semua tokoh.
- **Melihat model:** `3d.html?jajar=8` (dengan `klip=0..11`, `fase=0..1`, `lod=0..2`, `darah=0..1`, `lepas=`, `putar=`), `3d.html?unit=jpn,nus&lebar=8` untuk satu orang per unit, dan `3d.html?potret=semua`.

Satuan meter dan detik; x kanan, y atas, z ke arah kamera awal. Langkah simulasi tetap 0,05 detik; tampilan menginterpolasi di antaranya.

## Anggaran 60 FPS

| Hal | Batas |
| --- | --- |
| Segitiga per frame, termasuk bayangan | 1,5 juta |
| LOD0 (wajah detail, di bawah 14 m) | 48 prajurit, 7.000 segitiga; penunggang kuda 10.000 |
| LOD1 (di bawah 55 m) | 500 prajurit, 1.000 segitiga; penunggang kuda 2.000 |
| LOD2 | sisanya, 200 segitiga; penunggang kuda 650 |
| Benteng, dekat / jauh | ruas tembok 1.000 / 210, puing 1.700 / 400, menara 1.500 / 530, gerbang 2.400 / 1.140, alat kepung 1.900 / 520 |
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
- LOD2 dan bayangan membaca satu frame gerak, tanpa penghalusan.
- Hutan lebat pernah memakan 28 dari 43 ms: 230 pohon dengan 120 lembar daun yang saling menembus, dan lembar berlubang tidak bisa menutup yang di belakangnya. Sekarang tiap tajuk punya **inti padat** yang digambar lebih dulu, daunnya 72 lembar, pohon diurutkan dari yang terdekat, dan pohon yang sedang tembus pandang memakai bentuk jarang (`*_tipis`). Sisanya sekitar 5 ms. Mengisi kedalaman lebih dulu justru memperlambat, karena lubang daun harus dihitung dua kali.
- Panel HTML di atas medan laga hanya ditulis bila nilainya berubah (`put` di `battle/view.js`), dan tidak boleh memakai `transition` pada `width`. 17 bilah moral yang terus bergeser dulu membuat Chrome menata dan melukis ulang semua panel di setiap frame, sekitar separuh beban CPU proses kartu grafis.
- Pohon medan laga punya shader sendiri (`TREE_V`, `TREE_F` di `campaign3d/pieces.js`): warna dan kadar tembus pandang dihitung per titik, bukan per piksel daun. Biaya pohon turun dari sekitar 20 menjadi 14 ms pada ketajaman penuh.
- **Daun di dekat kamera menciut, bukan ditipiskan per piksel.** Tiap lembar menyimpan titik tengah dan gilirannya (`helai`); shader titik menciutkan lembar yang belum kebagian giliran, sehingga tidak ada piksel yang diisi. Itu dipakai di depan kamera (6–14 m), di celah pandang, dan di tajuk dekat yang intinya sudah hilang (60% lembar, `LUSH`). Bayangan semua pohon memakai bentuk sederhana. Di perender prosesor SwiftShader, waktu gambar pohon di dalam tajuk turun dari 1.273 menjadi 477 ms dan setinggi wajah dari 168 menjadi 43 ms. **FPS di FirePro belum dinilai.**
- Semak lebih jauh dari 32 m memakai 12 lembar lebar, bukan 34, dan rumput berkurang bertahap dari jarak pandang 18 sampai 60 m.
- Pohon laga yang lebih jauh dari 70 m digambar sebagai foto dari modelnya sendiri (`battle3d/woods.js`): satu bidang datar per pohon, difoto ulang bila arah kamera bergeser. Bayangannya memakai bentuk sederhana khusus bayangan.
- Kanvas 2D seluas layar di atas WebGL memakan 10–20 FPS, walau isinya sedikit. Panji, garis, panah tujuan, dan hujan sekarang digambar `battle3d/pen.js` sebagai satu panggilan WebGL; perintahnya meniru kanvas 2D, jadi `battle/scene.js` tetap dipakai bersama versi 2.5D.
- Gambar 3D ditulis ke tekstur lalu disalin ke layar. **Ketajamannya mengikuti waktu kartu grafis** (`render3d/gpuclock.js`, `quality` di `battle3d/scene3d.js`): di atas 10,5 ms turun, paling rendah 0,58 per sisi, dan naik lagi bila longgar. Tepinya ditajamkan saat disalin. Kerapatan daun dekat dan jatah LOD0 (48 sampai 24 prajurit terdekat) sudah habis dihemat saat ketajaman mencapai 0,75; di bawah itu hanya ketajaman yang turun. Jatah LOD0 berharga karena pada jarak dekat titik segitiga lebih mahal daripada piksel (48 menjadi 24 menghemat sekitar 2 ms). Panji, garis, dan tulisan selalu setajam layar.
- Jangan menurunkan kelas dari `THREE.Object3D` untuk alat yang punya metode `scale`, `rotate`, atau sejenisnya: sifat bawaan dengan nama yang sama menutupi metode itu.
- Noda darah dicap ke tekstur tanah setiap 12 frame. Berpindah tekstur tujuan membuat kartu grafis menunggu 5 sampai 20 ms, berapa pun jumlah nodanya.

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

Hasil Slice 5, pertempuran lengkap dengan panel, panji, dan medan (`bench:3d -- --laga`, 1902×985, 2026-12-24, laptop sepi). Pertempuran sekitar 1.060 prajurit berjalan 59,8 FPS dengan ketajaman penuh.

| Medan | Semua barisan | Seluruh medan | Bentrokan | Dekat | Wajah | GPU |
| --- | --- | --- | --- | --- | --- | --- |
| Dataran, 3.186 prajurit | 50,9 | 43,6 | 44,5 | 54,2 | 53,0 | 10,0–13,4 ms |
| Kota bertembok, 1.828 prajurit | 43,4 | 50,8 | 60,1 | 54,8 | 59,8 | 4,8–11,3 ms |
| Hutan saat hujan, 3.186 prajurit | 33,7 | 37,7 | 37,6 | 35,0 | 32,9 | 14,2–18,4 ms |

Hasil sesudah lapisan atas WebGL, foto pohon jauh, dan ketajaman otomatis (alat yang sama, 2026-12-25, laptop sepi; ketajaman terendah di kolom terakhir):

| Medan | Semua barisan | Seluruh medan | Bentrokan | Dekat | Wajah | GPU | Ketajaman |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dataran, 3.186 prajurit | 60,1 | 57,2 | 57,2 | 58,8 | 58,1 | 5,5–9,8 ms | 0,61 |
| Kota bertembok, 1.828 prajurit | 60,1 | 60,1 | 60,1 | 60,1 | 60,1 | 4,4–9,3 ms | 1,00 |
| Hutan saat hujan, 3.186 prajurit | 60,1 | 58,4 | 59,6 | 59,1 | 54,0 | 5,9–12,2 ms | 0,58 |

Tabel itu diukur sebelum daun dekat menciut dan langkah aturan diringankan; sasarannya ketajaman paling rendah 0,75 di baris hutan, dan pengukuran ulangnya belum dilakukan. Bila laptop panas atau program lain berjalan, adegan yang sama pernah turun ke 40–48 FPS.

Angkanya berubah menurut panas laptop dan program lain: pada malam yang sama adegan laga terukur antara 55 dan 60 FPS. Karena itu ada **penjaga kelancaran** (`pacer.js`): bila ada frame terlambat, jatah LOD1 turun bertahap dari 500 sampai paling sedikit 160, lalu naik lagi setelah lama lancar. `rinci=500` di alamat mematikan penjaga, untuk mengukur beban penuh.

Ruang CPU tetap tipis di i7-5600U: pada pengukuran lain di hari yang sama, saat CPU 100% terpakai, adegan dekat turun sampai 44 FPS.

`npm run bench:3d` mencetak dua angka: `kerja` (CPU dan GPU, ikut naik bila program lain sibuk) dan `GPU` (lebih tahan gangguan). Bila skrip permainan galat, alat ini gagal dan mencetak `GALAT SKRIP`, karena layar yang berhenti terukur 60 FPS. Tutup program lain sebelum menyimpulkan FPS.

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
npm run sweep                 # kampanye dan laga dengan banyak benih; berat, lebih baik Job D di Colab
```

## Determinisme

`crates/mandala-sim/tests/golden.txt` menyimpan sidik jari laga acuan. `cargo test` mengujinya pada kode asli, `test_wasm.mjs` mengujinya pada WebAssembly. Bila aturan sengaja diubah, perbarui berkas itu dan jelaskan di PR.
