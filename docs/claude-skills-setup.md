# Memasang dan memperbarui skill

Skill MANDALA sudah ada di repo. Buka Claude Code di folder repo ini dan semuanya terbaca. Halaman ini untuk skill dari sumber terbuka yang menjadi acuan polanya.

Cara memanggil skill ada di [claude-skills-guide.md](claude-skills-guide.md).

## Tiga sumber acuan

| Sumber | Lisensi | Pola yang dipakai di sini |
| --- | --- | --- |
| [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) | MIT | Pembagian peran studio, gerbang BLOCKING dan ADVISORY |
| [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | Apache-2.0 | Skill router, siklus ukur, ubah, ukur lagi |
| [anthropics/skills](https://github.com/anthropics/skills) | Berbeda per skill; baca berkas lisensinya | Bentuk `SKILL.md`, dengan bahan panjang di `references/` dan `scripts/` |

Tidak ada berkas dari ketiganya yang disalin ke repo ini. Isi skill MANDALA ditulis khusus.

| Peran di studio | Di MANDALA |
| --- | --- |
| Producer | `game-producer` |
| Lead Designer | `gdd-maintainer`, `combat-designer` |
| Systems Programmer | `headless-sim-architect`, `lead-architect` |
| Technical Artist | `art-25d-pipeline`, `performance-profiler`, `art-director-25d` |
| QA Lead | `studio-qa-verifier`, `qa-lead` |

## Memasang yang asli (opsional)

Tidak dibutuhkan untuk mengerjakan MANDALA. Perintah di bawah diambil dari README masing-masing pada Desember 2026 dan belum dijalankan di repo ini.

**anthropics/skills**, di dalam Claude Code:

```text
/plugin marketplace add anthropics/skills
/plugin install example-skills@anthropic-agent-skills
```

**awesome-gamedev-agent-skills** (82 skill untuk 12 engine), di terminal:

```sh
npx skills add gamedev-skills/awesome-gamedev-agent-skills -y
```

Coba dulu di folder lain. Perintah itu menambahkan banyak skill sekaligus, dan deskripsinya bisa berebut dengan skill MANDALA.

**Claude-Code-Game-Studios** adalah templat proyek utuh, bukan paket tambahan. Buka di folder terpisah untuk dibaca:

```sh
git clone https://github.com/Donchitos/Claude-Code-Game-Studios.git ../contoh-studio
```

## Memperbarui pola

1. Baca perubahan di sumbernya, lalu ambil idenya. Jangan menimpa berkas di `.claude/skills/`.
2. Bila ada berkas yang benar-benar disalin, sertakan lisensi dan nama penulisnya.
3. Baca isi skrip dan hook dari luar sebelum menjalankannya.
4. Setelah mengubah skill, jalankan `npm run check:skills`.
