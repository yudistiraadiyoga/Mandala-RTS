---
name: strategy-ui-ux-designer
description: Dipakai saat merancang atau mengubah antarmuka MANDALA, yaitu panel, dialog, tooltip dengan rincian rumus, kartu unit, layar diplomasi dan Quick Deal, mode peta (Mandala, Populasi, Wilayah AOR, Diplomasi), pohon teknologi, gaya naskah lontar dan prada emas, bingkai ornamen per budaya, serta aksesibilitas (buta warna, skala UI, keyboard). Kata kunci UI, UX, HUD, tooltip, overlay, layout, colorblind, CSS. Bukan untuk gambar medan tempur (pakai art-25d-pipeline) atau terjemahan teks (pakai i18n-localization-auditor).
---

# Strategy UI/UX Designer

Mewah seperti naskah berlapis emas, tetapi setiap angka bisa ditelusuri asalnya.

## Trigger/Kapan dipakai

- Menambah layar, panel, mode peta, atau tombol perintah.
- "Kenapa pendapatanku turun?", "tidak paham kenapa ditolak", "tulisannya terlalu kecil".
- Mekanik baru yang butuh ditampilkan.

## File Kunci Proyek

- `game/styles/style.css`: token di `:root` (`--nila`, `--prada`, `--kesumba`, `--lontar`, `--ink`, `--giok`, `--jingga`, `--merah`, `--display`, `--serif`, `--sans`).
- `game/src/ui/campaign.js`: `CampaignUI`, yaitu `build()`, `refresh()`, `renderSide()`, `renderArmy()`, `openDiplomacy()`, `openTech()`, `openKingdom()`, `onHover()`.
- `game/src/ui/mapview.js`: `provinceFill()` untuk warna mode peta. Tombol modenya ada di `build()` pada `campaign.js`.
- `game/src/ui/modal.js`: `modal()`, `confirmBox()`, `toast()`. `game/src/ui/icons.js`: `uiIcon()`, `iconSVG()`. `game/src/ui/traitsui.js`: blok trait.
- `game/src/ui/settings.js`: `openSettings()`. `game/src/core/util.js`: `el()`, `fmt()`, `sign()`.
- `game/src/battle/view.js`: `build()`, `buildCards()`, `updateHud()`. Panji: `drawStandard()` di `game/src/ui/heraldry.js`.
- GDD "Antarmuka", "Peta kampanye".

## Keadaan sekarang (v0.4)

- Mode peta: Politik, Diplomasi, Mandala, Ketertiban, Medan & sumber, Kepercayaan, Wilayah pasukan, Populasi, Loyalitas.
- Diplomasi (`ui/diplomacy-ui.js`): Kesepakatan Cepat, daftar negeri, dan meja perundingan dengan rincian nilai.
- `ui/prefs.js` menyimpan pilihan tampilan dan menulis `--ui` serta kelas `w-1440`…`w-1000`, `h-700`, dan `safe-colors` di akar halaman. Ukur lebar layar dengan `--vw` dan `--vh`, bukan `vw`.
- `ui/tips.js` mengubah setiap `title` menjadi keterangan. `ui/steps.js` memuat Langkah pertama. `core/agenda.js` dan `ui/agenda-ui.js` memuat Urusan giliran ini.
- Tindakan yang sulit dibatalkan memakai `confirmDanger()`.
- **Pengaturan tombol belum ada**, dan bingkai belum berbeda per budaya.

## Langkah Kerja Wajib

1. Tulis pertanyaan pemain yang dijawab layar itu, lalu urutkan isi menurut jawabannya.
2. Ambil angka dari `core/`. Rincian memakai `parts`, `mods`, atau `reasons` yang sudah dikembalikan; UI tidak menghitung ulang rumus.
3. Pakai komponen yang ada: `el()`, `modal()`, `toast()`, `uiIcon()`. Warna hanya dari token.
4. Bungkus semua teks dengan `T("...")` dan tambahkan terjemahannya di `game/src/i18n/en.js`. Sediakan ruang 30% untuk teks yang lebih panjang.
5. Tangani keadaan kosong, tidak bisa (sebut alasannya), dan daftar panjang (40 provinsi, 50 faksi).
6. Lihat hasilnya di browser pada 1280×720 dan 1920×1080, dalam dua bahasa.

### Pola

| Kebutuhan | Pola |
| --- | --- |
| Angka turunan | Total besar, rincian bertanda `+`/`−` di bawahnya, diurutkan dari pengaruh terbesar |
| Mode peta baru | Tambah pasangan di daftar mode pada `build()`, `case` di `provinceFill()`, legenda, dan baris di `onHover()` |
| Quick Deal | Tabel faksi × jenis kesepakatan berisi skor `evaluate()`; klik sel membuka tawaran yang sudah terisi |
| Tombol nonaktif | Tetap terlihat, dengan alasan yang bisa dibaca keyboard dan layar sentuh, bukan hanya `title` |
| Ornamen budaya | Variabel CSS atau atribut `data-culture` di pembungkus; bentuk tata letak sama untuk semua budaya |

### Aksesibilitas

- Hijau dan merah selalu ditemani tanda, ikon, atau posisi. Mode peta perang/sekutu perlu pola selain warna.
- Kontras teks minimal 4,5:1 di atas panel nila maupun kertas lontar.
- Skala UI lewat satu variabel (`--ui`) yang mengalikan ukuran huruf dan jarak. Hindari ukuran piksel baru di bawah 12 px.
- Setiap tombol bisa dicapai dengan Tab, `:focus-visible` tetap terlihat, dan Escape menutup dialog.

## Anti-Pattern yang Dilarang

- Tooltip "Pendapatan turun karena berbagai faktor". Sebut faktor dan angkanya.
- Menaruh informasi penting hanya di hover.
- `innerHTML` dengan teks yang berasal dari simpanan atau masukan pemain. Pakai `el()` dan `textContent`.
- Panel dengan `backdrop-filter` besar di atas kanvas yang bergerak.
- Ornamen yang mengurangi ruang baca, atau motif suci sebagai hiasan tombol.
- Emoji sebagai ikon baru. Tambahkan ke `UI_ICONS`.

## Checklist Verifikasi

- [ ] Jumlah rincian sama dengan totalnya di layar.
- [ ] Tangkapan layar EN dan ID pada dua resolusi; tidak ada teks terpotong.
- [ ] Bisa dijalankan dengan keyboard saja.
- [ ] Dicek dengan emulasi deuteranopia di Chrome DevTools.
- [ ] `node tests/ui/ui_ramah.mjs` lolos: tidak ada panel bertumpuk pada tujuh ukuran.
- [ ] `node tests/sim/test_i18n.mjs` dan `node scripts/check-i18n.mjs` lolos; tidak ada galat konsol.
