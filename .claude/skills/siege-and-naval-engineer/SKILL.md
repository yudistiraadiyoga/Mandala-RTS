---
name: siege-and-naval-engineer
description: Dipakai saat merancang atau mengerjakan pengepungan lintas giliran (eskalasi, atrisi, tembok retak, alat kepung, menara, minyak mendidih, titik rebut, api menjalar, benteng bertingkat Jepang) serta perang laut dan amfibi MANDALA (arah angin monsun, ramming, boarding, meriam kapal, blokade pelabuhan, pendaratan). Kata kunci siege, breach, siege tower, capture point, naval battle, blockade. Bukan untuk rumus melee umum (pakai combat-systems-architect) atau gambar kota (pakai art-25d-pipeline).
---

# Siege and Naval Engineer

Mengubah kota dan laut dari latar menjadi sistem yang bertahap: tekanan di peta kampanye, lalu akibatnya di medan pertempuran.

## Trigger/Kapan dipakai

- Mengerjakan Tahap 4, atau permintaan tentang tembok, gerbang, menara, dan api.
- Permintaan tentang kapal, armada, blokade, atau pendaratan. Pertempuran laut sudah ada sejak Wave 3 (ADR-004).

## File Kunci Proyek

- `game/src/battle/terrain.js`: `generateTerrain()` (kota 760×420, tiga gerbang, `wallSegs`), `buildGrid()`, `isBlocked()`, `insideTown()`.
- `game/src/battle/sim.js`: `melee()` (bonus kota), `deployZone()`, `autoDeploy()`, `checkEnd()`, `BattleAI` mode bertahan.
- `game/src/battle/townart.js`: gambar kota per budaya. Hanya gambar.
- `game/src/core/military.js`: `battleAt()` (`walls`, `coastal`, `season`), `autoResolve()`, `captureProvince()`, `reachable()`.
- `game/src/core/rules.js`: `garrisonUnits()`, `seaRange()`, `monsoonBonus()`. `game/src/core/turn.js`: `worldUpdate()`.
- `game/src/data/buildings.js`: `tembok` (tingkat 0–3, `WALL_NAMES`), `pelabuhan`. Efek `siegeDmg` dan `wallHp` di `game/src/data/traits.js`.
- GDD "Pengepungan", "Pertempuran laut", "Musim monsun"; riset §5 dan §9.

## Keadaan sekarang (v0.4)

- Sudah ada sejak Tahap 4: `core/siege.js` (pangan, eskalasi, alat, menyerah, keluar menyerang), `battle/siege.js` (HP ruas, panjat, minyak, menara, titik rebut, api), dan `battle/siege-ai.js`. Semua angkanya di `data/siege.js`.
- `s.sieges[pid]` menyimpan pengepungan, `T.parts` menyimpan ruas benteng. `wallPower()` dan `wallWorth()` menilai tembok untuk AI dan hasil otomatis; cocokkan ulang `WALL_GAIN` setelah mengubah HP tembok.
- Tes: `node tests/sim/test_siege.mjs`.
- Laut sejak Wave 3: `battle/naval.js` (aturan), `battle/naval-ai.js`, `core/naval.js` (angin, taksiran, hasil otomatis), `data/naval.js` (semua angka), `core/geo.js` (Zone of Control, blokade, badai). Tampilan: `battle/naval-view.js` dan `battle3d/sea3d.js`. Tes: `node tests/sim/test_naval.mjs`.
- Armada hanya ada bila `s.geo` aktif (peta 3D). Selama di laut kapalnya disewa (`FLEET.hire`, `shipHire()` di `core/rules.js`), dan mutu kapal mengikuti `rank` pasukannya (`GRADE`). Bandingkan armada pada **emas yang sama**, bukan jumlah kapal yang sama.
- Meriam kapal dibatasi `GUNS.shots`. Kerusakan per peluru adalah tuas utama layar lawan dayung: 36 membuat layar bermeriam menang 100%, 10 membuatnya sekitar setengah sampai tiga perempat. Setelah mengubahnya, cocokkan ulang `FLEET_WORTH`.

