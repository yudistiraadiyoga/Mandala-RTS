---
name: headless-sim-architect
description: Dipakai saat menambah atau mengubah kode simulasi MANDALA di game/src/core/, game/src/battle/sim.js, atau skema data; saat mengubah bentuk state, save/load, SAVE_VERSION, dan migrasi; atau saat hasil tidak bisa diulang dengan seed yang sama. Kata kunci headless, deterministik, fixed timestep, RNG, seed, simpanan lama rusak, serialize, save migration, data-driven. Bukan untuk kecepatan (pakai performance-profiler) atau isi rumus tempur (pakai combat-systems-architect).
---

# Headless Sim Architect

Simulasi harus jalan di Node tanpa layar, memberi hasil sama untuk seed sama, dan bisa membuka simpanan lama. Semua tes proyek bergantung pada tiga hal itu.

## Trigger/Kapan dipakai

- Berkas di `game/src/core/`, `game/src/battle/sim.js`, atau `game/src/data/` bertambah atau berubah strukturnya.
- State kampanye mendapat field baru (`s.*`, `s.factions[f].*`, `s.provinces[pid].*`, `s.armies[id].*`).
- "Simpanan lama tidak bisa dibuka" atau "hasilnya beda tiap dijalankan".

## File Kunci Proyek

- `docs/architecture/simulation-spec.md`: kontrak simulasi dan tampilan, serta tempat berkas baru.
- `game/src/core/state.js`: `newGame()`, `serialize()`, `deserialize()`, `SAVE_VERSION`.
- `game/src/core/util.js`: `makeRng(seed)` dengan `.int`, `.pick`, `.chance`, `.state`.
- `game/src/core/turn.js`: `endTurn(s, hooks)`; tampilan masuk hanya lewat `hooks`.
- `game/src/core/rules.js`: cache per `s.turn:s.rev`; `touch(s)` membatalkannya.
- `game/src/battle/sim.js`: `BattleSim`, langkah tetap `DT = 0.05`, keluaran lewat `ev()`, `messages`, `effects`, `projectiles`.
- `game/src/battle/view.js`: `frame()` mengumpulkan waktu dan memanggil `step()`; hanya membaca simulasi.
- [scripts/cek-headless.mjs](scripts/cek-headless.mjs): penjaga batas import, API browser, acak, dan determinisme.

## Langkah Kerja Wajib

1. Jalankan penjaga sebelum mulai, supaya pelanggaran lama tidak tercampur dengan milikmu:
   ```sh
   node .claude/skills/headless-sim-architect/scripts/cek-headless.mjs
   ```
2. Letakkan logika di lapisan yang benar:

   | Isi | Tempat |
   | --- | --- |
   | Angka, daftar, ciri faksi | `game/src/data/` |
   | Aturan kampanye | `game/src/core/` |
   | Aturan pertempuran | `game/src/battle/sim.js` |
   | Partikel, guncangan, suara, interpolasi | `game/src/battle/view.js`, `game/src/ui/` |

3. Keacakan: di pertempuran pakai `this.rng`. Di kampanye turunkan RNG dari `s.seed`, `s.turn`, dan id, seperti pola di `aiTurn()`. Urutan pemanggilan RNG adalah bagian dari hasil; menambah satu panggilan mengubah semua laga sesudahnya, jadi catat acuan baru.
4. Waktu: pakai `DT` atau `this.time`. Kecepatan permainan diatur `view.js` dengan jumlah langkah, bukan dengan `DT` yang diubah.
5. State harus bisa di-JSON-kan: tanpa `Map`, `Set`, fungsi, referensi ganda, atau `undefined` yang berarti. Teks disimpan sebagai teks sumber atau `M(...)`.
6. Setelah mengubah state yang memengaruhi `rules.js`, panggil `touch(s)`.
7. Field baru di state wajib punya migrasi:
   - Isi nilainya di `newGame()` **dan** di `deserialize()` untuk simpanan yang belum punya.
   - Bila arti field lama berubah, naikkan `SAVE_VERSION` dan tulis langkah `if (s.version < N)` berurutan.
   - Saat ini `deserialize()` belum memeriksa `s.version`; langkah pertama yang butuh versi harus menambahkannya, termasuk menolak simpanan yang lebih baru dengan pesan jelas.
8. Uji migrasi dengan simpanan dari versi sebelum perubahan (buat lewat `git stash` atau `git worktree`), bukan simpanan yang baru dibuat.
9. Efek baru di `sim.js` diperiksa padanannya di `autoResolve()` pada `game/src/core/military.js`.

## Anti-Pattern yang Dilarang

- `Math.random()`, `Date.now()`, atau `performance.now()` di `core/` atau `sim.js`.
- `if (faction === 'majapahit')` di kode simulasi. Tulis efek di `data/traits.js`; hanya `core/events.js` yang dikecualikan.
- Menyimpan hasil `T(...)` di state. Bahasa simpanan jadi beku.
- Menambah pengecualian di `BOLEH` pada skrip penjaga agar lolos.
- `view.js` mengubah nilai unit langsung. Kirim lewat `orderMove()`, `orderAttack()`, dan sejenisnya.
- Mengiterasi objek yang urutannya bergantung pada riwayat penghapusan untuk keputusan acak.

## Checklist Verifikasi

- [ ] `cek-headless.mjs` lolos (batas import, seed sama hasil sama, simpan-muat di tengah kampanye).
- [ ] `node tests/sim/test_i18n.mjs` lolos; state identik di kedua bahasa.
- [ ] Simpanan dari versi sebelumnya terbuka dan lanjut 10 giliran tanpa galat.
- [ ] `node tests/sim/sim_battle.mjs` dibandingkan dengan sebelum perubahan; perbedaan bisa dijelaskan.
- [ ] Field baru ada di `newGame()` dan di `deserialize()`.
