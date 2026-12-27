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
npm test                          # trait, bahasa, dan kas AI (sekitar 1 menit)
node tests/sim/sim_battle.mjs     # pertempuran AI lawan AI tanpa layar
node tests/sim/sim_campaign.mjs   # kampanye AI lawan AI, bawaan 60 giliran
npm run verify                    # semua tes, simulasi, dan pemeriksaan berurutan
```

`sim_campaign.mjs` menerima faksi, jumlah giliran, dan seed, misalnya `node tests/sim/sim_campaign.mjs ming 200 777`.

Kedua simulasi hanya mencetak hasil; keseimbangannya dibaca sendiri. `npm test` gagal jika ada:

- faksi tanpa trait, efek trait yang tidak dipakai, atau aturan faksi yang ditulis langsung di kode simulasi;
- teks tanpa terjemahan, bahasa yang tercampur, atau teks terjemahan yang ikut tersimpan di kampanye;
- faksi AI yang menimbun emas.

GitHub Actions menjalankan semuanya, ditambah build launcher, di setiap push (`.github/workflows/ci.yml`).

Berkas `tests/ui/ui_*.py` adalah tes antarmuka berbasis Playwright untuk Python. Tes ini tidak termasuk `npm test` dan CI, dan dijalankan dari akar repo:

```sh
pip install playwright
mkdir -p shots
node tools/dev.mjs 8765 &
python tests/ui/ui_smoke.py
```

`tests/ui/ui_ramah.mjs` memakai Playwright untuk Node. Tes ini memeriksa keyboard, dialog, dan panel yang bertumpuk pada tujuh ukuran layar dan tulisan:

```sh
node tests/ui/ui_ramah.mjs
```

Tes Python memakai Chrome di `/usr/bin/google-chrome`. `ui_save.py` memakai launcher di port 8899 (`MANDALA_PORT=8899`).

## Membangun Mandala.exe

Butuh Go 1.24.7 atau lebih baru, dan shell POSIX (Git Bash di Windows).

```sh
sh scripts/build.sh
```

Hasilnya `dist/Mandala.exe` (Windows) dan `dist/mandala-linux`. Skrip ini menyalin `game/` ke `launcher/game/`, jadi **edit hanya di `game/`**. `launcher/game/`, `dist/`, dan `*.exe` tidak masuk Git.

## Struktur folder

| Folder | Isi |
| --- | --- |
| `game/` | Seluruh game, satu-satunya tempat mengedit |
| `game/src/core/` | Simulasi kampanye tanpa tampilan: aturan, giliran, AI, diplomasi, militer |
| `game/src/battle/` | Simulasi tanpa tampilan (`sim.js`, `steering.js`, `ai.js`, `terrain.js`) dan tampilan 2.5D (`view.js`, `scene.js`, sprite) |
| `game/src/data/` | Data: faksi, trait, unit, bangunan, tokoh, wilayah, peta |
| `game/src/ui/` | Menu, peta kampanye, dan dialog |
| `game/src/i18n/` | Sistem bahasa dan terjemahan Inggris; teks sumber di kode berbahasa Indonesia |
| `game/src/campaign3d/` | Peta kampanye 3D |
| `game/src/battle3d/` | Medan, kota, dan kamera pertempuran 3D |
| `game/src/render3d/`, `game/3d.html` | Prajurit, senjata, darah, dan potret 3D (Three.js), dengan halaman uji |
| `tools/blender/`, `game/assets/models/` | Skrip Blender untuk prajurit dan wajah, dan hasilnya (`npm run build:models`) |
| `tools/colab/` | Notebook Google Colab untuk pekerjaan berat: aset 3D, foto periksa, WebAssembly, dan sapuan keseimbangan |
| `crates/mandala-sim/` | Simulasi Rust untuk 3D, dikompilasi ke WebAssembly |
| `game/assets/` | `audio/`, `fonts/`, dan `sprites/` (masih kosong, disiapkan untuk atlas 2.5D) |
| `game/styles/` | CSS |
| `launcher/` | Pembungkus Go |
| `tests/sim/`, `tests/sim3d/`, `tests/ui/` | Tes dan simulasi tanpa layar; tes hasil WebAssembly; tes antarmuka |
| `tools/` | Server pengembangan, pembuat peta, dan pembuat audio |
| `scripts/` | `build.sh`, `build-wasm.mjs`, `vendor-three.mjs`, dan `check-i18n.mjs` (placeholder dan paritas EN/ID) |
| `docs/design/` | [GDD](docs/design/GDD.md), [riset mekanik Total War](docs/design/total_war_mechanics_deep_dive.md), [arah seni 2.5D](docs/design/art-direction-25d.md) |
| `docs/architecture/` | [Kontrak simulasi](docs/architecture/simulation-spec.md), [skema data](docs/architecture/data-schemas.md), dan [arsitektur 3D](docs/architecture/engine-3d.md) |
| `docs/adr/` | Keputusan teknis, termasuk [pindah ke 3D](docs/adr/002-rust-threejs-blender.md) dan [aturan tempur dan panggungnya](docs/adr/003-aturan-dan-panggung.md) |
| `.claude/` | 23 skill dan 5 sub-agent untuk Claude Code: [cara memakainya](docs/claude-skills-guide.md) |

## Aturan kode

- `core/` dan `battle/sim.js` tidak boleh bergantung pada `ui/` atau `battle/view.js`.
- Aturan khusus faksi ditulis sebagai data di `data/factions.js` dan `data/traits.js`.
- Teks yang masuk ke state kampanye disimpan sebagai teks sumber atau `M(...)`, bukan hasil `T(...)`, supaya mengikuti bahasa yang aktif.

Aturan lengkap dan syarat selesai ada di [CLAUDE.md](CLAUDE.md). Keputusan desain dan urutan tahap ada di [GDD](docs/design/GDD.md). Perubahan per versi ada di [CHANGELOG.md](CHANGELOG.md), dan panduan untuk pemain di [BACA-SAYA.txt](BACA-SAYA.txt).

Huruf Alegreya memakai lisensi SIL Open Font License ([game/assets/fonts/OFL.txt](game/assets/fonts/OFL.txt)).
