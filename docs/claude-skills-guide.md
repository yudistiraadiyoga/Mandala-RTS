# Panduan skill dan sub-agent MANDALA

Repo ini membawa 23 skill dan 5 sub-agent untuk [Claude Code](https://code.claude.com/docs). Skill adalah panduan kerja yang dimuat Claude saat permintaanmu cocok. Sub-agent adalah peninjau dengan peran tetap yang bekerja di konteksnya sendiri dan mengembalikan laporan.

## Cara pakai

Cukup minta seperti biasa. Claude memilih skill dari deskripsinya:

> Kavaleri terasa lemah waktu menerjang dari belakang.

Untuk memanggil langsung, ketik `/` dan nama skill:

> /studio-router tambahkan formasi Supit Urang beserta tombolnya
>
> /studio-qa-verifier apakah cabang ini siap digabung?

Untuk sub-agent, sebut namanya. Beberapa bisa berjalan paralel:

> Pakai lead-architect dan qa-lead secara paralel untuk meninjau cabang ini.

Setiap skill di tabel di bawah bisa dipanggil dengan dua cara itu: otomatis lewat kalimat seperti pada kolom contoh, atau langsung dengan `/nama-skill`.

Bila tidak yakin harus mulai dari mana, pakai `/studio-router`. Skill dan agent baru terbaca saat sesi Claude Code dibuka di folder repo ini.

## Indeks 23 skill

| # | Skill | Dipakai untuk | Contoh permintaan |
| --- | --- | --- | --- |
| | **Production & Direction** | | |
| 1 | `studio-router` | Memilih skill, dokumen, dan tahap yang tepat | "Lanjut ke tahap 2, mulai dari mana?" |
| 2 | `game-producer` | Milestone, vertical slice, ADR, changelog, menjaga cakupan | "Pecah Tahap 3 jadi irisan kecil yang bisa dimainkan" |
| 3 | `gdd-maintainer` | Menyamakan GDD, riset, dan kode | "Cocokkan angka di GDD dengan kode" |
| | **Core Engineering & Performance** | | |
| 4 | `headless-sim-architect` | Simulasi tanpa layar, seed, save, migrasi | "Tambah populasi ke state tanpa merusak simpanan lama" |
| 5 | `performance-profiler` | 20 lawan 20 pada 60 FPS, atlas, GC | "Pertempuran besar patah-patah saat zoom dekat" |
| 6 | `build-and-release-engineer` | `scripts/build.sh`, launcher Go, CI, versi, distribusi | "Buat ulang Mandala.exe" |
| | **Gameplay Systems & Grand Strategy** | | |
| 7 | `combat-systems-architect` | Rumus tempur, moral, formasi, taktik budaya | "Pasang peluruhan terjangan 13 detik" |
| 8 | `siege-and-naval-engineer` | Pengepungan bertahap, api, blokade, laut | "Tembok harus retak setelah beberapa giliran dikepung" |
| 9 | `grand-strategy-economy` | Populasi, pangan, Mandala, monsun, suplai, horde | "Rekrut Samurai harus mengurangi bangsawan" |
| 10 | `diplomacy-politics-espionage` | Deal Value, Quick Deal, vassal, kesetiaan, agen | "Tambah tukar provinsi ke diplomasi" |
| | **AI & Movement** | | |
| 11 | `battle-ai-and-steering` | Gerak barisan, doktrin AI, cycle charge, kiting | "Pasukan macet di gerbang" |
| 12 | `campaign-ai-strategist` | Keputusan AI di peta, dominasi faksi | "Kenapa Ming selalu menguasai peta?" |
| | **Art 2.5D, VFX, UI/UX & Audio** | | |
| 13 | `art-25d-pipeline` | Perspektif miring, sprite, kota per budaya | "Gambar samurai dengan kabuto dalam 2.5D" |
| 14 | `vfx-weather-and-atmosphere` | Hujan, asap, api, debu, guncangan | "Asap senapan kurang tebal" |
| 15 | `strategy-ui-ux-designer` | Panel, tooltip rumus, mode peta, aksesibilitas | "Buat layar Quick Deal" |
| 16 | `audio-and-soundscape` | Musik kawasan, musik dinamis, suara posisional | "Musik tempur harus naik saat bentrok" |
| | **Content, Localization & QA** | | |
| 17 | `historical-content-designer` | Faksi, tokoh, unit khas, peristiwa, kepekaan | "Tambah peristiwa pendirian Demak yang lebih kaya" |
| 18 | `i18n-localization-auditor` | Paritas EN/ID, placeholder | "Log masih campur bahasa" |
| 19 | `studio-qa-verifier` | Tes, telemetri, laporan QA | "Uji semuanya sebelum commit" |
| | **3D: Rust, Three.js & Blender** | | |
| 20 | `rust-wasm-sim-engineer` | Simulasi Rust, jembatan WASM, determinisme | "Pindahkan rumus moral ke Rust" |
| 21 | `blender-3d-asset-pipeline` | Skrip bpy, wajah modular, rig, VAT, `.glb` | "Buat wajah prajurit Bhayangkara" |
| 22 | `threejs-pbr-renderer` | Material PBR, LOD, bayangan, potret 3D, 60 FPS | "FPS 3D turun saat zoom dekat" |
| 23 | `matched-combat-gore-director` | Duel tersinkronisasi, kill-move, opsi gore | "Tusukan tombak harus menembus dada" |

### Enam skill inti

Enam skill pada permintaan penataan repo dipenuhi oleh skill di atas, tanpa membuat salinan:

| Diminta | Panggil dengan |
| --- | --- |
| `studio-router` | `/studio-router` |
| `combat-systems-architect` | `/combat-systems-architect` |
| `art-25d-pipeline` | `/art-25d-pipeline` |
| rts-ai-and-steering | `/battle-ai-and-steering` untuk gerak dan AI di medan tempur, `/campaign-ai-strategist` untuk AI di peta |
| `historical-content-designer` | `/historical-content-designer` |
| `studio-qa-verifier` | `/studio-qa-verifier` |

## Indeks 5 sub-agent

| Agent | Tugas | Boleh mengubah berkas | Contoh |
| --- | --- | --- | --- |
| `lead-architect` | Arsitektur, save, determinisme, performa | Tidak | "Pakai lead-architect untuk meninjau perubahan di sim.js" |
| `combat-designer` | Menyetel dan memverifikasi rumus tempur | Ya, hanya bila diminta menyetel | "Minta combat-designer mengukur tombak lawan gajah" |
| `art-director-25d` | Menilai tangkapan layar 2.5D dan ciri budaya | Tidak | "Minta art-director-25d menilai delapan budaya" |
| `historical-consultant` | Akurasi sejarah, kepekaan, makna EN/ID | Tidak | "Minta historical-consultant memeriksa peristiwa baru" |
| `qa-lead` | Semua tes dan audit keseimbangan | Tidak | "Pakai qa-lead sebelum menutup tahap ini" |

Sub-agent memakai konteks dan token sendiri. Untuk perubahan kecil, skill saja sudah cukup.

## Skrip bantu

Semua dijalankan dari akar repo dan tidak mengubah berkas.

| Perintah | Hasil | Lama |
| --- | --- | --- |
| `node scripts/check-i18n.mjs` | Placeholder, argumen, tag, dan pasangan id/en | < 1 detik |
| `node .claude/skills/headless-sim-architect/scripts/cek-headless.mjs` | Batas simulasi, determinisme, simpan-muat | 7 detik |
| `node .claude/skills/performance-profiler/scripts/bench-battle.mjs --tampilan` | Biaya simulasi, render, dan jumlah panggilan gambar 20 lawan 20 | 15 detik |
| `node tools/bench-3d.mjs` | FPS 3D di Chrome dan kartu grafis asli, tiga adegan | 30 detik |
| `node .claude/skills/studio-qa-verifier/scripts/laporan-keseimbangan.mjs` | Laga cermin dan tiga kampanye 300 giliran | 1 menit |
| `node .claude/skills/gdd-maintainer/scripts/fakta-kode.mjs` | Angka yang dipakai kode, untuk dicocokkan dengan GDD | < 1 detik |
| `node .claude/skills/studio-router/scripts/cek-skill.mjs` | Format, path, dan indeks skill, agent, serta `CLAUDE.md` | < 1 detik |

`--tampilan` membutuhkan Playwright. Tanpa opsi itu hanya simulasi yang diukur.

## Mengubah atau menambah skill

1. Setiap skill ada di `.claude/skills/<nama>/SKILL.md`, 50–120 baris, dengan lima bagian: `Trigger/Kapan dipakai`, `File Kunci Proyek`, `Langkah Kerja Wajib`, `Anti-Pattern yang Dilarang`, `Checklist Verifikasi`.
2. `description` menentukan kapan skill dimuat. Isi dengan kata yang benar-benar diketik orang, dan tutup dengan "Bukan untuk … (pakai skill lain)".
3. Bahan panjang masuk `references/`, alat ke `scripts/`, dan bentuk dokumen ke `templates/`. Berkas itu baru dibaca saat dibutuhkan, jadi hemat token.
4. Perbarui tabel di `studio-router` dan halaman ini, lalu jalankan `cek-skill.mjs`.

## Asal pola

Cara memasang atau memperbarui sumbernya ada di [claude-skills-setup.md](claude-skills-setup.md). Isi semua berkas ditulis khusus untuk MANDALA. Yang diambil dari sumber terbuka adalah polanya:

- [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) (MIT): pembagian peran studio, gerbang BLOCKING/ADVISORY, dan putusan "tidak dinilai" bila tidak ada data.
- [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0): skill router, siklus ukur-ubah-ukur, dan deskripsi yang menunjuk skill tetangga.
- [anthropics/skills](https://github.com/anthropics/skills): `SKILL.md` ringkas dengan `references/`, `scripts/`, dan `templates/` yang dibaca seperlunya.
