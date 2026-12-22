---
name: vfx-weather-and-atmosphere
description: Dipakai saat menambah atau memperbaiki efek visual pertempuran MANDALA, misalnya hujan monsun dan tanah berlumpur, kabut, asap mesiu, lintasan dan bayangan panah, percikan benturan senjata, debu kavaleri, api menjalar, ledakan meriam, darah, dan guncangan kamera. Kata kunci VFX, partikel, particles, weather, rain, fog, smoke, dust, fire, screen shake. Bukan untuk menggambar prajurit atau kota (pakai art-25d-pipeline) atau pengaruh cuaca pada angka tempur (pakai combat-systems-architect).
---

# VFX, Weather and Atmosphere

Efek menjelaskan apa yang baru terjadi. Bila sebuah efek menutupi formasi atau menurunkan FPS, efek itu dikurangi.

## Trigger/Kapan dipakai

- Pertempuran terasa datar, atau tembakan dan terjangan tidak terasa.
- Menambah cuaca, api, atau efek untuk mekanik baru.
- Efek terlalu ramai, berat, atau membuat pusing.

## File Kunci Proyek

- `game/src/battle/view.js`:
  - `handleEvents()`: mengubah kejadian simulasi (`clash`, `charge`, `volley`, `impact`, `rout`, `elephant`, `gendead`, `end`) menjadi suara, partikel, guncangan.
  - `jolt()`: guncangan kamera, mati bila `audio.settings.shake` dimatikan.
- `game/src/battle/scene.js`:
  - `puff()`, `sparks()`, `debris()`, `muzzle()`, `update()`: isi `this.parts`, dengan angin menurut musim.
  - `missiles()`: proyektil dengan lengkungan dan bayangan. `effects()`: asap, debu, ledakan. `weather()`: hujan, kabut, vinyet.
  - `stampCorpses()`: mencetak ke kanvas medan.
- `game/src/battle/sim.js`: `ev()` (paling banyak 400 kejadian antre), `effects`, `projectiles`; `rainFail` untuk mesiu.
- `game/src/battle/terrain.js`: `T.rain`, `T.fog`. `game/src/battle/terrainart.js`: `paintGround()`.
- `game/src/ui/settings.js`: tempat sakelar baru.

## Keadaan sekarang

Sudah ada debu, asap yang terbawa angin, percikan, kilat laras, ledakan, tanah terlempar, lumpur, darah, hujan, kabut, vinyet, dan guncangan yang bisa dimatikan. **Belum ada** api menjalar (Tahap 4).

## Langkah Kerja Wajib

1. Tentukan pemicunya. Bila butuh data baru, tambahkan kejadian lewat `ev({ t, x, y, ... })` di `sim.js`. Tampilan membaca; simulasi tidak menunggu.
2. Pilih tempat menggambar:

   | Sifat efek | Tempat |
   | --- | --- |
   | Menetap (lumpur, bekas ledakan, tanah hangus) | Dicetak ke kanvas medan, seperti `stampCorpses()` |
   | Singkat di dunia (debu, percikan) | `this.parts`, ruang dunia |
   | Menutupi layar (hujan, kabut) | Ruang layar, setelah unit |

3. Beri anggaran: partikel per kejadian, umur, dan batas total. Di bawah zoom 0,6 kurangi atau lewati.
4. Cetak bentuk lembut (asap, api, debu) ke sprite kecil sekali, lalu pakai `drawImage` dengan `globalAlpha`. Jangan membuat gradien per partikel.
5. Pakai arah angin yang sama untuk asap, hujan, api, dan panji. Turunkan dari musim: barat meniup ke timur, timur meniup ke barat.
6. `Math.random()` boleh di `view.js` dan `scene.js`, karena tidak memengaruhi simulasi.
7. Pasangkan efek dengan suara di `handleEvents()`, dengan jeda asap setelah kilat laras.
8. Uji pada adegan paling ramai: 20 lawan 20, hujan, semua senapan menembak.

### Resep utama

- **Hujan dan lumpur:** genangan dan jejak dicetak bertahap ke kanvas medan di tempat unit lewat. Perlambatan gerak adalah urusan `speedMul()` dan dikerjakan bersama `combat-systems-architect`.
- **Asap mesiu:** gumpalan bertahan 5–8 detik, menipis dan bergeser oleh angin. Jangan sampai menutupi panji unit.
- **Panah:** bayangan di tanah, batang di lengkungan. Kelompokkan satu salvo menjadi satu `Path2D` atau satu `stroke`.
- **Api:** sumbernya grid api di simulasi (Tahap 4). Tampilan hanya menggambar sel yang menyala.
- **Guncangan:** `Math.max(this.shake, n)`, bukan penjumlahan; hanya untuk kejadian dekat kamera; meluruh di bawah 0,4 detik.

## Anti-Pattern yang Dilarang

- Efek yang mengubah hasil laga atau dipanggil dari dalam `step()`.
- `shadowBlur`, `filter: blur`, atau gradien baru per partikel.
- Kabut yang menyembunyikan musuh di layar padahal simulasi tidak memedulikannya, atau sebaliknya.
- Guncangan terus-menerus saat banyak meriam menembak.
- Darah berlebihan. Sasaran pemain 16 tahun ke atas; tetap seperti lukisan.

## Checklist Verifikasi

- [ ] Kawan, lawan, dan panji masih terbaca di adegan paling ramai (tangkapan layar).
- [ ] `bench-battle.mjs --tampilan` sebelum dan sesudah; `parts` tidak melewati batasnya.
- [ ] Guncangan dan kilat berkurang bila `prefers-reduced-motion` aktif atau sakelar pengaturan dimatikan.
- [ ] `node tests/sim/sim_battle.mjs` tidak berubah bila hanya tampilan yang disentuh.
- [ ] Jeda permainan juga menghentikan partikel (`update()` di `scene.js` memakai waktu yang dijeda).
