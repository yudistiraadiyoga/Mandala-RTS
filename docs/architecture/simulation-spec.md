# Kontrak simulasi dan tampilan

Simulasi menentukan apa yang terjadi. Tampilan memperlihatkannya. Simulasi bisa berjalan di Node tanpa layar, sehingga tes, hasil otomatis, dan simpanan memakai aturan yang sama.

## Lapisan

| Lapisan | Tempat | Boleh mengimpor |
| --- | --- | --- |
| Data | `game/src/data/` | `i18n/` |
| Simulasi kampanye | `game/src/core/` | `data/`, `i18n/`, dan rumus murni `battle/combat-math.js` |
| Simulasi laut | `game/src/battle/naval.js`, `naval-ai.js` | `data/`, `core/util.js`, `i18n/`, `combat-math.js` |
| Simulasi tempur | `game/src/battle/sim.js`, `combat-math.js`, `formations.js`, `morale.js`, `steering.js`, `ai.js`, `terrain.js` | `data/`, `core/util.js`, `i18n/`, dan sesama berkas di baris ini |
| Tampilan | `game/src/ui/`, `game/src/battle/view.js`, `scene.js`, `projection.js`, `sprites.js`, `sprite-cache.js`, `terrainart.js`, `townart.js`, `naval-view.js`, `sea-scene.js` | Semua lapisan di atas, `audio.js`, `storage.js` |
| Perangkat | `game/src/main.js`, `audio.js`, `storage.js` | Semua |

Simulasi tidak pernah mengimpor tampilan. `npm run check:headless` menolak pelanggarannya.

Pengecualian lama yang masih ada. Jangan menambah yang baru:

- `el()` di `core/util.js` membuat elemen DOM, tetapi hanya dipanggil `ui/`.
- `core/state.js` memakai `Math.random()` untuk seed awal bila pemanggil tidak memberi seed.

## Kampanye

| Masuk | Keluar |
| --- | --- |
| `newGame(faksi, { seed, difficulty, options })` | State `s` yang bisa di-JSON-kan |
| `await endTurn(s, hooks)` | `s` satu giliran kemudian |
| `serialize(s)`, `deserialize(teks)` | Simpanan |

Tampilan ikut serta hanya lewat `hooks`:

| Hook | Kapan | Wajib |
| --- | --- | --- |
| `battle(b)` | Pertempuran perlu diselesaikan. Mengembalikan hasil, dari `autoResolve()` atau dari layar tempur | Ya |
| `afterBattle(b, res, out)` | Setelah hasil diterapkan | Tidak |
| `move(army, dari, ke)` | Pasukan pindah provinsi | Tidak |
| `progress(faksi, bagian)` | Giliran AI berjalan | Tidak |

Setelah mengubah state yang memengaruhi `core/rules.js`, panggil `touch(s)` supaya cache dihitung ulang.

## Pertempuran

```js
const sim = new BattleSim({ T: generateTerrain({ terrain, walls, seed, season, culture }), seed, sides, siege });
sim.begin();
while (!sim.over) sim.step();   // satu langkah = DT = 0,05 detik permainan
```

