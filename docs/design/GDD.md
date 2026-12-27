# MANDALA: Perang Kerajaan Asia — Game Design Document

Dec 18, 2026 · @fefe

## Ringkasan & visi

MANDALA adalah game grand strategy untuk PC dengan tampilan 2D semi-3D (2.5D). Pemain memimpin satu kerajaan Asia mulai tahun 1405, membangun dan memperluas wilayah di peta kampanye turn-based, lalu memimpin langsung pertempuran real-time dengan formasi, moral, dan medan.

**Kalimat jual:** “Total War untuk Asia — dari armada jung Majapahit sampai kavaleri stepa Mongol, dalam satu peta.”

### Pilar desain

1. **Asia yang beragam.** Setiap kelompok budaya bermain berbeda: gajah perang, pemanah berkuda, armada jung, prajurit samurai, meriam awal. Tidak ada faksi yang sekadar ganti warna.
2. **Kekuasaan ala Mandala.** Kekuatan memancar dari ibu kota dan melemah di pinggiran. Upeti, vassal, dan pengaruh sama penting dengan merebut kota.
3. **Laut dan musim.** Angin monsun menentukan kapan armada bisa berlayar. Jalur rempah dan jalur sutra menjadi urat nadi ekonomi.
4. **Pertempuran yang terbaca.** Kamera miring 2.5D dengan formasi yang jelas membuat keputusan taktis jelas: formasi, sayap, cadangan, moral. Kemenangan datang dari rencana, bukan klik cepat.

### Target & platform

| Aspek | Keputusan |
| --- | --- |
| Pemain | Usia 16+, penggemar Total War, Crusader Kings, Age of Empires; pemain Asia yang ingin melihat sejarah kawasannya sendiri |
| Platform | PC (Windows, Linux, macOS) lewat Steam dan itch.io |
| Mode | Single-player kampanye dan custom battle; multiplayer battle setelah rilis |
| Durasi | Kampanye penuh 20–40 jam; satu pertempuran 10–25 menit |
| Bahasa | Indonesia dan Inggris sejak awal |

## Keputusan desain inti (acuan resmi implementasi)

Bagian ini memuat keputusan yang berlaku mulai v0.4. Jika bagian lain di dokumen ini atau di [riset mekanik Total War](total_war_mechanics_deep_dive.md) berbeda, bagian inilah yang berlaku. Rumus lengkap ada di dokumen riset; di sini hanya pilihan yang sudah diputuskan.

### Arah 3D (berlaku mulai 23 Desember 2026)

Tampilan game pindah ke **3D realistis** dengan Rust, Three.js, dan Blender. Alasannya ada di [ADR-002](../adr/002-rust-threejs-blender.md). Bagian 1 di bawah tetap berlaku untuk versi 2.5D sampai versi 3D menggantikannya; ciri budaya dan gerak organiknya berlaku untuk keduanya.

- **Peta kampanye:** daratan 3D kontinu ala *Shogun 2*, gerak bebas dengan Action Points, Zone of Control, dan bangunan ekonomi terpisah yang bisa dijarah.
- **Wajah:** setiap tokoh dan prajurit punya wajah yang terlihat, berbeda per kawasan, dengan ekspresi yang mengikuti keadaannya. Helm tidak menutupi muka.
- **Duel:** prajurit bertempur berpasangan, 1 lawan 1 atau 2 lawan 1, dengan tangkisan, balasan, dan kill-move. Hasilnya ditentukan rumus di bagian 2, bukan animasinya.
- **Gore:** semburan darah, noda, mayat persisten, dan anggota tubuh terlepas, dengan pilihan Off, Sedang, dan Penuh di menu.
- **Benteng:** tembok, menara, gerbang, dan alat kepung tiap budaya dibuat seukuran prajurit, dan kerusakannya terlihat bertahap: utuh, retak, rusak, runtuh.
- **Wajib:** 60 FPS dengan sekitar 4.000 prajurit.

### 1. Visual 2.5D dan gerak pasukan

- Rendering pindah dari top-down datar ke **perspektif miring 2.5D**: Y-sorting, bayangan searah matahari, bukit dan tembok yang punya tinggi serta sisi depan dan atas. Acuan: *Iron Kings* (instagram.com/mjg.dev), dengan fokus pada formasi besar yang terbaca, panah dan kavaleri yang hidup, dan panji heraldik.
- **Kota unik per budaya:** candi bentar dan pendopo (Nusantara), pagoda dan atap lengkung (Tiongkok, Korea), kediaman gubernur militer dan paviliun bertingkat (Jepang), gopuram (India), kubah pirus (Persia/Timuriyah), ger dan ordu (Mongol), rumah batu dan stupa bertingkat (Tibet). Bangunan harus sudah ada atau lazim pada 1405–1555.
- **Prajurit berproporsi semi-3D** (kaki, badan, zirah, lengan, senjata, perisai, helm) dengan perlengkapan khas budaya: kabuto dan sashimono (Jepang), ikat kepala, mahkota, dan tameng lengkung (Nusantara), helm berjumbai dan tameng rotan (Ming, Joseon), sorban dan zirah gajah (India, Persia), topi bulu dan helm kerucut (Mongol). Panglima punya jubah, helm emas, dan pengawal berpanji.
- **Wajib:** sprite digambar sekali ke atlas offscreen per kombinasi budaya, faksi, kelas, tier, arah, dan frame animasi. Target 60 FPS dengan ribuan prajurit.
- **Gerak organik:** steering di atas jalur A\*. Barisan memutar (*wheeling*) secepat prajurit terluarnya, balik kanan di tempat, menyempit otomatis di gerbang, arungan, dan celah batu, lalu melebar lagi; di hutan dan rawa barisan merenggang. Kavaleri AI melakukan *cycle charge*; pemanah berkuda menjaga jarak sambil menembak.

### 2. Kesehatan dan fatalitas (gaya *Total War: Pharaoh*)

| Mekanik | Keputusan |
| --- | --- |
| Peluang kena jarak dekat | `clamp(35% + MA_eff − MD_eff, 8%, 90%)`; MD −40% dari samping, −75% dari belakang |
| Zirah | Menahan acak 50–100% dari nilai zirah (batas 200); kerusakan tembus zirah (AP) lewat penuh; kerusakan dasar minimal 1 |
| Lethality | Setiap serangan dan proyektil punya peluang membunuh seketika; zirah menurunkannya, tetapi tidak pernah sampai 0% |
| Degradasi zirah | Zirah unit terkikis selama bertempur jarak dekat atau dihujani proyektil |
| Terjangan | Bonus meluruh linier selama 13 detik; massa menentukan peluang menjatuhkan lawan |
| Bracing | Tombak yang siap menghapus bonus terjangan dari depan dan memantulkan sebagian kerusakannya |
| Kelelahan | 6 tingkat, dari Fresh sampai Exhausted |
| Moral | Rata-rata bergulir, ditambah shock, kabur berantai, dan gajah yang mengamuk |

### 3. Populasi berkelas (gaya *Divide et Impera*)

| Kelas | Dipakai untuk | Sifat |
| --- | --- | --- |
| Bangsawan / Elite | Unit tier 3 (Samurai, Bhayangkara, kavaleri bangsawan) | Tumbuh lambat; kehilangan elite terasa lama |
| Rakyat / Warga | Milisi dan reguler (tier 1–2) | Sumber utama prajurit dan pajak |
| Lokal taklukan / Asing | 74 pasukan khas wilayah (AOR) | Terikat pada provinsi asalnya |

Rekrutmen dan pemulihan prajurit mengurangi populasi kelas terkait secara nyata.

- Tiap provinsi punya batas per kelas dari ukuran kota dan bangunannya (pemerintahan untuk Bangsawan, pertanian untuk Rakyat, ibadah untuk Lokal). Kelas yang kosong pulih 1,5% (Bangsawan), 3% (Rakyat), dan 2,5% (Lokal) dari batasnya tiap giliran.
- Unit yang gugur hanya bisa diisi lagi dari kelas yang sama. Di luar negeri, isi ulang datang dari provinsi asal dengan setengah kecepatan. Pasukan khas wilayah hanya bisa diisi dari wilayah asalnya.
- Rakyat yang habis mengurangi pajak sampai 35%. Kota yang kelaparan atau dikepung kehilangan 4% rakyat tiap giliran. Unit yang dibubarkan memulangkan 90% orangnya.
- Garnisun terdiri dari 1 unit, ditambah 1 per tingkat pemerintahan dan 2 per tingkat tembok. Ibu kota punya 3 unit pengawal istana lagi. Unit garnisun tidak memakai populasi. Angka garnisun ada di `game/src/data/siege.js`, sisanya di `game/src/data/population.js`.

### 4. Spionase: agen di peta

