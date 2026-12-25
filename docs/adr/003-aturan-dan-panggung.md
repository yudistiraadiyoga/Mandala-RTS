# ADR-003: Aturan tempur tetap di JavaScript, Rust menjadi panggungnya

- **Status:** Diterima. Slice 5 digabung ke `main` pada 2026-12-25; pembagian modul diselesaikan di Wave 4
- **Tanggal:** 2026-12-24
- **Tahap:** Slice 5
- **Mengubah:** bagian "Akibat" di [ADR-002](002-rust-threejs-blender.md)

## Konteks

Slice 3 memindahkan rumus tempur ke Rust untuk dua faksi. Aturan lengkapnya (doktrin, pengepungan, api, cuaca, kiting, moral, AI, panglima) ada di `battle/sim.js`, sudah seimbang, dan diuji terhadap semua unit. Menulis ulang semuanya di Rust berarti dua tabel aturan yang harus selalu sama, padahal keseimbangannya masih akan berubah.

## Keputusan

- `game/src/battle/sim.js` tetap memutuskan siapa menang, siapa gugur, dan kapan.
- `crates/mandala-sim/src/theatre/` menerima keadaan itu 20 kali per detik dan mengatur cara terlihatnya: pasangan duel, gerak, proyektil, tubuh terlempar, mayat, pembuangan, dan LOD.
- Panggung tidak pernah mengirim apa pun kembali ke aturan.
- Laga uji di `3d.html` tetap memakai rumus versi Rust, dan kodenya dipisah supaya tidak tertukar dengan aturan permainan:

  | Modul | Isi | Dipakai |
  | --- | --- | --- |
  | `combat/` | Jam duel, kejadian darah dan percikan, nomor gerak dan wajah. Tanpa rumus tempur | Panggung dan laga uji |
  | `lab/` | Medan, unit, rumus, moral, dan AI sederhana untuk laga uji dua faksi | `3d.html` tanpa `?laga=`, `npm run bench:3d`, `test_wasm.mjs`, `test_combat3d.mjs` |
  | `theatre/` | Panggung pertempuran permainan | Semua pertempuran 3D di kampanye dan pertempuran kustom |

- `lab/` tidak mengikuti setiap aturan baru. `lab/formulas.rs` dan `lab/morale.rs` harus tetap sama dengan versi JavaScript-nya, dan `test_combat3d.mjs` menjaganya.
- Gerak disimpan sebagai matriks tulang bersama, bukan titik per model (VAT). Dengan 166 jenis pasukan, VAT per model tidak muat di GPU 1 GB.

## Akibat

- Pemain yang memilih 2.5D, 3D, atau hasil otomatis mengikuti aturan yang sama, dan simpanan tidak bergantung pada kartu grafis.
- Aturan tempur berjalan di JavaScript, jadi biayanya tetap ada di samping panggung. Angkanya dicetak oleh `npm run stress`.
- `lab/` dihapus bila adegan ukurnya sudah tergantikan `?laga=`. Sampai saat itu ia satu-satunya adegan 4.000 prajurit yang tidak dibatasi laju JavaScript.
- Pertempuran laut mengikuti pola yang sama tanpa Rust ([ADR-004](004-pertempuran-laut.md)).
- Tes `test_theatre.mjs` menjaga jumlah yang berdiri di gambar sama dengan aturan di setiap langkah.
