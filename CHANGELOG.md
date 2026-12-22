# Catatan perubahan

Versi terbaru di atas. Tanggal rilis v0.1–v0.4 tidak tercatat di repo, jadi tidak ditulis. Catatan lengkap untuk pemain ada di [BACA-SAYA.txt](BACA-SAYA.txt).

## Belum dirilis

Simpanan lama tetap bisa dibuka.

### Tampilan 2.5D dan gerak pasukan (Tahap 2)

- Medan pertempuran dan peta kampanye kini miring: bukit punya tinggi, prajurit bisa berdiri di belakang tembok dan pohon, dan semua bayangan jatuh searah matahari.
- Prajurit, kuda, gajah, dan meriam digambar ulang per arah, dengan helm, senjata, dan perisai khas delapan budaya. Panji pasukan memakai bentuk budaya dan lambang kerajaan yang sama dengan di peta.
- Kota di peta dan di medan memakai bangunan yang sama: candi bentar dan pendopo, pagoda, tenshu, gopuram, kubah pirus, sampai lingkaran ger.
- Barisan memutar dengan mulus, balik kanan di tempat, dan menyempit sendiri saat melewati gerbang atau arungan.
- Pemanah berkuda mengitari lawan dan lari sebelum tertangkap. Kavaleri AI menerjang, mundur, lalu menerjang lagi, dan menyerbu habis-habisan setelah panah habis.
- Asap, debu, dan lumpur mengikuti angin musim. Guncangan layar bisa dimatikan di Pengaturan.
- Diperbaiki: lambang bintang (Ava dan pemberontak) menutupi warna panji.

| Keseimbangan | Sebelum | Sesudah |
| --- | --- | --- |
| Kerusakan panah pemanah berkuda | 1,0 | 1,6 |
| Mongol menang lawan Ming di stepa, 10 seed | 1 | 5 |
| Perisai Ghulam dan Kavaleri Rajput | 0 | 0,15 |
| Perisai Pendekar Nair | 0 | 0,25 |

### Ditambahkan

- 19 skill dan 5 sub-agent Claude Code di `.claude/`, dengan [panduannya](docs/claude-skills-guide.md).
- `CLAUDE.md`, dokumen arsitektur, arah seni 2.5D, dan ADR pertama (pilihan engine, masih usulan).
- CI GitHub Actions: tes, simulasi, paritas EN/ID, batas headless, dan build launcher di setiap push.
- Enam tes antarmuka lama hidup lagi. Tes itu gagal sejak bahasa bawaan menjadi Inggris di v0.3.
- Pemeriksaan `check-i18n.mjs`, `cek-headless.mjs`, `cek-skill.mjs`, serta `npm run verify` untuk menjalankan semuanya.

### Diubah

- Struktur folder: `game/js` menjadi `game/src`, `game/css` menjadi `game/styles`, `game/fonts` dan `game/audio` masuk ke `game/assets`, `i18n.js` dan `lang/` menjadi `game/src/i18n/`.
- `build.sh` pindah ke `scripts/`, tes ke `tests/sim/` dan `tests/ui/`, GDD dan riset ke `docs/design/`.

## v0.4

- Semua kerajaan dan panglima punya trait berbasis data, dengan kelebihan dan kelemahan yang terlihat di layar.
- Arsitektur kota dan perlengkapan prajurit berbeda per budaya.
- Sprite disimpan di cache supaya pertempuran besar tetap lancar.
- Pemanah berkuda menjaga jarak, menembak sambil mundur, dan memutari sayap. Kavaleri bisa mundur dari pertarungan.
- Catatan kejadian mengikuti bahasa yang aktif.
- AI tidak lagi menimbun emas, dan lebih aktif membangun serta merekrut.

## v0.3

- Bahasa Inggris menjadi bawaan; Bahasa Indonesia tersedia sebagai pilihan.
- 74 pasukan khas di 41 wilayah.
- 164 tokoh sejarah untuk 27 kerajaan.

## v0.2

- Tampilan baru bergaya naskah lontar dan prada emas.
- Gerakan prajurit lebih halus: percepatan, langkah kaki, dan barisan yang menutup tempat kosong.
- Musik latar per wilayah budaya, efek suara, narator, dan jawaban pasukan.

## v0.1

- Kampanye di 153 provinsi dengan 12 kerajaan yang bisa dimainkan.
- Pertempuran real-time 2D, AI, simpan dan muat, serta pertempuran kustom.
