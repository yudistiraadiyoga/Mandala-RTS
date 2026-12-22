# Skema data konten

Contoh diambil dari kode v0.4. Buka berkas aslinya sebelum menambah; komentar di atas tiap tabel menjelaskan sisanya.

## Trait faksi: `FACTION_TRAITS` di `game/js/data/factions.js`

```js
ayutthaya: FT(['Lumbung Padi & Gajah Raja', 'Rice Bowl & Royal Elephants'], { sawahIncome: 0.15, eleMor: 8 }, { seaRange: -1 }),
```

`FT([id, en], bonus, kelemahan)`. Kunci efek harus ada di `FX` (`game/js/data/traits.js`) dan dibaca di `core/` atau `battle/sim.js`. Faksi besar punya satu kelemahan; faksi kecil boleh tanpa kelemahan.

## Efek baru: `FX` di `game/js/data/traits.js`

```js
portIncome: { pct: 1, id: 'Pendapatan pelabuhan {0}', en: 'Port income {0}' },
```

`pct: 1` untuk persen; `bad: 1` bila nilai positif merugikan. Efek yang tidak dibaca kode membuat `tests/test_traits.mjs` gagal.

## Trait panglima: `GEN_TRAITS` di `game/js/data/traits.js`

```js
morale: tr('basic', ['Pemimpin karismatik'], ['Charismatic leader'], { mor: 10 }),
```

| Jenis | Untuk | Didaftarkan juga di |
| --- | --- | --- |
| `sig` | Satu tokoh sejarah | `FIG_SIGNATURE` |
| `born` | Panglima prosedural | `BORN_BY_CULTURE` |
| `earned` | Riwayat perang | Syaratnya di `recordBattle()`, `game/js/core/generals.js` |
| `basic` | Bakat umum tokoh | `gt` pada tokoh |

## Tokoh: `FIGURES` di `game/js/data/figures.js`

```js
F('suhita', 'Suhita', { title: TT.ratu, female: true, reign: [1429, 1447], rt: 'order', bio: { id: '…', en: '…' } }),
```

`reign`, `gen`, `adv` = `[dari, sampai)` untuk masa bertakhta, memimpin pasukan, dan di istana. `rt` = trait kerajaan (`REALM_TRAITS`), `gt` = trait panglima, `stars` = pengalaman awal.

## Unit khas wilayah: `ru()` di `game/js/data/units.js`

```js
ru('reg_bali_tombak', 'bali', 'spear', 'Penombak Bali', 2, ['barak', 1], tier('spear', 2, { mor: 10 }), ['Balinese Spearmen', 'Spearmen of …'], 'Penombak dari …');
```

`ru(id, wilayah, kelas, nama, tier, [bangunan, tingkat], stat, [nama en, keterangan en], keterangan id)`. Wilayah harus ada di `REGIONS` (`game/js/data/regions.js`).

## Peristiwa: `EVENTS` di `game/js/core/events.js`

```js
{ id: 'paregreg', when: s => s.turn === 0 && s.provinces.blambangan.owner === 'majapahit',
  fire(s) { spawnRebels(s, 'blambangan', 6, "Bhre Wirabhumi"); if (involves(s, 'majapahit')) popup(s, M("Perang Paregreg"), M("…"), 'war', 'majapahit'); } },
```

`when` menilai **keadaan permainan**, bukan hanya tahun, karena sejarah pemain bisa berbeda. Teks memakai `M("...")` dan terjemahannya ada di `game/js/lang/en.js`. Giliran = (tahun − 1405) × 2; genap musim timur, ganjil musim barat.
