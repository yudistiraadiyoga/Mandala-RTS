---
name: diplomacy-politics-espionage
description: Dipakai saat merancang atau mengubah diplomasi MANDALA (Deal Value, Quick Deal, Reliability, tukar wilayah atau sumber daya, upeti Ming, vassal, aliansi), politik internal (loyalitas dan ambisi jenderal, secession, civil war), dan empat agen di peta (Telik Sandi, Duta, Pemuka Agama, Saudagar) beserta kuotanya. Kata kunci perjanjian, vassal, upeti, pengkhianatan, mata-mata, treaty, spy, loyalty, rebellion. Bukan untuk ambang keputusan AI (pakai campaign-ai-strategist) atau tata letak layarnya (pakai strategy-ui-ux-designer).
---

# Diplomacy, Politics and Espionage

Setiap jawaban ya atau tidak harus bisa dijelaskan dengan angka yang sama untuk pemain dan AI.

## Trigger/Kapan dipakai

- Menambah jenis kesepakatan atau butir tawar-menawar, atau AI menerima dan menolak secara aneh.
- Mengerjakan bagian diplomasi, politik, atau agen dari Tahap 5.
- Vassal terlalu setia atau terlalu mudah lepas.

## File Kunci Proyek

- `game/src/core/diplomacy.js`: `relationParts()`, `evaluate()`, `proposeTo()`, `declareWar()`, `makePeace()`, `makeVassal()`, `vassalLoyalty()`, `tributeMission()`, `sendGift()`.
- `game/src/core/state.js`: `addMem()`, ingatan antarfaksi yang memudar (`decayMemories()`).
- `game/src/core/turn.js`: `worldUpdate()` (vassal lepas), `resolveOffer()`, `offerText()`.
- `game/src/core/generals.js`, `game/src/core/figures.js`: panglima, penguasa, istana.
- `game/src/ui/campaign.js`: `openDiplomacy()`, `openKingdom()`.
- `game/src/data/factions.js`: `START_RELATIONS`, `START_WARS`, `START_VASSALS`, `START_TRADE`.
- GDD "4. Spionase: agen di peta", "Diplomasi", "Jenderal", "Agen"; riset §7–8.

## Keadaan sekarang (v0.4)

- `evaluate()` mendukung `peace`, `alliance`, `trade`, `vassal`; mengembalikan `{ ok, score, reasons }` dan menerima bila `score > 0`. GDD menulis "0 atau lebih"; selisih ini belum diputuskan.
- Mengingkari gencatan senjata: ingatan `ingkar` −15 pada semua faksi dan Wibawa −10. Belum ada nilai Reliability tersendiri.
- Panglima belum punya kesetiaan atau ambisi. Belum ada agen.

## Langkah Kerja Wajib

### Deal Value dan Quick Deal

1. Ubah kesepakatan menjadi daftar butir dua arah: `{ from, to, give: [...], take: [...] }`. Jenis yang ada sekarang menjadi butir, supaya aturan lama tetap satu tempat.
2. Beri `evaluate()` nilai per butir (emas, emas per giliran, provinsi, sumber daya, damai, dagang, sekutu, vassal) dan tetap kembalikan `reasons`.
3. Nilai provinsi dilihat dari sisi **penerima**: pendapatan bersih setelah korupsi lingkar Mandala-nya, ditambah ikatan budaya. Kota jauh memang murah bagi kerajaan besar.
4. Quick Deal hanya memanggil `evaluate()` untuk semua faksi hidup. Tidak ada rumus kedua di `ui/`.
5. Reliability per faksi (0–100) di state: turun saat mengingkari, pulih pelan, muncul sebagai satu baris di `relationParts()`.
6. Uji eksploitasi: jual-beli bolak-balik provinsi yang sama tidak boleh menghasilkan untung.

### Vassal dan upeti Ming

- Jaga pilihan menarik di dua arah: vassal membayar upeti tanpa korupsi, tetapi bisa pergi bila `vassalLoyalty()` jatuh.
- Penguasa yang gagal membela vassal kehilangan Wibawa.
- Upeti ke Ming: untung dagang, rugi Wibawa sendiri, naik Wibawa Ming. Jangan hilangkan salah satunya.

### Politik internal

1. Tambah `loyal` dan `ambisi` ke panglima lewat `newGeneral()` dan `upgradeGenerals()` (migrasi).
2. Pendorongnya terlihat: jumlah bintang, kemenangan, gaji, jarak dari ibu kota, trait. Tampilkan dengan pola `[teks, nilai]`.
3. Pemisahan diri memakai jalan yang sudah ada (`spawnRebels`, pola peristiwa `demak` di `core/events.js`), dengan peringatan minimal dua giliran dan cara mencegahnya.

### Agen

| Agen | Aksi pertama yang dikerjakan | Kuota dari |
| --- | --- | --- |
| Telik Sandi | Membuka kabut perang dan menyabotase gerbang | `pemerintahan`, teknologi |
| Duta | Memperbaiki hubungan, menghasut vassal | `pemerintahan` |
| Pemuka Agama | Menyebarkan kepercayaan, menaikkan ketertiban | `ibadah` |
| Saudagar | Memperkuat jalur dagang | `pasar`, `pelabuhan` |

- Kuota keras per jenis, satu aksi per giliran, dan jeda per sasaran. AI tunduk pada kuota yang sama.
- Kerjakan satu jenis agen sampai AI bisa memakai dan menangkalnya sebelum jenis berikutnya.
- Peluang berhasil ditampilkan sebelum aksi, dengan rinciannya.

## Anti-Pattern yang Dilarang

- "Mereka menolak" tanpa alasan bernilai.
- Bonus khusus AI-lawan-pemain yang tidak tertulis.
- Undercover network dari riset §7.3. GDD memilih agen di peta.
- Pemuka agama yang lebih kuat untuk satu kepercayaan. Semua kepercayaan setara secara mekanik.
- Pemberontakan acak murni yang tidak bisa dicegah.

## Checklist Verifikasi

- [ ] Jumlah `reasons` sama dengan `score`, dan layar menampilkan angka yang sama.
- [ ] Semua alasan baru punya terjemahan (`node tests/sim/test_i18n.mjs`; label `add('...')` di `diplomacy.js` ikut diperiksa).
- [ ] Kampanye 300 giliran: masih ada vassal, aliansi, dan perang di akhir; tidak semua faksi menjadi vassal satu pihak.
- [ ] Reliability, kesetiaan, dan agen ikut tersimpan, dan simpanan lama mendapat nilai awal.
- [ ] Jumlah agen AI tidak pernah melampaui kuota sepanjang 300 giliran.
