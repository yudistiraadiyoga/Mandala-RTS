---
name: matched-combat-gore-director
description: Dipakai saat merancang duel tersinkronisasi 1 lawan 1 dan 2 lawan 1 MANDALA, kill-move per senjata, parry, block, riposte, stagger, dan sistem gore, yaitu semburan darah, decal darah, noda di zirah dan wajah, mayat persisten, dismemberment, ragdoll, serta pengaturan gore Off, Sedang, Penuh. Kata kunci matched combat, finisher, koreografi, eksekusi, darah, mutilasi. Bukan untuk angka rumus tempur (pakai combat-systems-architect) atau efek cuaca dan asap (pakai vfx-weather-and-atmosphere).
---

# Matched Combat & Gore Director

Rumus tempur menentukan hasil, duel memperlihatkannya. Koreografi tidak pernah mengubah siapa yang menang, dan pemain selalu bisa mengecilkan atau mematikan gore.

## Trigger/Kapan dipakai

- Menambah senjata, kill-move, dan reaksi luka.
- "Prajurit mengayun ke udara", "tusukannya tidak kena badan", "darah muncul terlambat".
- Mengubah pengaturan gore atau perilaku mayat.

## File Kunci Proyek

- `docs/design/GDD.md` "2. Kesehatan dan fatalitas": angka yang menentukan hasil.
- `game/src/battle/combat-math.js`: rumus resmi. Padanan Rust-nya `crates/mandala-sim/src/lab/formulas.rs`; `tests/sim3d/test_combat3d.mjs` membandingkan keduanya.
- `crates/mandala-sim/src/combat/duel.rs`: keadaan duel, `GAP`, `CONTACT`, dan lama tiap gerakan. `pose.rs` di sebelahnya: `Clip`, `Face`, dan bagian yang terlepas. `theatre/fight.rs`: pasangan duel di permainan.
- `tools/blender/rig.py`: 12 klip. Nama, `GAP`, dan `CONTACT` harus sama dengan Rust.
- `game/src/render3d/gore.js`: `LEVELS` dan semua tampilan darah.
- `docs/architecture/engine-3d.md`: kontrak array dan anggaran.
- `game/src/ui/settings.js`: tempat pengaturan gore. Teksnya lewat `T()` dengan terjemahan Inggris.

## Alur duel

| Keadaan | Berikutnya | Ditentukan oleh |
| --- | --- | --- |
| Mendekat dan siaga | Serang | Giliran serang dan jarak senjata |
| Serang | Tangkis, tahan perisai, hindar, atau kena | Peluang kena; gagal berarti pembelaan yang cocok dengan perlengkapan |
| Kena, tidak mematikan | Luka, zirah aus, goyah | Kerusakan setelah zirah |
| Kena, lethality terpicu | Kill-move | Lethality; korban sudah pasti gugur sejak saat ini |
| Tangkis | Balasan atau kembali siaga | Dadu simulasi |

Dadu dilempar **sebelum** animasi dimulai. Animasi dipilih dari hasilnya.

## Tingkat gore

| Isi | Off | Sedang | Penuh |
| --- | --- | --- | --- |
| Semburan darah | Debu dan percikan | Kecil | Penuh, searah senjata |
| Decal tanah dan noda zirah | Tidak ada | Ada, tipis | Menumpuk |
| Anggota tubuh terlepas | Tidak ada | Hanya helm dan perisai | Ada |
| Mayat | Memudar | Tetap | Tetap, dengan panah dan tombak tertancap |

Bawaan untuk pemain baru adalah Sedang. Tingkat gore hanya dibaca tampilan; hasil laga dan sidik jari simulasi identik di ketiga tingkat.

## Langkah Kerja Wajib

1. Tulis duel sebagai tabel: penyerang, senjata, sasaran, jarak, sudut, frame kena, durasi. Satu baris satu koreografi.
2. Kedua prajurit dikunci pada satu titik temu dan memakai jam yang sama. Jarak dan sudut awal dicapai lewat langkah kaki, bukan lompatan posisi.
3. Mulai dari satu pasangan (tombak lawan pedang) sampai benar, baru tambah senjata.
4. Batasi pasangan aktif dan sediakan jalan keluar: lawan mati, unit kabur, atau perintah mundur melepaskan pasangan dalam satu langkah.
5. Kejadian gore keluar sebagai antrean angka (jenis, posisi, arah, kekuatan) dari Rust. Pada kejadian yang sama tampilan menyalakan darah, suara, dan ekspresi.
6. Decal, mayat, dan potongan tubuh memakai cincin berukuran tetap; yang tertua diganti. Ukurannya mengikuti anggaran.
7. Ragdoll hanya hiasan: dihitung tampilan setelah prajurit gugur, terbatas puluhan sekaligus, dan tidak kembali ke simulasi.
8. Periksa perlahan pada kecepatan 0,25: ujung senjata menyentuh badan tepat pada frame kena.

## Anti-Pattern yang Dilarang

- Koreografi yang membuat prajurit kebal, atau menunda kematian sampai animasi selesai.
- Peluang lethality ditulis ulang di sini. Angkanya milik `combat-systems-architect`.
- Gore pada warga sipil, tawanan, atau anak-anak, dan kill-move yang mempermainkan simbol agama.
- Darah sebagai satu-satunya tanda kena. Pada tingkat Off pemain tetap harus tahu pukulan masuk.
- Partikel atau decal tanpa batas jumlah.

## Checklist Verifikasi

- [ ] Sidik jari laga sama pada gore Off, Sedang, dan Penuh.
- [ ] Rata-rata lama laga dan pemenang tetap sejalan dengan `node tests/sim/sim_battle.mjs`.
- [ ] Tidak ada pasangan yang macet setelah lawannya mati atau kabur.
- [ ] Rekaman tiap kill-move pada kecepatan 0,25 dilampirkan.
- [ ] `npm run bench:3d` tetap 60 FPS saat bentrokan terbesar dengan gore Penuh.