- **Langkah tetap.** `view.js` mengumpulkan waktu nyata dan memanggil `step()` beberapa kali. Kecepatan permainan mengubah jumlah langkah, bukan `DT`.
- **Perintah masuk** lewat `orderMove()`, `orderAttack()`, dan fungsi `order` lain. Pemain dan `BattleAI` memakai jalan yang sama.
- **Lebar barisan.** `u.wantFiles` adalah pilihan komandan lewat `setFiles()`. `u.files` boleh lebih kecil sementara lewat `refile()` di gerbang, arungan, atau celah batu, lalu kembali sendiri.
- **Gerak** satu unit adalah satu panggilan `advance()` di `steering.js`: laju putar dibatasi prajurit terluar, balik kanan di tempat untuk putaran lebih dari sekitar 125°, dan langkah samping untuk geseran pendek.
- **Rumus** ada di `combat-math.js` sebagai fungsi angka murni. `sim.js` melempar dadunya per pukulan dan per proyektil lewat `strike()`; `meleeOdds()` dan `shotOdds()` mengumpulkan semua pengubah, dan tooltip membaca fungsi yang sama.
- **Moral** dihitung di `morale.js` sebagai daftar alasan (`u.why`), lalu `u.morale` mendekatinya perlahan. Aturan baru = satu kunci di `MORALE_WHY`.
- **Formasi dan taktik** ada di `formations.js`. `orderForm()`, `orderMode()`, dan `setDoctrine()` adalah pintu masuknya, untuk pemain dan AI.
- **Pengepungan** ada di `battle/siege.js` (HP tembok, alat, panjat, menara, minyak, titik rebut, api) dan `battle/siege-ai.js`. `orderPart(u, ruas)` adalah perintah mendobrak, memanjat, atau membombardir. Grid jalur dibangun ulang hanya saat ruas runtuh atau gerbang terbuka, dari `T.landGrid` yang disimpan.
- **Kejadian keluar** lewat `sim.events` (untuk suara dan efek), `sim.effects`, `sim.projectiles`, `sim.corpses`, dan `sim.messages`. Tampilan membacanya dan tidak mengubah nilai unit.
- **Interpolasi** antara dua langkah hanya terjadi di `scene.js`.
- **Koordinat** simulasi adalah bidang datar 2000×1400. Proyeksi 2.5D milik tampilan (`projection.js`: `sy = y·0,62 − tinggi`); `sim.js` tidak mengenal ketinggian layar.

Setiap aturan baru di `sim.js` diperiksa padanannya di `autoResolve()` (`game/src/core/military.js`), supaya hasil otomatis tetap jujur.

### Laut

`core/naval.js` menyiapkan laga dari dua armada (`windAt()`, `autoNaval()`), `NavalSim` di `battle/naval.js` menjalankannya dengan langkah 0,1 detik, dan `applyBattle()` menerima hasil yang bentuknya sama dengan laga darat. Hasil otomatis memakai simulasi yang sama.

## Determinisme

- Di pertempuran semua acak lewat `this.rng`. Di kampanye, RNG diturunkan dari `s.seed`, `s.turn`, dan id.
- Urutan pemanggilan RNG adalah bagian dari hasil. Menambah satu panggilan mengubah semua laga sesudahnya, jadi catat acuan baru di PR.
- Optimasi dan pemindahan berkas harus memberi keluaran `sim_battle.mjs` dan `sim_campaign.mjs` yang sama persis, kecuali kolom waktu.

## Berkas simulasi kampanye

| Berkas | Isi |
| --- | --- |
| `core/turn.js`, `core/ai.js` | Urutan giliran dan keputusan AI |
| `core/rules.js` | Pendapatan, ketertiban, lingkar Mandala, dan cache aturan |
| `core/geo.js` | Peta kontinu: gerak AP, Zone of Control, penglihatan, bangunan ekonomi. Aktif bila `s.geo` |
| `core/naval.js` | Kapal tiap unit, angin, nilai armada, dan hasil otomatis laut |
| `core/formulas.js` | Rumus angka murni, dengan padanan Rust di `campaign_sim/rules.rs` |
| `core/population.js` | Bangsawan, Rakyat, Lokal: batas, pertumbuhan, wajib militer, isi ulang |
| `core/diplomacy.js` | Hubungan, `dealValue()`, Keandalan, perjanjian, pernikahan, klaim takhta |
| `core/politics.js` | Gubernur, Loyalitas, persekongkolan, pemisahan |
| `core/agents.js` | Kuota, gerak, dan aksi agen, serta kabut (`visible()`) |
| `core/siege.js`, `core/military.js`, `core/generals.js`, `core/figures.js`, `core/events.js` | Pengepungan, pasukan, panglima, tokoh, peristiwa |

- Memuat simpanan tidak boleh mengubah jalannya kampanye. `test_statecraft.mjs` menyimpan dan memuat tiap giliran, lalu membandingkan hasilnya.
- AI memakai `dealValue()`, `chance()`, dan `sees()` yang sama dengan layar pemain.
