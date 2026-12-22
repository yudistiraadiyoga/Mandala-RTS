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

- `game/src/core/diplomacy.js`: `relationParts()`, `dealValue()`, `blocked()`, `signDeal()`, `quickDeals()`, `goldToBalance()`, `addTrust()`, `evaluate()`, `proposeTo()`, `declareWar()`, `makePeace()`, `makeVassal()`, `vassalLoyalty()`, `tributeMission()`, `sendGift()`.
- `game/src/core/state.js`: `addMem()`, ingatan antarfaksi yang memudar (`decayMemories()`).
- `game/src/core/turn.js`: `worldUpdate()` (vassal lepas), `resolveOffer()`, `offerText()`.
- `game/src/core/politics.js`: `loyaltyParts()`, `act()`, `politicsTurn()`, `rise()`, `secede()`. `game/src/core/agents.js`: `quota()`, `chance()`, `perform()`, `visible()`.
- `game/src/data/diplomacy.js`, `politics.js`, `agents.js`: semua angkanya.
- `game/src/core/generals.js`, `game/src/core/figures.js`: panglima, penguasa, istana.
- `game/src/ui/diplomacy-ui.js`, `court-ui.js`, `agents-ui.js`; dibuka lewat `openDiplomacy()` dan `openKingdom()` di `campaign.js`.
- `game/src/data/factions.js`: `START_RELATIONS`, `START_WARS`, `START_VASSALS`, `START_TRADE`.
- GDD "4. Spionase: agen di peta", "Diplomasi", "Jenderal", "Agen"; riset §7–8.

## Keadaan sekarang (sejak Tahap 5)

- Kesepakatan `{ from, to, items: [{ k, by, n | prov | res }] }` dinilai `dealValue()` dan diterima bila `score >= 0`. `evaluate()` adalah bentuk satu butirnya.
- Keandalan ada di `factions[f].trust`. Loyalitas dan ambisi ada di panglima dan `factions[f].governors`. Agen ada di `s.agents`.
- Tes: `tests/sim/test_statecraft.mjs`, termasuk uji eksploitasi emas dan simpan-muat tiap giliran.

## Langkah Kerja Wajib

### Deal Value dan Quick Deal

1. Butir baru didaftarkan di `ITEMS`, lalu diberi aturan di `blocked()`, nilai di `dealValue()`, dan akibat di `signDeal()`.
2. Setiap nilai masuk ke `reasons`, termasuk pengurangan karena Keandalan.
3. Nilai provinsi dilihat dari sisi **penerima**: pendapatan bersih setelah korupsi lingkar Mandala-nya, ditambah ikatan budaya. Kota jauh memang murah bagi kerajaan besar.
4. Quick Deal hanya memanggil `quickDeals()` untuk semua faksi hidup. Tidak ada rumus kedua di `ui/`.
5. Janji baru yang bisa diingkari mendapat hukuman di `TRUST.war` atau `TRUST.default`.
6. Uji eksploitasi: jual-beli bolak-balik, janji emas tanpa kemampuan bayar, dan jual tanda tangan ke semua faksi tidak boleh menghasilkan untung besar.

### Vassal dan upeti Ming

- Jaga pilihan menarik di dua arah: vassal membayar upeti tanpa korupsi, tetapi bisa pergi bila `vassalLoyalty()` jatuh.
- Penguasa yang gagal membela vassal kehilangan Wibawa.
- Upeti ke Ming: untung dagang, rugi Wibawa sendiri, naik Wibawa Ming. Jangan hilangkan salah satunya.

### Politik internal

1. Sebab baru masuk ke `loyaltyParts()` dengan pola `[teks, nilai]`, angkanya di `LOYAL`.
2. Pemisahan diri selalu punya peringatan minimal dua giliran (`PLOT.warn`) dan cara mencegahnya.
3. Setelah mengubah angka, jalankan kampanye 300 giliran: kerajaan besar harus bisa retak tanpa runtuh semuanya.

### Agen

| Agen | Aksi | Kuota dari bangunan |
| --- | --- | --- |
| Telik Sandi | Kabut, gerbang, lumbung, panglima, menangkap agen | `pemerintahan` |
| Duta | Mempererat hubungan, menghasut bawahan | `pasar` |
| Pemuka Agama | Menenangkan rakyat, menyebarkan ajaran | `ibadah` |
| Saudagar | Emas dari mitra dagang, kafilah, kontrak sumber daya | `pelabuhan`, `pasar` |

- Kuota keras per jenis, satu aksi per giliran, dan jeda per sasaran. AI tunduk pada kuota yang sama.
- Aksi baru: satu baris di `ACTIONS`, aturannya di `perform()`, dan pemakaiannya oleh AI di `aiAgents()`.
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
