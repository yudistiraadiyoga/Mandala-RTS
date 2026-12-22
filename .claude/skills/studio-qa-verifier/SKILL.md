---
name: studio-qa-verifier
description: Dipakai sebelum commit, PR, atau penutupan tahap di MANDALA, dan saat diminta menguji, mencari regresi, memeriksa keseimbangan, winrate mirror battle, kurva ekonomi AI, kekuatan faksi, atau stress test AI lawan AI 300 giliran. Kata kunci QA, tes, test, regresi, balance, telemetri, "sudah aman?", "siap digabung?", sim_battle, sim_campaign. Bukan untuk memperbaiki temuannya (pakai skill bidang terkait) atau mengukur FPS (pakai performance-profiler).
---

# Studio QA Verifier

Memberi putusan dengan bukti. Yang tidak dijalankan ditulis "tidak dinilai", bukan dianggap lolos.

## Trigger/Kapan dipakai

- Perubahan di `game/` akan di-commit atau diajukan sebagai PR.
- Sebuah tahap akan diserahkan untuk dikonfirmasi pemilik proyek.
- Ada dugaan regresi atau faksi terlalu kuat.

## File Kunci Proyek

- `package.json`: `npm test` = `test_traits`, `test_i18n`, `test_economy`; `npm run verify` = semua tes, simulasi, dan pemeriksaan berurutan.
- `tests/sim/sim_battle.mjs`, `tests/sim/sim_campaign.mjs`: **hanya mencetak**. Keluar dengan kode 0 bukan berarti seimbang; hasilnya harus dibaca. `sim_campaign.mjs` berhenti bila faksi uji kalah, jadi periksa `turns=`.
- [scripts/laporan-keseimbangan.mjs](scripts/laporan-keseimbangan.mjs): laga cermin dan kampanye 300 giliran, paralel, dengan putusan BLOCKING dan ADVISORY.
- `scripts/check-i18n.mjs` dan `.claude/skills/headless-sim-architect/scripts/cek-headless.mjs`.
- `tests/ui/ui_*.py`: tes UI lama (Playwright Python, jalur Chrome dan port 8765 tetap); tidak termasuk `npm test`.
- [templates/laporan-qa.md](templates/laporan-qa.md): bentuk laporan.

## Pilih tes menurut perubahan

| Yang berubah | BLOCKING | Tambahan |
| --- | --- | --- |
| Apa pun di `game/src/` | `npm test`, `check-i18n`, `cek-headless`, `sim_battle`, `sim_campaign` | |
| `battle/sim.js`, `data/units.js`, trait tempur | + laga cermin | `--cermin 24` untuk menilai satu budaya |
| `core/ai.js`, `rules.js`, `turn.js`, `diplomacy.js` | + telemetri 300 giliran | Seed kedua |
| `core/state.js` atau bentuk state | + buka simpanan dari versi sebelumnya | |
| `ui/`, `view.js`, `sprites.js`, CSS | + tangkapan layar dan konsol bersih | `bench-battle.mjs --tampilan` |
| `launcher/`, `scripts/build.sh` | `sh scripts/build.sh`, `/api/ping` | Uji di Windows |
| Hanya `docs/` atau `.claude/` | `cek-skill.mjs` bila skill berubah | |

## Langkah Kerja Wajib

1. Catat commit dan `git status`. Uji keadaan yang akan di-commit, bukan pohon kerja yang tercampur.
2. Ambil acuan dari `origin/main` di worktree terpisah, supaya angka bisa dibandingkan:
   ```sh
   git worktree add /tmp/acuan origin/main
   ```
3. Jalankan tes yang tidak saling bergantung secara bersamaan:
   ```sh
   npm test & node scripts/check-i18n.mjs & node tests/sim/sim_battle.mjs & node tests/sim/sim_campaign.mjs & wait
   node .claude/skills/headless-sim-architect/scripts/cek-headless.mjs
   ```
   Dengan `&`, periksa kode keluar tiap tes; `wait` tanpa argumen selalu 0.
4. Jalankan telemetri (sekitar 1 menit di 4 inti, jangan bersamaan dengan yang lain):
   ```sh
   node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs
   ```
5. Baca angkanya:
   - **Laga cermin:** nilai gabungan dengan z di luar ±2 berarti berat sebelah. Enam laga per budaya terlalu sedikit untuk menilai satu budaya.
   - **Kurva emas:** harus mendatar, bukan naik terus. Kas di atas 1,5 kali batas berarti menimbun.
   - **Kekuatan faksi:** di atas 40% provinsi pada giliran 300 ditandai. Bandingkan dengan acuan; v0.4 memang sudah punya masalah ini (Ming 71, Timuriyah 121 dari 138).
6. Setelah ada yang gagal, ulangi hanya tes yang gagal selama perbaikan, lalu seluruhnya sekali di akhir.
7. Kecilkan kegagalan menjadi satu perintah dengan seed.
8. Isi `templates/laporan-qa.md`.

| Putusan | Arti |
| --- | --- |
| LOLOS | Semua BLOCKING lolos, tidak ada ADVISORY baru |
| LOLOS DENGAN CATATAN | Ada ADVISORY baru; pemilik proyek memutuskan |
| GAGAL | Ada BLOCKING |
| TIDAK DINILAI, TIDAK ADA DATA | Tes yang diperlukan tidak dijalankan |

## Anti-Pattern yang Dilarang

- Melemahkan ambang, melewati tes, atau mengganti seed supaya lolos.
- Menulis "semua tes lolos" padahal simulasi hanya mencetak dan tidak dibaca.
- Menyimpulkan keseimbangan dari satu seed.
- Memperbaiki kode di tengah penilaian. Laporkan dulu, perbaiki sesudahnya.
- Menyalahkan perubahan atas masalah yang sudah ada di acuan.

## Checklist Verifikasi

- [ ] Setiap baris laporan punya perintah dan hasil nyata dari sesi ini.
- [ ] Perbandingan dengan `origin/main` disertakan untuk perubahan simulasi.
- [ ] Setiap regresi bisa diulang dengan satu perintah dan seed.
- [ ] Bagian "Yang tidak diperiksa" terisi dengan jujur.
- [ ] Worktree acuan dibersihkan: `git worktree remove /tmp/acuan`.
