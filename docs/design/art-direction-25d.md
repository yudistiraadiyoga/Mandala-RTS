# Arah seni 2D semi-3D (2.5D)

Acuan gambar untuk Tahap 2 dan seterusnya. Keputusannya ada di [GDD](GDD.md#1-visual-25d-dan-gerak-pasukan); dokumen ini merinci cara menggambarnya. Langkah kerjanya ada di skill `art-25d-pipeline`.

## Acuan suasana

Acuannya *Iron Kings* karya @mjg.dev, menurut uraian di GDD: formasi besar yang terbaca, panah dan kavaleri yang hidup, dan panji heraldik. Yang diambil adalah suasananya. Semua gambar dibuat sendiri; aset dan tangkapan layarnya tidak disalin.

Dokumen ini disusun dari GDD dan kode, tanpa melihat langsung karya @mjg.dev. Tambahkan catatan di sini bila ada ciri tertentu yang ingin ditiru suasananya.

## Keadaan sekarang (Tahap 2)

Medan pertempuran dan peta kampanye sudah miring. Prajurit digambar dari boneka 3D sederhana (`Rig` di `game/src/battle/sprites.js`) untuk setiap arah, lalu disimpan di atlas. Bangunan, tembok, dan pohon kedua layar berasal dari satu berkas, `game/src/ui/arch25d.js`, dan panjinya dari `game/src/ui/heraldry.js`.

## Standar 2.5D

| Hal | Aturan |
| --- | --- |
| Proyeksi | `sx = x`, `sy = y·k − z`, `k` = 0,62 di `game/src/battle/projection.js`; peta kampanye memakai 0,8 supaya nama kota tetap terbaca |
| Arah | Setiap arah (`DIRS`) digambar sendiri; tidak ada cermin, jadi perisai selalu di tangan kiri |
| Matahari | Satu arah untuk semua: medan, kota, prajurit. Bayangan elips atau siluet miring, dicetak terpisah |
| Urutan gambar | Tanah, bayangan, mayat, lalu semua yang berdiri menurut `y` kaki, lalu proyektil, efek, panji |
| Tembok | Sisi atas dan sisi depan; bagian depan ikut urutan `y` supaya prajurit bisa berada di belakangnya |
| Modular | Kaki, badan, zirah, lengan, senjata, perisai, helm sebagai fungsi kecil dengan titik pasang yang sama |

## Anggaran gambar per frame

Diukur dengan `bench-battle.mjs --tampilan` pada 20 lawan 20 (3.740 prajurit), layar 1600×900, di kontainer tanpa GPU, Desember 2026. Waktu gambar hanya untuk perbandingan; di komputer dengan GPU belum diukur.

| Zoom | v0.4: sprite / vektor / waktu | Tahap 2: sprite / vektor / waktu |
| --- | --- | --- |
| 0,5 | 113 / 2.190 / 24,1 ms | 3.714 / 140 / 23,6 ms |
| 1 | 3.118 / 2.637 / 27,9 ms | 3.445 / 132 / 25,7 ms |
| 2 | 1.590 / 3.012 / 21,5 ms | 1.472 / 59 / 14,0 ms |

- Batas: satu salinan per prajurit yang terlihat, dan bentuk vektor tidak naik dari kolom Tahap 2.
- Memori atlas: `lebar sel × tinggi sel × frame × arah × 4 byte × jumlah tampilan`, paling banyak sekitar 200 MB.
- Target akhirnya tetap 60 FPS, yaitu 16,7 ms untuk simulasi dan gambar bersama-sama, di komputer pemain.

## Acuan per budaya

Semua penanda di tabel ini sudah digambar di `archStyle()` dan `landmark()` (`game/src/ui/arch25d.js`) serta `head()` dan `shieldPlate()` (`game/src/battle/sprites.js`). Rincian sejarah di luar GDD diperiksa `historical-content-designer` sebelum digambar.

| Budaya (`culture`) | Penanda kota | Siluet prajurit | `shieldType` |
| --- | --- | --- | --- |
| `nusantara` | Candi bentar, pendopo beratap joglo, meru bertumpuk, bata merah; untuk Islam masjid beratap tumpang dan menara bata | Ikat kepala, mahkota untuk elite, keris di pinggang | `tameng`; Maluku `salawaku`; Kalimantan `talawang` |
| `tenggara` | Atap susun berujung runcing, stupa, menara bata | Gajah perang, pedang ganda, topi runcing | `dang` |
| `tiongkok` | Gerbang bertingkat, tembok bata abu, pagoda | Helm berjumbai, zirah lamelar | `rotan` |
| `korea` | Gerbang beratap lengkung, tembok batu rendah | Topi lebar, busur komposit, hwacha | `rotan` |
| `jepang` | Kediaman gubernur militer beratap kulit kayu, paviliun bertingkat berlapis emas, tembok tanah berplester, menara jaga kayu (tenshu baru lazim setelah 1570-an) | Kabuto, sashimono di punggung | belum ada unit berperisai |
| `india` | Gopuram berwarna, benteng granit; untuk Islam kubah lebar dengan empat kubah kecil di sudut, tanpa menara | Sorban, zirah rantai, gajah berzirah | `dhal` |
| `persia` | Kubah pirus, portal iwan, bata pasir | Sorban di helm kerucut, kavaleri berzirah | `dhal` |
| `stepa` | Lingkaran ger, tiang panji, pagar kayu; untuk Buddha Mahayana (Tibet) rumah batu beratap datar, stupa bertingkat, tenda hitam | Topi bulu, helm kerucut, busur berkuda | belum ada unit berperisai |

## Panji heraldik

- Lambang tiap kerajaan dan bentuk panjinya dipakai di peta kampanye dan medan pertempuran: nobori Jepang, tugh ekor kuda Stepa dan Persia, umbul-umbul Nusantara, bendera bergerigi Tiongkok dan Korea.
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
