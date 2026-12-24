---
name: studio-router
description: Dipakai di awal permintaan pengembangan game MANDALA yang belum jelas bidangnya atau menyentuh lebih dari satu bidang, misalnya "lanjut tahap 2", "lanjut slice 2", "tambahkan fitur X", "kerjakan formasi dan animasinya", "mulai dari mana", "skill mana yang cocok", "which skill". Mencakup tempur, visual 2.5D dan 3D, AI, ekonomi, diplomasi, UI, audio, QA, dan sejarah. Bukan untuk permintaan yang jelas satu bidang (langsung pakai skill bidang itu) atau memecah fitur besar menjadi milestone (pakai game-producer).
---

# Studio Router

Memilih satu skill utama, skill pendamping seperlunya, dan dokumen acuan sebelum kode disentuh. Router tidak mengerjakan fiturnya sendiri.

## Trigger/Kapan dipakai

- Permintaan menyebut tahap ("tahap 3") atau fitur tanpa bidang yang jelas.
- Permintaan menyentuh dua bidang atau lebih, misalnya formasi (tempur) beserta tombolnya (UI).
- Tidak yakin dokumen mana yang berlaku.

## File Kunci Proyek

- `docs/design/GDD.md`: "Keputusan desain inti" mengalahkan bagian lain dan dokumen riset. Tabel "Urutan pengerjaan" menentukan tahap.
- `docs/design/total_war_mechanics_deep_dive.md`: rumus dan pola rinci, per bab.
- `CLAUDE.md`: aturan emas dan Definition of Done.
- `docs/architecture/`: kontrak simulasi dan skema data. `docs/design/art-direction-25d.md`: arah visual.

## Tabel rute

| Permintaan menyebut | Skill utama | Acuan |
| --- | --- | --- |
| Tahap, milestone, cakupan, ADR, changelog | `game-producer` | GDD "Urutan pengerjaan" |
| GDD tidak cocok dengan kode, catat keputusan | `gdd-maintainer` | GDD "Keputusan desain inti" |
| Struktur kode, save, seed, determinisme | `headless-sim-architect` | `docs/architecture/simulation-spec.md` |
| Patah-patah, FPS, lambat, memori | `performance-profiler` | GDD "Risiko" |
| Mandala.exe, launcher, rilis, CI, versi | `build-and-release-engineer` | `README.md` |
| Damage, zirah, terjangan, lelah, moral, formasi | `combat-systems-architect` | Riset §2–4 |
| Tembok, kepung, api, kapal, blokade | `siege-and-naval-engineer` | Riset §5, §9 |
| Pajak, populasi, pangan, Mandala, monsun, horde | `grand-strategy-economy` | Riset §6 |
| Perjanjian, vassal, kesetiaan, agen | `diplomacy-politics-espionage` | Riset §7–8 |
| Gerak pasukan, pathfinding, taktik AI tempur | `battle-ai-and-steering` | Riset §10 |
| Keputusan AI di peta, kas AI, dominasi faksi | `campaign-ai-strategist` | GDD "AI kampanye" |
| Prajurit, kota, bayangan, perspektif 2.5D | `art-25d-pipeline` | `docs/design/art-direction-25d.md` |
| Simulasi Rust, WASM, buffer, SIMD | `rust-wasm-sim-engineer` | `docs/architecture/engine-3d.md` |
| Model 3D, wajah, rig, VAT, `.glb`, Blender | `blender-3d-asset-pipeline` | `docs/architecture/engine-3d.md` |
| Three.js, PBR, LOD, bayangan, air, potret 3D | `threejs-pbr-renderer` | `docs/architecture/engine-3d.md` |
| Duel, kill-move, darah, ragdoll, opsi gore | `matched-combat-gore-director` | GDD "Kesehatan dan fatalitas" |
| Hujan, asap, debu, api, guncangan kamera | `vfx-weather-and-atmosphere` | GDD "Medan pertempuran" |
| Panel, tooltip, layar, overlay, aksesibilitas | `strategy-ui-ux-designer` | GDD "Antarmuka" |
| Musik, efek suara, narator | `audio-and-soundscape` | GDD "Audio" |
| Faksi, tokoh, unit khas, peristiwa sejarah | `historical-content-designer` | GDD "Karakter", "Faksi" |
| Terjemahan, bahasa campur, placeholder | `i18n-localization-auditor` | GDD "Bahasa" |
| Tes, regresi, winrate, "sudah siap commit?" | `studio-qa-verifier` | GDD "Pengujian" |

## Langkah Kerja Wajib

1. Tentukan **hasil untuk pemain** dalam satu kalimat. Skill utama adalah pemilik hasil itu, bukan pemilik berkas yang paling banyak berubah.
2. Cocokkan dengan tabel rute. Muat skill utama; tambahkan paling banyak dua pendamping, dan hanya bila berkasnya benar-benar akan berubah.
3. Periksa tahapnya di GDD. Jika fitur milik tahap yang belum disetujui pemilik proyek, katakan itu dan berhenti pada rancangan.
4. Baca hanya bagian dokumen yang ditunjuk: `grep -n "^#" docs/design/GDD.md`, lalu baca rentang barisnya.
5. Tetapkan urutan bila lintas bidang: data, lalu simulasi, lalu AI, lalu tampilan, lalu teks dua bahasa, lalu QA.
6. Tutup setiap perubahan `game/` dengan `studio-qa-verifier`; tambah `gdd-maintainer` bila mekaniknya berubah.

Rute sub-agent (hanya bila pengguna meminta review atau kerja paralel): arsitektur ke `lead-architect`, rumus ke `combat-designer`, visual ke `art-director-25d`, sejarah dan bahasa ke `historical-consultant`, tes ke `qa-lead`.

## Anti-Pattern yang Dilarang

- Memuat banyak skill "untuk jaga-jaga". Itu membuang konteks dan mencampur aturan.
- Membaca GDD dan dokumen riset dari awal sampai akhir untuk satu pertanyaan.
- Mengikuti dokumen riset ketika GDD memutuskan lain. Contoh: agen di peta, bukan *undercover network*.
- Memulai kode tahap berikutnya tanpa konfirmasi tahap sebelumnya.
- Mengedit `launcher/game/`. Itu hasil salinan `scripts/build.sh`; sumbernya `game/`.

## Checklist Verifikasi

- [ ] Hasil untuk pemain, skill utama, dan tahap sudah disebut sebelum kode berubah.
- [ ] Pendamping paling banyak dua, masing-masing dengan berkas yang akan diubah.
- [ ] Tidak ada pertentangan dengan "Keputusan desain inti".
- [ ] Tes penutup sudah dipilih dari Definition of Done di `CLAUDE.md`. Setelah mengubah skill atau agent, `node .claude/skills/studio-router/scripts/cek-skill.mjs` lolos.
