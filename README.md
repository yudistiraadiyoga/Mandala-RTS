# MANDALA: Perang Kerajaan Asia

Game strategi ala Total War bertema Asia, mulai tahun 1405: kampanye turn-based di peta 153 provinsi dan pertempuran real-time. Dibuat dengan HTML5 Canvas dan JavaScript tanpa dependensi, lalu dibungkus launcher Go menjadi `Mandala.exe` untuk Windows.

Versi saat ini: **0.4**. Bahasa: Inggris (bawaan) dan Indonesia.

## Menjalankan untuk pengembangan

Butuh [Node.js](https://nodejs.org) 20 atau lebih baru.

```sh
npm run dev
```

Buka <http://localhost:8000>. Semua perubahan di `game/` langsung terlihat setelah halaman dimuat ulang. Di mode ini simpanan game masuk ke penyimpanan browser.

## Tes

```sh
npm test                      # trait, bahasa, dan kas AI (sekitar 1 menit)
node tests/sim_battle.mjs     # pertempuran AI lawan AI tanpa layar
node tests/sim_campaign.mjs   # kampanye AI lawan AI, bawaan 60 giliran
```

`sim_campaign.mjs` menerima faksi, jumlah giliran, dan seed, misalnya `node tests/sim_campaign.mjs ming 200 777`.

Kedua simulasi hanya mencetak hasil; keseimbangannya dibaca sendiri. `npm test` gagal jika ada:

- faksi tanpa trait, efek trait yang tidak dipakai, atau aturan faksi yang ditulis langsung di kode simulasi;
- teks tanpa terjemahan, bahasa yang tercampur, atau teks terjemahan yang ikut tersimpan di kampanye;
- faksi AI yang menimbun emas.

Berkas `tests/ui_*.py` adalah tes antarmuka lama berbasis Playwright untuk Python dan tidak termasuk `npm test`.

## Membangun Mandala.exe

Butuh Go 1.24.7 atau lebih baru, dan shell POSIX (Git Bash di Windows).

```sh
./build.sh
```

Hasilnya `dist/Mandala.exe` (Windows) dan `dist/mandala-linux`. Skrip ini menyalin `game/` ke `launcher/game/`, jadi **edit hanya di `game/`**. `launcher/game/`, `dist/`, dan `*.exe` tidak masuk Git.

## Struktur folder

| Folder | Isi |
| --- | --- |
| `game/` | Seluruh game: `index.html`, `css/`, `fonts/`, `audio/`, `js/` |
| `game/js/core/` | Simulasi kampanye tanpa tampilan: aturan, giliran, AI, diplomasi, militer |
| `game/js/battle/` | `sim.js` (simulasi pertempuran tanpa tampilan), `terrain.js`, `view.js`, dan sprite |
| `game/js/data/` | Data: faksi, trait, unit, bangunan, tokoh, wilayah, peta |
| `game/js/lang/` | Terjemahan Inggris; teks sumber di kode berbahasa Indonesia |
| `game/js/ui/` | Menu, peta kampanye, dan dialog |
| `launcher/` | Pembungkus Go |
| `tests/` | Tes dan simulasi |
| `tools/` | Server pengembangan, pembuat peta, dan pembuat audio |
| `scripts/` | Pemeriksaan tambahan: `check-i18n.mjs` (placeholder dan paritas EN/ID) |
| `docs/` | [GDD](docs/GDD.md), [riset mekanik Total War](docs/total_war_mechanics_deep_dive.md), dan [panduan skill Claude](docs/claude-skills-guide.md) |
| `.claude/` | 19 skill dan 5 sub-agent untuk Claude Code |

## Aturan kode

- `core/` dan `battle/sim.js` tidak boleh bergantung pada `ui/` atau `battle/view.js`.
- Aturan khusus faksi ditulis sebagai data di `data/factions.js` dan `data/traits.js`.
- Teks yang masuk ke state kampanye disimpan sebagai teks sumber atau `M(...)`, bukan hasil `T(...)`, supaya mengikuti bahasa yang aktif.

Keputusan desain dan urutan tahap ada di [docs/GDD.md](docs/GDD.md). Panduan untuk pemain ada di [BACA-SAYA.txt](BACA-SAYA.txt).

Huruf Alegreya memakai lisensi SIL Open Font License ([game/fonts/OFL.txt](game/fonts/OFL.txt)).
