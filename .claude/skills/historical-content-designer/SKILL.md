---
name: historical-content-designer
description: Dipakai saat meneliti atau menambah konten sejarah Asia 1405–1555 di MANDALA, yaitu faksi dan traitnya, tokoh dan signature trait, trait bawaan atau hasil perang untuk jenderal, unit khas wilayah (AOR), peristiwa dinamis, nama tempat dan gelar, isi empat agen peta (Telik Sandi, Duta, Pemuka Agama, Saudagar), serta saat memeriksa akurasi dan kepekaan budaya atau agama. Kata kunci sejarah, history, tokoh, faction trait, event, Paregreg, Zheng He, Onin, Demak, Mughal. Bukan untuk mekanik baru (pakai skill sistem terkait) atau paritas terjemahan (pakai i18n-localization-auditor).
---

# Historical Content Designer

Konten yang berdasar, berupa data, setara untuk semua budaya, dan membuka jalan sejarah alternatif bagi pemain.

## Trigger/Kapan dipakai

- Menambah atau mengubah faksi, tokoh, unit khas, trait, atau peristiwa.
- "Apakah ini benar secara sejarah?", "apakah ini menyinggung?".
- Dua kerajaan terasa sama saja.

## File Kunci Proyek

- `game/src/data/factions.js`: `FACTIONS`, `FACTION_TRAITS`, `START_WARS`, `START_VASSALS`, `START_TRADE`, `GENERAL_NAMES`.
- `game/src/data/traits.js`: `FX`, `GEN_TRAITS`, `FIG_SIGNATURE`, `BORN_BY_CULTURE`.
- `game/src/data/figures.js`: `FIGURES`, `REALM_TRAITS` (164 tokoh, 27 kerajaan).
- `game/src/data/units.js`: `ru()` untuk 74 unit AOR. `game/src/data/regions.js`: 41 wilayah.
- `game/src/core/events.js`: `EVENTS`, satu-satunya tempat aturan yang boleh menyebut faksi tertentu.
- `tools/provinces_src.mjs`: sumber peta; `game/src/data/map.js` dihasilkan `tools/genmap.mjs`, jangan diedit.
- **Baca sebelum menambah data:** `docs/architecture/data-schemas.md`.
- GDD "Latar & era", "Event sejarah dinamis", "Faksi", "Tokoh sejarah", "Pasukan khas wilayah".

## Langkah Kerja Wajib

1. Periksa yang sudah ada: `grep -n "<nama>" game/src/data/*.js game/src/core/events.js`.
2. Cari minimal dua sumber yang saling lepas untuk tahun, gelar, dan peristiwa. Utamakan karya akademik dan koleksi museum. Catat di PR: klaim, sumber, dan tingkat keyakinan.

   | Keyakinan | Perlakuan |
   | --- | --- |
   | Kuat | Pakai |
   | Diperdebatkan | Pakai versi yang paling diterima, sebut di PR |
   | Legenda (Hang Tuah) | Boleh, dengan kata "konon" atau "menurut hikayat" di biografi |
   | Tidak ditemukan | Jangan karang. Pakai nama prosedural |

3. Ubah menjadi permainan: satu kekuatan jelas, satu kelemahan yang bisa dimanfaatkan lawan, dan satu keputusan yang jadi berbeda bagi pemain.
4. Tulis sebagai data sesuai skema. Efek baru di `FX` hanya bila tidak ada yang cocok, dan harus dibaca kode.
5. Peristiwa: `when` dari keadaan, dua jalan keluar yang masuk akal, dan tetap benar bila faksi terkait sudah hilang atau dimainkan pemain.
6. Unit AOR: stat lewat `tier()`, selisih kecil dari unit inti, dan terikat ke wilayah asalnya. Istilah asli jadi nama; artinya di keterangan.
7. Agen peta (Tahap 5, belum ada di kode): tulis nama, gelar, dan peran per budaya, misalnya telik sandi Majapahit atau Jinyiwei Ming. Aturan, kuota, dan peluangnya milik `diplomacy-politics-espionage`.
8. Tulis kedua bahasa sekaligus. Periksa ejaan dan tanda baca nama (Đại Việt, Kyōto, Esen Taishi).
9. Jalankan `npm test`, lalu kampanye pada faksi terkait: `node tests/sim/sim_campaign.mjs <faksi> 160`.

## Kepekaan budaya dan agama

- Semua kepercayaan setara secara mekanik. Tidak ada bonus tempur karena agama.
- Penakluk dan yang ditaklukkan sama-sama punya sudut pandang. Hindari "membebaskan", "biadab", "primitif".
- Ibu dan ratu yang memerintah (Suhita, Mandukhai) ditulis dari tindakannya, bukan dari hubungan keluarganya.
- Hindari istilah merendahkan masa kini, termasuk di nama unit. Sumber sejarah yang memakainya tidak menjadi alasan.
- Tidak menggambarkan nabi atau tokoh suci sebagai unit, dan tidak memakai rumah ibadah sebagai hadiah perusakan.
- Bila ragu, tandai "perlu ditinjau orang dari kawasan itu". GDD mensyaratkan tinjauan itu sebelum rilis.

## Anti-Pattern yang Dilarang

- Tahun, kutipan, atau tokoh dari ingatan tanpa sumber.
- Trait yang hanya nama ("Semangat Juang") dengan bonus generik yang sama di beberapa faksi.
- `if` nama faksi di luar `core/events.js`.
- Peristiwa yang memaksa hasil sejarah tanpa cara mencegahnya.
- Barang yang salah zaman: cabai atau senapan sumbu gaya Eropa sebelum kontaknya, sultan sebelum Islamisasi.
- Menambah selusin unit sekaligus tanpa perbedaan permainan.

## Checklist Verifikasi

- [ ] Setiap fakta baru punya sumber yang tertulis di PR, dan yang diperdebatkan ditandai.
- [ ] `node tests/sim/test_traits.mjs` lolos: semua faksi punya trait, semua efek dipakai.
- [ ] `node tests/sim/test_i18n.mjs` dan `node scripts/check-i18n.mjs` lolos.
- [ ] Peristiwa diuji dengan faksi terkait hidup, mati, dan dimainkan.
- [ ] Jumlah unit, tokoh, atau faksi di GDD diperbarui lewat `gdd-maintainer`.
