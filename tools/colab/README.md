# Pekerjaan berat di Google Colab

[bangun_aset.ipynb](bangun_aset.ipynb) menjalankan empat pekerjaan yang terlalu berat untuk laptop. Kodenya di [pekerjaan.py](pekerjaan.py), jadi notebook hanya berisi pengaturan. Permainan sendiri tetap berjalan di komputer pemain.

| Job | Yang dikerjakan | Hasil | Runtime |
| --- | --- | --- | --- |
| A. Aset 3D | `build:models` dengan `MANDALA_MUTU=2`, lalu `pack:models` (Meshopt). Gagal bila `game/assets/models/` lebih dari 24 MB | `mandala-pasang.zip` | CPU, High-RAM |
| B. Foto periksa | 9 budaya × tier 1, 2, 3, dan panglima dari depan dan 45°, wajah dari dekat, meja putar, benteng peta, benteng medan laga dengan tiap tingkat kerusakan, alat perang, alat kepung, kapal, dan armada 14 kapal perang. Tampil langsung di notebook | `mandala-laporan.zip` | GPU lebih cepat, CPU juga bisa |
| C. WebAssembly | Tes Rust, `wasm-pack --release` dengan LTO penuh, `wasm-opt -O4`, lalu tes WASM | `mandala-pasang.zip` | CPU |
| D. Sapuan | 16 kampanye × 300 giliran dibagi ke semua inti, laga cermin dan antarbudaya 12 benih, `test_siege`. Hasilnya tabel Markdown dan CSV kesehatan tiap kerajaan | `mandala-laporan.zip` | CPU dengan banyak inti |

## Cara pakai

1. Buka notebook di Colab dan masuk dengan akun Google sendiri. Notebook tidak meminta token, kata sandi, atau akses Google Drive.
2. Centang pekerjaan di sel 1. Untuk sekali jalan semuanya, pilih **Runtime > Change runtime type > L4**: mesinnya punya 12 inti prosesor dan kartu grafis untuk Job B. Mesin GPU lebih cepat menghabiskan jatah, jadi untuk Job C atau D saja pilih CPU.
3. Pilih **Runtime > Run all**. Berkas zip terunduh sendiri di akhir. Bila diblokir peramban, ambil dari panel berkas di kiri.
4. Ekstrak `mandala-pasang.zip` ke folder `Mandala-RTS` dan timpa berkas lama, lalu jalankan `npm run vendor` dan `npm run test:3d`. `mandala-laporan.zip` hanya untuk dibaca.

Kembali ke aset semula: `git checkout -- game/assets/models`. Aset yang dimampatkan butuh versi permainan yang berisi `game/src/render3d/glb.js`.

## Membaca hasilnya

- `periksa-visual/`: `pasukan_*.jpg`, `wajah_*.jpg`, `putar_*.gif`, `benteng_*.jpg` (miniatur peta), `laga_*.jpg` (benteng dan alat kepung di pertempuran), `alat_perang.jpg`, `alat_kepung.jpg`, `kapal.jpg`, `armada*.jpg`. Pasukannya dirakit dengan resep permainan (`look3d.js` dan `gerak.bin`), jadi yang terlihat sama dengan yang dipakai di laga. Cahayanya bukan cahaya permainan.
- `sapuan/laporan.md`, `kesehatan-kerajaan.csv` (peluang bertahan, provinsi akhir, giliran runtuh), `riwayat-wilayah.csv` (wilayah dan kas per 10 giliran), dan `laga.csv`.

## Tanpa Colab

`python3 tools/colab/pekerjaan.py C D` menjalankan pekerjaan yang sama di Linux dan menulis ke `hasil-colab/`. Satu bagian saja: `MANDALA_MUTU=2 npm run build:models` (PowerShell: `$env:MANDALA_MUTU=2; npm run build:models`), `npm run pack:models`, `npm run sweep -- --giliran 100 --benih 4`.
