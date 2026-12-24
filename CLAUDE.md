# MANDALA: konstitusi studio

Game strategi ala Total War bertema Asia, 1405–1555: kampanye turn-based dan pertempuran real-time. Versi 2.5D memakai HTML5 Canvas dan JavaScript tanpa dependensi; versi 3D memakai Rust, Three.js, dan Blender. Pemain bisa memilih salah satunya. Keduanya dibungkus launcher Go. Balas pemilik proyek dalam Bahasa Indonesia.

## Visi dan pilar

- **Tampilan:** menuju 3D realistis dengan wajah yang terlihat pada setiap prajurit ([ADR-002](docs/adr/002-rust-threejs-blender.md)). Versi 2.5D tetap bisa dimainkan sampai penggantinya siap. Formasi besar terbaca sekilas dan tiap budaya dikenali dari siluetnya.
- **Kedalaman:** mekanik tempur, pengepungan, ekonomi, dan politik yang melampaui Total War.
- **Asia sebagai pusat:** Sistem Mandala, monsun, dan taktik budaya adalah aturan main, bukan hiasan.

Keputusan desain yang berlaku ada di `docs/design/GDD.md`, bagian "Keputusan desain inti". Bagian itu mengalahkan dokumen lain.

## Aturan emas arsitektur

1. **`game/` adalah satu-satunya sumber.** Jangan mengedit atau melakukan commit pada `launcher/game/`, `dist/`, atau `*.exe`.
2. **Simulasi 100% headless.** `game/src/core/` dan `game/src/battle/sim.js` tidak menyentuh DOM, Canvas, `ui/`, atau `battle/view.js`.
3. **Deterministik.** Semua acak lewat `makeRng(seed)`. Tidak ada `Math.random()`, `Date.now()`, atau `performance.now()` di simulasi.
4. **Data-driven.** Angka keseimbangan dan trait ditulis di `game/src/data/`. Dilarang `if (faction === '...')` di rumus; hanya `game/src/core/events.js` yang boleh menyebut faksi.
5. **Dua bahasa.** Teks sumber berbahasa Indonesia lewat `T(...)`, dengan terjemahan di `game/src/i18n/en.js`. Teks yang masuk ke state disimpan sebagai teks sumber atau `M(...)`, bukan hasil `T(...)`.
6. **Simpanan lama tetap terbuka.** Field baru di state diisi di `newGame()` dan `deserialize()`.

Kontrak lengkap: `docs/architecture/simulation-spec.md`. Bentuk data: `docs/architecture/data-schemas.md`.

## Aturan 3D

- Simulasi baru ditulis di `crates/mandala-sim/`; simulasi JavaScript tetap aturan resmi sampai padanannya lolos uji.
- Pertempuran di dalam game: `battle/sim.js` memutuskan hasilnya, panggung Rust `theatre/` hanya mengatur gambarnya. Panggung tidak boleh mengubah hasil laga.
- Tampilan ada di `game/src/render3d/`, `game/src/battle3d/`, dan `game/src/campaign3d/`, dan hanya membaca array dari Rust. Kontrak dan anggaran: `docs/architecture/engine-3d.md`.
- `game/wasm/` dan `game/vendor/` adalah hasil build. Jangan di-commit.
- Setiap perubahan 3D lolos `npm run verify:3d`, dan `npm run bench:3d` tetap 60 FPS di GPU asli.

## Aturan performa 2.5D

Setiap detail prajurit atau bangunan baru wajib dicetak sekali ke sprite atau atlas offscreen, lalu disalin. Tidak ada bentuk vektor per prajurit per frame. Target 20 lawan 20 pada 60 FPS. Ukur sebelum dan sesudah:

```sh
node .claude/skills/performance-profiler/scripts/bench-battle.mjs --tampilan
```

## Definition of Done

Setiap perubahan kode wajib lolos:

```sh
npm test                           # trait, bahasa, kas AI
node tests/sim/sim_battle.mjs      # baca hasilnya: keluar 0 bukan berarti seimbang
node tests/sim/sim_campaign.mjs
npm run check:i18n                 # paritas EN/ID
npm run check:headless             # batas simulasi, seed, simpan-muat
```

- Perubahan tampilan disertai tangkapan layar dan konsol browser yang bersih.
- Perubahan mekanik memperbarui GDD dan `CHANGELOG.md`.
- Laporkan apa adanya. Tes yang tidak dijalankan ditulis "tidak dinilai".

## Cara kerja

- Tahap 1–5 dan Slice 1–5 ada di tabel "Urutan pengerjaan" pada GDD. Jangan memulai tahap atau slice berikutnya sebelum pemilik proyek mengonfirmasi yang sebelumnya.
- Tidak yakin mulai dari mana: `/studio-router`. Daftar 23 skill dan 5 sub-agent: `docs/claude-skills-guide.md`.
- Keputusan yang mahal dibalik dicatat di `docs/adr/`.
- Repo ini publik. Jangan menulis token, kata sandi, atau data pribadi.
