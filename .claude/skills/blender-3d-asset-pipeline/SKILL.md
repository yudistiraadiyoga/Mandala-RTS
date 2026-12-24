---
name: blender-3d-asset-pipeline
description: Dipakai saat membuat atau mengubah aset 3D MANDALA dengan skrip Blender (bpy) headless, yaitu wajah modular per kawasan Asia, badan, zirah, helm terbuka, senjata, kuda, gajah, kapal, dan bangunan 8 budaya, beserta rig, LOD, bake Vertex Animation Texture (VAT), dan ekspor glb. Kata kunci Blender, bpy, glb, gltf, Draco, Meshopt, face_gen, blendshape, rig, bake, tekstur PBR. Bukan untuk sprite 2.5D (pakai art-25d-pipeline) atau shader di game (pakai threejs-pbr-renderer).
---

# Blender 3D Asset Pipeline

Setiap aset lahir dari skrip yang bisa dijalankan ulang dan memberi berkas yang sama. Tidak ada `.blend` yang diedit tangan sebagai sumber.

## Trigger/Kapan dipakai

- Mengerjakan Slice 2 (dua faksi pertama) atau Slice 5 (delapan budaya).
- "Wajahnya sama semua", "helm menutupi muka", "animasi prajurit kacau", "berkas glb terlalu besar".
- Menambah unit, senjata, atau bangunan yang butuh model baru.

## File Kunci Proyek

- `docs/architecture/engine-3d.md`: anggaran segitiga tiap LOD, satuan, dan arah sumbu.
- `tools/blender/build_soldiers.py`: ekspor per faksi; `face_gen.py` wajah, `armor_gen.py` badan dan senjata, `rig.py` tulang dan gerak, `textures.py` bahan, `figures3d.py` tokoh untuk potret.
- `game/src/render3d/soldier.js`: memuat `.glb` dan membuat VAT dari rignya. `game/src/render3d/vat.js`: `FRAMES` frame per klip, harus sama dengan `rig.py`.
- `tests/sim3d/test_models.mjs`: memeriksa isi `.glb` tanpa Blender.
- `game/src/data/figures.js`, `game/src/data/units.js`: tokoh dan unit yang butuh model.
- `docs/design/art-direction-25d.md`: ciri tiap budaya yang sudah disetujui. Siluetnya tetap berlaku di 3D.

## Aturan aset

| Hal | Aturan |
| --- | --- |
| Satuan | Meter, tinggi prajurit 1,75; telapak kaki di y = 0; menghadap +z setelah ekspor |
| LOD | 7.000 / 1.000 / 140 segitiga; dibuat dari model yang sama, bukan tiga model berbeda |
| Wajah | LOD0 (di bawah 14 m) mata, hidung, mulut, dan telinga nyata; LOD1 bentuk hidung dan rongga mata; LOD2 warna wajah dari tekstur |
| Ekspresi | Lima: fokus, teriak, sakit, panik, gugur; nomornya sama dengan `Face` di Rust |
| Helm | Mata, hidung, dan mulut selalu terlihat dari depan dan dari 45 derajat |
| Tekstur | Satu atlas per budaya, paling besar 2048; warna faksi dan lapis bahan lewat atribut `_BAHAN`, bukan tekstur terpisah |
| Potongan | Kepala, lengan, helm, dan perisai adalah bagian terpisah dengan tutup di bekas sambungan, untuk Slice 3 |

## Langkah Kerja Wajib

1. Periksa Blender: `blender --background --version`. Catat versinya di laporan.
2. Skrip menerima argumen setelah `--`, memakai seed tetap, memulai dari adegan kosong (`read_factory_settings(use_empty=True)`), dan keluar dengan kode bukan 0 bila gagal. Tambahkan `--python-exit-code 1` saat menjalankan.
3. Wajah dibangun dari satu topologi dasar dengan parameter: rahang, tulang pipi, hidung, lipatan mata, bibir, kulit, rambut, janggut, bekas luka. Kawasan adalah **rentang** parameter, bukan satu cetakan, dan rentang antarkawasan boleh bertumpuk.
4. Render lembar kontak: tiap wajah dari depan, 45 derajat, dan samping, dengan dan tanpa helm. Periksa dengan mata sebelum mengekspor.
5. Gerak ditulis di `rig.py` sebagai sasaran kaki, tangan, dan senjata, lalu diselesaikan dengan IK. Ekspor sebagai klip di `.glb`; VAT dibuat browser saat memuat.
6. Ekspor `.glb`, lalu buka kembali dan periksa jumlah segitiga, titik, nama atribut, dan kotak batas.
7. Kepala LOD0 harus tetap mesh sendiri (`LOD0_kepala`) dan 100% ikut tulang `head`, karena shader mengganti titiknya per prajurit.
8. Lihat di `3d.html?jajar=8` dan di game lewat `npm run dev`, lalu ukur dengan `npm run bench:3d`.

## Anti-Pattern yang Dilarang

- Prajurit tanpa wajah, atau helm yang menutup muka.
- Ciri etnis yang dilebih-lebihkan. Bila ragu, tanyakan ke `historical-consultant`.
- Menyalin model, tekstur, atau wajah dari game lain, atau memindai wajah orang nyata. Tokoh sejarah tanpa potret dibuat dari zaman dan kawasannya.
- Mengerjakan delapan budaya sebelum dua faksi pertama lolos 60 FPS.
- Mengedit `.glb` dengan tangan setelah diekspor.

## Checklist Verifikasi

- [ ] Menjalankan skrip dua kali memberi berkas yang sama.
- [ ] Segitiga tiap LOD di dalam anggaran, dicetak oleh skrip.
- [ ] Lembar kontak dilampirkan; dua puluh prajurit berdampingan tidak tampak kembar.
- [ ] Animasi VAT di game sama dengan di Blender pada frame awal, tengah, dan akhir.
- [ ] Ukuran total aset dicatat; launcher memuat semuanya ke dalam satu berkas.
