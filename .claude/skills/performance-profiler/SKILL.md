---
name: performance-profiler
description: Dipakai saat pertempuran atau peta MANDALA patah-patah, FPS turun, giliran AI lama, memori naik, atau sebelum dan sesudah menambah sprite, partikel, dan unit dalam jumlah besar. Kata kunci 60 FPS, 20v20, 4000 prajurit, lag, stutter, GC, alokasi, sprite atlas, spatial hash, object pooling, profiling. Bukan untuk gaya gambar sprite (pakai art-25d-pipeline) atau arsitektur simulasi (pakai headless-sim-architect).
---

# Performance Profiler

Target: 20 lawan 20 (sekitar 3.700–4.000 prajurit) tetap 60 FPS, yaitu 16,7 ms per frame untuk simulasi dan render. Ukur dulu, ubah satu hal, ukur lagi.

## Trigger/Kapan dipakai

- Pemain melaporkan patah-patah, atau PR menambah kerja per prajurit atau per frame.
- Sebelum dan sesudah setiap langkah migrasi 2.5D.
- Giliran AI terasa lama (target di bawah 30 detik untuk semua faksi).

## File Kunci Proyek

- `game/src/battle/view.js`: `frame()`, `render()`, `drawUnit()`, `drawWeaponsBatch()`, `updateParticles()`, `stampCorpses()`.
- `game/src/battle/sprites.js`: `getSprite()` (cache 900), `getRotSprite()` (6000), `getAtlas()` (160 atlas, 7 frame × 32 arah).
- `game/src/battle/sim.js`: `step()`, `contacts()`, `morale()`, `updateSoldiers()`, `slotPos()`, `resolvePending()`.
- `game/src/battle/terrain.js`: `renderTerrain()` digambar sekali ke kanvas terpisah; `buildGrid()`, `planPath()`.
- `game/src/ui/mapview.js`: `render()` peta kampanye.
- [scripts/bench-battle.mjs](scripts/bench-battle.mjs): biaya simulasi, alokasi, dan render.

## Titik panas yang sudah diketahui (v0.4)

| Tempat | Masalah | Arah perbaikan |
| --- | --- | --- |
| `drawUnit()` | `filter` + `map` membuat array baru per unit per frame | `Float32Array` per unit yang dipakai ulang |
| `slotPos()` | Array baru per prajurit per langkah | Tulis ke objek keluaran milik pemanggil |
| `contacts()`, `morale()` | Bandingkan semua pasangan unit | Grid spasial per unit; untung bila unit lebih dari 60 |
| `updateParticles()`, `resolvePending()` | `filter` tiap frame/langkah | Pool dengan tukar-dan-pangkas |
| `corpses` di `sim.js` | Bertambah tanpa batas | Buang setelah `stampCorpses()` mencetaknya |

## Langkah Kerja Wajib

1. Ambil angka awal di mesin yang sama dengan uji akhir:
   ```sh
   node .claude/skills/performance-profiler/scripts/bench-battle.mjs --tampilan
   ```
   Acuan di kontainer 4 inti tanpa GPU (Desember 2026): simulasi rata-rata 1,5 ms per langkah dengan p95 2,9 ms; render 18–23 ms. Angka render tanpa GPU hanya untuk perbandingan sebelum/sesudah.
2. Pisahkan penyebabnya: simulasi, render, atau GC. Untuk simulasi:
   ```sh
   node --cpu-prof --cpu-prof-dir=/tmp/prof .claude/skills/performance-profiler/scripts/bench-battle.mjs
   ```
   Untuk frame nyata: `npm run dev`, buat pertempuran kustom 20 lawan 20, rekam di Chrome DevTools panel Performance.
3. Pilih satu titik panas terbesar. Ubah satu hal saja.
4. Jaga hasil simulasi tetap sama: keluaran `node tests/sim/sim_battle.mjs` sebelum dan sesudah harus identik kecuali kolom waktu CPU. Optimasi tidak boleh mengubah pemenang.
5. Ukur lagi dengan perintah yang sama, tiga kali, bandingkan mediannya.
6. Pertahankan bila untungnya lebih besar dari sebaran antarpengukuran; kembalikan bila tidak.
7. Untuk sprite: hitung jumlah kunci atlas (budaya × warna × kelas × tier × skala) terhadap batas cache. Cache yang terus terbuang lebih lambat daripada tanpa cache.
8. Untuk AI: `node tests/sim/sim_campaign.mjs majapahit 60` mencetak ms per giliran (acuan sekitar 60 ms di mesin yang sama).

## Anti-Pattern yang Dilarang

- Mengoptimalkan berdasarkan dugaan, atau melaporkan "lebih cepat" tanpa dua angka.
- `shadowBlur`, `filter`, gradien baru, atau `getImageData` per prajurit per frame.
- Menggambar ulang medan setiap frame. Cetak ke kanvas medan.
- Mengurangi jumlah prajurit, langkah simulasi, atau `DT` agar angkanya bagus.
- Membuat array, closure, atau objek di dalam loop per prajurit.
- Membandingkan angka dari dua mesin berbeda.

## Checklist Verifikasi

- [ ] Angka sebelum dan sesudah dicatat: rata-rata, p95, maksimum, kB per langkah.
- [ ] `sim_battle.mjs` memberi pemenang dan korban yang sama.
- [ ] Diperiksa pada tiga jarak kamera (LOD 0, 1, 2 di `render()`).
- [ ] Pertempuran 5 menit pada kecepatan 3 tidak membuat memori terus naik.
- [ ] Bila target 60 FPS diklaim, sebut perangkat dan GPU tempat mengukurnya.
