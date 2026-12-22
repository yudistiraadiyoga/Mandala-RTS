# Arah seni 2D semi-3D (2.5D)

Acuan gambar untuk Tahap 2 dan seterusnya. Keputusannya ada di [GDD](GDD.md#1-visual-25d-dan-gerak-pasukan); dokumen ini merinci cara menggambarnya. Langkah kerjanya ada di skill `art-25d-pipeline`.

## Acuan suasana

Acuannya *Iron Kings* karya @mjg.dev, menurut uraian di GDD: formasi besar yang terbaca, panah dan kavaleri yang hidup, dan panji heraldik. Yang diambil adalah suasananya. Semua gambar dibuat sendiri; aset dan tangkapan layarnya tidak disalin.

Dokumen ini disusun dari GDD dan kode, tanpa melihat langsung karya @mjg.dev. Tambahkan catatan di sini bila ada ciri tertentu yang ingin ditiru suasananya.

## Keadaan sekarang (v0.4)

Medan pertempuran masih tampak atas. Sprite digambar menghadap kanan lalu diputar ke 32 arah. Itu tidak berlaku untuk 2.5D, karena prajurit miring yang diputar akan terlihat rebah.

## Standar 2.5D

| Hal | Aturan |
| --- | --- |
| Proyeksi | `sx = x`, `sy = y·k − z`, dengan satu konstanta `k` (mulai 0,6) di satu tempat |
| Arah | 8 arah digambar; arah cermin boleh dibalik kecuali perisai dan senjata terlihat salah tangan |
| Matahari | Satu arah untuk semua: medan, kota, prajurit. Bayangan elips atau siluet miring, dicetak terpisah |
| Urutan gambar | Tanah, bayangan, mayat, lalu semua yang berdiri menurut `y` kaki, lalu proyektil, efek, panji |
| Tembok | Sisi atas dan sisi depan; bagian depan ikut urutan `y` supaya prajurit bisa berada di belakangnya |
| Modular | Kaki, badan, zirah, lengan, senjata, perisai, helm sebagai fungsi kecil dengan titik pasang yang sama |

## Anggaran gambar per frame

Diukur dengan `bench-battle.mjs --tampilan` pada 20 lawan 20 (3.740 prajurit), layar 1600×900, Desember 2026.

| Zoom | Salinan sprite sekarang | Bentuk vektor sekarang | Batas untuk 2.5D |
| --- | --- | --- | --- |
| 0,5 | 113 | 2.190 | Sprite boleh naik sampai satu per prajurit; bentuk vektor turun |
| 1 | 3.118 | 2.637 | Satu salinan per prajurit yang terlihat, ditambah satu untuk bayangan |
| 2 | 1.590 | 3.012 | sama |

- Jumlah bentuk vektor tidak boleh naik dari angka di atas. Sebagian besar perlu pindah ke atlas saat sprite miring dipasang.
- Memori atlas: `lebar sel × tinggi sel × frame × arah × 4 byte × jumlah tampilan`, paling banyak sekitar 200 MB.
- Target akhirnya tetap 60 FPS, yaitu 16,7 ms untuk simulasi dan gambar bersama-sama, di komputer pemain.

## Acuan per budaya

Kolom "Sekarang" dibaca dari `townStyle()` di `game/src/battle/townart.js`, `cityStyle()` di `game/src/ui/citysprites.js`, dan `lookOf()` di `game/src/battle/sprites.js` (v0.4). Kolom lain adalah arah dari GDD. Rincian sejarah di luar GDD diperiksa `historical-content-designer` sebelum digambar.

| Budaya (`culture`) | Kota sekarang (medan / peta) | Penanda kota 2.5D | Siluet prajurit | Perisai di `lookOf()` |
| --- | --- | --- | --- | --- |
| `nusantara` | joglo, pendopo atau masjid / `jawa`, `masjid` | Candi bentar, pendopo beratap joglo, meru bertumpuk, bata merah | Ikat kepala, mahkota untuk elite, keris di pinggang | `tameng`; Maluku `salawaku` |
| `tenggara` | atap bersusun / `wat`, `kalan` | Atap susun berujung runcing, stupa, menara bata | Gajah perang, pedang ganda, topi runcing | `round` |
| `tiongkok` | atap lengkung, halaman / `cina` | Gerbang bertingkat, tembok bata abu, pagoda | Helm berjumbai, zirah lamelar | `rattan` |
| `korea` | atap lengkung gelap / `korea` | Gerbang beratap lengkung, tembok batu rendah | Topi lebar, busur komposit, hwacha | `rattan` |
| `jepang` | atap limas, parit / `tenshu` | Tenshu bertingkat di atas alas batu miring, yagura | Kabuto, sashimono di punggung | `tate` |
| `india` | atap datar, gopuram atau kubah / `gopuram`, `dome` | Gopuram berwarna, benteng granit | Sorban, zirah rantai, gajah berzirah | `round` |
| `persia` | iwan / `persia` | Kubah pirus, portal iwan, bata pasir | Sorban di helm kerucut, kavaleri berzirah | `round` |
| `stepa` | ger, ordu / `ger` | Lingkaran ger, tiang panji, pagar kayu | Topi bulu, helm kerucut, busur berkuda | `round` |

## Panji heraldik

- Lambang tiap kerajaan dan bentuk panjinya sudah dipakai di peta kampanye (v0.4): nobori Jepang, tugh ekor kuda Stepa dan Persia, umbul-umbul Nusantara, bendera bergerigi Tiongkok dan Korea. Pakai lambang yang sama di medan pertempuran.
- Panji unit berdiri di atas urutan gambar lain, berkibar searah angin, dan condong saat pasukan bergerak.
- Bentuk panji menunjukkan budaya, warnanya menunjukkan faksi, dan lambangnya menunjukkan kerajaan.

## Pembeda yang harus terbaca pada zoom jauh

1. Siluet kepala (topi, helm, ikat kepala) lebih penting daripada detail baju.
2. Satu tanda faksi: warna pada perisai, panji, dan cincin seleksi. Warna budaya tidak boleh menyaingi warna faksi.
3. Tier 3 dibedakan bentuknya (jubah, jumbai, helm emas), bukan hanya lebih terang.
4. Panglima: jubah, helm emas, dan pengawal berpanji.

## Hati-hati

- Jangan memakai kaligrafi yang bisa dibaca, simbol suci, atau nama Tuhan pada tanah, mayat, atau tombol.
- Bangunan ibadah tidak dijadikan sasaran ledakan yang dirayakan.
- GDD meminta sashimono, tetapi panji punggung itu baru lazim pada abad ke-16. Usulkan memunculkannya di era akhir (`eraOf()` di `game/src/core/rules.js`) dan memakai panji pasukan (nobori, hata) untuk awal abad ke-15; pemilik proyek yang memutuskan.
