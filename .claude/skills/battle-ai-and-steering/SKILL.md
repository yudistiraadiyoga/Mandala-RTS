---
name: battle-ai-and-steering
description: Dipakai saat mengubah cara pasukan bergerak atau cara AI bertempur di MANDALA, yaitu steering, flocking, wheeling, merapat di gerbang, pathfinding dan flow field, pemilihan doktrin, mengepung sayap, cycle charge kavaleri, kiting pemanah berkuda Mongol, dan menjauhkan gajah dari meriam atau api. Kata kunci pasukan macet, tabrakan, berputar aneh, AI bodoh, flanking, skirmish, movement. Bukan untuk rumus kerusakan dan moral (pakai combat-systems-architect) atau AI di peta kampanye (pakai campaign-ai-strategist).
---

# Battle AI and Steering

Barisan yang bergerak seperti pasukan sungguhan, dan komandan AI yang punya rencana terbaca.

## Trigger/Kapan dipakai

- Unit menembus unit lain, macet di gerbang, atau berputar seperti kotak kaku.
- AI menyerbu tanpa rencana, menahan cadangan selamanya, atau membuang gajah ke depan meriam.
- Mengerjakan bagian gerak pada Tahap 2.

## File Kunci Proyek

- `game/src/battle/sim.js`:
  - Gerak unit: `moveUnit()`, `orderMove()`, `orderAttack()`, `overlap()`, `contacts()`, `flee()`, `setFiles()`, `refile()`; konstanta `SPACING`.
  - Gerak prajurit: `slotPos()`, `compactSlots()`, `updateSoldiers()` (pegas ke slot, hanya untuk tampilan).
- `game/src/battle/steering.js`: `advance()` (wheeling, langkah samping, celah sempit), `aboutFace()`, `turnRate()`, `TURN_RATE`, `ACCEL`.
- `game/src/battle/ai.js`: kelas `BattleAI`, yaitu `update()` tiap 0,7 detik, `skirmish()`, `escape()`, `cycle()`, `preyOf()`.
- `game/src/battle/terrain.js`: `buildGrid()`, `planPath()` (A* lalu tarik tali), `lineFree()`, `speedMul()`, `CELL = 20`.
- `game/src/battle/view.js`: `formLine()`, `groupMove()` untuk perintah pemain.
- GDD "1. Visual 2.5D dan gerak pasukan", "AI pertempuran"; riset §10.

## Keadaan sekarang

- `BattleAI` punya mode `attack` dan `defend`, `skirmish()` untuk pemanah berkuda, dan `cycle()` untuk cycle charge kavaleri. Pasukan berkuda menahan kavaleri beratnya di belakang pemanah sampai ada sasaran yang lepas dari barisan.
- Belum ada pilihan doktrin atau aturan gajah lawan meriam.
- Posisi unit adalah satu titik dan arah; prajurit mengikuti slot. Korban dan kontak dihitung per unit, bukan per prajurit.

## Langkah Kerja Wajib

1. Tentukan lapisannya. **Perilaku** (doktrin, sasaran) di `BattleAI`; **gerak unit** di `moveUnit()`; **kelihatan organik** di `updateSoldiers()`. Perubahan di lapisan ketiga tidak boleh mengubah hasil laga.
2. Buat adegan kecil yang memperlihatkan masalahnya, dengan seed tetap: dua unit melewati satu gerbang, atau enam `stp_pemanahkuda` melawan delapan tombak.
3. Kerjakan satu perilaku, jalankan adegannya, lalu `node tests/sim/sim_battle.mjs`.
4. Lihat dengan mata lewat `npm run dev`, kecepatan 1. Angka tidak menunjukkan barisan yang bergetar.

### Gerak

- Steering per unit = arah jalur + pemisahan dari kawan + penyesuaian kecepatan dengan kelompok. Batasi dengan `TURN_RATE` dan `ACCEL` yang ada.
- Wheeling: poros di sayap dalam, sayap luar berjalan lebih cepat. Batasi laju putar supaya prajurit terluar tidak melebihi kecepatan lari.
- Gerbang dan jembatan: sempitkan barisan dengan `setFiles()` sebelum masuk, kembalikan sesudahnya. Simpan lebar pilihan pemain.
- Flow field: satu medan per tujuan bersama, dipakai ulang oleh seluruh kelompok. Untuk satu unit, `planPath()` tetap lebih murah.

### Komandan AI

1. Pilih doktrin sekali di awal dari komposisi dan medan, lalu tinjau ulang hanya saat keadaan berubah besar.

   | Doktrin | Dipilih bila | Tanda berhasil |
   | --- | --- | --- |
   | Tahan dan tembak | Unggul jarak jauh, atau di bukit atau kota | Lawan datang dalam keadaan rusak |
   | Paku dan sayap | Unggul kavaleri | Terjangan dari samping atau belakang |
   | Dorong | Unggul infanteri | Garis lawan pecah |
   | Kiting | Pemanah berkuda ≥ 30% | Korban kecil sampai panah habis |

2. Cycle charge: terjang, bertarung sampai bonus terjangan habis, mundur melewati jarak aman, ulangi. Jangan mundur bila lawan hampir kabur.
3. Gajah: jauhi `art`, `rocket`, `gun`, dan api; pakai melawan infanteri yang sedang terikat. Bila `panicT` naik, tarik dari garis kawan.
4. Sisakan cadangan 15–20% dan lepaskan ke titik yang retak.
5. AI memakai fungsi `order...` yang sama dengan pemain, tanpa melihat hal yang tidak terlihat pemain.

## Anti-Pattern yang Dilarang

- Mencari jalur setiap langkah untuk setiap unit. Pakai `repathT`.
- Memindahkan unit dengan mengubah `x`/`y` di luar `moveUnit()`, `flee()`, dan `amok()`.
- AI menang dengan stat tambahan.
- `Math.random()` untuk variasi. Pakai `sim.rng`.
- Keputusan yang bolak-balik tiap 0,7 detik. Beri ambang masuk dan keluar yang berbeda.
- Kiting tanpa akhir: laga harus selesai saat panah habis atau ruang habis.

## Checklist Verifikasi

- [ ] Adegan seed tetap memperlihatkan perilaku baru dan tersimpan sebagai tes atau cuplikan perintah.
- [ ] Tidak ada unit yang diam lebih dari 60 detik padahal punya perintah.
- [ ] `node tests/sim/sim_battle.mjs`: tidak ada laga habis waktu; Mongol lawan Ming tidak selalu dimenangkan satu pihak pada 10 seed.
- [ ] Laga cermin gabungan tetap seimbang.
- [ ] `bench-battle.mjs`: rata-rata per langkah tidak naik lebih dari 20%.
- [ ] Mode pemain (`formLine()`, `groupMove()`) masih benar.
