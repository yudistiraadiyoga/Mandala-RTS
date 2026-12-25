---
name: gdd-maintainer
description: Dipakai setiap kali mekanik, angka, jumlah konten, atau keputusan desain MANDALA berubah, dan saat docs/design/GDD.md, dokumen riset Total War, README, atau BACA-SAYA.txt mungkin tidak cocok lagi dengan kode. Kata kunci sinkronkan GDD, dokumen usang, "di GDD tertulis lain", update docs, design doc drift, catat keputusan desain. Bukan untuk merencanakan tahap atau menulis ADR (pakai game-producer) atau mengubah mekaniknya (pakai skill bidang terkait).
---

# GDD Maintainer

Menjaga dokumen desain dan kode mengatakan hal yang sama, dan membedakan dengan jelas **yang sudah jalan**, **yang direncanakan**, dan **yang berselisih**.

## Trigger/Kapan dipakai

- PR mengubah rumus, ambang, syarat menang, jumlah unit/faksi/provinsi, atau perilaku AI.
- Pemilik proyek memutuskan sesuatu yang mengubah desain.
- Seseorang menemukan GDD berkata lain dari permainan.

## File Kunci Proyek

- `docs/design/GDD.md`: dokumen utama. "Keputusan desain inti" adalah acuan resmi dan mengalahkan bagian lain.
- `docs/design/total_war_mechanics_deep_dive.md`: riset. Isinya usulan, bukan janji; tidak perlu mengikuti kode.
- `README.md` dan `BACA-SAYA.txt`: ikut memuat angka (provinsi, unit, versi) dan cara main.
- [scripts/fakta-kode.mjs](scripts/fakta-kode.mjs): mencetak angka yang benar-benar dipakai kode.
- [references/selisih.md](references/selisih.md): selisih yang sudah diketahui dan belum diputuskan.

Dokumen berada langsung di `docs/`, tidak ada folder `docs/design/`.

## Langkah Kerja Wajib

1. Ambil fakta dari kode, jangan dari ingatan:
   ```sh
   node .claude/skills/gdd-maintainer/scripts/fakta-kode.mjs
   ```
   Saring dengan kata, misalnya `... fakta-kode.mjs unit`.
2. Cari semua tempat yang menyebut hal itu. Satu angka sering muncul di empat berkas:
   ```sh
   grep -nE "153|60 provinsi|74 (unit|pasukan)" docs/design/GDD.md README.md BACA-SAYA.txt
   ```
3. Tentukan jenis perbedaannya:

   | Jenis | Contoh | Tindakan |
   | --- | --- | --- |
   | Kode berubah dengan sengaja | Rumus kena baru dari Tahap 3 | Ubah GDD di PR yang sama |
   | Rencana belum dikerjakan | Multiplayer, galangan kapal | Biarkan; pastikan statusnya tertulis belum ada |
   | Berselisih, tidak jelas mana yang benar | 55 atau 60 provinsi untuk menang | Tambah ke `references/selisih.md`, tanyakan ke pemilik proyek |

4. Untuk keputusan baru, ubah "Keputusan desain inti" lebih dulu, lalu bagian rinci di bawahnya, supaya keduanya tidak bertentangan.
5. Setelah sebuah tahap dikonfirmasi pemilik, ubah kolom Status di "Urutan pengerjaan" dan tabel versi di "Status prototipe".
6. Bila sebuah selisih selesai, hapus barisnya dari `references/selisih.md` di commit yang sama.
7. Bila rumus tempur berubah, perbarui juga kolom "Sekarang" di [rumus.md](../combat-systems-architect/references/rumus.md).
8. Ubah hanya baris yang terkait. Pertahankan gaya GDD: tabel untuk pilihan, kalimat pendek, istilah asing dimiringkan.

## Anti-Pattern yang Dilarang

- Mengubah angka di kode agar cocok dengan GDD (atau sebaliknya) tanpa keputusan pemilik proyek. Keduanya mengubah permainan.
- Menulis rencana dengan kalimat masa kini ("pemain bisa mengirim telik sandi") di bagian status.
- Menghapus alasan sebuah keputusan ketika memperbarui angkanya.
- Menyalin rumus panjang dari dokumen riset ke GDD. Tautkan ke babnya.
- "Merapikan" seluruh dokumen dalam PR mekanik. Diff menjadi tidak bisa ditinjau.
- Menyatakan "sudah 100% sinkron" tanpa menjalankan skrip dan memeriksa daftar selisih.

## Checklist Verifikasi

- [ ] `fakta-kode.mjs` keluar tanpa "TIDAK DITEMUKAN" (jika muncul, perbaiki polanya; kode sudah berpindah).
- [ ] Setiap angka yang berubah sudah dicari dengan `grep` di keempat dokumen.
- [ ] "Keputusan desain inti" tidak bertentangan dengan bagian rinci yang diubah.
- [ ] `references/selisih.md` hanya berisi selisih yang masih nyata.
- [ ] Jangkar tautan di dalam `docs/design/GDD.md`, misalnya `(#agen)`, masih menunjuk judul yang ada.
