---
name: grand-strategy-economy
description: Dipakai saat merancang atau menyetel ekonomi dan wilayah di peta kampanye MANDALA, yaitu populasi berkelas (Bangsawan, Rakyat, Lokal Taklukan) untuk rekrutmen dan 74 unit AOR, emas, pangan, sumber daya strategis, korupsi jarak dan Wibawa dalam Sistem Mandala, musim monsun, jalur suplai, ketertiban, bangunan, teknologi, dan horde Mongol Utara. Kata kunci income, upkeep, manpower, food, supply lines, public order. Bukan untuk keputusan belanja AI (pakai campaign-ai-strategist) atau vassal dan perjanjian (pakai diplomacy-politics-espionage).
---

# Grand Strategy Economy

Membuat luas wilayah punya harga: makin jauh dari ibu kota makin mahal, dan prajurit berasal dari penduduk, bukan dari udara.

## Trigger/Kapan dipakai

- Pemain menimbun emas, bangkrut, atau tidak punya alasan memakai vassal.
- Mengerjakan populasi berkelas (Tahap 5), pangan, suplai, atau horde.
- Menambah bangunan, teknologi, atau sumber daya.

## File Kunci Proyek

- `game/src/core/rules.js`: `provinceIncome()`, `factionIncome()`, `corruption()`, `mandalaDistances()`, `mandalaRing()`, `provinceOrder()`, `provinceGrowth()`, `recruitOptions()`, `unitCost()`, `unitUpkeep()`, `maxArmies()`, `touch()`.
- `game/src/core/turn.js`: `worldUpdate()`, `VICTORY`.
- `game/src/core/military.js`: `recruit()`, `upkeepArmies()` (pemulihan prajurit), `reachable()`.
- `game/src/data/buildings.js` (`BUILDINGS`, `TECHS`, `RESOURCES`, `TERRAIN`), `game/src/data/regions.js` (`REGIONS`, `PROV_REGION`), `game/src/data/factions.js` (`FACTION_TRAITS`).
- `tests/sim/test_economy.mjs`: penjaga kas AI.
- GDD "3. Populasi berkelas", "Sistem Mandala", "Ekonomi"; riset §6.

## Keadaan sekarang (sejak Tahap 5)

| Sistem | Ada | Belum ada |
| --- | --- | --- |
| Mandala | Jarak Dijkstra (darat 1, laut 2); lingkar ≤2, ≤5, >5; korupsi 0 / 12% / 32% | Jalan yang memperpendek jarak |
| Prajurit | Emas, bangunan, teknologi, sumber daya; populasi tiga kelas (`core/population.js`); AOR butuh ketertiban ≥ 0 bila beda budaya | Perpindahan penduduk |
| Sumber daya | 13 jenis sebagai syarat dan nilai dagang | Pangan sebagai stok |
| Monsun | Jarak layar searah angin | Badai, atrisi musim |
| Pasukan | Biaya rawat | Suplai, sikap pasukan, horde |

## Langkah Kerja Wajib

1. Tulis lingkaran yang ingin diperkuat dalam satu kalimat, misalnya "merebut Palembang memberi Gajah Sumatra, tetapi hanya sebanyak penduduknya".
2. Cari sumber dan penguras setiap mata uang baru. Mata uang tanpa penguras akan ditimbun.
3. Taruh angka di `data/`, hitungan di `rules.js`, dan perubahan per giliran di `worldUpdate()`.
4. Setiap pendapatan, ketertiban, dan biaya harus mengembalikan rinciannya. Ikuti pola `parts` dan `mods` di `provinceIncome()` dan `parts` di `provinceOrder()`, karena tooltip dan kedua bahasa membacanya.
5. Panggil `touch(s)` setelah mutasi; hasil `rules.js` di-cache per giliran dan revisi.
6. Pastikan AI bisa memakai sistem baru sebelum pemain mendapatkannya (`campaign-ai-strategist`).
7. Ukur sebelum dan sesudah:
   ```sh
   node tests/sim/test_economy.mjs
   node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs --cermin 0
   ```

### Populasi berkelas

- State per provinsi: `P.pop = { elite, rakyat, lokal }`. Angkanya di `game/src/data/population.js`, aturannya di `core/population.js`.
- `classOf(def)` menentukan kelas unit: `region` ke `lokal`, tier 3 ke `elite`, selain itu `rakyat`. `levy()` mengambil, `refill()` mengisi ulang pasukan, `sendHome()` memulangkan.
- Setiap jalan baru yang membuat prajurit harus memanggil `levy()`, supaya orang tidak muncul dari ketiadaan.
- Alasan kurang orang tampil di `recruitOptions()` lewat `reason`, seperti syarat lain.

### Pangan, suplai, horde

- Pangan: surplus menaikkan pertumbuhan; defisit menurunkan ketertiban lebih dulu, baru atrisi. Hubungkan dengan `sawah`, `pertanian`, dan musim.
- Suplai: nilai 0–100 per pasukan; penuh di tanah sendiri atau sekutu; turun lebih cepat pada musim hujan dan dingin. AI harus tahu kapan mundur.
- Horde untuk `mongol`: kemampuan lewat efek data (misalnya `horde: 1` di `FX`), bukan pemeriksaan nama faksi. Kehilangan provinsi terakhir tidak mengalahkan faksi selama ordu masih ada; periksa `checkDestroyed()`.

## Anti-Pattern yang Dilarang

- Pengali tersembunyi yang tidak muncul di rincian.
- Hukuman tanpa jalan keluar. Korupsi lingkar luar dijawab dengan vassal, balai hukum, atau teknologi `birokrasi`.
- Menghukum pemain besar dengan pajak rata. Tekanan datang dari jarak dan perbedaan budaya.
- Menambah klik per giliran per provinsi. Kerajaan 40 provinsi harus tetap nyaman dimainkan.
- Menyetel ekonomi hanya dari 60 giliran pertama.

## Checklist Verifikasi

- [ ] `node tests/sim/test_economy.mjs` lolos: tidak ada penimbun, paling banyak seperempat kerajaan berutang.
- [ ] Telemetri 300 giliran: total emas tidak naik terus dan jumlah kerajaan hidup dibandingkan dengan acuan.
- [ ] Jumlah rincian sama dengan angka total di tooltip.
- [ ] Simpanan lama terbuka dengan populasi, pangan, atau suplai yang masuk akal.
- [ ] 74 unit AOR masih direkrut AI.