## Langkah Kerja Wajib

### Pengepungan

1. Mulai dari kampanye. State ada di `s.sieges[pid]`; field baru diisi di `deserialize()` (lihat `headless-sim-architect`).
2. Majukan pengepungan di `worldUpdate()` dengan tiga tahap dari riset §5.1: kelaparan dan atrisi garnisun; retakan tembok; menara rusak dan kebakaran. Kota pesisir tanpa blokade kehabisan pangan lebih lambat.
3. Teruskan hasilnya lewat `battleAt()` ke `terrainOpts` dan `BattleSim`: daftar segmen retak, menara rusak, api awal, alat kepung.
4. Beri HP pada segmen tembok dan gerbang. Saat runtuh, hapus dari `wallSegs` dan panggil ulang `buildGrid()` **sekali**, lalu suruh unit menghitung jalur baru.
5. Titik rebut: gerbang, menara, dan pusat. Menguasai pusat memulai hitung mundur 120 detik di `checkEnd()`; hitungan berhenti bila diperebutkan.
6. Api memakai grid `CELL` dengan bahan bakar, arah angin, dan `T.rain` yang memadamkan. Perbarui tiap 0,5 detik, bukan tiap langkah.
7. Ajari `BattleAI`: pengepung memilih retakan atau gerbang terlemah; pembela mundur ke pusat.
8. Samakan `autoResolve()`: `walls` dikalikan kondisi tembok dan kelaparan.

| Benteng | Budaya | Sifat permainan |
| --- | --- | --- |
| Tembok bata/batu + gerbang | Tiongkok, India, Persia | Meriam dan manjanik; rebut gerbang untuk kavaleri |
| Bertingkat | Jepang | 2–3 teras; bertahan mundur lapis demi lapis; memanjat melelahkan |
| Kayu, bata, parit air | Nusantara, Asia Tenggara daratan | Mudah terbakar; jembatan sempit sebagai titik cekik |
| Ordu | Stepa | Hampir tanpa tembok; melawan dengan keluar menyerang |

### Laut dan amfibi

1. Ubah angka di `data/naval.js` lebih dulu, bukan rumusnya. Setelah mengubah kapal atau meriam, cocokkan ulang `FLEET_WORTH` dengan hasil laga.
2. Pendaratan: serangan lewat laut memulai di pantai (`coastal`) dengan kelelahan awal.
3. Hasil otomatis menjalankan `NavalSim` yang sama. Jangan membuat rumus kedua.
4. Arah angin datang dari `windAt(x, y, musim)`: timur-barat di sekitar khatulistiwa, barat daya-timur laut di utara 7°. Kapal layar terpengaruh; kapal dayung tidak, tetapi cepat lelah.
5. Tiga cara menang: menabrak, menembak, merapat. Masing-masing punya lawan yang jelas.

## Anti-Pattern yang Dilarang

- Membangun ulang grid jalur setiap langkah atau setiap kali tembok terkena.
- HP tembok hanya di `townart.js` atau `view.js`. Tampilan membaca, simulasi memiliki.
- Pengepungan yang memaksa menunggu: penyerang boleh menyerbu kapan saja dengan risiko lebih besar, dan pembela boleh keluar menyerang.
- Kota yang tidak bisa direbut tanpa artileri. Tangga dan pendobrak harus selalu tersedia.
- Menggambar kota Jepang atau Jawa sebagai "tembok Tiongkok dengan warna lain".

## Checklist Verifikasi

- [ ] Laga "Ming assault on walled city" di `node tests/sim/sim_battle.mjs` selesai tanpa unit macet di tembok.
- [ ] Simpan dan muat di tengah pengepungan memberi kelanjutan yang sama (`cek-headless.mjs`).
- [ ] Kampanye 300 giliran: kota masih berpindah tangan dan jumlah pengepungan tidak menumpuk.
- [ ] Hasil otomatis dan hasil simulasi condong ke pihak yang sama untuk tembok 0, 1, 2, dan 3.
- [ ] Setiap budaya punya bentuk benteng dengan perbedaan permainan, bukan hanya gambar.
