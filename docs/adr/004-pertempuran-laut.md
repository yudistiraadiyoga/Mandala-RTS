# ADR-004: Pertempuran laut memakai simulasi sendiri

- **Status:** Diusulkan, menunggu konfirmasi pemilik proyek bersama Wave 3
- **Tanggal:** 2026-12-25
- **Tahap:** Wave 3 dari audit 2026-12-25

## Konteks

Sejak Slice 4, pasukan yang menyeberang benar-benar berada di laut pada peta 3D, tetapi dua armada yang bertemu tidak bisa bertempur. `battle/sim.js` dibuat untuk ratusan orang per unit di tanah: petak jalur, formasi, tembok, dan moral per regu. Kapal bergerak dengan aturan lain: haluan, angin, lambung, dan geladak.

## Pilihan

1. **Kapal sebagai jenis unit di `BattleSim`.** Memakai AI dan tampilan yang ada, tetapi setiap rumus darat perlu pengecualian, dan 158 unit yang sudah seimbang ikut berisiko.
2. **Simulasi laut terpisah** yang memakai rumus tempur yang sama (`combat-math.js`) untuk panah dan geladak.
3. **Hanya hasil otomatis dari angka kekuatan.** Paling murah, tetapi angin, tubrukan, dan naik kapal tidak terasa oleh pemain.

## Keputusan

Pilihan 2.

- `game/src/battle/naval.js` adalah aturannya, `battle/naval-ai.js` taktiknya, `core/naval.js` hubungannya dengan peta kampanye, dan `data/naval.js` semua angkanya. Semuanya headless dan memakai seed.
- Satu unit menumpang satu kapal. Unit tombak dan pedang naik kapal dayung budayanya, selain itu kapal layar.
- Hasil otomatis menjalankan simulasi yang sama dengan AI di kedua pihak (sekitar 0,1 detik), jadi tidak ada rumus kedua yang harus dicocokkan.
- Angin ikut musim dan lintang: di sekitar khatulistiwa Musim Timur bertiup ke barat dan Musim Barat ke timur; di utara 7° berlaku monsun barat daya dan timur laut. `monsoonBonus()` untuk jarak berlayar di peta tetap timur-barat. Sudutnya dihitung terhadap arah serangan di peta, sehingga memilih arah datang adalah keputusan pemain.
- Bentuk hasilnya sama dengan `BattleSim.result()`, ditambah kapal rampasan, sehingga `applyBattle()` tetap satu.
- Dua tampilan hanya membaca simulasi: `battle/naval-view.js` (2.5D) dan `battle3d/sea3d.js` (3D).

## Akibat

- Armada hanya ada di kampanye dengan peta 3D. Kampanye 2.5D bergerak per provinsi dan pasukannya tidak pernah berhenti di laut.
- Aturan laut tidak dipindah ke Rust. Satu laga paling banyak sekitar 42 kapal, jadi biayanya kecil di JavaScript.
- Aturan baru di `combat-math.js` ikut memengaruhi laut. `tests/sim/test_naval.mjs` menjaga keseimbangannya.
