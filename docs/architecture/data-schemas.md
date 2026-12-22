# Skema data

Data MANDALA berupa modul JavaScript di `game/src/data/`, bukan berkas JSON, supaya bisa diimpor langsung oleh browser dan Node. Contoh di bawah diambil dari kode v0.4. Buka berkas aslinya sebelum menambah; komentar di atas tiap tabel menjelaskan sisanya.

| Isi | Berkas | Bagian |
| --- | --- | --- |
| Faksi dan traitnya | `game/src/data/factions.js` | [Faksi](#faksi-factions-di-gamesrcdatafactionsjs), [Trait faksi](#trait-faksi-faction_traits-di-gamesrcdatafactionsjs) |
| Efek dan trait panglima | `game/src/data/traits.js` | [Efek](#efek-baru-fx-di-gamesrcdatatraitsjs), [Trait panglima](#trait-panglima-gen_traits-di-gamesrcdatatraitsjs) |
| Tokoh | `game/src/data/figures.js` | [Tokoh](#tokoh-figures-di-gamesrcdatafiguresjs) |
| Unit | `game/src/data/units.js` | [Unit](#unit-units-di-gamesrcdataunitsjs), [Unit khas wilayah](#unit-khas-wilayah-ru-di-gamesrcdataunitsjs) |
| Bangunan dan teknologi | `game/src/data/buildings.js` | [Bangunan](#bangunan-buildings-dan-techs-di-gamesrcdatabuildingsjs) |
| Wilayah pasukan | `game/src/data/regions.js` | [Wilayah](#wilayah-regions-di-gamesrcdataregionsjs) |
| Peta | `game/src/data/map.js` | [Peta](#peta-map-di-gamesrcdatamapjs) |
| Peristiwa | `game/src/core/events.js` | [Peristiwa](#peristiwa-events-di-gamesrccoreeventsjs) |
| State kampanye | `game/src/core/state.js` | [State](#state-kampanye-newgame-di-gamesrccorestatejs) |

## Faksi: `FACTIONS` di `game/src/data/factions.js`

| Field | Arti |
| --- | --- |
| `name`, `color`, `culture`, `religion` | Identitas. `culture` dan `religion` harus ada di `CULTURES` dan `RELIGIONS` |
| `playable`, `minor` | Bisa dimainkan, atau kerajaan kecil milik AI |
| `personality` | `ekspansionis`, `pedagang`, `bertahan`, atau `oportunis` |
| `gold`, `wibawa`, `techs` | Keadaan awal |
| `capitalBuildings`, `startBuildings` | Bangunan tambahan di ibu kota atau di provinsi tertentu |
| `goal` | Kemenangan sejarah: teks dan daftar provinsi |
| `armies` | Pasukan awal: `prov` dan daftar id unit |

Perang, vassal, dan perjanjian dagang awal ada di `START_WARS`, `START_VASSALS`, dan `START_TRADE`.

## Trait faksi: `FACTION_TRAITS` di `game/src/data/factions.js`

```js
ayutthaya: FT(['Lumbung Padi & Gajah Raja', 'Rice Bowl & Royal Elephants'], { sawahIncome: 0.15, eleMor: 8 }, { seaRange: -1 }),
```

`FT([id, en], bonus, kelemahan)`. Kunci efek harus ada di `FX` (`game/src/data/traits.js`) dan dibaca di `core/` atau `battle/sim.js`. Faksi besar punya satu kelemahan; faksi kecil boleh tanpa kelemahan.

## Efek baru: `FX` di `game/src/data/traits.js`

```js
portIncome: { pct: 1, id: 'Pendapatan pelabuhan {0}', en: 'Port income {0}' },
```

`pct: 1` untuk persen; `bad: 1` bila nilai positif merugikan. Efek yang tidak dibaca kode membuat `tests/sim/test_traits.mjs` gagal.

## Trait panglima: `GEN_TRAITS` di `game/src/data/traits.js`

```js
morale: tr('basic', ['Pemimpin karismatik'], ['Charismatic leader'], { mor: 10 }),
```

| Jenis | Untuk | Didaftarkan juga di |
| --- | --- | --- |
| `sig` | Satu tokoh sejarah | `FIG_SIGNATURE` |
| `born` | Panglima prosedural | `BORN_BY_CULTURE` |
| `earned` | Riwayat perang | Syaratnya di `recordBattle()`, `game/src/core/generals.js` |
| `basic` | Bakat umum tokoh | `gt` pada tokoh |

## Tokoh: `FIGURES` di `game/src/data/figures.js`

```js
F('suhita', 'Suhita', { title: TT.ratu, female: true, reign: [1429, 1447], rt: 'order', bio: { id: '…', en: '…' } }),
```

`reign`, `gen`, `adv` = `[dari, sampai)` untuk masa bertakhta, memimpin pasukan, dan di istana. `rt` = trait kerajaan (`REALM_TRAITS`), `gt` = trait panglima, `stars` = pengalaman awal.

## Unit: `UNITS` di `game/src/data/units.js`

Hasil akhir untuk `nus_tombak`:

```js
{ id: 'nus_tombak', culture: 'nusantara', cls: 'spear', tier: 2, mount: 'foot', men: 120,
  atk: 24, def: 40, chg: 8, arm: 25, ap: 0.1, mor: 45, spd: 26, cost: 450, upk: 90,
  files: 30, shield: 0.35, shieldType: 'tameng', req: ['barak', 2], res: [],
  hp: 100, dmg: 27, every: 4.8, leth: 0.05, mass: 1.1, vsLarge: 20 }
```

| Kunci tempur | Arti |
| --- | --- |
| `hp`, `dmg`, `every` | Kesehatan satu prajurit, kerusakan per pukulan, detik antarpukulan |
| `ap`, `rap` | Bagian kerusakan yang menembus zirah: jarak dekat, proyektil |
| `leth`, `mleth` | Peluang pukulan atau proyektil yang kena membunuh seketika, sebelum zirah |
| `mass` | Berat saat menerjang dan diterjang |
| `vsLarge`, `vsInf` | Tambahan serangan dan kerusakan lawan kavaleri/gajah, atau lawan infanteri |
| `sweep` | Berapa orang disapu sekali ayun (gajah) |
| `mdmg` × `rdmg` | Kerusakan proyektil: nilai kelas dikali pengali unit |
| `calA`, `calD` | Jari-jari sebaran pada jarak kalibrasi |
| `worth` | Hasil nyata tiap keping emas menurut simulasi; hanya dipakai `unitPower()` (hasil otomatis dan taksiran AI), bukan pertempuran |
| `arc` | `'high'` melengkung melewati kawan, `'flat'` butuh garis tembak |
| `bodies` | Berapa orang ditembus satu peluru meriam |

Nilai per kelas ada di `COMBAT`, di berkas yang sama.

`cls` menentukan nilai dasar di `BASE`, `tier()` menaikkannya, dan baris unit menulis selisihnya saja. `ap` = bagian kerusakan yang menembus zirah, `files` = lebar barisan, `req` = bangunan dan tingkatnya, `res` = sumber daya yang dibutuhkan.

`shield` = bagian proyektil dari depan yang ditahan: `LIGHT` 0,35 atau `HEAVY` 0,55. `shieldType` = bentuknya di gambar, diisi otomatis menurut budaya atau wilayah: `tameng` (Nusantara), `salawaku` (Maluku), `talawang` (Kalimantan), `dang` (Asia Tenggara daratan, Stepa), `rotan` (Tiongkok, Korea), `dhal` (India, Persia). Unit yang disebut berperisai wajib punya `shield`; `tests/sim/test_movement.mjs` memeriksanya.

## Aturan tempur: `game/src/data/combat.js`

| Isi | Arti |
| --- | --- |
| `FATIGUE` | Enam tingkat: `from` (0–1), nama, pengali `spd atk def arm chg rel`, dan `mor` yang ditambahkan |
| `TIRE` | Lelah yang bertambah atau hilang per detik menurut kegiatan dan medan |
| `FORMATIONS`, `MODES` | Tombol (`key`), ikon, nama, `for(def)` = unit yang boleh, dan efeknya |
| `DOCTRINES` | `cultures`, `needs` (kunci `DOCTRINE_NEEDS`, dinilai di `battle/formations.js`), `bonus` per kelompok unit |
| `MORALE`, `MORALE_WHY` | Ambang moral, dan nama setiap alasan yang tampil di tooltip |

Doktrin baru cukup satu baris di `DOCTRINES` selama syaratnya sudah ada di `NEEDS`.

## Unit khas wilayah: `ru()` di `game/src/data/units.js`

```js
ru('reg_bali_tombak', 'bali', 'spear', 'Penombak Bali', 2, ['barak', 1], tier('spear', 2, { mor: 10 }), ['Balinese Spearmen', 'Spearmen of …'], 'Penombak dari …');
```

`ru(id, wilayah, kelas, nama, tier, [bangunan, tingkat], stat, [nama en, keterangan en], keterangan id)`. Wilayah harus ada di `REGIONS` (`game/src/data/regions.js`).

## Bangunan: `BUILDINGS` dan `TECHS` di `game/src/data/buildings.js`

```js
pasar: { name: 'Pasar', icon: '⚖', max: 3, cost: [300, 800, 1600], turns: [1, 2, 3], income: [50, 120, 220], desc: '…' },
formasi: { name: 'Formasi Rapat', tree: 'militer', cost: 24, req: [], desc: '…' },
```

Panjang larik `cost`, `turns`, `income`, `growth`, dan `order` sama dengan `max`. `coastal` hanya untuk provinsi pesisir; `techFor` menyebut teknologi yang dibutuhkan tiap tingkat. Nama dan keterangan Inggris ada di `BUILDINGS_EN` dan `TECHS_EN`, `game/src/i18n/en_data.js`.

## Wilayah: `REGIONS` di `game/src/data/regions.js`

```js
bali: R('Bali & Nusa Tenggara', 'Bali & Lesser Sunda', 'nusantara', '#d98b4a', ['bali', 'nusatenggara', 'timor']),
```

`R(nama id, nama en, budaya, warna, provinsi)`. Setiap provinsi masuk tepat satu wilayah.

## Peta: `MAP` di `game/src/data/map.js`

Berkas ini dihasilkan `tools/genmap.mjs` dari `tools/provinces_src.mjs`; jangan diedit. Isinya ukuran peta (`w`, `h`), garis pantai (`land`), 153 `provinces`, 325 sambungan darat (`adj`), dan 58 sambungan laut (`sea`). Tiap provinsi punya `id`, `name`, `terrain`, `res`, `owner`, `level`, `capital`, `wild`, `coastal`, titik pusat `ax` dan `ay`, serta `poly`.

## Peristiwa: `EVENTS` di `game/src/core/events.js`

```js
{ id: 'paregreg', when: s => s.turn === 0 && s.provinces.blambangan.owner === 'majapahit',
  fire(s) { spawnRebels(s, 'blambangan', 6, "Bhre Wirabhumi"); if (involves(s, 'majapahit')) popup(s, M("Perang Paregreg"), M("…"), 'war', 'majapahit'); } },
```

`when` menilai **keadaan permainan**, bukan hanya tahun, karena sejarah pemain bisa berbeda. Teks memakai `M("...")` dan terjemahannya ada di `game/src/i18n/en.js`. Giliran = (tahun − 1405) × 2; genap musim timur, ganjil musim barat.

## State kampanye: `newGame()` di `game/src/core/state.js`

State adalah satu objek yang bisa di-JSON-kan. Itulah isi simpanan, melalui `serialize()` dan `deserialize()`.

| Field | Isi |
| --- | --- |
| `version`, `seed`, `turn`, `player`, `difficulty` | Kepala simpanan; `version` = `SAVE_VERSION` |
| `factions[f]` | `alive`, `gold`, `wibawa`, `capital`, `tax`, `techs`, `research`, `mem` (ingatan diplomasi), `personality` |
| `provinces[p]` | `owner`, `level`, `growth`, `buildings` (id ke tingkat), `build`, `orderMods`, `unrest`, `culture`, `religion`, `assim`, `garrisonDmg` |
| `armies[a]` | `faction`, `prov`, `general` (`name`, `stars`, `traits`, `rec`), `units` (`t`, `men`, `xp`), `moves`, `from` |
| `sieges[p]` | Kota yang sedang dikepung, lihat "Pengepungan" |
| `wars`, `alliances`, `trade`, `vassals`, `truces`, `tributeMing` | Hubungan. Pasangan memakai kunci `a\|b` dari `pairKey()`; `vassals` berisi vassal ke tuannya |
| `log`, `popups`, `offers`, `fired` | Catatan, dialog menunggu, tawaran, dan peristiwa yang sudah terjadi |
| `victory`, `defeated`, `stats`, `rev` | Akhir permainan, statistik, dan nomor revisi untuk cache aturan |

## Pengepungan: `game/src/data/siege.js` dan `core/siege.js`

| Data | Isi |
| --- | --- |
| `SIEGE` | Pangan, laju eskalasi, atrisi, poin kerja per giliran |
| `STAGES`, `GEAR` | Empat tahap dan empat alat kepung: harga, batas, nama, keterangan |
| `FORTS`, `FORT_OF`, `LEVEL_HP` | Sifat tiap benteng, benteng tiap budaya, HP per tingkat tembok |
| `WALL_GAIN`, `WALL_LOSS`, `AUTO` | Nilai tembok untuk hasil otomatis dan perkiraan AI |
| `AI_SIEGE` | Ambang kekuatan AI untuk menyerbu, mengepung, dan pergi |
| `ASSAULT`, `BURNT_LOSS` | Angka penyerbuan: pendobrak, panjat, menara, minyak, api, titik rebut |

State kampanye menyimpan satu entri per kota terkepung. Simpanan lama tanpa `sieges` diisi `{}`.

```js
s.sieges[pid] = { by: 'ming', since: 4, meter: 1.3, food: 2.5, maxFood: 5,
  gear: { ladder: 1, ram: 0, tower: 0, sap: 0 }, build: 'ram', work: 3, sallied: 6 }
```

Pertempuran dari `battleAt()` membawa `siege: { stage, gear, hungry }`. Pertempuran terbuka di sekitar kota terkepung (`fieldAtSiege()`) membawa `sally` atau `relief`, dan `rear` untuk pasukan yang datang dari belakang pengepung.

Di medan, `T.parts` berisi ruas tembok, gerbang, dan menara: `{ kind, x0, y0, x1, y1, nx, ny, tier, hp, max, down, open, stair }`. `T.wallSegs` diturunkan dari situ oleh `refreshWalls()` dan tidak diubah langsung. `S.siege` berisi titik rebut, hitungan pusat, dan sel api.

## Validasi

| Perintah | Yang diperiksa |
| --- | --- |
| `node tests/sim/test_traits.mjs` | Semua faksi punya trait, semua efek dipakai kode |
| `node tests/sim/test_i18n.mjs` dan `node scripts/check-i18n.mjs` | Kedua bahasa terisi, tidak ada id mati di tabel terjemahan |
| `node tests/sim/test_movement.mjs` | Wheeling, balik kanan, lewat gerbang, kiting, dan data perisai |
| `node tests/sim/test_combat.mjs` | Rumus tempur lawan hitungan tangan, angka tempur semua unit, dan adegan uji (bracing, longgar, perisai, garis tembak, amuk, moral, doktrin) |
| `node tests/sim/test_siege.mjs` | Pangan, eskalasi, alat, menyerah, bantuan, simpanan; benteng, panjat, minyak, titik rebut, api, penyerbuan AI |
| `npm run check:headless` | State bolak-balik lewat JSON tanpa berubah |

## Rencana yang belum ada

Skema untuk populasi berkelas dan empat agen di peta (Tahap 5) belum ditetapkan. Tambahkan di sini dalam PR yang membuatnya, beserta migrasi simpanannya.
