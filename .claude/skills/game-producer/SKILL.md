---
name: game-producer
description: Dipakai saat merencanakan fitur besar atau tahap MANDALA, memecahnya menjadi milestone dan vertical slice, menjaga cakupan (scope creep), menulis ADR di docs/adr/, atau memperbarui CHANGELOG.md. Kata kunci rencana tahap, roadmap, MVP, prioritas, backlog, "pecah jadi langkah kecil", "catat keputusan ini", vertical slice, milestone, release notes. Bukan untuk menyelaraskan isi GDD dengan kode (pakai gdd-maintainer) atau membuat paket rilis (pakai build-and-release-engineer).
---

# Game Producer

Mengubah keinginan menjadi irisan kecil yang bisa dimainkan, dengan keputusan yang tercatat. Pemilik proyek memutuskan; skill ini menyiapkan pilihan dan menjaga batas.

## Trigger/Kapan dipakai

- Permintaan lebih besar dari satu PR, atau menyentuh lebih dari dua sistem.
- Ada ide baru di tengah tahap yang sedang berjalan.
- Ada pilihan teknis atau desain yang mahal bila dibalik (format save, engine, rumus inti).
- Sebuah tahap atau versi selesai dan perlu dicatat.

## File Kunci Proyek

- `docs/design/GDD.md`: "Urutan pengerjaan" (Tahap 1–5 dan statusnya), "Roadmap produksi", "Risiko", "Keputusan terbuka".
- `docs/design/total_war_mechanics_deep_dive.md` §10.2: matriks prioritas Wajib, Menengah, Tahap Lanjut.
- `BACA-SAYA.txt`: bagian "BARU DI v0.4" untuk pemain.
- `package.json` dan `game/src/core/util.js` (`VERSION`): nomor versi yang berlaku.
- `docs/adr/`: keputusan teknis. Yang pertama, `docs/adr/001-engine-choice.md`, masih berstatus usulan.
- `CHANGELOG.md`: perubahan per versi, dengan "Belum dirilis" di atas.
- Templat: [adr.md](templates/adr.md), [milestone.md](templates/milestone.md).

## Langkah Kerja Wajib

### Memecah fitur

1. Cari tahapnya di "Urutan pengerjaan". Fitur di luar tahap aktif masuk daftar tunda, bukan ke pekerjaan sekarang.
2. Salin `templates/milestone.md`. Isi satu kalimat hasil untuk pemain dan satu kalimat "bukan bagian dari ini".
3. Buat **irisan pertama tipis dari ujung ke ujung**: data, simulasi, tampilan, dan tes untuk satu contoh saja. Contoh Tahap 3: hanya Shieldwall untuk `nus_tombak`, lengkap dengan tombol dan tes, sebelum formasi lain.
4. Uji risiko terbesar di irisan pertama. Untuk visual 2.5D risikonya FPS, jadi ukur dengan `performance-profiler` sebelum menggambar delapan budaya.
5. Setiap irisan harus bisa digabung sendiri, dan game tetap bisa dimainkan setelahnya.
6. Tulis bukti selesai yang bisa dijalankan (perintah atau tangkapan layar), bukan "terasa bagus".

### Menulis ADR

1. Tulis ADR hanya untuk keputusan yang mahal dibalik. Angka penyeimbangan cukup di data dan changelog.
2. Nomor berikutnya: `ls docs/adr | tail -1`. Nama berkas `docs/adr/NNN-judul-singkat.md` dari `templates/adr.md`.
3. Status awal "Diusulkan". Ubah menjadi "Diterima" hanya setelah pemilik proyek menyetujui.
4. ADR yang diterima tidak ditulis ulang. Buat ADR baru dan tandai yang lama "Digantikan oleh ADR-NNN".

### Memperbarui CHANGELOG

1. Kelompokkan per versi: Ditambahkan, Diubah, Diperbaiki, Keseimbangan. Versi teratas "Belum dirilis".
2. Tulis dari sudut pandang pemain. "Kavaleri kini bisa mundur setelah menerjang", bukan "refactor moveUnit".
3. Angka keseimbangan dicatat sebelum dan sesudah.

### Menjaga cakupan

| Ide baru muncul saat tahap berjalan | Tindakan |
| --- | --- |
| Tanpa itu, irisan sekarang tidak bisa selesai | Masuk, dan sebut apa yang dikeluarkan sebagai gantinya |
| Memperbaiki sesuatu yang rusak bagi pemain | PR terpisah |
| Lainnya | Catat di daftar tunda pada rencana tahap |

## Anti-Pattern yang Dilarang

- Irisan horizontal ("semua data dulu, UI bulan depan"). Tidak ada yang bisa dicoba sampai akhir.
- Menandai tahap selesai di GDD sebelum pemilik proyek mengonfirmasi.
- Menjawab sendiri butir di "Keputusan terbuka" (engine, tahun akhir, multiplayer). Siapkan pilihan, lalu tanyakan.
- Estimasi hari atau minggu tanpa dasar. Pakai ukuran relatif dan urutan.
- Membuat ADR, changelog, dan dokumen rencana untuk perubahan satu berkas.

## Checklist Verifikasi

- [ ] Setiap irisan punya hasil yang bisa dimainkan dan bukti selesai yang bisa dijalankan.
- [ ] Hal yang ditunda tertulis beserta tahapnya.
- [ ] Gerbang tahap tercantum: `npm test`, `node tests/sim/sim_battle.mjs`, `node tests/sim/sim_campaign.mjs`, konfirmasi pemilik.
- [ ] ADR punya minimal dua pilihan nyata dan dampak ke save.
- [ ] Nomor versi di changelog sama dengan `package.json` dan `VERSION`.
