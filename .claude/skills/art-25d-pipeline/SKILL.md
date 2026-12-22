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

- `game/src/battle/sprites.js`: `lookOf()` (ciri unit), `keyOf()` (kunci cache), `boxOf()` (ukuran sel), `lookCell()`, `paint()` dan kelas `Rig` (boneka 3D yang diproyeksikan), `frameOf()`. Atlasnya di `game/src/battle/sprite-cache.js`: `sprite()`, `sheet()`, `resetSprites()`.
- `game/src/battle/scene.js`: kelas `Scene`, yaitu `render()`, `collect()`, `flush()` (urut `y`), `groundMarks()`, `missiles()`, `banner()`, `stampCorpses()`. `game/src/battle/view.js`: kamera, `toWorld()`, `toScreen()`, `unitAt()`.
- `game/src/battle/projection.js`: `K`, `LIFT`, `SUN`, kelas `Ground`.
- `game/src/battle/terrainart.js`: `paintGround()`, `buildStatics()`. `game/src/battle/townart.js`: `paintTown()`, `townStatics()`. `game/src/ui/arch25d.js`: bangunan, tembok, dan pohon semua budaya.
- `game/src/ui/heraldry.js`: `drawStandard()`, `emblemOf()`, `drawEmblem()`.
- `game/src/ui/citysprites.js`: `citySprite()`. `game/src/ui/mapview.js`: `drawToken()`.
- **Baca sebelum menggambar:** `docs/design/art-direction-25d.md`, yaitu standar proyeksi, anggaran gambar, panji, dan ciri tiap budaya.
- GDD "1. Visual 2.5D dan gerak pasukan".

## Fakta yang menentukan rancangan

- Setiap arah digambar sendiri dari boneka 3D di `Rig`. Jangan memutar sprite: prajurit miring yang diputar akan rebah.
- Semua yang berdiri (prajurit, pohon, rumah, tembok) masuk satu daftar dan diurutkan menurut `y` kaki di `flush()`.
- Simulasi bekerja pada bidang datar `x, y`. Proyeksi hanya ada di `projection.js`; `sim.js` tidak mengenalnya.
- `keyOf()` tidak memuat id unit. Perlengkapan baru yang tidak masuk ke kunci akan tertukar antarunit.

## Anggaran gambar

Standar proyeksi, arah, matahari, urutan gambar, dan tembok ada di `docs/design/art-direction-25d.md`. Batas biayanya:

| Hal | Batas pada 20 lawan 20 |
| --- | --- |
| Salinan sprite | Satu per prajurit yang terlihat, ditambah satu untuk bayangan |
| Bentuk vektor per frame | Tidak naik dari acuan v0.4 (2.190 / 2.637 / 3.012 pada zoom 0,5 / 1 / 2); sejak Tahap 2 sekitar 140 / 130 / 60 |
| Memori atlas | Sekitar 200 MB: `lebar sel × tinggi sel × frame × arah × 4 byte × jumlah tampilan` |
| Waktu | 16,7 ms untuk simulasi dan gambar bersama-sama, di komputer pemain |

`bench-battle.mjs --tampilan` mencetak semuanya kecuali memori atlas.

## Langkah Kerja Wajib

1. Ukur dulu: `node .claude/skills/performance-profiler/scripts/bench-battle.mjs --tampilan`.
2. Buat **satu** prajurit satu budaya di semua arah dan frame. Periksa pada ukuran asli dan 4×, di atas tanah gelap dan terang.
3. Pusatkan proyeksi: ubah `toWorld()` dan `toScreen()` bersama, lalu periksa klik (`unitAt()`), kotak seleksi, `formLine()`, minimap, dan suara posisional. Semuanya memakai konversi itu.
4. Cetak ke atlas per kombinasi budaya, warna, kelas, tier, perlengkapan, dan skala. Tambahkan setiap ciri baru ke `lookOf()` **dan** `keyOf()`.
5. Hitung memori atlas dengan rumus di atas. Turunkan jumlah arah atau skala bila melebihi batas.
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
- [ ] Waktu render dan jumlah panggilan gambar dibandingkan dengan sebelum perubahan.
- [ ] `node tests/sim/sim_battle.mjs` tidak berubah selain waktu CPU.
- [ ] Kawan dan lawan terbedakan dalam simulasi buta warna di Chrome DevTools (Rendering).
