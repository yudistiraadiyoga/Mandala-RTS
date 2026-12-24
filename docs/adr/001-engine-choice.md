# ADR-001: Tetap memakai HTML5 Canvas dan launcher Go sampai Tahap 5 selesai

- **Status:** Digantikan oleh [ADR-002](002-rust-threejs-blender.md)
- **Tanggal:** 2026-12-22
- **Tahap:** berlaku untuk Tahap 2–5
- **Diputuskan oleh:** menunggu pemilik proyek

## Konteks

GDD merekomendasikan Godot 4, tetapi prototipe v0.4 yang bisa dimainkan dibuat dengan HTML5 Canvas, JavaScript tanpa dependensi, dan launcher Go. GDD mencatat pilihan engine sebagai keputusan terbuka. Tahap 2 akan menulis ulang tampilan pertempuran, jadi pindah engine setelahnya berarti menggambar dua kali.

Angka saat ini, di kontainer 4 inti tanpa GPU, untuk 20 lawan 20 (sekitar 3.700 prajurit): simulasi rata-rata 1,5 ms per langkah dan gambar 18–23 ms per frame. Angka di komputer pemain dengan GPU belum diukur.

## Pilihan

| Pilihan | Untung | Rugi | Biaya balik arah |
| --- | --- | --- | --- |
| A. HTML5 Canvas + launcher Go | Semua kode dan tes terpakai; simulasi jalan di Node dan CI; perubahan langsung terlihat | Canvas 2D bisa tidak cukup untuk ribuan sprite 2.5D; Steam dan konsol butuh pekerjaan tambahan | Sedang: simulasi dan data bisa diterjemahkan, tampilan ditulis ulang |
| B. HTML5 + renderer WebGL | Seperti A, dengan ribuan sprite dalam sedikit panggilan gambar | Renderer pertempuran ditulis ulang; launcher tetap bergantung pada browser | Rendah: hanya `view.js` dan `sprites.js` |
| C. Pindah ke Godot 4 sekarang | MultiMesh, ekspor ke banyak platform, alat animasi | Simulasi, UI, dan tes ditulis ulang; Tahap 2 tertunda | Tinggi |

## Keputusan

Usulan: pilihan A, dengan B sebagai langkah berikut bila tolok ukur tidak tercapai. Pindah ke B bila setelah satu budaya selesai digambar 2.5D dan diatlas, 20 lawan 20 tidak mencapai 60 FPS di komputer pemain. Tinjau C setelah Tahap 5, sebelum menyiapkan rilis luas.

## Akibat

- Berkas yang berubah: tidak ada sekarang.
- Dampak ke save dan ke hasil otomatis: tidak ada.
- Syarat supaya B dan C tetap terbuka: simulasi tetap headless seperti di [simulation-spec.md](../architecture/simulation-spec.md).
- Bagian GDD yang harus diperbarui setelah diterima: "Teknis" dan "Keputusan terbuka".
- Bukti yang masih dibutuhkan: `bench-battle.mjs --tampilan` di komputer pemain dengan GPU.
