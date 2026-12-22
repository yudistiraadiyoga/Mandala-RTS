---
name: audio-and-soundscape
description: Dipakai saat menambah atau memperbaiki suara MANDALA, yaitu musik kawasan (gamelan, piphat, erhu, gayageum, shakuhachi, sitar, morin khuur), musik tempur yang mengikuti intensitas bentrok, efek suara posisional (panning, jarak kamera), ambience, narator, dan jawaban pasukan. Kata kunci audio, musik, SFX, suara pecah, terlalu keras, crossfade, stinger, ducking, voice, Web Audio. Bukan untuk efek visual yang menyertainya (pakai vfx-weather-and-atmosphere) atau isi kalimat narator dua bahasa (pakai i18n-localization-auditor).
---

# Audio and Soundscape

Telinga memberi tahu pemain di mana bentrokan pecah dan seberapa gawat keadaannya, tanpa melelahkan setelah dua jam.

## Trigger/Kapan dipakai

- Menambah musik, efek, atau suara pasukan.
- Musik tempur terasa datar, suara bertumpuk, atau narator tertutup musik.
- Kejadian baru di simulasi belum bersuara.

## File Kunci Proyek

- `game/src/audio.js`: `AudioEngine`. Jalurnya: `master`, `musicBus`, `duck`, `sfxBus`. Fungsinya: `playMusic()`, `stopMusic()`, `stinger()`, `duckMusic()`, `play()`, `loop()`, `stopLoops()`, `say()`, `ack()`. Tabelnya: `TRIM`, `MIN_GAP`, `REGION_MUSIC`, `ACKS`.
- `game/src/battle/view.js`: `posAudio()`, `sfxAt()`, `handleEvents()`, `updateSound()` (loop melee dan derap mengikuti jumlah unit yang bertempur).
- `game/src/ui/campaign.js`: `music()` memilih musik menurut budaya pemain.
- `game/assets/audio/music/` (11 berkas) dan `game/assets/audio/sfx/` (35 berkas), format Opus dalam `.ogg`.
- `tools/audio/compose.py`, `sfx.py`, `synth.py`: pembuat suara. Butuh Python, `numpy`, dan `ffmpeg`. `tools/audio/audiocheck.py`: pemeriksa.

## Keadaan sekarang (v0.4)

| Kawasan | Musik | Catatan |
| --- | --- | --- |
| Nusantara | `nusantara` | Gamelan |
| Asia Tenggara daratan | `tenggara` | Piphat |
| Tiongkok, Korea, Jepang | `timur` | Masih satu lagu bersama; GDD meminta erhu, gayageum, shakuhachi terpisah |
| India, Persia | `selatan` | Masih satu lagu bersama |
| Stepa | `stepa` | Morin khuur |
| Pertempuran | `battle` | Satu lagu; belum mengikuti intensitas |

## Langkah Kerja Wajib

### Efek suara baru

1. Tambahkan resepnya di `tools/audio/sfx.py`, hasilkan berkasnya, dan simpan di `game/assets/audio/sfx/`.
2. Daftarkan di `TRIM` (nama di `TRIM` menentukan apa yang dimuat) dan beri `MIN_GAP` bila bisa bertumpuk.
3. Bila berasal dari pertempuran, panggil lewat `sfxAt()` di `handleEvents()`, bukan `audio.play()` langsung. Suara antarmuka memakai `data-sfx` pada tombol.
4. Suara yang sering muncul butuh 3–4 variasi dan `audio.pick()`.

### Musik kawasan baru

1. Tulis fungsi di `tools/audio/compose.py` dan daftarkan di `ALL`. Jalankan `python3 tools/audio/compose.py <nama>`.
2. Sambungan ulang harus mulus: akhir dan awal lagu bertemu tanpa klik.
3. Ubah `REGION_MUSIC`, satu nilai per budaya.
4. Tangga nada dan alat musik diperiksa lewat `historical-content-designer`; gamelan memakai laras slendro atau pelog, bukan tangga nada Barat dengan suara gong.

### Musik tempur dinamis

1. Buat lapisan dengan tempo dan panjang sama: tenang, bentrok, genting. Mulai semuanya serentak dan atur `gain` tiap lapisan; jangan memulai lagu di tengah.
2. Hitung intensitas 0–1 di `updateSound()` dari bagian unit yang bertempur, korban terbaru, dan jumlah yang kabur.
3. Haluskan: naik dalam 2–3 detik, turun dalam 8–12 detik, dengan ambang naik dan turun yang berbeda.
4. `stinger()` untuk kemenangan dan kekalahan tetap di atas lapisan.

### Narator dan jawaban pasukan

- Kalimat narator memakai `T(...)`. Jawaban pasukan ada di `ACKS` untuk kedua bahasa; jumlah kategorinya harus sama.
- Selalu sediakan jalan tanpa suara: Web Speech bisa tidak punya suara Indonesia. Informasi penting juga muncul sebagai teks.
- Frasa bahasa daerah butuh subtitel dan pemeriksaan penutur sebelum rilis.

## Anti-Pattern yang Dilarang

- Memutar suara sebelum ada klik atau tombol; peramban memblokirnya. `init()` sudah menangani ini.
- Menaikkan volume agar terdengar. Turunkan yang lain atau pakai `duckMusic()`.
- Satu suara per prajurit. Satu suara per kejadian unit.
- Memakai rekaman atau lagu yang lisensinya tidak jelas. Semua audio sekarang dibuat sendiri.
- Azan, mantra, atau bacaan suci sebagai musik latar atau efek.
- Memanggil `audio` dari `core/` atau `battle/sim.js`.

## Checklist Verifikasi

- [ ] Suara di kiri layar terdengar di kiri, dan mengecil saat kamera menjauh.
- [ ] 20 lawan 20 dengan semua senapan: tidak pecah, dan narator masih terdengar.
- [ ] Menggeser volume, mematikan narator, dan menjeda permainan langsung berpengaruh.
- [ ] Musik berputar ulang tanpa klik setelah satu putaran penuh.
- [ ] Ukuran `game/assets/audio/` dicatat sebelum dan sesudah; tidak ada berkas yang gagal dimuat di panel Network.
