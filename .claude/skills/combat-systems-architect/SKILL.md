---
name: combat-systems-architect
description: Dipakai saat merancang atau mengubah matematika tempur MANDALA, yaitu peluang kena, zirah, lethality, degradasi zirah, peluruhan terjangan 13 detik, massa, bracing, kelelahan 6 tingkat, moral, kabur berantai, dan amuk gajah, serta formasi (shieldwall, loose, wedge, square) dan taktik budaya Supit Urang, Garuda Nglayang, Tulughma. Kata kunci hit chance, damage, charge, morale, fatigue, balance unit. Bukan untuk gerak dan keputusan AI (pakai battle-ai-and-steering) atau tembok dan kapal (pakai siege-and-naval-engineer).
---

# Combat Systems Architect

Semua rumus tempur hidup di `BattleSim` dan harus punya padanan di hasil otomatis. Angka target sudah diputuskan di GDD; tugasmu memasangnya satu per satu dengan bukti.

## Trigger/Kapan dipakai

- Mengerjakan Tahap 3, atau menyetel kekuatan sebuah kelas unit.
- "Kavaleri terlalu lemah", "pasukan tidak pernah kabur", "tombak tidak menahan gajah".
- Menambah formasi per unit atau taktik tingkat pasukan.

## File Kunci Proyek

- `game/src/battle/combat-math.js`: semua rumus sebagai fungsi angka murni, juga `matchup()` untuk hasil otomatis.
- `game/src/battle/sim.js`: `meleeOdds()`, `shotOdds()`, `charge()`, `melee()`, `ranged()`, `strike()`, `fell()`, `rout()`, `amok()`, `clearShot()`, `armorOf()`.
- `game/src/battle/morale.js`: `moraleReasons()`, `updateMorale()`. `game/src/battle/formations.js`: `setForm()`, `updateDoctrine()`, `deployDoctrine()`.
- `game/src/data/combat.js`: `FATIGUE`, `FORMATIONS`, `DOCTRINES`, `MORALE`.
- `game/src/data/units.js`: `BASE` dan `COMBAT` per kelas, `tier()`, `u()`, `ru()`.
- `game/src/data/traits.js`: `FX`, efek yang boleh dibawa faksi dan panglima.
- `game/src/core/military.js`: `autoResolve()`, `battleSides()`, `applyBattle()`. Hasil otomatis punya rumus sendiri.
- `game/src/core/generals.js`: `battleFx()`, `recordBattle()`.
- `docs/design/GDD.md` bagian "2. Kesehatan dan fatalitas"; riset §2–4.
- **Baca dulu:** [references/rumus.md](references/rumus.md), tabel rumus sekarang, target, dan fungsi tempatnya.

## Langkah Kerja Wajib

1. Ambil acuan: `node tests/sim/sim_battle.mjs > /tmp/sebelum.txt`.
2. Pilih **satu baris** dari `references/rumus.md` atau satu angka di data. Ubah satu hal, ukur, baru lanjut.
3. Hitung dengan tangan satu contoh dari data nyata sebelum menulis kode. Contoh: `nus_tombak` melawan `ten_gajah` dari depan, lalu dari belakang.
4. Rumus baru masuk ke `combat-math.js`, angka per kelas ke `COMBAT` di `data/units.js`, angka formasi, moral, dan taktik ke `data/combat.js`.
5. Pakai `this.rng` untuk semua acak. Lama laga disetel lewat `every` dan `hp`, supaya tetap 2–4,5 menit waktu permainan di `sim_battle.mjs`. Laga melawan pasukan berkuda boleh lebih lama.
6. Pisahkan nilai dasar (`u.def.*`) dari nilai berjalan (`u.atk`, `u.defn`, `u.arm`). Zirah yang aus dicatat di `u.wear` dan dibaca lewat `armorOf()`.
7. Efek yang hanya ada di `sim.js` membuat hasil otomatis tidak jujur. Tambahkan padanannya di `autoResolve()`, atau tulis alasan mengapa diabaikan.
8. Kirim kejadian ke tampilan lewat `ev()` atau `effects`; jangan memanggil suara atau gambar.
9. Tambahkan contoh dari langkah 3 ke `tests/sim/test_combat.mjs`.
10. Bandingkan dengan acuan, lalu ukur keseimbangan:
    ```sh
    node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs --giliran 60 --cermin 12
    ```
11. Perbarui kolom "Sekarang" di `references/rumus.md`.

### Formasi dan taktik budaya

- Formasi per unit adalah status (`u.form`) dengan tabel bonus di data. Perintahnya masuk lewat fungsi `order...` agar AI dan pemain memakai jalan yang sama. Dasarnya `setFiles()` dan sistem slot.
- Taktik tingkat pasukan dinilai dari **posisi nyata** unit relatif terhadap musuh, dihitung tiap beberapa detik, tidak tiap langkah.
- Bonus menyala bertahap dan padam saat bentuknya pecah. Pemain harus bisa melihat syarat mana yang belum terpenuhi.
- Taktik terikat budaya atau trait lewat data, tanpa `if` nama faksi.

### Eskalasi pengepungan

Tahapan pengepungan, retakan tembok, dan titik rebut milik `siege-and-naval-engineer`. Yang diurus di sini hanya akibatnya pada rumus: bonus kota di `meleeOdds()`, moral garnisun yang lapar, dan terjangan yang batal di celah sempit. Rancang keduanya bersama, lalu samakan di `autoResolve()`.

## Anti-Pattern yang Dilarang

- Mengubah beberapa rumus sekaligus. Penyebab perubahan winrate tidak bisa dilacak.
- Menghitung sisi serang dua kali: target memakai MD ×0,60 / ×0,25, jadi jangan menambah pengali kerusakan dari samping atau belakang.
- Bonus tersembunyi untuk pemain atau AI. Bonus tingkat kesulitan ditampilkan di menu.
- Menyetel berdasarkan satu seed.
- Unit yang tidak bisa mati: lethality tidak pernah 0 dan kerusakan dasar minimal 1.
- Menambah status baru tanpa cara bagi pemain untuk melihatnya.

## Checklist Verifikasi

- [ ] Contoh hitungan tangan cocok dengan keluaran tes rumus.
- [ ] Laga cermin gabungan tidak menghasilkan peringatan berat sebelah.
- [ ] Tombak siap mengalahkan kavaleri dari depan; kavaleri menang dari belakang.
- [ ] Rata-rata lama laga di `sim_battle.mjs` masuk akal dan tidak ada yang habis waktu.
- [ ] `autoResolve()` sudah disesuaikan atau pengecualiannya tertulis.
- [ ] `cek-headless.mjs` lolos, dan GDD diperbarui lewat `gdd-maintainer`.