Keputusannya adalah **empat agen di peta kampanye** (Telik Sandi, Duta, Pemuka Agama, Saudagar), bukan *undercover network* yang disarankan dokumen riset. Kuota tiap jenis dibatasi oleh bangunan dan teknologi. Rinciannya ada di bagian [Agen](#agen).

### 5. Trait berbasis data

- Trait faksi, bangunan awal, serta perang, vassal, dan perjanjian dagang awal ada di `game/src/data/factions.js`. Daftar efek dan trait panglima ada di `game/src/data/traits.js`. Kode simulasi tidak boleh berisi aturan untuk faksi tertentu; peristiwa sejarah di `core/events.js` adalah pengecualian.
- Setiap faksi, termasuk faksi kecil dan faksi peristiwa, punya trait.
- Panglima punya tiga lapis trait: **khas** (tokoh sejarah utama), **bawaan** (panglima prosedural, menurut budaya), dan **diperoleh** (dari riwayat perang).

### Urutan pengerjaan

| Tahap | Isi | Status |
| --- | --- | --- |
| 1 | Migrasi repo, trait berbasis data, konsistensi bahasa, kas AI | Selesai dikerjakan, menunggu konfirmasi |
| 2 | Visual 2.5D, detail prajurit, gerak organik, kiting pemanah berkuda | Selesai dikerjakan, lolos gerbang uji |
| 3 | Rumus tempur, kelelahan, moral, formasi dan taktik budaya | Selesai dikerjakan, lolos gerbang uji |
| 4 | Pengepungan lintas giliran, alat kepung, api, *capture points* | Selesai dikerjakan, lolos gerbang uji |
| 5 | Populasi berkelas, diplomasi poin dan *Quick Deal*, politik internal, agen | Selesai dikerjakan, lolos gerbang uji |
| Slice 1 | Pondasi 3D: Rust ke WebAssembly, Three.js, empat skill 3D, 4.000 prajurit | Selesai |
| Slice 2 | Skrip Blender: wajah dan prajurit modular untuk dua faksi, potret 3D | Selesai |
| Slice 3 | Pertempuran 3D: duel, rumus tempur di Rust, gore, formasi budaya | Selesai |
| Slice 4 | Peta kampanye 3D kontinu | Selesai |
| Slice 5 | Delapan budaya, 158 unit, 164 tokoh, uji beban akhir | Selesai |
| Wave 1–2 | Audit 2026-12-25: performa hutan, pelabuhan, gore, prajurit enam budaya, dan benteng skala medan laga | Selesai |
| Wave 3 | Laut: Zone of Control armada, pertempuran laut 2.5D dan 3D, pernikahan politik, dan Portugis 1511 | Selesai |
| Wave 4 | Sapuan banyak benih, keseimbangan kerajaan dan armada, status ADR-003, dan dokumen 3D | Selesai dikerjakan, menunggu konfirmasi |

## Status prototipe (v0.4)

Prototipe yang bisa dimainkan sudah ada di versi 0.4: file Mandala.exe untuk Windows 10/11, dimainkan lokal tanpa internet. Game dibuat dengan HTML5 Canvas dan JavaScript, dibungkus launcher Go yang membuka jendela aplikasi Edge dan menyimpan save di %AppData%\\MANDALA\\saves.

| Versi | Isi utama |
| --- | --- |
| v0.4 | Trait semua kerajaan dan panglima berbasis data; arsitektur kota dan prajurit berbeda per budaya; sprite cache; kiting pemanah berkuda; catatan kejadian mengikuti bahasa aktif; AI tidak lagi menimbun emas |
| v0.3 | Bahasa Inggris sebagai bawaan dan Bahasa Indonesia sebagai pilihan; 74 pasukan khas di 41 wilayah ala Rome 2; 164 tokoh sejarah untuk 27 kerajaan |
| v0.2 | Gerakan prajurit lebih halus, UI baru bergaya naskah lontar dan prada emas, musik latar per budaya, efek suara, narator dan jawaban pasukan |
| v0.1 | Kampanye 153 provinsi dengan 12 kerajaan yang bisa dimainkan, pertempuran real-time 2D, AI, simpan/muat, pertempuran kustom |

Sesudah v0.4, dan belum dirilis: versi 3D, pertempuran laut, pernikahan politik, dan kedatangan Portugis. Belum ada: multiplayer.

## Latar & era

Kampanye dimulai tahun 1405 dan berakhir paling lambat 1555. Tahun 1405 dipilih karena Asia sedang berubah serentak: Timur wafat saat bergerak ke Tiongkok, armada Zheng He mulai berlayar, dan Majapahit terbelah oleh Perang Paregreg. Setiap faksi langsung punya krisis dan peluang.

### Waktu

- **1 giliran = 1 musim monsun (6 bulan):** Musim Barat (Okt–Mar) dan Musim Timur (Apr–Sep).
- **Maksimum 300 giliran.** Kondisi kemenangan normalnya tercapai di giliran 150–200.
- Karakter menua satu tahun setiap dua giliran.

### Cakupan peta

Peta membentang dari Herat dan Samarkand di barat sampai Jepang di timur, dari stepa Mongolia di utara sampai Maluku dan Timor di selatan. Peta dibagi ke empat kawasan:

| Kawasan | Isi utama | Karakter medan |
| --- | --- | --- |
| Nusantara | Jawa, Sumatra, Semenanjung Malaya, Kalimantan, Sulawesi, Maluku | Kepulauan, selat, hutan hujan, gunung api |
| Asia Tenggara daratan | Lembah Irawadi, Chao Phraya, Mekong, pesisir Dai Viet dan Champa | Sungai besar, sawah, hutan, perbukitan |
| Asia Timur | Tiongkok Ming, Korea, Jepang | Dataran padat kota, tembok, pegunungan, laut pedalaman |
| Asia Selatan & Tengah | Dekkan, India Utara, Khorasan, Transoksania, stepa Mongolia | Gurun, stepa, dataran tinggi, sungai Indus–Gangga |

### Event sejarah dinamis

Event di bawah dipicu oleh kondisi, bukan tanggal pasti. Jika pemain sudah mengubah sejarah, event bisa batal atau berubah bentuk.

| Perkiraan tahun | Event | Dampak gameplay |
| --- | --- | --- |
| 1405 | Wafatnya Timur | Faksi Timuriyah mulai dengan perang suksesi; ketertiban turun |
| 1404–1406 | Perang Paregreg | Majapahit mulai dengan pemberontak Blambangan di wilayah timur |
| 1405–1433 | Pelayaran Zheng He | Armada Ming singgah di pelabuhan; peluang upeti dan dagang |
| 1406–1407 | Ming menyerbu Dai Viet | Dai Viet terancam diduduki; peluang gerakan perlawanan |
| 1418–1427 | Pemberontakan Lam Sơn | Bila Đại Việt sudah jatuh atau menjadi vassal, Lê Lợi mengangkat senjata: Đại Việt berdiri kembali dengan 13 pasukan dan langsung memerangi penguasanya. Tidak terjadi bila Đại Việt masih merdeka atau dimainkan pemain |
| 1467 | Perang Ōnin | Jepang pecah menjadi klan-klan; faksi baru muncul |
| 1475 | Bangkitnya Demak | Pesisir utara Jawa memberontak dari pusat Majapahit |
| 1526 | Babur menyeberang ke India | Faksi Mughal muncul di utara jika India Utara lemah |
| 1511 (opsional) | Kedatangan armada Portugis | Ancaman dari luar di Selat Malaka; bisa dimatikan di menu kampanye baru agar game murni Asia. Lihat [Kedatangan Portugis](#kedatangan-portugis) |

### Kedatangan Portugis

Tahun 1509 kapal Portugis singgah di Malaka, dan tahun 1511 armada perang datang di bawah Afonso de Albuquerque. Angkanya di `game/src/data/portugis.js`; pilihan "Portugis 1511" ada di menu kampanye baru.

- Sasarannya Malaka, siapa pun penguasanya saat itu. Bila kota itu sedang dikepung pihak lain, armada menunggu.
- Mereka hanya mengincar kota pelabuhan dan hidup dari armadanya. Selama memegang pelabuhan, bala bantuan kecil datang setiap tahun.
- Setelah 8 giliran tanpa kota, armadanya pulang dan lawan-lawannya mendapat Wibawa. Armada kedua datang sekali lagi 12 giliran kemudian.
- Bila Malaka jatuh, saudagar Muslim memindahkan dagangannya ke bandar kesultanan lain.
- Tanpa intervensi pemain, mereka merebut pelabuhan dalam 10 dari 16 benih uji (2026-12-25).

## Faksi

Game rilis dengan 12 faksi yang dapat dimainkan, tiga per kawasan, ditambah faksi yang muncul lewat event dan sekitar 30 faksi kecil yang dikendalikan AI.

### Faksi yang dapat dimainkan

| Faksi | Kawasan | Ibu kota awal | Gaya main | Ciri khas | Kesulitan |
| --- | --- | --- | --- | --- | --- |
| Majapahit | Nusantara | Trowulan | Kekaisaran maritim, jaringan vassal | Armada jung besar; bonus upeti dari vassal | Sedang |
| Kesultanan Malaka | Nusantara | Malaka | Dagang dan diplomasi | Pajak pelabuhan tertinggi; bonus pengaruh di Selat Malaka | Sulit |
| Ayutthaya | AT daratan | Ayutthaya | Ekspansi darat lembah sungai | Gajah perang; panen padi berlimpah | Mudah |
| Dai Viet | AT daratan | Thăng Long | Bertahan, lalu ekspansi ke selatan | Senjata api awal; bonus bertahan di hutan dan bukit | Sulit |
| Ava | AT daratan | Inwa | Perang panjang dengan tetangga | Pasukan sungai; gajah; bonus rekrut cepat | Sedang |
| Ming | Asia Timur | Nanjing | Raksasa birokrasi | Pasukan terbesar dan senjata api; korupsi +18% di semua lingkar | Sedang |
| Joseon | Asia Timur | Hanseong | Bertahan dan teknologi | Pemanah terbaik; kapal tempur berlapis | Sedang |
| Keshogunan Ashikaga | Asia Timur | Kyōto | Mempertahankan kesatuan Jepang | Samurai elit; risiko pecah menjadi klan | Sulit |
| Timuriyah | Asia Tengah | Samarkand | Penaklukan cepat | Kavaleri berat dan pengepungan; mulai dengan perang suksesi | Sulit |
| Mongol Utara | Asia Tengah | Karakorum | Nomaden penyerbu | Pemanah berkuda; tanpa kota tetap, pasukan adalah ibu kota | Sulit |
| Vijayanagara | Asia Selatan | Vijayanagara | Kaya dan berbenteng | Kota benteng terkuat; gajah; kekayaan berlian | Mudah |
| Kesultanan Bahmani | Asia Selatan | Gulbarga | Perang terus-menerus di Dekkan | Kavaleri bayaran; bonus rekrut tentara bayaran | Sedang |

### Faksi yang muncul lewat event

- **Demak** — muncul dari pesisir utara Jawa jika Majapahit lemah.
- **Mughal** — muncul di Kabul lalu menyerbu India Utara sekitar 1526.
- **Klan-klan Jepang** — muncul setelah Perang Ōnin jika Ashikaga gagal menjaga ketertiban.
- **Gerakan perlawanan** — muncul di wilayah mana pun yang diduduki dengan ketertiban sangat rendah.

### Faksi kecil (AI saja)

Contoh: Hanthawaddy, Champa, Lan Xang, Samudera Pasai, Ternate, Gowa, Kesultanan Delhi, Oirat, Ryukyu. Faksi kecil memberi pemain sasaran awal, calon vassal, dan sekutu.

## Peta kampanye

Peta kampanye terbagi menjadi 153 provinsi dan punya dua tampilan: peta 3D kontinu dan peta 2.5D. Pemain memilihnya di menu.

### Aturan peta 3D

- **Gerak:** satu langkah peta 2.5D bernilai 100 Action Points. Biaya per jarak mengikuti medan, jalan, angin, lumpur, dan salju. Sungai besar hanya bisa diseberangi di jembatan atau arungan.
- **Zone of Control:** pasukan musuh di darat dan kota musuh yang bergarnisun menahan gerak di sekitarnya.
- **Bangunan ekonomi:** sawah, pelabuhan, tambang, tempat ibadah, dan pos dagang berdiri di luar kota. Menjarah memberi emas dan menghentikan bangunan 3 giliran; membakar memberi lebih sedikit emas, menghentikannya 7 giliran, dan menurunkan satu tingkat.
- **Armada di laut:** pasukan yang menyeberang berhenti di laut sebagai armada. Armada musuh menjaga perairan dalam radius 18 satuan peta: yang masuk ke dalamnya berhenti dan bisa dicegat. Armada kawan dalam radius 24 ikut bertempur.
- **Pelabuhan:** semua provinsi pesisir punya tempat pelabuhan; Mazandaran memakai Laut Kaspia yang tertutup, jadi kapalnya tidak bisa mencapai laut lain.

Angkanya ada di `game/src/data/geo.js`. Bentuk alamnya disusun dari daftar pegunungan, sungai, dan gunung api, bukan dari data elevasi satelit.

### Struktur wilayah

- **Provinsi** berisi 1 kota utama dan 1–3 pemukiman kecil (desa, pelabuhan, tambang, pos dagang).
- **Kota utama** punya tembok dan slot bangunan; pemukiman kecil tanpa tembok tapi menghasilkan sumber daya khusus.
- **Menguasai semua pemukiman** dalam satu provinsi memberi bonus provinsi dan bisa mengeluarkan dekret lokal.
- **Zona laut** menghubungkan pelabuhan; jalur dagang laut digambar di peta dan bisa diblokade.

### Urutan satu giliran

1. Laporan awal giliran: pendapatan, event, perubahan musim.
2. Pengelolaan kota: bangunan, pajak, rekrutmen.
3. Diplomasi: tawaran dari dan ke faksi lain.
4. Gerak pasukan, armada, dan agen.
5. Pertempuran: dimainkan real-time, atau diselesaikan otomatis.
6. Akhir giliran: AI faksi lain bergerak.

### Pasukan & armada

- Satu pasukan berisi maksimal 20 unit dan wajib dipimpin jenderal. Satu armada berisi maksimal 20 kapal.
- **Sikap pasukan:** berbaris biasa, berbaris paksa (gerak +40%, tidak bisa menyerang), menyergap, menjarah, dan berkemah berbenteng.
- Pasukan naik kapal di pelabuhan, satu unit satu kapal. Tidak ada kapal yang direkrut terpisah: budaya dan kelas unit menentukan kapalnya.
- **Blokade:** armada musuh dalam radius 22 satuan dari pelabuhan menghentikan pendapatan pelabuhan dan pasokan kota yang dikepung.
- Perang laut, blokade, dan badai hanya ada di kampanye dengan peta 3D. Kampanye 2.5D bergerak per provinsi, jadi pasukannya tidak pernah berhenti di laut.

### Musim monsun

- **Musim Barat (Okt–Mar):** angin ke timur. Hujan lebat di Jawa dan Asia Tenggara daratan; musim dingin di Asia Timur dan stepa.
- **Musim Timur (Apr–Sep):** angin ke barat. Musim kering di Nusantara; banjir sungai besar di Asia Tenggara daratan dan India.
- Berlayar searah angin menambah jarak tempuh 50%; melawan angin mengurangi 50%.
- Di utara lintang 7° (Laut Arab, Teluk Benggala, Laut Tiongkok), angin pertempuran laut mengikuti monsun barat daya pada April–September dan timur laut pada Oktober–Maret. Tambahan jarak berlayar di peta tetap memakai aturan timur-barat yang sederhana di atas.
- Pada musim Timur, badai bisa merusak armada yang berhenti di Laut Arab, Teluk Benggala, dan Pasifik barat. Pelaut ulung lebih tahan.

### Logistik & atrisi

- Pasukan di wilayah sendiri atau sekutu mendapat suplai penuh.
- Di wilayah musuh, persediaan berkurang tiap giliran. Saat habis, unit kehilangan prajurit setiap giliran.
- Atrisi tambahan: hutan tropis saat musim hujan, gurun, dan stepa saat musim dingin. Unit lokal kebal terhadap atrisi medan asalnya.

### Kondisi kemenangan

| Jenis kemenangan | Syarat |
| --- | --- |
| Penaklukan | Menguasai 60 provinsi termasuk ibu kota tiga faksi besar saingan |
| Mandala | Memiliki 10 vassal aktif dan pengaruh tertinggi di dua kawasan |
| Perdagangan | Menguasai 50% jalur dagang dan menyimpan 100.000 keping emas |

Setiap faksi juga punya satu tujuan sejarah unik, misalnya Majapahit menyatukan Nusantara atau Dai Viet mengusir pasukan Ming.

## Ekonomi, pembangunan & teknologi

Ekonomi berjalan dengan dua mata uang utama, emas dan pangan, ditambah sumber daya strategis yang membuka unit tertentu. Dagang antarkawasan adalah sumber kekayaan terbesar, sehingga jalur laut dan jalur sutra layak diperebutkan.

### Sumber daya

| Sumber daya | Kegunaan | Contoh asal |
| --- | --- | --- |
| Emas | Membangun, merekrut, membayar upkeep, suap | Pajak, dagang, upeti |
| Pangan | Pertumbuhan penduduk dan suplai pasukan | Sawah, ladang, perikanan |
| Kuda | Syarat unit kavaleri | Stepa Mongolia, Khorasan, Dekkan |
| Gajah | Syarat unit gajah perang | Ayutthaya, Ava, Vijayanagara, Sri Lanka |
| Besi | Syarat infanteri dan kavaleri berat | Tambang di Tiongkok, India, Jawa |
| Sendawa | Syarat unit dan bangunan mesiu | Tiongkok, India Utara |
| Kayu jati | Syarat kapal besar | Jawa, Burma, Siam |
| Barang dagang | Dijual lewat jalur dagang | Rempah Maluku, lada Sumatra, sutra dan porselen Tiongkok, kain India |

Sumber daya strategis bisa didapat dari wilayah sendiri atau lewat perjanjian dagang. Memutus pasokan kuda atau sendawa lawan adalah strategi yang sah.

### Pendapatan

- **Pajak tanah** dari penduduk; makin tinggi pajak, makin rendah ketertiban.
- **Pajak pelabuhan** dari kapal dagang yang singgah; dipengaruhi monsun.
- **Jalur dagang** dengan faksi lain; nilainya tergantung barang dan jarak.
- **Upeti** dari vassal setiap giliran.

### Bangunan

Setiap kota punya 4–8 slot bangunan sesuai ukuran penduduknya. Bangunan naik dari tingkat 1 sampai 5.

| Rantai | Contoh bangunan | Fungsi |
| --- | --- | --- |
| Pemerintahan | Keraton, istana, kantor gubernur | Membuka tingkat kota, mengurangi korupsi |
| Militer | Barak, kandang kuda, kandang gajah, bengkel mesiu | Merekrut dan meningkatkan unit |
| Maritim | Dermaga, galangan jung, pelabuhan dagang | Kapal, pendapatan pelabuhan |
| Pertanian | Sawah irigasi, lumbung, bendungan | Pangan dan pertumbuhan |
| Kepercayaan | Candi, masjid, vihara, kuil, pura | Menyebarkan kepercayaan, ketertiban |
| Pertahanan | Pagar kayu, tembok batu, benteng meriam | Kekuatan saat dikepung |

Nama dan gambar bangunan berbeda per kelompok budaya, tetapi fungsinya memakai data yang sama.

### Teknologi

- Tiga pohon teknologi: **Militer**, **Pemerintahan**, dan **Maritim**, masing-masing sekitar 25 teknologi.
- Tiap kelompok budaya punya 5 teknologi unik, misalnya kapal berlapis untuk Joseon atau pemanah berkuda lanjutan untuk Mongol.
- **Difusi:** teknologi yang sudah dimiliki tetangga atau mitra dagang menjadi 30% lebih murah. Mesiu menyebar dari Tiongkok ke seluruh Asia lewat mekanik ini.
- Tiga era: **Era Kerajaan** (awal), **Era Mesiu** (sekitar 1450), dan **Era Kekaisaran** (sekitar 1500). Era baru membuka bangunan tingkat 4–5 dan unit akhir.

## Diplomasi, kepercayaan & Sistem Mandala

Sistem Mandala adalah mekanik inti yang membedakan game ini dari Total War: kekuasaan melemah makin jauh dari ibu kota, jadi kerajaan besar lebih stabil bila memakai vassal daripada menguasai langsung semua kota.

### Sistem Mandala

Jarak diukur dalam giliran gerak dari ibu kota, bukan garis lurus. Jalur laut dan jalan yang dibangun memperpendek jarak.

| Lingkar | Jarak dari ibu kota | Efek pada kota yang dikuasai langsung |
| --- | --- | --- |
| Inti | 0–2 giliran | Korupsi rendah, ketertiban +, rekrut unit elite |
| Tengah | 3–5 giliran | Korupsi sedang, ketertiban normal |
| Luar | 6+ giliran | Korupsi tinggi, ketertiban −, risiko pemberontakan |

**Wibawa** adalah nilai prestise faksi. Wibawa naik dari kemenangan, bangunan monumen, dan upeti yang diterima. Wibawa turun karena kekalahan, kehilangan ibu kota, dan gagal melindungi vassal.

**Vassal** membayar upeti tiap giliran dan bisa diminta mengirim pasukan. Kesetiaan vassal tergantung Wibawa pusat. Jika Wibawa jatuh, vassal di lingkar luar bisa memisahkan diri atau pindah ke pusat lain.

### Diplomasi

- **Nilai kesepakatan** ditampilkan sebagai angka; kesepakatan diterima jika totalnya 0 atau lebih. AI memakai angka yang sama. Angka lengkap ada di `game/src/data/diplomacy.js`.
- **Meja perundingan** menampung banyak butir dari kedua pihak: damai, dagang, pakta non-agresi (20 giliran), akses militer, aliansi pertahanan, aliansi militer, vassal, upeti ke Ming, emas, emas per giliran (10 giliran), provinsi, dan sumber daya (10 giliran). Setiap butir menampilkan nilai dan alasannya.
- ***Quick Deal* (Kesepakatan Cepat)** menampilkan kesediaan semua kerajaan untuk tujuh jenis perjanjian dalam satu tabel. Satu klik menandatangani, dan tombol penyeimbang mengisi emas yang kurang.
- ***Reliability* (Keandalan)**, 0 sampai 100, bergerak pelan ke 80. Menyerang sekutu −40, melanggar pakta −30, melanggar gencatan senjata atau berperang dengan pemberi pinjaman −25, menolak panggilan sekutu −15, dan gagal membayar −25. Di bawah 60, setiap janji kita dinilai lebih rendah.
- **Pengaman:** janji emas per giliran paling banyak 25% pendapatan, tanda tangan saja tidak bisa dijual mahal, perjanjian yang baru dibatalkan tidak bisa langsung ditandatangani lagi, dan ibu kota tidak bisa dijual.
- Kerajaan jauh enggan menjadi vassal atau sekutu. Kerajaan besar hanya tunduk jika tuannya jauh lebih kuat.
- **Koalisi:** kerajaan yang menguasai 30 provinsi atau lebih bisa diserang bersama oleh para tetangganya, paling sering sekali tiap 24 giliran.
- **Pernikahan politik** adalah butir di meja perundingan. Kedua pihak mendapat +18 hubungan dan +2 Wibawa selama 60 giliran; satu kerajaan paling banyak punya 3 ikatan. Istana menilai lebih rendah lamaran dari kerajaan jauh, lemah, atau berbeda agama. Memerangi besan mengurangi Keandalan 30 dan Wibawa 8.
- **Klaim takhta:** saat penguasa berganti, besannya mendapat klaim selama 12 giliran. Klaim menambah nilai tuntutan menjadi vassal (+35), dan kota yang direbut lebih tenang (+3 ketertiban selama 10 giliran). AI yang punya klaim lebih berani berperang. Ming dan Portugis tidak ikut pernikahan politik.
- Sikap setiap faksi terhadap pemain terlihat sebagai angka dengan daftar alasan (misalnya “+20 mitra dagang”, “−30 merebut kota kami”), supaya keputusan AI bisa dibaca.
- **Misi upeti ke Ming:** faksi mana pun bisa mengirim misi upeti ke Ming. Hasilnya bonus dagang besar dengan Tiongkok, tetapi Wibawa sendiri turun. Ming mendapat Wibawa setiap misi yang diterima.

### Kepercayaan & budaya

- Kepercayaan di game: Hindu–Buddha, Islam, Buddha Theravada, Buddha Mahayana dan Konfusianisme, Shinto–Buddha, serta kepercayaan stepa.
- Setiap provinsi punya campuran kepercayaan dan budaya penduduk. Kepercayaan dan budaya yang sama dengan penguasa menambah ketertiban.
- Kepercayaan menyebar lewat bangunan ibadah, jalur dagang, dan agen. Toleransi bisa dipilih sebagai kebijakan untuk menahan penurunan ketertiban.
- Semua kepercayaan dirancang setara dan dihormati: tidak ada yang lebih kuat secara mekanik, dan tidak ada konten yang merendahkan kepercayaan mana pun.

### Ketertiban publik

| Menaikkan ketertiban | Menurunkan ketertiban |
| --- | --- |
| Garnisun di kota | Pajak tinggi |
| Bangunan ibadah dan balai hukum | Kelaparan |
| Kepercayaan dan budaya yang sama | Kepercayaan atau budaya berbeda |
| Gubernur dengan sifat adil | Lingkar Mandala luar dan korupsi |
| Kemenangan dan perayaan | Penjarahan dan kekalahan |

Ketertiban di bawah −50 memicu kerusuhan. Jika berlangsung 3 giliran, pemberontak muncul sebagai pasukan dan bisa membentuk gerakan perlawanan.

## Pertempuran real-time

Pertempuran dimainkan dengan kamera miring 2.5D, hingga 20 unit per pihak, masing-masing berisi 40–160 prajurit. Kemenangan ditentukan oleh moral: pasukan jarang dibantai habis, mereka kabur saat semangatnya patah.

### Alur pertempuran

1. **Penempatan:** pemain menata unit di zona awal, memilih formasi dan taktik jenderal.
2. **Pertempuran:** pemain memberi perintah secara real-time. Single-player bisa dijeda kapan saja dan dipercepat 0,5× sampai 3×.
3. **Akhir:** satu pihak kabur seluruhnya atau batas waktu habis (default 40 menit; jika habis, pihak bertahan menang).
4. **Hasil:** tawanan, korban, pengalaman unit, dan Wibawa kembali ke peta kampanye.

### Medan

Peta pertempuran dibuat dari medan di titik pertemuan pasukan di peta kampanye.

| Medan | Efek |
| --- | --- |
| Sawah dan rawa | Semua unit lambat; kavaleri kehilangan daya hantam |
| Hutan | Pemanah kurang akurat; unit tersembunyi bisa menyergap |
| Bukit | Unit di tempat tinggi dapat bonus serangan dan jangkauan |
| Sungai | Hanya bisa diseberangi di arungan atau jembatan |
| Stepa dan gurun | Terbuka, ideal untuk kavaleri; stamina cepat habis di gurun |
| Kota | Jalan sempit, tembok, menara; kavaleri lemah |

Rumus tempur, kelelahan, dan moral mengikuti [Keputusan desain inti](#2-kesehatan-dan-fatalitas-gaya-total-war-pharaoh).

### Statistik unit

Setiap unit punya: serangan jarak dekat, pertahanan, daya hantam, zirah, kerusakan senjata (biasa dan tembus zirah), jangkauan dan amunisi, kecepatan, stamina, dan moral. Tiap prajurit punya kesehatan sendiri, dan tiap senjata punya peluang membunuh seketika serta jeda antarpukulan. Tombak mendapat +20 serangan dan kerusakan lawan kavaleri dan gajah.

### Proyektil

- Sebaran tembakan membesar menurut jarak dan mengecil menurut akurasi, dihitung dari luas dan jarak kalibrasi tiap senjata.
- Perisai ringan menahan 35% proyektil, perisai berat 55%. Hanya dari depan, dan tidak berlaku untuk meriam dan roket.
- Panah, busur silang, dan roket melengkung melewati kawan. Senapan dan meriam menembak datar: bukit, tembok, atau kawan di garis tembak menahannya. Proyektil yang meleset ke tengah pertarungan jarak dekat kadang mengenai kawan.
- Penunggang yang bergerak, hutan, dan barisan longgar mengurangi peluang kena.

### Hubungan antarunit

- **Tombak** mengalahkan kavaleri dari depan.
- **Kavaleri** mengalahkan pemanah dan unit yang diserang dari samping atau belakang.
- **Pemanah dan senapan** melemahkan infanteri lambat sebelum bentrok.
- **Gajah perang** menghancurkan kavaleri dan barisan infanteri, tetapi bisa panik oleh api atau suara mesiu dan mengamuk ke pasukan sendiri.
- **Meriam** kuat melawan tembok dan barisan padat, lemah jika didekati.

### Moral

Moral punya empat tahap: **Siap**, **Goyah**, **Kabur**, dan **Bubar**. Unit yang kabur bisa dihimpun kembali oleh jenderal; unit yang bubar keluar dari pertempuran.

| Menaikkan moral | Menurunkan moral |
| --- | --- |
| Jenderal berada dekat | Diserang dari samping atau belakang |
| Berada di tempat tinggi | Jenderal tewas |
| Unit elite atau berpengalaman | Unit kawan di dekatnya kabur |
| Lawan mulai kabur | Kelelahan dan korban besar |

Unit goyah saat moral di bawah 12, lalu kabur setelah 8 detik berturut-turut di bawah 0 atau seketika saat jatuh di bawah −22. Setiap kali dihimpun kembali, moral dasarnya turun 10; kabur kedua kalinya berarti bubar.

### Formasi & taktik jenderal

| Formasi | Untuk | Untung | Rugi |
| --- | --- | --- | --- |
| Dinding perisai/tombak | Tombak dan infanteri berperisai | Bertahan +15, tangkis +20%, siap tombak ×2 | Sangat lambat, tidak bisa lari |
| Barisan longgar | Semua kecuali gajah dan meriam | Korban proyektil turun 30–60% | Bertahan −8, serang −6, terjangan yang diterima +30% |
| Baji | Kavaleri | Terjangan +25% | Bertahan −6 |
| Kotak berongga | Infanteri jarak dekat | Tidak punya samping atau belakang | Tidak bergerak (perintah jalan atau serang membukanya menjadi barisan), lebih mudah kena proyektil |

Dua saklar bisa dipakai bersama formasi: **Jaga jarak** (penembak mundur sendiri lalu menembak lagi) dan **Jaga posisi** (tidak mengejar yang kabur).

Taktik budaya dipilih saat penempatan. Pasukan langsung ditata menurut bentuknya, dan bonusnya tumbuh selama posisi unit yang sebenarnya memenuhi semua syarat.

| Taktik | Budaya | Syarat | Bonus penuh |
| --- | --- | --- | --- |
| Supit Urang | Nusantara | Dua sayap lebih maju dari inti yang berisi dua infanteri | Sayap: serang +7, terjangan +8, moral +4. Inti: bertahan +7, moral +5 |
| Garuda Nglayang | Nusantara | Sayap lebar, sepertiga kekuatan di inti, panglima di inti | Inti: serang +5, bertahan +5, moral +6. Sayap: bertahan +5, moral +4 |
| Tulughma | Stepa, Persia | Tiga unit berkuda, sayap lebar, dua unit melewati garis lawan | Berkuda: serang +6, terjangan +8, moral +5. Isi ulang −12% |
| Tembok Perisai & Busur Silang | Tiongkok, Korea | Dua penembak di belakang barisan infanteri yang rapat | Infanteri: bertahan +5, moral +4. Penembak: isi ulang −14%, moral +4 |
| Serbuan Samurai & Yari | Jepang | Ada yari, infanteri rapat, separuhnya menyerang serentak | Infanteri: serang +6, terjangan +12, moral +6 |

Asia Tenggara daratan dan India belum punya taktik.

### Cuaca & waktu

- **Hujan:** senjata mesiu sering gagal menembak; jangkauan busur turun.
- **Kabut:** jarak pandang pendek, sergapan lebih mudah.
- **Malam:** hanya bisa dipilih oleh jenderal dengan sifat tertentu; moral semua unit turun.

### Pengepungan

Angka lengkap ada di `game/src/data/siege.js`.

**Di peta kampanye**

- Pasukan di depan kota musuh boleh langsung **menyerbu** atau **mengepung**. Mengepung menghabiskan sisa gerak, tetapi tidak merebut kota. Pengepungan berakhir jika semua pasukan pengepung pergi atau kalah.
- **Pangan kota:** 3 giliran, ditambah 1 per tingkat pertanian dan 0,4 per tingkat kota. Pelabuhan yang tidak diblokade membuat pangan habis separuh lebih lambat. Lumbung kosong berarti garnisun menyusut 15% per giliran, dan kota menyerah tiga giliran kemudian.
- **Meter eskalasi (ala *Attila*), 0 sampai 3,** naik sekitar 0,75 per giliran, lebih cepat dengan meriam dan lebih lambat melawan tembok tinggi:

| Tahap | Akibat |
| --- | --- |
| 0 Baru dikepung | Kota masih utuh |
| 1 Kelaparan | Garnisun menyusut 4% per giliran |
| 2 Tembok retak | Sebagian tembok sudah runtuh saat penyerbuan dimulai |
| 3 Kota terbakar | Menara rusak dan api sudah menyala saat penyerbuan dimulai |

- **Alat kepung** dibuat satu per satu: tangga (4 poin, paling banyak 3), pendobrak (8, paling banyak 2), menara kepung (14, paling banyak 2), terowongan (18, paling banyak 2). Poin per giliran bergantung pada jumlah orang dan meriam. Alat hanya milik pihak yang mengepung.
- Kota terkepung tidak bisa merekrut atau membangun, dan pendapatannya berkurang separuh.
- **Keluar menyerang** (*sally out*) boleh sekali per giliran. **Pasukan bantuan** melawan pengepung di luar tembok, dan garnisun menyerang dari belakang garis pengepung.

**Di medan pertempuran**

| Benteng | Budaya | Sifat |
| --- | --- | --- |
| Tembok batu dan menara | Tiongkok, Korea, India, Persia | Paling tahan. Butuh meriam, pendobrak, tangga, atau terowongan |
| Kastel berteras | Jepang | Lereng tanah dan tembok kayu berplester. Mulai tingkat 2 ada dua lapis. Infanteri bisa memanjat tanpa tangga, tetapi lelah dan sebagian jatuh |
| Kota bata dan kayu berparit | Nusantara, Asia Tenggara | Parit memaksa serangan lewat jembatan gerbang. Pagar dan rumah mudah terbakar |
| Lingkar gerobak ordu | Stepa | Hampir tanpa tembok. Pembelanya bertempur di lapangan |

- Setiap ruas tembok, gerbang, dan menara punya HP sendiri. Kota bisa direbut tanpa artileri: infanteri tetap bisa mendobrak gerbang, hanya lebih lama.
- Menara menembak sendiri. Garnisun di atas gerbang menuang **minyak panas**.
- **Titik rebut:** gerbang, menara, dan pusat kota. Menguasai pusat selama 120 detik memenangkan penyerbuan. Hitungan berhenti selama pusat diperebutkan.
- **Api** menjalar menurut arah angin musim dan bahan bakar. Hujan monsun meredamnya. Jika lebih dari 35% rumah hangus, satu bangunan kota turun setingkat.
- AI penyerang mencari celah atau gerbang terlemah, lalu menyerbu habis-habisan jika 35 detik tidak ada kemajuan. AI pembela menjaga titik yang terancam dan mundur ke pusat.

### Pertempuran laut

Pertempuran laut memakai simulasi sendiri ([ADR-004](../adr/004-pertempuran-laut.md)) dan bisa dimainkan di 2.5D maupun 3D. Angkanya di `game/src/data/naval.js`.

- **Kapal:** 14 jenis. Tiap budaya punya satu kapal layar dan satu kapal dayung, misalnya jong dan lancaran (Nusantara) atau maengseon dan geomseon (Joseon). Unit tombak dan pedang naik kapal dayung; pemanah, meriam, kavaleri, dan panglima naik kapal layar. Portugis memakai nau dan karavel, keduanya kapal layar. Bangsa stepa menyewa dau dan terrada.
- **Angin:** kapal layar melaju 1,5 kali lebih cepat dengan angin dari belakang dan melambat saat melawan angin. Kapal dayung tidak terpengaruh, tetapi pendayungnya lelah. Panah yang terbang searah angin lebih sering kena daripada yang melawan angin. Arah angin mengikuti musim, wilayah, dan arah datangnya serangan di peta.
- **Tiga sikap:** Tembak (Z), Tubruk (X), dan Naik kapal (C). Tubrukan paling kuat ke lambung samping. Saat naik kapal, geladak yang lebih tinggi untung, dan pasukan di atasnya bertempur dengan rumus jarak dekat yang sama seperti di darat.
- **Meriam kapal** zaman ini kecil: tiap kapal membawa mesiu untuk 8 salvo, dan pelurunya merobek layar serta menggerus lambung, bukan menenggelamkan sekali tembak. Setelah mesiu habis, kapal kembali mengandalkan panah dan geladak.
- **Panah api** membakar layar dan geladak, tetapi membunuh lebih sedikit orang dan lemah saat hujan.
- **Mutu kapal mengikuti mutu pasukannya.** Kapal milisi lambungnya 70% dan meriamnya setengah kapal pasukan reguler, dengan tempat pemanah lebih sempit; kapal pasukan elite lebih kokoh dan bermeriam lebih banyak. Angkanya `GRADE`.
- **Sewa kapal:** selama di laut, tiap kapal layar disewa 30 emas dan tiap kapal dayung 18 emas per giliran. Biayanya tampil di panel armada dan di rincian pendapatan. Portugis memakai kapalnya sendiri, jadi tidak menyewa.
- **Akhir laga:** kapal bisa tenggelam, direbut, atau lari. Kapal rampasan memberi emas, dan sebagian awak kapal karam selamat.
- **Hasil otomatis** menjalankan simulasi yang sama dengan AI di kedua pihak, jadi tidak ada rumus terpisah.

### Penyelesaian otomatis

Pertempuran bisa diselesaikan otomatis. Hasil dihitung dari kekuatan unit (biaya kali bobot kelas `worth`, disetel dari 260 pertempuran simulasi), kecocokan senjata kedua pihak (memakai rata-rata rumus tempur yang sama, dibatasi ×0,75–1,33), kemampuan jenderal, medan, dan sedikit unsur acak. Hasil otomatis sedikit lebih buruk daripada bermain bagus secara manual, agar memimpin langsung tetap bernilai.

## Roster unit

Unit dikelompokkan ke 8 kelompok budaya Asia, ditambah Portugis sebagai kelompok kesembilan yang datang tahun 1511. Setiap kelompok Asia punya 12–16 unit darat dan 2 jenis kapal. Unitnya terbagi ke tiga tingkat: milisi, reguler, dan elite. Faksi dalam satu kelompok berbagi sebagian besar unit, ditambah 2–3 unit khusus faksi.

| Kelompok budaya | Faksi | Inti pasukan | Unit khas | Kelemahan |
| --- | --- | --- | --- | --- |
| Nusantara | Majapahit, Malaka, Demak | Infanteri tombak dan perisai, pemanah | Bhayangkara (pengawal elite), meriam cetbang, kapal jung dan penjajap | Kavaleri sedikit dan lemah |
| Asia Tenggara daratan | Ayutthaya, Ava, Dai Viet | Infanteri tombak, pemanah busur silang | Gajah perang, pendekar pedang ganda, senapan awal Dai Viet | Kavaleri ringan saja; gajah mahal |
| Tiongkok | Ming | Tombak, busur silang, perisai rotan | Senapan tangan, roket panah api, kapal harta | Moral unit milisi rendah |
| Korea | Joseon | Pemanah busur komposit | Hwacha (peluncur roket banyak), kapal berlapis | Infanteri jarak dekat sedang |
| Jepang | Ashikaga, klan-klan | Ashigaru tombak dan pemanah | Samurai pedang, samurai pemanah berkuda, senapan teppo (setelah 1543) | Jumlah pasukan kecil, upkeep mahal |
| India Selatan & Dekkan | Vijayanagara, Bahmani | Infanteri pedang dan perisai, pemanah | Gajah berzirah, kavaleri bayaran Persia dan Arab | Kuda harus diimpor |
| Persia–Turkik | Timuriyah, Mughal | Kavaleri berat dan pemanah berkuda | Ahli pengepungan, meriam dan senapan Mughal | Infanteri lemah; armada nyaris tidak ada |
| Stepa | Mongol Utara, Oirat | Pemanah berkuda ringan | Kavaleri bangsawan berat, pengintai stepa | Tidak bisa mengepung kota dengan baik; hanya kapal sewaan |
| Portugis | Portugis (Estado da Índia) | Pikeman, rodeleiro, dan espingardeiro | Fidalgo berzirah pelat, meriam falcão, nau dan karavel | Hanya mengincar pelabuhan; bala bantuan sedikit dan jauh; tidak bisa dimainkan di kampanye |

### Prinsip keseimbangan

- Setiap faksi punya satu kekuatan jelas dan satu kelemahan yang bisa dimanfaatkan lawan.
- Unit khas mahal dan dibatasi jumlahnya (misalnya maksimal 4 unit gajah per pasukan).
- Angka statistik disimpan di file data, bukan di kode, supaya penyeimbangan bisa diubah tanpa membangun ulang game.
- Pasukan tembak milisi berharga 280 emas, dan busur silang Tiongkok 380 karena regunya 120 orang. Dengan harga lama (210 dan 320), pasukan tembak milisi mengalahkan pemanah terlatih pada jumlah emas yang sama.
- Nama unit memakai istilah asli dengan keterangan bahasa Indonesia dan Inggris di tooltip.

### Ukuran kesehatan kampanye

Semua kerajaan dijalankan AI. "Sebelum" adalah versi Wave 4 (2026-12-25), "Sesudah" versi dengan sewa kapal dan pemberontakan Lam Sơn (2026-12-27). Kerajaan yang menjadi vassal dihitung bertahan. Dengan 16 benih, selisih di bawah sekitar 20 poin persen belum tentu nyata.

| 16 benih, 300 giliran, peta 3D | Sebelum | Sesudah |
| --- | --- | --- |
| Ayutthaya bertahan, giliran 100 | 69% | 88% |
| Ayutthaya bertahan, giliran 200 | 44% | 69% |
| Ming bertahan, giliran 100 | 100% | 94% |
| Ming bertahan, giliran 200 | 100% | 88% |
| Majapahit bertahan, giliran 100 | 100% | 100% |
| Majapahit bertahan, giliran 200 | 100% | 100% |
| Kerajaan hidup, giliran 100 | 36.4 | 37.9 |
| Kerajaan hidup, giliran 200 | 32.8 | 33.7 |
| Kerajaan hidup, giliran 300 | 29.6 | 29.6 |
| Provinsi kerajaan terbesar (rata-rata / tertinggi), giliran 100 | 34 / 50 | 31 / 53 |
| Provinsi kerajaan terbesar (rata-rata / tertinggi), giliran 200 | 39 / 57 | 37 / 61 |
| Provinsi kerajaan terbesar (rata-rata / tertinggi), giliran 300 | 42 / 61 | 40 / 60 |
| Perang per kampanye | 226 | 220 |
| Pertempuran darat per kampanye | 924 | 824 |
| Pertempuran laut per kampanye | 30 | 31 |
| Blokade per kampanye | 125 | 121 |
| Malaka bertahan, giliran 100 | 44% | 94% |
| Đại Việt bertahan, giliran 100 | 25% | 81% |
| Ava bertahan, giliran 100 | 69% | 69% |
| Joseon bertahan, giliran 100 | 69% | 88% |
| Vijayanagara bertahan, giliran 100 | 88% | 81% |
| Timuriyah bertahan, giliran 100 | 100% | 100% |
| Ashikaga bertahan, giliran 100 | 100% | 88% |
| Bahmani bertahan, giliran 100 | 63% | 75% |
| Mongol Utara bertahan, giliran 100 | 25% | 56% |

- Ming tetap kerajaan terbesar di 11 dari 16 kampanye, karena sudah memulai dengan wilayah terluas. Rata-rata wilayahnya 28 provinsi di giliran 100 (sebelumnya 34) dan 33 dari 138 di giliran 300 (sebelumnya 34).
- Masih lemah: Mongol Utara (31% hidup di giliran 300) dan Đại Việt setelah giliran 200 (44% di giliran 300).

### Pasukan khas wilayah

Peta dibagi menjadi 41 wilayah rekrutmen, mengikuti sistem Rome 2. Setiap wilayah punya 1–2 prajurit khas, total 74 unit, sehingga roster lengkap berisi 166 unit (84 unit inti budaya, 74 unit khas wilayah, dan 8 unit Portugis).

- Siapa pun yang menguasai provinsi di wilayah itu bisa merekrut prajurit khasnya, termasuk kerajaan penakluk. Contohnya, Majapahit yang merebut Palembang dapat merekrut Pendekar Silek Minang dan Gajah Sumatra.
- Unit khas tidak membutuhkan sumber daya strategis, tetapi tetap membutuhkan bangunan dan teknologi yang sesuai.
- Jika budaya penduduk provinsi berbeda dengan budaya kerajaan, ketertiban provinsi harus 0 atau lebih.
- Mode peta “Wilayah pasukan” menunjukkan batas wilayah dan unit khas masing-masing.
- AI ikut merekrut unit khas; dalam uji 60 giliran, sekitar 16% pasukan AI adalah unit khas wilayah.

| Kawasan | Contoh wilayah dan unit khas |
| --- | --- |
| Nusantara | Kalimantan: Pengayau Dayak, Penyumpit Dayak; Sumatra: Pendekar Silek Minang, Gajah Sumatra; Bali: Penombak Bali |
| Asia Tenggara daratan | Siam, Lanna, Khmer, Champa, Đại Việt, Burma, Shan, Mon |
| Asia Timur | Tiongkok Selatan, Utara, dan Barat; Manchuria; Korea; Jepang Barat (Wakō) dan Timur; Ryukyu |
| Asia Tengah | Mongolia, Oirat, Turkestan, Tibet, Kipchak, Transoxiana, Iran, Afganistan |
| Asia Selatan | Hindustan, Rajputana (Kavaleri Rajput), Himalaya, Bengala, Odisha, Dekkan, Karnataka, Malabar (Prajurit Nair), Lanka |

## Karakter

Karakter adalah tokoh yang menua, mendapat sifat, dan bisa berkhianat. Tokoh sejarah yang hidup pada 1405 muncul sebagai karakter awal; generasi berikutnya dibuat secara prosedural.

### Tokoh sejarah

Setiap kerajaan memiliki tokoh sejarah nyata: 167 tokoh untuk 28 kerajaan, terdiri dari 127 raja, 32 panglima, dan 14 penasihat (beberapa tokoh memegang lebih dari satu peran). Contohnya Wikramawardhana, Suhita, dan Raden Gajah (Majapahit); Yongle, Zheng He, dan Zhang Fu (Ming); Sejong (Joseon); Shah Rukh dan Ulugh Beg (Timuriyah); Lê Lợi (Đại Việt); Deva Raya II (Vijayanagara); serta Mahmud Gawan (Bahmani).

- Raja naik takhta dan mangkat sesuai tahun sejarahnya. Jika raja historis sudah wafat atau kerajaannya runtuh, suksesi berpindah ke tokoh berikutnya.
- Panglima muncul di istana pada tahun sejarahnya, lalu memimpin pasukan dengan bakatnya sendiri. Panglima bisa gugur dalam pertempuran dan tidak kembali.
- Penasihat dan raja memberi bonus untuk seluruh kerajaan.
- Dialog Kerajaan (K) menampilkan raja, penasihat, panglima, tokoh yang akan datang, dan tokoh yang telah gugur, lengkap dengan biografi singkat.

| Bakat kerajaan (raja/penasihat) | Efek |
| --- | --- |
| Pendapatan | +10% pendapatan provinsi |
| Riset | +25% kecepatan riset |
| Ketertiban | +10 ketertiban di semua provinsi |
| Wibawa | +1 wibawa per giliran |
| Diplomasi | +10 hubungan dengan kerajaan lain |
| Militer | +6 moral pasukan di pertempuran |
| Laut | +1 jangkauan pelayaran |
| Tiran | −10 ketertiban |

| Bakat panglima | Efek pada pasukan yang dipimpin |
| --- | --- |
| Moral | +10 moral |
| Serangan | +6 serangan |
| Pertahanan | +6 pertahanan |
| Kavaleri | +12 daya terjang, +4 serangan unit berkuda |
| Pemanah | Akurasi tembakan ×1,15 |
| Laut | +2 jangkauan pelayaran |
| Pengepungan | Kerusakan artileri dan roket ×1,25 |

### Penguasa & suksesi

- Penguasa punya keluarga dengan pewaris. Aturan suksesi berbeda per budaya: anak tertua, pilihan dewan bangsawan, atau suksesi terbuka ala stepa yang rawan perang saudara.
- Pernikahan politik dengan faksi lain memperkuat hubungan, dan pergantian penguasa memberi klaim atas takhta mereka. Aturannya ada di bagian diplomasi.

### Jenderal

- Setiap pasukan dipimpin jenderal dengan pohon keahlian berisi tiga jalur: **Panglima** (bonus pertempuran), **Ahli logistik** (gerak dan suplai), dan **Penguasa wilayah** (ketertiban dan pajak saat menjadi gubernur).
- Sifat didapat dari tindakan, misalnya “Penakluk Kota” setelah tiga pengepungan berhasil, atau “Pengecut” setelah sering mundur.
- Jenderal dan **gubernur wilayah** punya nilai **Loyalitas** dan **Ambisi**, 0 sampai 100. Satu gubernur memerintah semua provinsi kerajaan di satu wilayah.
- Loyalitas bergerak paling banyak 3 per giliran menuju jumlah sebabnya: Wibawa, ambisi, kemenangan, gelar, gaji, pajak, lingkar Mandala, budaya, trait, dan luas kerajaan. Semua sebab tampil di layar.
- **Persekongkolan** dimulai saat Loyalitas di bawah 30 dan Ambisi 50 atau lebih, atau Loyalitas di bawah 10. Pemain mendapat peringatan. Mulai dua giliran kemudian ada peluang 30% per giliran untuk memberontak. Hadiah, gelar, atau pemecatan bisa mencegahnya.
- **Pemberontakan jenderal** membawa pasukannya, dan gubernur yang tidak puas bisa ikut. **Pemisahan** (*secession*) oleh gubernur melepaskan sampai lima provinsi: ke kerajaan lama yang bangkit kembali, ke lawan yang sedang berperang dengan kita, atau menjadi wilayah pemberontak. Jenderal yang sedang bersekongkol menolak pasukannya digabung.
- Panglima besar punya trait khas yang mengubah Loyalitas dan Ambisi. Trait istana yang diperoleh: Orang Kepercayaan dan Penyusun Siasat; untuk gubernur juga Mengakar. Angka lengkap ada di `game/src/data/politics.js`.

### Agen

| Agen | Peran | Contoh aksi |
| --- | --- | --- |
| Telik sandi | Mata-mata | Membuka kabut, menyabotase gerbang, meracuni lumbung, membunuh panglima, menangkap agen asing |
| Duta | Diplomasi | Mempererat hubungan, menghasut gubernur, panglima, dan vassal lawan; tawaran di negeri tempatnya berada bernilai +6 |
| Pemuka agama | Kepercayaan | Menenangkan rakyat, menyebarkan ajaran |
| Saudagar | Ekonomi | Emas tiap giliran di kota mitra dagang, kafilah, kontrak sumber daya |

- Kuota tiap jenis paling banyak 4, dari tingkat bangunan dan satu teknologi: telik sandi (pemerintahan, Administrasi Mandala), duta (pasar, Kitab Hukum), pemuka agama (ibadah, Kitab Hukum), saudagar (pelabuhan dan pasar, Jalur Rempah).
- Satu agen berjalan tiga provinsi dan melakukan satu aksi per giliran. Aksi yang sama punya jeda per kota. Peluang (5–95%) dan rinciannya tampil sebelum aksi.
- Kegagalan bisa membuat agen tertangkap, merusak hubungan, dan menurunkan Keandalan.
- **Kabut:** pasukan dan agen asing hanya terlihat di dekat wilayah, pasukan, sekutu, dan agen kita. Kota dan pemiliknya selalu terlihat. AI tunduk pada kabut dan kuota yang sama.
- Semua kepercayaan memakai angka yang sama. Angka lengkap ada di `game/src/data/agents.js`.

## AI

AI dibangun dua lapis: AI kampanye yang memilih tujuan berdasarkan kepribadian faksi, dan AI pertempuran yang punya rencana taktis, bukan sekadar menyerbu unit terdekat. Target: giliran semua faksi AI selesai di bawah 30 detik.

### AI kampanye

- **Berbasis utilitas:** setiap giliran AI menilai pilihan (serang, bangun, bersekutu, berdagang) dengan skor, lalu memilih yang terbaik.
- **Kepribadian faksi:** ekspansionis, pedagang, bertahan, atau oportunis. Contoh: Malaka condong pedagang, Timuriyah ekspansionis.
- AI diplomasi memakai daftar alasan sikap yang sama dengan yang dilihat pemain, jadi keputusannya bisa dipahami.
- AI kaya yang sudah tidak punya proyek menurunkan pajak, lalu membelanjakan emas di atas kira-kira dua giliran pendapatan untuk monumen dan perayaan (Wibawa +0,5).
- **AI menghormati Sistem Mandala.** Kota di lingkar luar menambah korupsi dan menurunkan ketertiban, jadi pasukan AI hanya sesekali mengejarnya, dan AI jarang memulai perang melawan kerajaan yang seluruhnya berada di lingkar itu. Tanah miskin milik bangsa lain juga kurang menarik. Angkanya `AI_REACH` di `game/src/data/diplomacy.js`.
- **Tunduk daripada lenyap.** Kerajaan AI yang kalah jauh menawarkan diri menjadi vassal bila syaratnya bisa ia terima, dengan Deal Value yang sama seperti saat pemain memintanya. Biasanya setelah empat giliran perang. Syaratnya lebih longgar, dan bisa seketika, bila tersisa 2 provinsi atau ibu kotanya baru jatuh; juga setelah empat giliran melawan pihak yang enam kali lebih kuat. Vassalnya ikut berpindah ke penguasa baru. Kerajaan yang baru diampuni memegang sumpahnya: rasa terima kasihnya menutup dendam perang, jadi ia tidak langsung memberontak (`AI_PEACE.submit.oath`). Tawaran yang sama bisa datang kepada pemain.

### AI pertempuran

- **Lapis komandan** memilih rencana sesuai komposisi pasukan dan medan: menahan garis, menjepit dari sayap, menunggu pemanah melemahkan lawan, atau mundur.
- **Lapis unit** memakai behavior tree: mempertahankan formasi, menghindari tombak jika kavaleri, melindungi jenderal.
- AI mengenali bahaya khusus, misalnya menjauhkan gajah dari meriam.
- AI memilih taktik budaya menurut komposisinya, memasang dinding tombak saat kavaleri mendekat, melonggarkan barisan saat dihujani panah, dan mencari celah tembak untuk senapan dan meriam.
- **Melawan pasukan berkuda,** infanteri tidak mengejar. Pasukan membentuk lingkaran: tombak, perisai, dan senapan di luar, pemanah di dalam pada sisi yang terancam, kavaleri sendiri sebagai cadangan.
- **Pasukan berkuda** (Mongol, Timuriyah): pemanah berkuda mengitari lawan di luar jangkauan tombak, kavaleri berat menunggu di belakang mereka sampai ada sasaran yang lepas dari barisan, dan semuanya menyerbu sekitar 30 detik setelah panah habis, atau lebih awal bila tiga dari sepuluh pemanahnya sudah gugur.

### Tingkat kesulitan

| Tingkat | Bonus AI |
| --- | --- |
| Mudah | AI pasif, tanpa bonus |
| Normal | Tanpa bonus |
| Sulit | Pendapatan AI +20%, AI lebih agresif |
| Maharaja | Pendapatan AI +40%, moral unit AI +10% |

Bonus AI ditampilkan terbuka di menu, supaya pemain tahu persis apa yang dihadapinya.

## UI, visual & audio

Arah visualnya adalah 2D semi-3D (2.5D) yang dilukis tangan: peta kampanye bergaya peta kuno Asia, dan medan pertempuran berperspektif miring yang tetap mudah dibaca dengan ribuan sprite prajurit. Rinciannya ada di [Keputusan desain inti](#1-visual-25d-dan-gerak-pasukan).

### Peta kampanye

- Gaya ilustrasi peta kuno: kertas tua, tinta, gunung dan ombak bergaya lukisan Asia.
- Pasukan tampil sebagai figur jenderal dengan panji faksi; kota tampil sebagai ikon yang membesar sesuai tingkatnya.
- Lapisan peta yang bisa dinyalakan: politik, diplomasi, lingkar Mandala, ketertiban, medan dan sumber daya, kepercayaan, wilayah pasukan, populasi, dan loyalitas.

### Medan pertempuran

- Prajurit digambar miring per arah dari boneka semi-3D (kaki, badan, zirah, senjata, perisai, helm) dan disimpan di atlas; tidak ada sprite yang diputar.
- Pohon, rumah, dan tembok yang menutupi pasukan menjadi tembus pandang.
- Satu unit digambar sebagai kerumunan prajurit, dengan panji unit dan bar moral di atasnya.
- Warna faksi tampil di perisai, panji, dan cincin seleksi, sehingga kawan dan lawan terbedakan sekilas.
- Efek: debu kavaleri, asap mesiu, panah melengkung dengan bayangan, kobaran api di kota.

### Antarmuka

- **Kampanye:** bar sumber daya di atas, pilihan mode peta di bawahnya, panel provinsi di kanan, panel pasukan di bawah. Kolom kiri menjawab "apa yang harus kulakukan sekarang" dengan tiga kotak: Langkah pertama, Urusan giliran ini, dan Kabar terbaru.
- **Langkah pertama:** enam langkah untuk pemain baru, dari membuka ibu kota sampai mengakhiri giliran. Tiap langkah punya tombol yang membuka tempatnya, dan kotaknya bisa ditutup.
- **Urusan giliran ini:** hal yang belum ditangani, misalnya riset kosong, pasukan tanpa perintah, atau kas yang akan habis. Klik membuka tempatnya, `N` pindah ke urusan berikutnya. Daftarnya dihitung di `core/agenda.js`. Mengakhiri giliran saat riset kosong atau kas akan habis memunculkan pengingat yang bisa dimatikan.
- **Tindakan yang sulit dibatalkan** (menimpa simpanan, menghapus simpanan, membubarkan pasukan, menyatakan perang, mundur) selalu meminta konfirmasi, dan pilihan amannya yang terpilih lebih dulu.
- **Pertempuran:** kartu unit di bawah, tombol formasi dan perintah bertulisan dan bertanda tombol pintas, nama formasi yang sedang dipakai, peta mini, timer, tombol jeda dan kecepatan, serta panel Kontrol yang bisa dibuka lagi lewat tombol tanda tanya.
- Bingkai UI memakai ornamen budaya faksi yang dimainkan, misalnya motif batik dan ukiran untuk Nusantara.
- Aksesibilitas: palet ramah buta warna (biru dan jingga menggantikan hijau dan merah, juga di mode peta) dan ukuran UI 90–150% ada di Pengaturan. Keterangan tombol muncul saat ditunjuk, difokus dengan keyboard, atau ditekan lama. Semua dialog bisa dijalankan dengan keyboard. Pengaturan ulang tombol belum ada.

### Audio

- Musik per kawasan: gamelan untuk Nusantara, piphat untuk Siam, erhu dan guqin untuk Tiongkok, gayageum untuk Korea, shakuhachi untuk Jepang, sitar dan tabla untuk India, morin khuur untuk stepa.
- Musik dinamis saat bertempur: genderang perang makin cepat saat pasukan bentrok.
- Suara perintah unit dalam bahasa daerah yang disederhanakan, dengan subtitle.

### Bahasa

- Bahasa bawaan adalah Inggris; Bahasa Indonesia bisa dipilih di menu utama atau menu Pengaturan.
- Saat bahasa diganti di tengah kampanye, game menyimpan otomatis lalu membuka kampanye lagi pada giliran yang sama.
- Semua teks diterjemahkan, termasuk nama unit, bangunan, provinsi, faksi, peristiwa, biografi tokoh, dan panduan.
- Narator memakai suara sesuai bahasa. Suara Inggris bawaan Windows jalan tanpa internet; suara Indonesia (Ardi, Gadis) memerlukan Edge yang daring atau paket ucapan bahasa Indonesia.

## Teknis

Rekomendasi engine adalah **Godot 4** dengan C# untuk simulasi dan GDScript untuk UI. Godot gratis dan open source, kuat untuk 2D, dan punya MultiMesh untuk menggambar ribuan sprite prajurit sekaligus. Unity adalah alternatif jika tim sudah terbiasa dengan C# di Unity.

*Diagram: Simulasi terpisah dari tampilan; semua angka dibaca dari file data (arsitektur teknis · data, dua simulasi, lapisan tampilan)*

Simulasi kampanye dan pertempuran tidak tahu apa-apa soal grafis. Karena itu, penyelesaian otomatis, save, replay, dan pengujian tanpa layar bisa memakai kode yang sama.

### Prinsip teknis

- **Deterministik:** simulasi memakai seed acak yang tersimpan, sehingga pertempuran bisa diputar ulang dan multiplayer lockstep bisa ditambahkan nanti.
- **Berbasis data:** semua faksi, unit, bangunan, teknologi, dan event ada di file JSON atau CSV. Ini juga membuka jalan untuk mod.
- **Peta provinsi dari gambar:** satu file PNG di mana setiap warna mewakili satu provinsi; file data menyimpan nama, pemilik awal, dan sumber dayanya.
- **Pencarian jalur:** A\* di grid medan untuk peta kampanye; flow field untuk unit di pertempuran.
- **Save:** seluruh state kampanye diserialisasi ke JSON terkompresi.

### Contoh data unit

```json
{
  "id": "nus_bhayangkara",
  "nama": "Bhayangkara",
  "budaya": "nusantara",
  "kelas": "infanteri_tombak",
  "tingkat": "elite",
  "prajurit": 80,
  "biaya": 1100,
  "upkeep": 220,
  "serangan": 38,
  "pertahanan": 46,
  "daya_hantam": 14,
  "zirah": 55,
  "moral": 70,
  "kecepatan": 30,
  "syarat": ["keraton_t3", "besi"],
  "sifat": ["bonus_lawan_kavaleri", "pengawal_jenderal"]
}
```

### Pengujian

- Unit test untuk semua rumus: pertempuran otomatis, ekonomi, moral, dan ketertiban.
- Simulasi tanpa layar menjalankan ribuan pertempuran otomatis untuk mengecek keseimbangan unit dan faksi.
- Kampanye AI-lawan-AI selama 300 giliran dijalankan tiap build untuk mendeteksi crash, kebuntuan, dan faksi yang terlalu kuat.
- Smoke test UI otomatis untuk alur utama: mulai kampanye, akhiri giliran, bertempur, save, dan load.

## Roadmap produksi

Produksi dibagi empat fase selama sekitar 30 bulan, dengan target early access di bulan 18. Setiap fase baru dimulai setelah lolos gerbangnya, supaya tidak ada sistem besar yang dibangun di atas fondasi yang belum seru.

*Diagram: Rilis bertahap: satu kawasan seru dulu, baru seluruh Asia (roadmap · 4 fase, 3 gerbang)*

Fase MVP sengaja dibatasi ke dua kawasan dan 4 faksi: Majapahit, Malaka, Ayutthaya, dan Dai Viet. Empat faksi ini cukup untuk menguji armada, gajah, senjata api awal, dan Sistem Mandala.

### Tim minimal

| Peran | Jumlah | Tanggung jawab utama |
| --- | --- | --- |
| Programmer | 2 | Simulasi, AI, tampilan, tools |
| Artist 2D | 2 | Sprite unit, peta kampanye, UI |
| Game designer | 1 | Sistem, data keseimbangan, event sejarah |
| QA dan produser | 1 | Rencana uji, otomasi tes, jadwal |

Musik, suara, dan penulisan event bisa dialihdayakan per paket.

### Setelah rilis 1.0

- Multiplayer pertempuran dan kampanye dua pemain.
- Pertempuran laut lanjutan: armada yang direkrut terpisah, galangan, dan perang laut di kampanye 2.5D.
- Alat modding: editor peta provinsi dan editor unit.
- Paket kawasan tambahan, misalnya Asia Barat atau Filipina dan Ryukyu.

## Risiko & keputusan terbuka

Risiko terbesar adalah cakupan: game seperti ini biasanya dibuat tim besar selama bertahun-tahun. Strateginya adalah membuat MVP satu kawasan yang benar-benar seru dulu, lalu memperluas.

### Risiko

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Cakupan terlalu besar | Proyek tidak pernah selesai | MVP: 4 faksi Nusantara dan Asia Tenggara daratan; kawasan lain menyusul |
| Performa ribuan sprite | Pertempuran patah-patah | Simulasi per unit, sprite digambar dengan batching; batas 4.000 prajurit di layar |
| Akurasi sejarah dan kepekaan budaya | Kritik dari komunitas | Konsultasi sejarawan; review oleh pemain dari tiap kawasan sebelum rilis |
| AI lemah | Kampanye terasa mudah dan membosankan | AI dikerjakan sejak prototype; playtest rutin melawan AI |
| Keseimbangan 12 faksi | Satu faksi terlalu kuat | Semua angka di file data; telemetri dan beta tertutup |
| Kebutuhan aset seni besar | Biaya dan waktu membengkak | Sprite modular: badan, zirah, senjata, dan warna dipisah lalu dirakit |
| Kemiripan dengan Total War | Masalah hak cipta | Genre boleh sama, tetapi nama, UI, aset, dan teks semuanya orisinal |

### Keputusan terbuka

- [ ] Engine untuk rilis luas: lanjut dengan HTML5 + launcher Go seperti prototipe, atau pindah ke Godot 4. Usulannya ada di [ADR-001](../adr/001-engine-choice.md).
- [x] Event kedatangan Portugis: opsional di pengaturan kampanye baru, aktif secara bawaan (2026-12-25).
- [ ] Tahun akhir kampanye: 1555 atau diperpanjang sampai 1600.
- [ ] Waktu pengerjaan multiplayer: saat rilis atau setelah rilis.
- [ ] Nama final game: MANDALA atau alternatif lain.
- [ ] Model rilis: early access atau langsung versi penuh.
- [ ] Ukuran tim dan anggaran.
