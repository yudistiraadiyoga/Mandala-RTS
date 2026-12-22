# Selisih GDD dan kode yang sudah diketahui

Dicatat terhadap v0.4 (Desember 2026). Baris dihapus dalam commit yang menyelesaikannya. Jangan memilih sendiri mana yang benar bila angkanya memengaruhi permainan: tanyakan ke pemilik proyek.

| Topik | GDD | Kode | Tempat |
| --- | --- | --- | --- |
| Menang penaklukan | 60 provinsi + 3 ibu kota | 55 provinsi + 3 ibu kota | `VICTORY` di `game/js/core/turn.js` |
| Menang Mandala | 10 vassal + pengaruh di dua kawasan | 8 vassal + Wibawa 80 | sama |
| Menang dagang | 50% jalur dagang + 100.000 emas | 8 mitra dagang + 200.000 emas | sama |
| Skala ketertiban | Rusuh di bawah −50 | Skala −10..10, rusuh pada ≤ −4 | `provinceOrder()` di `game/js/core/rules.js`, `worldUpdate()` di `turn.js` |
| Kesepakatan diterima | Total ≥ 0 | `score > 0` | `evaluate()` di `game/js/core/diplomacy.js` |
| Batas waktu tempur | 40 menit | 1200 detik | `timeLimit` di `game/js/battle/sim.js` |
| Tingkat bangunan | 1–5 | Maksimal 3 | `BUILDINGS` di `game/js/data/buildings.js` |
| Teknologi | Sekitar 25 per pohon | 4 per pohon | `TECHS` di `game/js/data/buildings.js` |
| Trait penguasa "ketertiban" | Teks menyebut ±10 | Efeknya ±1 | `REALM_TRAITS` di `game/js/data/figures.js`, `provinceOrder()` |
| Engine | Rekomendasi Godot 4 | HTML5 + launcher Go | Terdaftar sebagai "Keputusan terbuka" di GDD |

Bukan selisih, melainkan rencana: semua hal di tabel "Urutan pengerjaan" yang berstatus belum mulai.
