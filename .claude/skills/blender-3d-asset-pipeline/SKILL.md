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
- `game/src/render3d/vat.js`: susunan VAT yang wajib diikuti ekspor. `FRAMES` frame per klip, x = nomor titik, y = klip × `FRAMES` + frame.
- `game/src/render3d/soldier-proto.js`: prajurit sementara yang akan diganti; contoh atribut `cloth` dan `color`.
- `game/src/data/figures.js`, `game/src/data/units.js`: tokoh dan unit yang butuh model.
- `docs/design/art-direction-25d.md`: ciri tiap budaya yang sudah disetujui. Siluetnya tetap berlaku di 3D.
- Skrip Blender ditaruh di folder blender di bawah `tools/`, dan hasilnya di folder models di bawah `game/assets/`. Keduanya dibuat di Slice 2.

## Aturan aset

| Hal | Aturan |
| --- | --- |
| Satuan | Meter, tinggi prajurit 1,75; telapak kaki di y = 0; menghadap +z setelah ekspor |
| LOD | 6.000 / 900 / 120 segitiga; dibuat dari model yang sama, bukan tiga model berbeda |
| Wajah | LOD0 (di bawah 14 m) mata, hidung, mulut, dan telinga nyata; LOD1 bentuk hidung dan rongga mata; LOD2 warna wajah dari tekstur |
| Ekspresi | Lima: fokus, teriak, sakit, panik, gugur; nomornya sama dengan `Face` di Rust |
| Helm | Mata, hidung, dan mulut selalu terlihat dari depan dan dari 45 derajat |
| Tekstur | Satu atlas per budaya, paling besar 2048; warna faksi lewat atribut `cloth`, bukan tekstur terpisah |
| Potongan | Kepala, lengan, helm, dan perisai adalah bagian terpisah dengan tutup di bekas sambungan, untuk Slice 3 |

## Langkah Kerja Wajib

1. Periksa Blender: `blender --background --version`. Catat versinya di laporan.
2. Skrip menerima argumen setelah `--`, memakai seed tetap, memulai dari adegan kosong (`read_factory_settings(use_empty=True)`), dan keluar dengan kode bukan 0 bila gagal. Tambahkan `--python-exit-code 1` saat menjalankan.
3. Wajah dibangun dari satu topologi dasar dengan parameter: rahang, tulang pipi, hidung, lipatan mata, bibir, kulit, rambut, janggut, bekas luka. Kawasan adalah **rentang** parameter, bukan satu cetakan, dan rentang antarkawasan boleh bertumpuk.
4. Render lembar kontak: tiap wajah dari depan, 45 derajat, dan samping, dengan dan tanpa helm. Periksa dengan mata sebelum mengekspor.
5. Bake animasi: evaluasi mesh lewat depsgraph per frame dan simpan posisi serta normal. Jumlah dan urutan titik wajib sama di semua frame dan sama dengan titik di `.glb`.
6. Ekspor `.glb`, lalu buka kembali dan periksa jumlah segitiga, titik, nama atribut, dan kotak batas.
7. **Mesh VAT tidak boleh dikompres dengan cara yang mengurutkan ulang titik** (Draco, Meshopt reorder). Nomor titik adalah kunci tekstur. Kompresi hanya untuk bangunan dan benda diam.
8. Lihat di game lewat `npm run dev`, lalu ukur dengan `npm run bench:3d`.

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
