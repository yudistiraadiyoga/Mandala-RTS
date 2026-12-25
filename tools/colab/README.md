# Membangun ulang aset 3D di Google Colab

[bangun_aset.ipynb](bangun_aset.ipynb) menjalankan pipeline `tools/blender` di Google Colab dan menghasilkan `mandala-aset-3d.zip`, berisi seluruh isi `game/assets/models/`. Dengan mutu 2, wajah prajurit dan bahan busana menjadi 512 px (dari 256) dan wajah miniatur peta 256 px (dari 128). Lukisan 164 tokoh tetap 512 px: di layar paling besar tampil 132 px, jadi ukuran lebih besar hanya menghabiskan memori kartu grafis.

Permainan sendiri tetap berjalan di komputer pemain. Colab hanya membuat berkasnya, sekali jalan.

1. Buka notebook di Colab dan masuk dengan akun Google sendiri. Notebook tidak meminta token, kata sandi, atau akses Google Drive.
2. Pilih **Runtime > Change runtime type > CPU** (pilih High-RAM bila paketnya ada). Pipeline ini tidak memakai GPU, tetapi mesin L4 punya 12 inti prosesor: di sana semua aset selesai dalam 111 detik, sedangkan mesin 2 inti butuh 318 detik (diukur 2026-12-25). Mesin GPU lebih cepat menghabiskan jatah.
3. Pilih **Runtime > Run all**. Berkas zip terunduh sendiri di akhir. Bila unduhan diblokir peramban, ambil dari panel berkas di kiri.
4. Ekstrak zip ke dalam folder `Mandala-RTS` dan timpa berkas lama, lalu jalankan `npm run test:3d` dan buka permainannya.

Kembali ke aset semula: `git checkout -- game/assets/models`.

Mutu juga bisa dipilih di komputer sendiri: `MANDALA_MUTU=2 npm run build:models` (PowerShell: `$env:MANDALA_MUTU=2; npm run build:models`). Tanpa variabel itu hasilnya sama persis dengan aset di Git.
