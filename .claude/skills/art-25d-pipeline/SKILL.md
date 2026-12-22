---
name: art-25d-pipeline
description: Dipakai saat menggambar atau mengubah visual MANDALA berbentuk 2D semi-3D (2.5D, isometrik, perspektif miring ala Iron Kings mjg.dev), yaitu sprite prajurit, kuda, gajah, panji, perisai, kota dan benteng per budaya, bayangan matahari, Y-sorting, ketinggian bukit dan tembok, serta sprite baking ke atlas. Kata kunci art, sprite, atlas, kabuto, sashimono, tameng, castle, shadow. Bukan untuk asap, hujan, api (pakai vfx-weather-and-atmosphere) atau panel dan ikon UI (pakai strategy-ui-ux-designer).
---

# Art 2.5D Pipeline

Semua gambar dibuat dengan kode Canvas, dicetak sekali ke atlas, lalu disalin. Tujuannya: formasi besar terbaca sekilas, dan setiap budaya dikenali dari siluetnya.

## Trigger/Kapan dipakai

- Mengerjakan Tahap 2 (perspektif miring, detail prajurit).
- Menambah unit, perlengkapan, atau bangunan yang butuh gambar baru.
- "Semua prajurit terlihat sama", "bayangannya salah arah", "gajah tampil di depan tembok".

## File Kunci Proyek

- `game/js/battle/sprites.js`: `lookOf()` (ciri unit), `keyOf()` (kunci cache), `boxOf()`, `getSprite()`, `getRotSprite()`, `getAtlas()` (7 frame × `DIRS` 32), `frameOf()`, `clearSprites()`.
- `game/js/battle/view.js`: `render()`, `drawUnit()` (LOD 0/1/2), `drawWeaponsBatch()`, `drawBanner()`, `stampCorpses()`, `toWorld()`, `toScreen()`, `unitAt()`.
- `game/js/battle/terrain.js`: `renderTerrain()`, `elevation()`. `game/js/battle/townart.js`: `townStyle()`, `drawTown()`.
- `game/js/ui/citysprites.js`: `citySprite()`. `game/js/ui/mapview.js`: `drawToken()`.
- **Baca saat menggambar budaya:** [references/budaya-visual.md](references/budaya-visual.md).
- GDD "1. Visual 2.5D dan gerak pasukan".

## Fakta yang menentukan rancangan

- Sprite sekarang **tampak atas menghadap +x lalu diputar**. Itu tidak berlaku untuk 2.5D: prajurit miring yang diputar akan rebah. Setiap arah harus digambar sendiri.
- Unit diurutkan menurut `ry` per unit, bukan per prajurit. Dua barisan yang bertemu butuh urutan per prajurit atau per baris.
- Simulasi bekerja pada bidang datar `x, y`. Proyeksi hanya ada di `view.js`; `sim.js` tidak berubah.
- `keyOf()` tidak memuat id unit. Perlengkapan baru yang tidak masuk ke kunci akan tertukar antarunit.

## Standar 2.5D

| Hal | Aturan |
| --- | --- |
| Proyeksi | `sx = x`, `sy = y·k − z`, dengan satu konstanta `k` (mulai 0,6) di satu tempat |
| Arah | 8 arah digambar; arah cermin boleh dibalik kecuali perisai dan senjata terlihat salah tangan |
| Matahari | Satu arah untuk semua: medan, kota, prajurit. Bayangan elips atau siluet miring, dicetak terpisah |
| Urutan gambar | Tanah, bayangan, mayat, lalu semua yang berdiri menurut `y` kaki, lalu proyektil, efek, panji |
| Tembok | Sisi atas dan sisi depan; bagian depan ikut urutan `y` supaya prajurit bisa berada di belakangnya |
| Modular | Kaki, badan, zirah, lengan, senjata, perisai, helm sebagai fungsi kecil dengan titik pasang yang sama |

## Langkah Kerja Wajib

1. Ukur dulu: `node .claude/skills/performance-profiler/scripts/bench-battle.mjs --tampilan`.
2. Buat **satu** prajurit satu budaya di semua arah dan frame. Periksa pada ukuran asli dan 4×, di atas tanah gelap dan terang.
3. Pusatkan proyeksi: ubah `toWorld()` dan `toScreen()` bersama, lalu periksa klik (`unitAt()`), kotak seleksi, `formLine()`, minimap, dan suara posisional. Semuanya memakai konversi itu.
4. Cetak ke atlas per kombinasi budaya, warna, kelas, tier, perlengkapan, dan skala. Tambahkan setiap ciri baru ke `lookOf()` **dan** `keyOf()`.
5. Hitung memori atlas: `lebar sel × tinggi sel × frame × arah × 4 byte × jumlah tampilan`. Turunkan arah atau skala bila melebihi sekitar 200 MB.
6. Sediakan tiga tingkat detail. Zoom jauh tetap balok atau siluet sederhana dengan warna faksi.
7. Buat lembar kontak semua budaya (tangkapan layar), lalu bandingkan berdampingan.
8. Ulangi langkah 1. Bila anggaran frame terlewati, kembali ke `performance-profiler` sebelum menambah detail.

## Anti-Pattern yang Dilarang

- Menggambar bentuk vektor per prajurit per frame, atau `shadowBlur`.
- Memutar sprite miring dengan `rotate()`.
- Mengubah `sim.js` agar gambar terlihat pas.
- Menjiplak aset atau tangkapan layar *Iron Kings*. Acuan suasana saja; semua gambar dibuat sendiri.
- Satu "prajurit Asia" yang diganti warna untuk delapan budaya.
- Mengerjakan delapan budaya sebelum satu budaya lolos uji FPS.

## Checklist Verifikasi

- [ ] Tangkapan layar pada zoom 0,5, 1, dan 2 dilampirkan, dan budaya bisa ditebak tanpa membaca nama.
- [ ] Prajurit di belakang tembok tertutup; prajurit di depan tidak.
- [ ] Klik, kotak seleksi, dan garis formasi tepat di semua zoom.
- [ ] Waktu render dibandingkan dengan sebelum perubahan.
- [ ] `node tests/sim_battle.mjs` tidak berubah selain waktu CPU.
- [ ] Kawan dan lawan terbedakan dalam simulasi buta warna di Chrome DevTools (Rendering).
