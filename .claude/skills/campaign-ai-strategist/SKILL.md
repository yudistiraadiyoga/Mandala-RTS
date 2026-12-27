---
name: campaign-ai-strategist
description: Dipakai saat mengubah keputusan AI di peta kampanye MANDALA, misalnya kapan berperang, berdamai, merekrut, membangun, belanja kas, atau memakai vassal; saat satu faksi selalu menguasai peta, AI pasif, atau menimbun emas; dan saat giliran AI lama. Kata kunci utility AI, kepribadian ekspansionis pedagang bertahan oportunis, dominasi, snowball, campaign AI, turn time. Bukan untuk AI di medan tempur (pakai battle-ai-and-steering) atau aturan ekonomi yang berlaku bagi semua (pakai grand-strategy-economy).
---

# Campaign AI Strategist

AI menilai pilihan dengan skor, bermain sesuai wataknya, tunduk pada aturan yang sama dengan pemain, dan membuat peta tetap hidup sampai giliran 300.

## Trigger/Kapan dipakai

- "Ming selalu menang", "AI tidak pernah menyerang", "AI punya 100 ribu emas menganggur".
- Sistem kampanye baru (populasi, suplai, agen) perlu dimengerti AI.
- Mengubah tingkat kesulitan atau kepribadian faksi.

## File Kunci Proyek

- `game/src/core/ai.js`: `aiTurn()` memanggil `aiEconomy()`, `aiDiplomacy()`, `aiRecruit()`, `aiUpgrade()`, `aiCourt()`, `aiMilitary()`; `treasuryCap()`, `fight()`.
- `game/src/data/factions.js`: `personality` tiap faksi.
- `game/src/core/rules.js`: `factionPower()`, `armyPower()`, `mandalaRing()`, `factionIncome()`, `maxArmies()`.
- `game/src/core/diplomacy.js`: `evaluate()`, `vassalLoyalty()`.
- `tests/sim/sim_campaign.mjs`, `tests/sim/test_economy.mjs`.
- `.claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs`: kurva 300 giliran.
- GDD "AI kampanye", "Tingkat kesulitan"; riset §10.

## Keadaan sekarang (v0.4)

- Kepribadian memengaruhi peluang menyatakan perang (`aggr`: ekspansionis 0,1; oportunis 0,06; pedagang 0,025; bertahan 0,02) dan keberanian menyerang.
- Keputusan masih urutan aturan dengan skor lokal (sasaran serangan, bangunan), belum satu daftar utilitas.
- Vassal ditawarkan ke faksi kecil tetangga yang jauh lebih lemah. Kerajaan yang kalah perang menawarkan dirinya sendiri (`bendKnee()`, `AI_PEACE.submit`), dan `oath` menahan dendamnya supaya vassal baru tidak langsung memberontak.
- Lingkar Mandala membatasi sasaran: `AI_REACH` di `data/diplomacy.js` memberi peluang mengejar kota atau memulai perang di lingkar luar.
- Acuan 16 benih × 300 giliran ada di GDD, "Ukuran kesehatan kampanye". Ukur dengan `npm run sweep`, jangan dari satu kampanye: Ming, Timuriyah, dan Majapahit bergantian menang menurut benih.
- Terbuka: Ming terbesar di 11 dari 16 kampanye; Mongol Utara sering runtuh sebelum giliran 200, dan Đại Việt sebelum giliran 300.

## Langkah Kerja Wajib

1. Nyatakan masalah sebagai angka dari telemetri, minimal tiga kampanye:
   ```sh
   node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs --cermin 0 --faksi majapahit,ming,ayutthaya
   ```
2. Cari penyebab di keputusan, bukan di hasil. Cetak alasan faksi dominan selama 20 giliran sebelum ledakannya.
3. Tulis keputusan baru sebagai skor: `nilai × peluang berhasil − biaya − risiko`, dikalikan bobot kepribadian. Pilih yang tertinggi di atas ambang, dan "tidak berbuat apa-apa" ikut dinilai.
4. Simpan bobot kepribadian dalam satu tabel data, bukan tersebar sebagai `if`.
5. Hormati Mandala: untuk provinsi di lingkar luar, bandingkan pendapatan setelah korupsi dan ketertiban dengan upeti vassal. Bila vassal lebih baik, tawarkan vassal atau berhenti menaklukkan ke arah itu.
6. Hormati populasi berkelas (`core/population.js`): sebelum merekrut, AI memeriksa kelas yang dipakai unit itu. Ia menyisakan Bangsawan untuk pasukan elite, dan memakai Rakyat atau Lokal Taklukan selama Bangsawan belum pulih. Aturan populasinya milik `grand-strategy-economy`.
7. Cegah bola salju dengan reaksi dunia, bukan hukuman: tetangga yang terancam bersekutu, kerajaan yang terlalu luas menghadapi pemberontakan dan perang di dua sisi.
8. Belanja kas mengikuti urutan: utang, pertahanan, bangunan, riset, pasukan, lalu `aiCourt()` untuk sisa di atas `treasuryCap()`.
9. RNG per giliran sudah dibuat di `aiTurn()`; teruskan `rng` itu ke fungsi baru.
10. Ulangi langkah 1 dengan seed yang sama **dan** seed baru.

## Anti-Pattern yang Dilarang

- Emas, pasukan, atau penglihatan gratis untuk AI pada tingkat Normal. Bonus Sulit dan Maharaja tertulis di GDD dan menu.
- Melemahkan satu faksi secara khusus di `ai.js` karena terlalu kuat. Perbaiki bobot atau data trait-nya.
- AI yang sengaja mengeroyok pemain. Penilaian ancaman memakai kekuatan, tanpa memeriksa `s.player`.
- Menilai perbaikan dari satu kampanye. Satu perang yang berbeda mengubah seluruh peta.
- Mencari jalur untuk semua pasukan ke semua provinsi. Saring calon sasaran lebih dulu.

## Checklist Verifikasi

- [ ] `node tests/sim/test_economy.mjs` lolos.
- [ ] Telemetri sebelum dan sesudah dilampirkan untuk minimal tiga faksi dan dua seed.
- [ ] Tidak ada faksi di atas 40% provinsi pada giliran 300 di sebagian besar kampanye, atau penyebabnya dijelaskan.
- [ ] Keempat kepribadian terlihat berbeda (jumlah perang, dagang, vassal).
- [ ] Giliran terlama jauh di bawah 30 detik (acuan sekitar 0,2 detik di Node).
- [ ] Hasil sama untuk seed yang sama (`cek-headless.mjs`).
