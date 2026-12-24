---
name: threejs-pbr-renderer
description: Dipakai saat mengerjakan tampilan 3D MANDALA di game/src/render3d dengan Three.js, yaitu material PBR, InstancedMesh, BatchedMesh, VAT, LOD, bayangan CSM, langit, kabut, air, shader darah dan cuaca, post-processing, potret 3D langsung, dan anggaran 60 FPS di GPU. Kata kunci three.js, WebGL2, WebGPU, shader, GLSL, draw call, segitiga, shadow map, ACES, SSAO, bloom. Bukan untuk kanvas 2.5D (pakai art-25d-pipeline) atau pembuatan model (pakai blender-3d-asset-pipeline).
---

# Three.js PBR Renderer

Tampilan membaca simulasi dan menggambarnya. Ribuan prajurit harus tetap murah: satu panggilan gambar per LOD per model, animasi di GPU, dan setiap efek mahal bisa dimatikan.

## Trigger/Kapan dipakai

- Menambah atau mengubah apa pun di `game/src/render3d/`.
- "FPS 3D turun", "bayangan bergetar", "prajurit hilang di tepi layar", "warna terlalu pucat".
- Membuat potret 3D untuk panel kampanye dan diplomasi.

## File Kunci Proyek

- `game/src/render3d/bridge.js`: memori simulasi. `game/src/render3d/crowd.js`: kelas `Crowd`, prajurit instanced.
- `game/src/render3d/kit.js`: merakit potongan. `game/src/render3d/skin.js`: gerak bertulang di GPU. `game/src/battle3d/`: medan, kota, dan kamera pertempuran. `game/src/render3d/stage.js`: `createStage()`, matahari, tanah, kabut.
- `game/src/render3d/main.js`: kamera, parameter alamat, HUD. `game/src/render3d/bench.js`: tiga adegan ukur.
- `tools/bench-3d.mjs`: menjalankan tolok ukur di Chrome dan GPU asli.
- `scripts/vendor-three.mjs`: berkas Three.js yang dikirim ke pemain.
- `docs/architecture/engine-3d.md`: anggaran dan kontrak array.

## Fakta yang menentukan rancangan

- GPU acuan adalah AMD FirePro M4150 1 GB dan Intel HD 5500. Biaya terbesarnya mewarnai piksel: material PBR penuh pada bidang seluas layar memakan 7–8 ms.
- Pembuangan dan pemilihan LOD dilakukan Rust. `frustumCulled` pada mesh prajurit harus `false`.
- PBR penuh hanya untuk potret. LOD0 memakai kilap ringan yang mengikuti kekasaran dan logam bahan; LOD1, LOD2, dan tanah memakai pencahayaan difus. Tanah digambar terakhir (`renderOrder`).
- Material bayangan (`customDepthMaterial`) juga harus membaca tekstur gerak. Bila lupa, bayangan prajurit diam.
- Tidak ada bundler. Modul tambahan dari `three/addons` harus ditambahkan ke `scripts/vendor-three.mjs` dan import map di `game/3d.html`.
- Three.js dikunci ke satu versi di `package.json`. API-nya berubah antarversi; baca panduan migrasi sebelum menaikkan.

## Langkah Kerja Wajib

1. Ukur dulu di mesin yang sama: `npm run bench:3d`.
2. Tentukan biaya yang ditambah: segitiga, panggilan gambar, piksel (overdraw, pass layar penuh), atau unggahan data. Bandingkan dengan tabel anggaran.
3. Perluas material bawaan lewat `onBeforeCompile`, dan beri `customProgramCacheKey` yang berbeda untuk setiap varian, termasuk setiap angka yang ditulis ke dalam shader. Jangan memakai `flat varying`: di Direct3D waktu GPU menjadi 2–3 kali lipat.
4. Tekstur warna memakai `SRGBColorSpace`; normal, kekasaran, logam, dan AO tetap linear.
5. Unggah hanya bagian yang dipakai: `addUpdateRange` sepanjang `count`.
6. Efek berat (CSM, SSAO, bloom, bayangan LOD2) masuk ke tingkat kualitas Rendah / Sedang / Tinggi. Tingkat Rendah wajib 60 FPS di GPU acuan.
7. Potret 3D: satu renderer dan satu kanvas bersama, digambar ke target lalu disalin ke panel. Jangan membuat konteks WebGL per potret; browser membatasi jumlahnya.
8. Lepaskan `geometry`, `material`, dan `texture` dengan `dispose` saat adegan ditutup.
9. Ambil tangkapan layar tiga adegan ukur, periksa konsol, lalu ukur lagi.

## Anti-Pattern yang Dilarang

- Satu `Mesh` atau `SkinnedMesh` per prajurit.
- Membuat `Vector3`, array, atau closure per prajurit per frame.
- Mengubah posisi prajurit di JavaScript. Posisi milik simulasi.
- Menyimpulkan FPS dari Chrome tanpa GPU, dari kontainer, dari mesin yang CPU-nya sibuk, atau dari angka rata-rata saja. Sebut GPU, ukuran layar, dan p95.
- Mengurangi jumlah prajurit atau ukuran layar pada tolok ukur supaya lolos.
- Memuat Three.js dari CDN. Game harus jalan tanpa internet.

## Checklist Verifikasi

- [ ] `npm run bench:3d` mencapai 60 FPS di tiga adegan, dengan nama GPU di laporan.
- [ ] Segitiga dan panggilan gambar di dalam anggaran.
- [ ] Galat WebGL 0 dan konsol bersih.
- [ ] Bayangan bergerak bersama prajurit dan tidak bergetar saat kamera digeser.
- [ ] Tangkapan layar jauh, tengah, dan dekat dilampirkan.
