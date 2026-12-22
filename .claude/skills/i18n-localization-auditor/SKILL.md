---
name: i18n-localization-auditor
description: Dipakai setiap kali teks yang dibaca pemain ditambah atau diubah di MANDALA, saat bahasa Inggris dan Indonesia tercampur di log, popup, atau tooltip, saat terjemahan hilang, atau saat {0} dan {1} tampil mentah. Kata kunci i18n, terjemahan, lokalisasi, translation missing, bahasa campur, placeholder, T(), M(), en.js, ganti bahasa. Bukan untuk kebenaran fakta sejarah di teks (pakai historical-content-designer) atau suara narator (pakai audio-and-soundscape).
---

# i18n Localization Auditor

Teks sumber di kode berbahasa Indonesia; Inggris adalah bahasa bawaan lewat kamus. Kedua bahasa harus lengkap, dan simpanan tidak boleh terikat pada salah satunya.

## Trigger/Kapan dipakai

- PR menambah atau mengubah teks di `game/src/`.
- Laporan "log masih Indonesia padahal mode Inggris", atau sebaliknya.
- Tooltip menampilkan `{0}`, `undefined`, atau angka di tempat yang salah.

## File Kunci Proyek

- `game/src/i18n/index.js`: `T()`, `M()`, `L()`, `msgText()`, `REFS`, `toSource()`, `localize()`, `LANG`.
- `game/src/i18n/en.js`: `EN_DICT`, kunci teks Indonesia dan nilai Inggris.
- `game/src/i18n/en_data.js`, `game/src/i18n/en_units.js`: nama dan keterangan data.
- `game/src/data/*.js`: pasangan `{ id, en }` untuk trait, tokoh, dan wilayah.
- `tests/sim/test_i18n.mjs`: terjemahan hilang, `T()` beku di state, state sama di dua bahasa, kata bercampur.
- `scripts/check-i18n.mjs`: placeholder, jumlah argumen, tag HTML, pasangan `{ id, en }`, tabel data basi.

## Pilih fungsi yang benar

| Teks | Tulis | Alasan |
| --- | --- | --- |
| Langsung tampil di UI | `T("{0} emas", fmt(n))` | Diterjemahkan saat itu juga |
| Masuk ke `s.log`, `s.popups`, `s.offers`, ingatan | `M("{0} merebut {1}.", { fac: f }, { prov: pid })` | Disimpan tanpa bahasa, dibaca `msgText()` |
| Label di `add('...')` pada `rules.js`, `diplomacy.js` | Teks sumber biasa | `add` sudah memanggil `T()` |
| Nama dan keterangan di data | `{ id: '...', en: '...' }` dibaca `L()` | Satu tempat untuk dua bahasa |
| Nama faksi, provinsi, unit di dalam `M` | Acuan `{ fac }`, `{ prov }`, `{ unit }`, `{ bld }`, `{ tech }`, `{ fig }` | Ikut berganti bahasa |

## Langkah Kerja Wajib

1. Jalankan kedua pemeriksaan (yang pertama kurang dari sedetik, yang kedua beberapa detik):
   ```sh
   node scripts/check-i18n.mjs
   node tests/sim/test_i18n.mjs
   ```
2. Untuk teks baru: tulis sumber Indonesia di kode, tambahkan pasangannya di `EN_DICT` dengan placeholder yang sama. Urutannya boleh berbeda; jumlahnya tidak.
3. Jangan memecah kalimat menjadi potongan yang disambung `+`. Satu kalimat satu kunci, karena urutan kata berbeda di tiap bahasa.
4. Bentuk jamak: Inggris butuh "1 turn" dan "2 turns". Pilih kalimat netral ("Turns left: {0}") atau dua kunci.
5. Mengubah teks sumber berarti mengubah kunci. Ubah `EN_DICT` di commit yang sama, dan ingat simpanan lama masih memuat kunci lama; biarkan kunci lama bila teks itu bisa tersimpan di `M()`.
6. Teks yang tidak terlihat pemindai (disusun dari variabel, atribut `title`, templat) dicari dengan tangan:
   ```sh
   git diff -U0 origin/main -- game/src | grep -nE '^\+.*(>[A-Z][a-z]+ |title: .[A-Z])'
   ```
7. Lihat layar yang berubah dalam dua bahasa: Pengaturan, lalu Bahasa. Ganti bahasa di tengah kampanye dan periksa log lama ikut berganti.
8. Rasa bahasa: Indonesia baku yang hangat, "kita" untuk kerajaan pemain; Inggris ringkas. Istilah khas (Wibawa, Bhayangkara, cetbang) tetap, dengan penjelasan di tooltip. Ikuti istilah yang sudah dipakai di `EN_DICT`, misalnya Wibawa menjadi "Prestige".

## Anti-Pattern yang Dilarang

- Menyimpan `T(...)` di state. Bahasa saat itu membeku di dalam simpanan.
- `T("Halo " + nama)` atau `T(`...${x}...`)`. Kuncinya tidak akan pernah ditemukan.
- Memasukkan teks ke `SAME` di `tests/sim/test_i18n.mjs` supaya tes lolos padahal terjemahannya memang kurang.
- Membandingkan teks tampil di logika (`if (nama === 'Majapahit')`). Bandingkan id.
- Menerjemahkan nama orang atau tempat kata demi kata.

## Checklist Verifikasi

- [ ] `node scripts/check-i18n.mjs` lolos.
- [ ] `node tests/sim/test_i18n.mjs` lolos, termasuk state identik di kedua bahasa.
- [ ] `SAME` tidak bertambah, atau setiap tambahan dijelaskan.
- [ ] Layar yang berubah dilihat dalam EN dan ID; tidak ada teks terpotong.
- [ ] Simpanan yang dibuat dalam satu bahasa dibuka dalam bahasa lain dan terbaca wajar.
